import { z } from "zod";
import { requestSchema, normalizeKzPhone, MAX_PHOTOS, MAX_PHOTO_BYTES } from "./request-schema";

export const photoManifestSchema = z.array(z.object({
  type: z.enum(["image/jpeg", "image/png", "image/webp"]),
  size: z.number().int().positive().max(MAX_PHOTO_BYTES),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict()).max(MAX_PHOTOS);

export const submissionSchema = z.object({
  id: z.string().uuid().transform((id) => id.toLowerCase()),
  request: requestSchema.strict(),
  photos: photoManifestSchema,
}).strict();

export type Submission = z.infer<typeof submissionSchema>;

const extensions = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" } as const;
const optional = (value?: string) => value?.trim() || null;

export function canonicalSubmission(input: Submission) {
  const v = input.request;
  const photos = input.photos.map((photo, index) => ({
    ...photo,
    path: `${input.id}/${index + 1}.${extensions[photo.type]}`,
  }));
  return {
    row: {
      id: input.id,
      customer_name: v.customer_name,
      customer_phone: normalizeKzPhone(v.customer_phone)!,
      city: v.city,
      category: v.category,
      description: v.description,
      budget: optional(v.budget),
      desired_deadline: optional(v.desired_deadline),
      district: optional(v.district),
      image_url: optional(v.image_url),
      wishes: optional(v.wishes),
      photo_paths: photos.map((photo) => photo.path),
    },
    photos,
  };
}
