import { describe, expect, it, vi } from "vitest";
import { CATEGORIES, CITIES } from "./catalog";
import { submissionSchema } from "./request-submission";
import { missingPhotoSlots, pendingKey, restoreAttempt, uploadMissingPhotos } from "./request-retry";

const id = "12345678-1234-4234-8234-123456789abc";
const input = submissionSchema.parse({
  id,
  request: {
    customer_name: "Test customer",
    customer_phone: "+77000000000",
    city: CITIES[0],
    category: CATEGORIES[0].value,
    description: "Test furniture request",
    consent: true,
  },
  photos: ["image/png", "image/jpeg", "image/webp"].map(type => ({
    type, size: 10, sha256: "a".repeat(64),
  })),
});
const plan = missingPhotoSlots(input, ["1.png", "3.webp"]).map(({ path, index }) => ({ path, index, token: "test" }));
describe("request recovery", () => {
  it("restores both old and current pending attempts", () => {
    const record = { id, fingerprint: "a".repeat(64) };
    for (const saved of [record, { ...record, payloadHash: "b".repeat(64) }]) {
      const getItem = vi.fn(() => JSON.stringify(saved));
      expect(restoreAttempt({ getItem })).toEqual(saved);
      expect(getItem).toHaveBeenCalledWith(pendingKey);
    }
    expect(restoreAttempt({ getItem: () => null })).toBeNull();
    expect(() => restoreAttempt({ getItem: () => "broken" })).toThrow();
    expect(() => restoreAttempt({ getItem: () => JSON.stringify({ ...record, payloadHash: "invalid" }) })).toThrow();
  });

  it("skips already present slots and retains original file indices", () => {
    expect(plan).toEqual([{ path: id + "/2.jpeg", index: 1, token: "test" }]);
    expect(missingPhotoSlots(input, ["1.png", "2.jpeg", "3.webp"])).toEqual([]);
    expect(missingPhotoSlots(input, ["1.jpeg"])).toHaveLength(3);
  });

  it("uploads only missing slots", async () => {
    const send = vi.fn(async () => ({ error: null }));
    expect(await uploadMissingPhotos(input, plan, send)).toBe(0);
    expect(send).toHaveBeenCalledExactlyOnceWith(plan[0]);
  });

  it("counts API and network failures while attempting remaining slots", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({ error: "already exists" })
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ error: null });
    const all = missingPhotoSlots(input, []).map(({ path, index }) => ({ path, index, token: "test" }));
    expect(await uploadMissingPhotos(input, all, send)).toBe(2);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("rejects mismatched and repeated upload slots before sending any file", async () => {
    const send = vi.fn(async () => ({ error: null }));
    const slot = plan[0];
    if (!slot) throw new Error("Missing test upload slot");
    await expect(uploadMissingPhotos(input, [slot, { ...slot, index: 0 }], send)).rejects.toThrow();
    await expect(uploadMissingPhotos(input, [slot, slot], send)).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });
});
