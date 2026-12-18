import { z } from "zod";
import { canonicalSubmission, type Submission } from "./request-submission";

export const pendingAttemptSchema = z.object({
  id: z.string().uuid(),
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  payloadHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
export type PendingAttempt = z.infer<typeof pendingAttemptSchema>;
export const pendingKey = "mebeltap.pending-request.v1";

export function restoreAttempt(store: Pick<Storage, "getItem">): PendingAttempt | null {
  const raw = store.getItem(pendingKey);
  return raw === null ? null : pendingAttemptSchema.parse(JSON.parse(raw));
}

export function missingPhotoSlots(input: Submission, existing: readonly string[]) {
  const names = new Set(existing);
  return canonicalSubmission(input).photos.flatMap((photo, index) =>
    names.has(photo.path.slice(input.id.length + 1)) ? [] : [{ ...photo, index }],
  );
}

export type PhotoUpload = { path: string; token: string; index: number };

export async function uploadMissingPhotos(
  input: Submission,
  uploads: readonly PhotoUpload[],
  upload: (item: PhotoUpload) => Promise<{ error: unknown }>,
) {
  const photos = canonicalSubmission(input).photos;
  const seen = new Set<number>();
  // Verify the complete plan before making any upload.
  for (const item of uploads) {
    if (!Number.isInteger(item.index) || photos[item.index]?.path !== item.path ||
        seen.has(item.index)) throw new Error("Invalid upload plan");
    seen.add(item.index);
  }
  let failed = 0;
  for (const item of uploads) {
    try {
      if ((await upload(item)).error) failed++;
    } catch {
      failed++;
    }
  }
  // The caller always asks the server to verify actual stored bytes; a network
  // or duplicate error may occur after a successful upload.
  return failed;
}
