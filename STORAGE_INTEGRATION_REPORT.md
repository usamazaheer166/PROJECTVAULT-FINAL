# Storage Integration Report (Phase 3H)

**Status: implemented and tested with fakes only. No upload, download or signed URL has been exercised against real Supabase Storage.**

## Buckets (from migrations; unchanged)
| Bucket | Public | Limit | Content |
|---|---|---|---|
| `project-documents` | no | proposals/general documents (PDF/DOC/DOCX …) | proposal files, project documents |
| `project-submissions` | no | 50 MB | milestone work: pdf, doc, docx, zip, pptx and **mp4** (video/mp4 added by migration 032) |
Storage RLS policies are part of migrations 001–037 and the PGlite suite (`05_documents_and_storage.sql`, 41 assertions) checks their logic against the mock `storage` schema — **not** against hosted Storage.

## Upload flows
| Case | Flow |
|---|---|
| ≤ ~4 MB | Browser → `POST /api/documents/upload` (multipart: `file, projectId, category, [submissionId]`). Server validates size, extension, MIME, **magic bytes of the received bytes**, then uploads under the caller's client (storage RLS) and writes the `documents` row. |
| larger | Browser → `POST /api/documents/upload-url` (server validates metadata, returns a signed upload URL) → browser PUTs the file straight to Storage → `POST /api/documents` registers it. Registration **now verifies the stored object**: existence, exact size and (new) a read-back of the first 16 bytes through a 30-second signed URL checked against the extension's magic bytes; on mismatch the object is deleted and `415` returned; if the read-back itself fails the request fails closed (`502`) and no row is written. |
| Order | Submission: record first (`/milestones/:id/submit`), then files. Proposal: draft project first, then file, then submit. Failures keep the record and retry reuses it (tested). |

## Validation (server-authoritative; the UI repeats it for early feedback)
Extension allow-list per category, MIME check, per-bucket size limits (proposal ≤10 MB, submission ≤50 MB each), filename sanitising and random object names, project ownership/membership checks via RLS, magic bytes for pdf, zip/docx/pptx/xlsx (ZIP container), doc/ppt/xls (OLE), png, jpg, **mp4 (`ftyp`)**, txt. Note: `.docx`/`.pptx`/`.zip` share the same ZIP signature, so a ZIP renamed to `.docx` passes the byte check.

## Defects found and fixed in this phase
- `magicBytesMatch` had **no `mp4` case**, so every small `.mp4` upload would have been rejected although the UI and DB allow it. Fixed + tested.
- Signed-URL registrations previously trusted the client's declared extension; now verified by read-back (above).

## Access
Buckets are private. Downloads use `GET /api/documents/:id/download` → role/ownership check → 60-second signed URL. Nothing is publicly addressable; storage paths are not returned in the workspace snapshot.

## Known limitations
- Multi-file submissions: the UI downloads the first file only.
- Magic-byte checks identify the container, not malware; no antivirus scanning.
- Content verification of signed uploads happens *after* the object exists in the bucket (briefly stored, then deleted on mismatch).
- Real Storage CORS, signed-upload expiry, and size-limit enforcement by the hosted service are unverified.
- Upload progress UI is not implemented (button shows "Uploading…").
