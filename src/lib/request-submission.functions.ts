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
      const { data: signed, error: signError } = await supabaseAdmin.storage
        .from("request-photos").createSignedUploadUrl(photo.path, { upsert: false });
      if (signError || !signed) return { status: "unavailable" as const };
      uploads.push({ path: photo.path, token: signed.token });
    }
    return { status: "reserved" as const, id: data.id, uploads };
  });
