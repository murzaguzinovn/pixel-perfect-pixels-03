// Do not include raw error messages, stacks, URLs, response bodies or causes.
// PostgREST/Storage errors and HTTP URLs can contain customer data or credentials.
const knownCodes = new Set([
  "PT409", "PT410", "PT422", "PT429", "42501", "23503", "23505", "23514",
  "57014", "PGRST103", "PGRST116",
]);

export function describeSafeError(error: unknown): string {
  let kind = "Unknown failure";
  if (typeof Response !== "undefined" && error instanceof Response) kind = "HTTP response error";
  else if (error instanceof TypeError) kind = "TypeError";
  else if (error instanceof RangeError) kind = "RangeError";
  else if (error instanceof SyntaxError) kind = "SyntaxError";
  else if (error instanceof Error) kind = "Application error";
  else if (error !== null && typeof error === "object") kind = "Backend error";

  if (!error || typeof error !== "object") return kind;
  // Access only allowlisted, bounded metadata; even custom property getters may throw.
  try {
    const details = error as { status?: unknown; statusCode?: unknown; code?: unknown };
    const status = details.status ?? details.statusCode;
    const code = details.code;
    if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599)
      kind += ` (HTTP ${status})`;
    if (typeof code === "string" && knownCodes.has(code)) kind += ` [${code}]`;
  } catch {
    // No raw exception or property value should escape through diagnostics.
  }
  return kind;
}

const safePaths = new Set([
  "/", "/request", "/partner", "/admin", "/admin/", "/admin/login", "/admin/partners",
  "/reset-password", "/privacy", "/terms", "/contacts", "/masters", "/categories",
  "/how-it-works", "/about",
]);
export const safeDiagnosticRoute = (path: string) => safePaths.has(path) ? path : "/other";
