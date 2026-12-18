import { createServerFn } from "@tanstack/react-start";
import { submissionSchema, canonicalSubmission } from "./request-submission";
import { submissionFingerprint } from "./request-submission-hash";
import { missingPhotoSlots, pendingAttemptSchema, type PhotoUpload } from "./request-retry";

async function confirmed(id: string) {
  // A network failure or an unconfigured bot must not undo a committed request.
  try {
    const { deliverRequestNotification } = await import("./telegram-delivery.server");
    await deliverRequestNotification(id);
  } catch {
    console.error("[telegram] notification attempt failed");
  }
  return { status: "committed" as const, id };
}

export const reserveRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => submissionSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { row, photos } = canonicalSubmission(data);
    const hash = await submissionFingerprint(data);
    // The generated Database type predates migration 0006.
    // Use the untyped client only for the new reservation table.
    const db = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
    const table = () => db.from("request_submissions");
    const { error: insertError } = await table().upsert({
      id: data.id, payload_hash: hash, payload: row, photo_manifest: photos,
    }, { onConflict: "id", ignoreDuplicates: true });
    if (insertError?.code === "PT429") return { status: "rate_limited" as const };
    if (insertError) return { status: "unavailable" as const };
    const { data: reservation, error } = await table()
      .select("payload_hash,state,expires_at").eq("id", data.id).single();
    if (error || !reservation) return { status: "unavailable" as const };
    if (reservation.payload_hash !== hash) return { status: "conflict" as const };
    if (reservation.state === "committed") return confirmed(data.id);
    if (reservation.state !== "reserved" || Date.parse(reservation.expires_at) <= Date.now()) {
      return { status: "expired" as const };
    }
    const uploads: PhotoUpload[] = [];
    const bucket = supabaseAdmin.storage.from("request-photos");
    const existing = photos.length ? await bucket.list(data.id, { limit: 100 }) : null;
    if (existing?.error) return { status: "unavailable" as const };
    const missing = missingPhotoSlots(data, (existing?.data ?? []).map((entry) => entry.name));
    for (const photo of missing) {
      if (Date.parse(reservation.expires_at) <= Date.now()) return { status: "expired" as const };
      const { data: signed, error: signError } = await bucket.createSignedUploadUrl(photo.path, { upsert: false });
      if (signError || !signed) return { status: "unavailable" as const };
      uploads.push({ path: photo.path, token: signed.token, index: photo.index });
    }
    if (Date.parse(reservation.expires_at) <= Date.now()) return { status: "expired" as const };
    return { status: "reserved" as const, id: data.id, uploads };
  });

export const commitRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => submissionSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
    const hash = await submissionFingerprint(data);
    const { data: reservation, error } = await db.from("request_submissions")
      .select("payload_hash,state,expires_at").eq("id", data.id).maybeSingle();
    if (error) return { status: "unavailable" as const };
    if (!reservation || reservation.payload_hash !== hash) return { status: "conflict" as const };
    if (reservation.state === "committed") return confirmed(data.id);
    if (reservation.state !== "reserved" || Date.parse(reservation.expires_at) <= Date.now()) {
      return { status: "expired" as const };
    }
    for (const photo of canonicalSubmission(data).photos) {
      const { data: blob, error: downloadError } = await supabaseAdmin.storage
        .from("request-photos").download(photo.path);
      if (downloadError || !blob) return { status: "photo_unavailable" as const };
      if (blob.size !== photo.size || blob.type !== photo.type) return { status: "photo_invalid" as const };
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const matches = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
      const valid = photo.type === "image/jpeg" ? matches(255, 216, 255)
        : photo.type === "image/png" ? matches(137, 80, 78, 71, 13, 10, 26, 10)
        : matches(82, 73, 70, 70) && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80;
      if (!valid) return { status: "photo_invalid" as const };
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const actual = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      if (actual !== photo.sha256) return { status: "photo_invalid" as const };
    }
    const { data: id, error: commitError } = await db.rpc("commit_request_submission", {
      p_id: data.id, p_hash: hash,
    });
    if (commitError?.code === "PT429") return { status: "rate_limited" as const };
    if (commitError?.code === "PT409") return { status: "conflict" as const };
    if (commitError?.code === "PT410") return { status: "expired" as const };
    if (commitError || id !== data.id) return { status: "unavailable" as const };
    return confirmed(data.id);
  });

/** Cancel only a reservation whose id and private payload fingerprint match.
 *  A conditional update serializes against the commit RPC's row lock.
 *  Keep the original expiry and manifest for delayed Storage cleanup.
 */
export const cancelPendingRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => pendingAttemptSchema.required({ payloadHash: true }).strict().parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
    const table = () => db.from("request_submissions");
    const { data: cancelled, error } = await table()
      .update({ state: "expired", payload: {} })
      .eq("id", data.id).eq("payload_hash", data.payloadHash).eq("state", "reserved")
      .select("id").maybeSingle();
    if (error) return { status: "unavailable" as const };
    if (cancelled) return { status: "cancelled" as const };
    const { data: current, error: lookupError } = await table()
      .select("payload_hash,state").eq("id", data.id).maybeSingle();
    if (lookupError) return { status: "unavailable" as const };
    if (!current) return { status: "missing" as const };
    if (current.payload_hash !== data.payloadHash) return { status: "conflict" as const };
    if (current.state === "committed") return confirmed(data.id);
    if (current.state === "expired") return { status: "cancelled" as const };
    return { status: "unavailable" as const };
  });
