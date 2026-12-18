import { createServerFn } from "@tanstack/react-start";
import { submissionSchema, canonicalSubmission } from "./request-submission";
import { submissionFingerprint } from "./request-submission-hash";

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
    if (reservation.state === "committed") return { status: "committed" as const, id: data.id };
    if (reservation.state !== "reserved" || Date.parse(reservation.expires_at) <= Date.now()) {
      return { status: "expired" as const };
    }
    const uploads: { path: string; token: string }[] = [];
    for (const photo of photos) {
      if (Date.parse(reservation.expires_at) <= Date.now()) return { status: "expired" as const };
      const { data: signed, error: signError } = await supabaseAdmin.storage
        .from("request-photos").createSignedUploadUrl(photo.path, { upsert: false });
      if (signError || !signed) return { status: "unavailable" as const };
      uploads.push({ path: photo.path, token: signed.token });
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
    if (reservation.state === "committed") return { status: "committed" as const, id: data.id };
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
    return { status: "committed" as const, id: data.id };
  });
