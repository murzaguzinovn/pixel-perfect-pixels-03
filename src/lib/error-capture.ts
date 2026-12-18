import { describeSafeError } from "./safe-error";

// Capture only a bounded diagnostic summary when a lower layer swallows a failure.
let lastCapturedError: { summary: string; at: number } | undefined;
const TTL_MS = 5_000;

function record(error: unknown) {
  lastCapturedError = { summary: describeSafeError(error), at: Date.now() };
}

export const describeError = describeSafeError;

// Retain constant log strings and safe error metadata. Never expand raw error
// messages, stacks, causes or structured objects into the runtime log pipeline.
const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  const sanitized = args.map((arg) => {
    if (arg && typeof arg === "object") {
      record(arg);
      return describeSafeError(arg);
    }
    return arg;
  });
  originalConsoleError(...sanitized);
};

if (typeof globalThis.addEventListener === "function") {
  globalThis.addEventListener("error", (event) => record((event as ErrorEvent).error ?? event));
  globalThis.addEventListener("unhandledrejection", (event) =>
    record((event as PromiseRejectionEvent).reason),
  );
}

export function consumeLastCapturedError(): string | undefined {
  if (!lastCapturedError) return undefined;
  const captured = lastCapturedError;
  lastCapturedError = undefined;
  if (Date.now() - captured.at > TTL_MS) return undefined;
  return captured.summary;
}
