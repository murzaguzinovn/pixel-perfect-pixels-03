import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  send: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
vi.mock("./telegram.server", async (importOriginal) => ({
  ...await importOriginal<typeof import("./telegram.server")>(),
  sendTelegram: mocks.send,
}));
import { deliverRequestNotification } from "./telegram-delivery.server";
import { buildMessage } from "./telegram.server";

const id = "12345678-1234-4234-8234-123456789abc";
const claimed = { id, city: "Костанай", category: "kitchen", created_at: new Date().toISOString() };

function query(data: unknown, error: unknown = null) {
  const chain = {
    update: vi.fn(), eq: vi.fn(), is: vi.fn(), gte: vi.fn(),
    or: vi.fn(), select: vi.fn(), maybeSingle: vi.fn(async () => ({ data, error })),
  };
  for (const fn of [chain.update, chain.eq, chain.is, chain.gte, chain.or, chain.select]) fn.mockReturnValue(chain);
  return chain;
}

describe("Telegram delivery (no external requests)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("APP_PUBLIC_URL", "https://test.example");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("does not send when no lease is acquired", async () => {
    mocks.from.mockReturnValueOnce(query(null));
    expect(await deliverRequestNotification(id)).toEqual({ sent: false });
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });

  it("marks success only after sending, using the same lease", async () => {
    const claim = query(claimed);
    const mark = query({ id });
    mocks.from.mockReturnValueOnce(claim).mockReturnValueOnce(mark);
    mocks.send.mockResolvedValueOnce(undefined);
    expect(await deliverRequestNotification(id)).toEqual({ sent: true });
    expect(mocks.send).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("https://test.example/admin"));
    expect(mark.update).toHaveBeenCalledWith({ telegram_notified_at: expect.any(String) });
    const lease = claim.update.mock.calls[0]?.[0]?.telegram_last_attempt_at;
    expect(lease).toEqual(expect.any(String));
    expect(mark.eq).toHaveBeenCalledWith("telegram_last_attempt_at", lease);
  });

  it("does not mark when Telegram fails", async () => {
    mocks.from.mockReturnValueOnce(query(claimed));
    mocks.send.mockRejectedValueOnce(new Error("test failure"));
    expect(await deliverRequestNotification(id)).toEqual({ sent: false });
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });

  it("does not report confirmed delivery when its database mark fails", async () => {
    mocks.from.mockReturnValueOnce(query(claimed)).mockReturnValueOnce(query(null, "test failure"));
    mocks.send.mockResolvedValueOnce(undefined);
    expect(await deliverRequestNotification(id)).toEqual({ sent: false });
  });

  it("escapes user-controlled display values in HTML", () => {
    const message = buildMessage({ ...claimed, city: "<b>Test & City</b>", adminUrl: "https://test.example/admin" });
    expect(message).toContain("&lt;b&gt;Test &amp; City&lt;/b&gt;");
    expect(message).not.toContain("<b>Test & City</b>");
  });
});
