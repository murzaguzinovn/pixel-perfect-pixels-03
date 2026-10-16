import { describe, expect, it } from "vitest";
import { normalizeKzPhone } from "@/lib/request-schema";

describe("normalizeKzPhone", () => {
  it("accepts 8 7XX format", () => expect(normalizeKzPhone("8 701 234 56 78")).toBe("+77012345678"));
  it("accepts +7 format", () => expect(normalizeKzPhone("+7 (747) 123-45-67")).toBe("+77471234567"));
  it("rejects non-mobile Kazakhstan numbers", () => expect(normalizeKzPhone("+7 495 123 45 67")).toBeNull());
  it("rejects short numbers", () => expect(normalizeKzPhone("12345")).toBeNull());
});
