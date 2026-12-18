import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { randomUUID, createHash } from "node:crypto";

const url = process.env.API_URL;
const anonKey = process.env.ANON_KEY;
const serviceKey = process.env.SERVICE_ROLE_KEY;
// Never run this fixture against a hosted project.
assert.match(url ?? "", /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
assert.ok(anonKey && serviceKey);
const client = key => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const service = client(serviceKey);
const guest = client(anonKey);
const bucket = "request-photos";
const password = "Local-only-test-password-2026!";
const image = new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/WZkAAAAASUVORK5CYII=", "base64")], { type: "image/png" });

function ok(result, label) {
  // Report the operation and bounded error code, never a raw SDK error or key.
  assert.equal(Boolean(result.error), false, label + " (code " + (result.error?.code ?? result.error?.statusCode ?? "unknown") + ")");
  return result.data;
}
function denied(result, label) {
  assert.ok(result.error, label);
}
const baseRequest = phone => ({
  id: randomUUID(), customer_name: "Local test customer", customer_phone: phone,
  city: "Костанай", category: "kitchen", description: "Local test furniture request", photo_paths: [],
});
async function login(email) {
  const user = client(anonKey);
  ok(await user.auth.signInWithPassword({ email, password }), "authenticate local test account");
  return user;
}
async function createAccount(email) {
  const created = ok(await service.auth.admin.createUser({ email, password, email_confirm: true }), "create local test account");
  assert.ok(created.user?.id);
  return created.user.id;
}

async function setup() {
  ok(await service.storage.createBucket(bucket, { public: true }), "create initially public test bucket before migration");
}

async function before() {
  const config = ok(await service.storage.getBucket(bucket), "read bucket after 0004");
  assert.equal(config.public, false);
  assert.equal(Number(config.file_size_limit), 5 * 1024 * 1024);
  assert.deepEqual([...config.allowed_mime_types].sort(), ["image/jpeg", "image/png", "image/webp"]);

  const existingId = randomUUID();
  const path = existingId + "/1.png";
  ok(await guest.storage.from(bucket).upload(path, image), "legacy upload before cutover");
  denied(await guest.storage.from(bucket).upload(randomUUID() + "/not-numbered.png", image), "reject invalid Storage path");
  denied(await guest.storage.from(bucket).upload(randomUUID() + "/1.png", new Blob(["wrong"], { type: "text/plain" })), "reject disallowed MIME");
  denied(await guest.storage.from(bucket).upload(randomUUID() + "/1.png", new Blob([Buffer.alloc(5 * 1024 * 1024 + 1)], { type: "image/png" })), "reject above 5 MB");
  denied(await guest.storage.from(bucket).download(path), "anonymous private download");
  denied(await guest.storage.from(bucket).createSignedUrl(path, 60), "anonymous signed read");
  const publicUrl = guest.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  assert.equal((await fetch(publicUrl)).ok, false, "private bucket denies public URL");

  denied(await guest.from("requests").insert({ ...baseRequest("+77000000200"), status: "completed" }), "reject client-written status");
  denied(await guest.from("requests").insert({ ...baseRequest("+77000000200"), telegram_notified_at: new Date().toISOString() }), "reject client-written Telegram marker");
  const phone = "+77000000201";
  for (let i = 0; i < 3; i++) ok(await guest.from("requests").insert(baseRequest(phone)), "allow first 3 requests");
  const fourth = await guest.from("requests").insert(baseRequest(phone));
  denied(fourth, "throttle fourth request");
  assert.equal(fourth.error.code, "PT429");
  denied(await guest.from("requests").select("id,customer_phone"), "reject anonymous request read");

  const ownerId = await createAccount("local-owner@example.com");
  const adminId = await createAccount("local-admin@example.com");
  ok(await service.from("user_roles").insert({ user_id: adminId, role: "admin" }), "grant test administrator role");
  const owner = await login("local-owner@example.com");
  const admin = await login("local-admin@example.com");
  assert.deepEqual(ok(await owner.from("requests").select("id"), "ordinary customer RLS"), []);
  denied(await owner.storage.from(bucket).download(path), "ordinary customer private photo download");
  const signed = ok(await admin.storage.from(bucket).createSignedUrl(path, 60), "admin signed photo before cutover");
  assert.equal((await fetch(signed.signedUrl)).ok, true, "admin signed URL works");
  console.log("Before cutover: real MIME, size, upload paths, private photos, request limits and auth checks passed");
}

async function after() {
  const owner = await login("local-owner@example.com");
  const admin = await login("local-admin@example.com");
  const ownerId = ok(await owner.auth.getUser(), "read owner identity").user.id;
  denied(await guest.from("requests").insert(baseRequest("+77000000202")), "legacy direct request insertion revoked");
  denied(await guest.storage.from(bucket).upload(randomUUID() + "/1.png", image), "legacy direct storage upload revoked");

  const request = baseRequest("+77000000203");
  const path = request.id + "/1.png";
  const signed = ok(await service.storage.from(bucket).createSignedUploadUrl(path, { upsert: false }), "service signed upload");
  ok(await guest.storage.from(bucket).uploadToSignedUrl(path, signed.token, image, { contentType: "image/png" }), "guest uses service-issued upload token");
  denied(await guest.storage.from(bucket).uploadToSignedUrl(path, signed.token, image), "signed upload cannot overwrite");
  denied(await owner.storage.from(bucket).createSignedUrl(path, 60), "ordinary account cannot sign read");
  const downloaded = ok(await service.storage.from(bucket).download(path), "service verifies stored bytes");
  const digest = createHash("sha256").update(Buffer.from(await image.arrayBuffer())).digest("hex");
  assert.equal(createHash("sha256").update(Buffer.from(await downloaded.arrayBuffer())).digest("hex"), digest);

  const hash = "a".repeat(64);
  ok(await service.from("request_submissions").insert({
    id: request.id, payload_hash: hash,
    payload: { ...request, photo_paths: [path] },
    photo_manifest: [{ path, type: "image/png", size: image.size, sha256: digest }],
  }), "service reservation");
  denied(await guest.rpc("commit_request_submission", { p_id: request.id, p_hash: hash }), "guest cannot invoke commit");
  for (let i = 0; i < 2; i++)
    assert.equal(ok(await service.rpc("commit_request_submission", { p_id: request.id, p_hash: hash }), "idempotent service commit"), request.id);
  const rows = ok(await admin.from("requests").select("id,photo_paths").eq("id", request.id), "admin reads committed request");
  assert.deepEqual(rows, [{ id: request.id, photo_paths: [path] }]);
  const read = ok(await admin.storage.from(bucket).createSignedUrl(path, 60), "admin signed photo after cutover");
  assert.equal((await fetch(read.signedUrl)).ok, true);

  const profile = ok(await owner.from("partners").insert({
    user_id: ownerId, name: "Local furniture workshop", phone: "+77000000204",
    cities: ["Костанай"], categories: ["kitchen"],
  }).select("id,status,updated_at").single(), "owner creates permitted profile columns");
  assert.equal(profile.status, "pending");
  denied(await owner.from("partners").select("admin_note"), "owner cannot read private note");
  denied(await owner.from("partners").update({ created_at: new Date().toISOString() }).eq("id", profile.id), "owner cannot modify timestamp");
  denied(await owner.from("partners").update({ categories: ["invalid"] }).eq("id", profile.id), "database rejects invalid categories");
  const self = ok(await owner.from("partners").update({ status: "approved" }).eq("id", profile.id).select("status,updated_at").single(), "owner attempted self approval returns pending");
  assert.equal(self.status, "pending");
  const approved = ok(await admin.from("partners").update({ status: "approved" }).eq("id", profile.id).eq("updated_at", self.updated_at).select("status,updated_at").single(), "admin approves current revision");
  assert.equal(approved.status, "approved");
  const edited = ok(await owner.from("partners").update({ name: "Local workshop edited" }).eq("id", profile.id).select("status").single(), "owner edit returns to moderation");
  assert.equal(edited.status, "pending");
  denied(await admin.from("partners").update({ status: "approved" }).eq("id", profile.id).eq("updated_at", approved.updated_at).select("id").single(), "stale moderation fails");

  // Test a different non-administrator with a real authenticated token.
  await createAccount("local-other@example.com");
  const other = await login("local-other@example.com");
  assert.deepEqual(ok(await other.from("partners").select("id"), "cross-owner RLS"), []);
  assert.deepEqual(ok(await other.from("requests").select("id"), "customer data RLS"), []);
  denied(await other.storage.from(bucket).download(path), "other account photo read");
  console.log("After cutover: signed upload, immutable storage, idempotent commit, true Auth/RLS and partner moderation passed");
}

const stage = process.argv[2];
if (stage === "setup") await setup();
else if (stage === "before") await before();
else if (stage === "after") await after();
else throw new Error("Unknown local integration stage");
