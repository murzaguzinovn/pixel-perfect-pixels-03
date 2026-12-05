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
  const ok = { name: "photo.jpg", size: 1000, type: "image/jpeg" };
  it("allows up to 5 photos", () => expect(validatePhotos(Array(5).fill(ok))).toBeNull());
  it("rejects 6 photos", () => expect(validatePhotos(Array(6).fill(ok))).not.toBeNull());
  it("rejects files over 5 MB", () => expect(validatePhotos([{ name: "photo.png", size: 5 * 1024 * 1024 + 1, type: "image/png" }])).not.toBeNull());
  it("rejects non-image files", () => expect(validatePhotos([{ name: "file.pdf", size: 10, type: "application/pdf" }])).not.toBeNull());
  it.each([
    ["photo.jpg", "image/jpeg"], ["photo.jpeg", "image/jpeg"],
    ["photo.PNG", "image/png"], ["photo.webp", "image/webp"],
  ])("accepts %s with MIME %s", (name, type) => {
    expect(validatePhotos([{ name, type, size: 1000 }])).toBeNull();
  });
  it("rejects SVG MIME even with a jpg extension", () => {
    expect(validatePhotos([{ ...ok, type: "image/svg+xml" }])).not.toBeNull();
  });
  it("rejects SVG extension even with JPEG MIME", () => {
    expect(validatePhotos([{ ...ok, name: "photo.svg" }])).not.toBeNull();
  });
  it("rejects an invalid or missing extension", () => {
    expect(validatePhotos([{ ...ok, name: "photo.jpg.html" }])).not.toBeNull();
    expect(validatePhotos([{ ...ok, name: "photo" }])).not.toBeNull();
  });
});
