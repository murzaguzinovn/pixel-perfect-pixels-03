import { describe, expect, it } from "vitest";
import { buildMessage } from "@/lib/telegram.server";

describe("telegram message", () => {
  const msg = buildMessage({
    id: "a1b2c3d4-0000-4000-8000-000000000000",
    city: "Алматы",
    category: "kitchen",
    created_at: "2026-10-20T05:00:00Z",
    adminUrl: "https://example.com/admin",
  });
  it("includes id, city and admin link", () => {
    expect(msg).toContain("a1b2c3d4");
    expect(msg).toContain("Алматы");
    expect(msg).toContain("https://example.com/admin");
  });
  it("has no phone number", () => {
    expect(msg).not.toMatch(/\+7\d{10}/);
  });
});
