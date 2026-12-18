import { describeSafeError, safeDiagnosticRoute } from "./safe-error";

type LovableErrorOptions = {
  mechanism?: "manual" | "onerror" | "unhandledrejection" | "react_error_boundary";
  handled?: boolean;
  severity?: "error" | "warning" | "info";
};

type LovableEvents = {
  track?: (event: string, properties?: Record<string, unknown>) => string | null;
  captureException?: (
    error: unknown,
    context?: Record<string, unknown>,
    options?: LovableErrorOptions,
  ) => void;
};

declare global {
  interface Window {
    __lovableEvents?: LovableEvents;
    __lovableReportRuntimeError?: (payload: {
      message: string;
      stack?: string;
      filename?: string;
    }) => void;
  }
}

export function reportLovableError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const message = describeSafeError(error);
  const route = safeDiagnosticRoute(window.location.pathname);
  const safeContext = {
    source: "react_error_boundary",
    route,
    ...(context["boundary"] === "tanstack_root_error_component" ? { boundary: context["boundary"] } : {}),
  };
  // The original exception may contain a failed request or credentials.
  window.__lovableEvents?.captureException?.(
    new Error(message), safeContext,
    { mechanism: "react_error_boundary", handled: false, severity: "error" },
  );
  window.__lovableReportRuntimeError?.({ message, filename: route });
}
