import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const migration = read("drizzle/migrations/0004_harden_public_request_insert_and_photos.sql");
const rateLimit = read("drizzle/migrations/0005_rate_limit_public_requests.sql");

describe("request migration regression checks", () => {
  it("permits all fields used by the current public form and excludes internal fields", () => {
    const grant = migration.match(/GRANT INSERT\s*\(([\s\S]*?)\) ON TABLE public\.requests/i);
    expect(grant).not.toBeNull();
    const fields = grant?.[1];
    if (!fields) throw new Error("Missing insert grant columns");
    const columns = fields.split(",").map((column) => column.trim());
    expect(columns.sort()).toEqual([
      "id", "customer_name", "customer_phone", "city", "category", "description",
      "budget", "desired_deadline", "district", "image_url", "photo_paths", "wishes",
    ].sort());
  });

  it("removes broad client table privileges before granting specific rights", () => {
    expect(migration).toContain("REVOKE ALL ON TABLE public.requests, public.partners, public.user_roles FROM PUBLIC, anon, authenticated;");
    expect(migration).toContain("public = false");
  });

  it("uses a distinct rate limit error and a transaction-scoped lock", () => {
    expect(rateLimit.match(/ERRCODE = 'PT429'/g)).toHaveLength(2);
    expect(rateLimit).toContain("pg_advisory_xact_lock");
    expect(rateLimit).toContain("recent_hour_count >= 3");
    expect(rateLimit).toContain("recent_day_count >= 10");
  });
});
