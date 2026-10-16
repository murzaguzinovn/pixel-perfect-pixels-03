import { describe, expect, it } from "vitest";
import { normalizeKzPhone } from "@/lib/request-schema";

describe("normalizeKzPhone", () => {
  it("accepts 8 7XX format", () => expect(normalizeKzPhone("8 701 234 56 78")).toBe("+77012345678"));
  it("accepts +7 format", () => expect(normalizeKzPhone("+7 (747) 123-45-67")).toBe("+77471234567"));
  it("rejects non-mobile Kazakhstan numbers", () => expect(normalizeKzPhone("+7 495 123 45 67")).toBeNull());
  it("rejects short numbers", () => expect(normalizeKzPhone("12345")).toBeNull());
});

import { validatePhotos } from "@/lib/request-schema";
describe("validatePhotos", () => {
  const ok = { size: 1000, type: "image/jpeg" };
  it("allows up to 5 photos", () => expect(validatePhotos(Array(5).fill(ok))).toBeNull());
  it("rejects 6 photos", () => expect(validatePhotos(Array(6).fill(ok))).not.toBeNull());
  it("rejects files over 5 MB", () => expect(validatePhotos([{ size: 5 * 1024 * 1024 + 1, type: "image/png" }])).not.toBeNull());
  it("rejects non-image files", () => expect(validatePhotos([{ size: 10, type: "application/pdf" }])).not.toBeNull());
});
