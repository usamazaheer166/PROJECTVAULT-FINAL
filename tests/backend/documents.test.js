import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createFakeDb, makeCtx, ids, okRows, dbErr } from "./helpers/fake-supabase.js";
import * as docs from "../../lib/services/documents.service.js";
import { BUCKETS } from "../../lib/server/constants.js";

const rejects = (p, status, code) => assert.rejects(p, (e) => { assert.equal(e.status, status, e.message); if (code) assert.equal(e.code, code); return true; });
const MIME = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", zip: "application/zip", exe: "application/x-msdownload" };

describe("file validation", () => {
  test("sanitizeFileName removes paths, traversal and odd characters", () => {
    const r = docs.sanitizeFileName("../../etc/pass wd..//My Report (final)?.PDF");
    assert.equal(r.ext, "pdf");
    assert.match(r.base, /^[A-Za-z0-9._-]+$/);
    assert.doesNotMatch(r.base, /\.\./);
    assert.equal(docs.sanitizeFileName("C:\\Users\\x\\thesis.docx").base, "thesis");
  });
  test("no extension / bad extension rejected", () => {
    assert.throws(() => docs.sanitizeFileName("README"), (e) => e.status === 422);
    assert.throws(() => docs.sanitizeFileName("file."), (e) => e.status === 422);
    assert.throws(() => docs.sanitizeFileName(".pdf"), (e) => e.status === 422);
  });
  test("disallowed extension, mime mismatch, blocked zip in documents bucket, size limits", () => {
    const b = BUCKETS.documents;
    assert.throws(() => docs.validateFileMeta({ fileName: "a.exe", mimeType: MIME.exe, size: 10, bucket: b }), (e) => e.status === 415);
    assert.throws(() => docs.validateFileMeta({ fileName: "a.pdf", mimeType: "text/html", size: 10, bucket: b }), (e) => e.status === 415);
    assert.throws(() => docs.validateFileMeta({ fileName: "a.zip", mimeType: MIME.zip, size: 10, bucket: b }), (e) => e.status === 415);
    assert.doesNotThrow(() => docs.validateFileMeta({ fileName: "a.zip", mimeType: MIME.zip, size: 10, bucket: BUCKETS.submissions }));
    assert.throws(() => docs.validateFileMeta({ fileName: "demo.mp4", mimeType: "video/mp4", size: 10, bucket: b }), (e) => e.status === 415);
    assert.doesNotThrow(() => docs.validateFileMeta({ fileName: "demo.mp4", mimeType: "video/mp4", size: 10, bucket: BUCKETS.submissions }));
    assert.throws(() => docs.validateFileMeta({ fileName: "a.pdf", mimeType: MIME.pdf, size: 0, bucket: b }), (e) => e.status === 400);
    assert.throws(() => docs.validateFileMeta({ fileName: "a.pdf", mimeType: MIME.pdf, size: b.maxBytes + 1, bucket: b }), (e) => e.status === 413);
    assert.throws(() => docs.validateFileMeta({ fileName: "a.pdf", mimeType: MIME.pdf, size: 11 * 1048576, bucket: b, category: "proposal" }), (e) => e.status === 413);
    assert.doesNotThrow(() => docs.validateFileMeta({ fileName: "a.pdf", mimeType: MIME.pdf, size: 11 * 1048576, bucket: b, category: "supporting" }));
  });
  test("magic bytes", () => {
    assert.equal(docs.magicBytesMatch("pdf", Buffer.from("%PDF-1.7")), true);
    assert.equal(docs.magicBytesMatch("pdf", Buffer.from("<html>")), false);
    assert.equal(docs.magicBytesMatch("docx", Buffer.from([0x50, 0x4b, 3, 4])), true);
    assert.equal(docs.magicBytesMatch("txt", Buffer.from([65, 0, 66])), false);
    assert.equal(docs.magicBytesMatch("exe", Buffer.from("MZ")), false);
  });
});

const file = (name, type, bytes) => new File([bytes], name, { type });
const visible = (c) => (c.table === "projects" || c.table === "submissions") ? okRows([{ id: "x" }]) : null;

