import { canonicalSubmission, type Submission } from "./request-submission";

export async function submissionFingerprint(input: Submission): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalSubmission(input)));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
