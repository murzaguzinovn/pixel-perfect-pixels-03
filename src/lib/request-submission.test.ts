import { describe, expect, it } from "vitest";
import { CITIES, CATEGORIES } from "./catalog";
import { canonicalSubmission, submissionSchema } from "./request-submission";
import { submissionFingerprint } from "./request-submission-hash";

const id = "12345678-1234-4234-8234-123456789abc";
const raw = {
  id,
  request: {
    customer_name: "Test customer",
    customer_phone: "+7 700 000 00 00",
    city: CITIES[0],
    category: CATEGORIES[0].value,
    description: "Test furniture description",
    consent: true,
  },
  photos: [{ type: "image/png", size: 100, sha256: "a".repeat(64) }],
};

describe("request submission", () => {
  it("normalizes phone and derives object paths", () => {
    const result = canonicalSubmission(submissionSchema.parse(raw));
    expect(result.row.customer_phone).toBe("+77000000000");
    expect(result.row.photo_paths).toEqual([id + "/1.png"]);
  });
  it("rejects injected internal fields", () => {
    expect(submissionSchema.safeParse({
      ...raw, request: { ...raw.request, status: "completed" },
    }).success).toBe(false);
  });
  it("rejects invalid manifests", () => {
    for (const photo of [
      { ...raw.photos[0], size: 0 },
      { ...raw.photos[0], size: 5242881 },
      { ...raw.photos[0], type: "image/svg+xml" },
      { ...raw.photos[0], sha256: "invalid" },
      { ...raw.photos[0], path: "../other.png" },
    ]) expect(submissionSchema.safeParse({ ...raw, photos: [photo] }).success).toBe(false);
    expect(submissionSchema.safeParse({ ...raw, photos: Array(6).fill(raw.photos[0]) }).success).toBe(false);
  });
  it("keeps fingerprints stable for equivalent phone formats", async () => {
    const a = submissionSchema.parse(raw);
    const b = submissionSchema.parse({ ...raw, request: { ...raw.request, customer_phone: "87000000000" } });
    expect(await submissionFingerprint(a)).toBe(await submissionFingerprint(b));
  });
  it("changes fingerprint when photo bytes or request details change", async () => {
    const a = await submissionFingerprint(submissionSchema.parse(raw));
    const b = await submissionFingerprint(submissionSchema.parse({ ...raw, photos: [{ ...raw.photos[0], sha256: "b".repeat(64) }] }));
    const c = await submissionFingerprint(submissionSchema.parse({ ...raw, request: { ...raw.request, description: "Different furniture description" } }));
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
  });
});