describe("upload", () => {
  test("rejects missing file, oversize direct upload, unseen project, spoofed content", async () => {
    const ctx = makeCtx("user", createFakeDb(visible));
    await rejects(docs.uploadDirect(ctx, { file: null, projectId: ids.project, category: "supporting" }), 400, "FILE_REQUIRED");
    await rejects(docs.uploadDirect(ctx, { file: file("a.pdf", MIME.pdf, new Uint8Array(5 * 1048576)), projectId: ids.project, category: "supporting" }), 413);
    await rejects(docs.uploadDirect(makeCtx("user", createFakeDb(() => okRows([]))), { file: file("a.pdf", MIME.pdf, "%PDF-1"), projectId: ids.project, category: "supporting" }), 404);
    await rejects(docs.uploadDirect(ctx, { file: file("a.pdf", MIME.pdf, "<script>alert(1)</script>"), projectId: ids.project, category: "supporting" }), 415);
  });
  test("success: private bucket path convention, no upsert, metadata saved from session identity", async () => {
    const db = createFakeDb((c) => (c.table === "documents" && c.action === "insert" ? okRows([{ id: "d1" }]) : c.table === "documents" ? okRows([{ id: "d1" }]) : visible(c)), { upload: async () => ({ data: {}, error: null }) });
    const r = await docs.uploadDirect(makeCtx("user", db), { file: file("../My Plan.pdf", MIME.pdf, "%PDF-1.4 x"), projectId: ids.project, category: "supporting" });
    assert.equal(r.id, "d1");
    const up = db.storageCalls.find((c) => c.name === "upload");
    assert.equal(up.bucket, "project-documents");
    assert.match(up.args[0], new RegExp(`^${ids.project}/general/My_Plan-[0-9a-f]{8}\\.pdf$`));
    assert.equal(up.args[2].upsert, false);
    const ins = db.calls.find((c) => c.table === "documents" && c.action === "insert").values;
    assert.equal(ins.uploaded_by, ids.user);
    assert.equal(ins.file_path.split("/")[2], ins.file_name);
  });
  test("submission files go to the submissions bucket under the submission folder", async () => {
    const db = createFakeDb((c) => (c.table === "documents" ? okRows([{ id: "d1" }]) : visible(c)), { upload: async () => ({ error: null }) });
    await docs.uploadDirect(makeCtx("user", db), { file: file("r.pdf", MIME.pdf, "%PDF-1.4 x"), projectId: ids.project, submissionId: ids.submission, category: "milestone_report" });
    const up = db.storageCalls.find((c) => c.name === "upload");
    assert.equal(up.bucket, "project-submissions");
    assert.ok(up.args[0].startsWith(`${ids.project}/${ids.submission}/`));
  });
  test("storage RLS denial → 403; DB metadata failure removes the orphaned object", async () => {
    const denied = createFakeDb(visible, { upload: async () => ({ error: { message: "new row violates row-level security policy", statusCode: "403" } }) });
    await rejects(docs.uploadDirect(makeCtx("user", denied), { file: file("a.pdf", MIME.pdf, "%PDF-1.4 x"), projectId: ids.project, category: "supporting" }), 403);
    const failing = createFakeDb((c) => (c.table === "documents" ? dbErr("42501") : visible(c)), { upload: async () => ({ error: null }), remove: async () => ({ error: null }) });
    await rejects(docs.uploadDirect(makeCtx("user", failing), { file: file("a.pdf", MIME.pdf, "%PDF-1.4 x"), projectId: ids.project, category: "supporting" }), 403);
    assert.equal(failing.storageCalls.filter((c) => c.name === "remove").length, 1);
  });
});

