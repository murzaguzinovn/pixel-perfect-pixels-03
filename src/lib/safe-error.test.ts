import { describe, expect, it, vi, afterEach } from "vitest";
import { describeSafeError, safeDiagnosticRoute } from "./safe-error";
import { reportLovableError } from "./lovable-error-reporting";

describe("safe diagnostics", () => {
  afterEach(() => {
    delete window.__lovableEvents;
    delete window.__lovableReportRuntimeError;
  });

  it("allows safe codes and status only, not a database error payload", () => {
    const raw = { message: "customer test-private-phone", details: "test-private-address", code: "23514", status: 400 };
    expect(describeSafeError(raw)).toBe("Backend error (HTTP 400) [23514]");
    expect(describeSafeError({ ...raw, code: "test-private-key" })).toBe("Backend error (HTTP 400)");
  });

  it("omits raw error text, stack and nested causes", () => {
    const error = new TypeError("test-private-token", { cause: new Error("test-private-photo-url") });
    expect(describeSafeError(error)).toBe("TypeError");
    expect(describeSafeError("test-private-message")).toBe("Unknown failure");
  });

  it("does not forward arbitrary path or exception fields to telemetry", () => {
    const captureException = vi.fn();
    const runtime = vi.fn();
    window.__lovableEvents = { captureException };
    window.__lovableReportRuntimeError = runtime;
    reportLovableError(new Error("test-private-message"), { extra: "test-private-email" });
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Application error" }),
      expect.not.objectContaining({ extra: expect.anything() }),
      expect.anything(),
    );
    expect(runtime).toHaveBeenCalledWith({ message: "Application error", filename: "/" });
    expect(safeDiagnosticRoute("/unknown/test-private-path")).toBe("/other");
    expect(safeDiagnosticRoute("/admin/partners")).toBe("/admin/partners");
  });
});
