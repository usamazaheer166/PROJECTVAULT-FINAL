# API Error Reference

Error body: `{ "success": false, "message": "...", "error": { "code": "...", "details": null | [...] } }`. Stack traces, SQL and constraint names are never returned (unexpected errors are logged server-side only).

| HTTP | Code | When |
|---|---|---|
| 400 | `BAD_REQUEST`, `INVALID_ID` | Malformed UUID path parameter, bad value format (22P02) |
| 400 | `INVALID_JSON`, `INVALID_BODY` | Body is not valid JSON / not an object |
| 400 | `FILE_REQUIRED`, `INVALID_FILE_SIZE`, `INVALID_PATH`, `SIZE_MISMATCH`, `INVALID_FILE` | Upload/registration problems |
| 400 | `SELF_ROLE_CHANGE`, `SELF_STATUS_CHANGE` | Admin tried to change their own role/status |
| 401 | `UNAUTHENTICATED` | Missing/invalid/expired token or invalid cron secret |
| 403 | `FORBIDDEN`, `ROLE_NOT_ALLOWED` | Role not permitted, or RLS/trigger refused (42501) |
| 403 | `ACCOUNT_INACTIVE`, `PROFILE_MISSING`, `INVALID_ROLE` | Account not `active`, no profile, unknown role |
| 404 | `NOT_FOUND` | Missing **or not visible to the caller** (RLS hides existence) |
| 409 | `INVALID_STATE` | Invalid status transition / DB business rule (23514 from triggers) |
| 409 | `DUPLICATE`, `REFERENCE_ERROR`, `CONFLICT` | Unique (23505) / FK (23503) conflicts |
| 409 | `ALREADY_MEMBER`, `TEAM_FULL`, `LEADER_REMOVAL`, `NOT_ACTIVE` | Team rules (`TEAM_FULL` only if `TEAM_MAX_MEMBERS` set) |
| 409 | `REVIEW_PARTIAL` | Review row stored, project status update failed — **retry the same request** |
| 413 | `PAYLOAD_TOO_LARGE` | Body or file over limit |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Wrong Content-Type, disallowed extension/MIME, content/extension mismatch |
| 422 | `VALIDATION_FAILED` | Field errors in `error.details[]` (`{field, message}`), incl. unknown fields and bad query params |
| 429 | `RATE_LIMITED` | Rate limit exceeded; `Retry-After` header set |
| 500 | `INTERNAL_ERROR`, `DATABASE_ERROR`, `SERVER_MISCONFIGURED`, `PROFILE_LOOKUP_FAILED` | Unexpected / config problem |
| 500 | `TEAM_PARTIAL` | Team created but leader row failed; `details.teamId` → call `POST /teams/{id}/claim-leadership` |
| 500 | `DOCUMENT_METADATA_FAILED` | Metadata insert failed (the object is removed) |
| 502 | `STORAGE_UPLOAD_FAILED` | Storage rejected the upload |

`400` is used for malformed identifiers/JSON; `422` for well-formed requests whose fields are invalid.