describe("signed-URL flow", () => {
  test("upload-url returns a token only after validation + storage RLS", async () => {
    const db = createFakeDb(visible, { createSignedUploadUrl: async (b, p) => ({ data: { token: "t", signedUrl: `https://s/${p}` }, error: null }) });
    const r = await docs.createUploadUrl(makeCtx("user", db), { projectId: ids.project, category: "supporting", fileName: "big.pdf", mimeType: MIME.pdf, size: 9 * 1048576 });
    assert.equal(r.token, "t");
    await rejects(docs.createUploadUrl(makeCtx("user", db), { projectId: ids.project, category: "supporting", fileName: "x.exe", mimeType: MIME.exe, size: 5 }), 415);
    const deny = createFakeDb(visible, { createSignedUploadUrl: async () => ({ data: null, error: { message: "denied" } }) });
    await rejects(docs.createUploadUrl(makeCtx("user", deny), { projectId: ids.project, category: "supporting", fileName: "a.pdf", mimeType: MIME.pdf, size: 5 }), 403);
  });
  const reg = (o = {}) => ({ projectId: ids.project, category: "supporting", filePath: `${ids.project}/general/a-1234abcd.pdf`, fileName: "a-1234abcd.pdf", mimeType: MIME.pdf, size: 100, ...o });
  test("register rejects traversal, foreign folders and mismatched names", async () => {
    const ctx = makeCtx("user", createFakeDb(visible));
    await rejects(docs.registerDocument(ctx, reg({ filePath: `${ids.project}/general/../../x/a-1234abcd.pdf` })), 400, "INVALID_PATH");
    await rejects(docs.registerDocument(ctx, reg({ filePath: `${ids.other}/general/a-1234abcd.pdf` })), 400, "INVALID_PATH");
    await rejects(docs.registerDocument(ctx, reg({ filePath: `${ids.project}/general/other.pdf` })), 400, "INVALID_PATH");
    await rejects(docs.registerDocument(ctx, reg({ filePath: `${ids.project}/not-a-uuid/a-1234abcd.pdf`, submissionId: undefined })), 400, "INVALID_PATH");
  });
  test("register verifies the object exists and the size matches (and removes mismatches)", async () => {
    const missing = createFakeDb(visible, { list: async () => ({ data: [], error: null }) });
    await rejects(docs.registerDocument(makeCtx("user", missing), reg()), 404);
    const bad = createFakeDb(visible, { list: async () => ({ data: [{ name: "a-1234abcd.pdf", metadata: { size: 999 } }] }), remove: async () => ({ error: null }) });
    await rejects(docs.registerDocument(makeCtx("user", bad), reg()), 400, "SIZE_MISMATCH");
    assert.equal(bad.storageCalls.filter((c) => c.name === "remove").length, 1);
    const good = createFakeDb((c) => (c.table === "documents" ? okRows([{ id: "d1" }]) : visible(c)), { ...stored, list: async () => ({ data: [{ name: "a-1234abcd.pdf", metadata: { size: 100 } }] }) });
    const ctxGood = { ...makeCtx("user", good), fetchImpl: headFetch(PDF_HEAD) };
    assert.equal((await docs.registerDocument(ctxGood, reg())).id, "d1");
  });
  test("register verifies CONTENT: bytes that do not match the extension are rejected and the object is deleted", async () => {
    const db = createFakeDb((c) => (c.table === "documents" ? okRows([{ id: "d1" }]) : visible(c)), { ...stored, list: async () => ({ data: [{ name: "a-1234abcd.pdf", metadata: { size: 100 } }] }) });
    const ctx = { ...makeCtx("user", db), fetchImpl: headFetch(Buffer.from("MZ\x90\x00 not a pdf at all")) };
    await rejects(docs.registerDocument(ctx, reg()), 415);
    assert.equal(db.storageCalls.filter((c) => c.name === "remove").length, 1, "mismatching object removed from storage");
    assert.equal(db.calls.filter((c) => c.table === "documents" && c.action === "insert").length, 0, "no metadata row for a bad file");
  });
  test("register fails closed (502) when the stored object cannot be read back", async () => {
    const db = createFakeDb(visible, { ...stored, list: async () => ({ data: [{ name: "a-1234abcd.pdf", metadata: { size: 100 } }] }) });
    const ctx = { ...makeCtx("user", db), fetchImpl: async () => { throw new Error("network"); } };
    await rejects(docs.registerDocument(ctx, reg()), 502, "STORAGE_VERIFY_FAILED");
  });
  test("magic bytes: mp4 (ftyp box) is accepted, mislabelled content is not", () => {
    const mp4 = Buffer.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    assert.equal(docs.magicBytesMatch("mp4", mp4), true);
    assert.equal(docs.magicBytesMatch("mp4", PDF_HEAD), false);
    assert.equal(docs.magicBytesMatch("pdf", mp4), false);
  });
});

const PDF_HEAD = Buffer.from("%PDF-1.7\n%\xe2\xe3");
const headFetch = (buf) => async () => ({ ok: true, status: 206, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) });
const stored = { createSignedUrl: async () => ({ data: { signedUrl: "https://s/obj?token=1" }, error: null }), remove: async () => ({ error: null }) };

describe("download / delete", () => {
  const row = { id: "d1", project_id: ids.project, submission_id: null, file_name: "a-1.pdf", file_path: `${ids.project}/general/a-1.pdf`, bucket_name: "project-documents", mime_type: MIME.pdf };
  test("signed URL is short-lived and created with the user's session; invisible doc → 404", async () => {
    const db = createFakeDb(() => okRows([row]), { createSignedUrl: async () => ({ data: { signedUrl: "https://s/x?token=1" }, error: null }) });
    const r = await docs.getDownloadUrl(makeCtx("user", db), "d1");
    assert.equal(r.expiresInSeconds, 60);
    assert.equal(db.storageCalls[0].args[1], 60);
    await rejects(docs.getDownloadUrl(makeCtx("user", createFakeDb(() => okRows([]))), "d1"), 404);
  });
  test("storage refusing the signature → 403 (no URL leaked)", async () => {
    const db = createFakeDb(() => okRows([row]), { createSignedUrl: async () => ({ data: null, error: { message: "denied" } }) });
    await rejects(docs.getDownloadUrl(makeCtx("user", db), "d1"), 403);
  });
  test("delete: RLS-denied delete → 403; storage failure is surfaced as an orphan, not hidden", async () => {
    const denied = createFakeDb((c) => (c.action === "delete" ? okRows([]) : okRows([row])));
    await rejects(docs.deleteDocument(makeCtx("user", denied), "d1"), 403);
    const half = createFakeDb((c) => (c.action === "delete" ? okRows([{ id: "d1" }]) : okRows([row])), { remove: async () => ({ error: { message: "x" } }) });
    const r = await docs.deleteDocument(makeCtx("admin", half), "d1");
    assert.equal(r.orphanedObject.path, row.file_path);
  });
});
