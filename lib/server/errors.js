/**
 * Central error model for the API layer.
 * Every thrown ApiError maps 1:1 to the documented error envelope (see API_ERROR_REFERENCE.md).
 */
export class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message = "Invalid request", details = null, code = "BAD_REQUEST") =>
  new ApiError(400, code, message, details);
export const unauthenticated = (message = "Authentication required") =>
  new ApiError(401, "UNAUTHENTICATED", message);
export const forbidden = (message = "You do not have permission to perform this action", code = "FORBIDDEN") =>
  new ApiError(403, code, message);
export const notFound = (what = "Resource") => new ApiError(404, "NOT_FOUND", `${what} not found`);
export const conflict = (message, code = "CONFLICT", details = null) => new ApiError(409, code, message, details);
export const validationFailed = (details) =>
  new ApiError(422, "VALIDATION_FAILED", "Request validation failed", details);
export const tooManyRequests = (retryAfterSeconds) =>
  new ApiError(429, "RATE_LIMITED", "Too many requests. Please try again later.", { retryAfterSeconds });
export const payloadTooLarge = (message = "Payload too large") => new ApiError(413, "PAYLOAD_TOO_LARGE", message);
export const unsupportedMedia = (message = "Unsupported media type") =>
  new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", message);
export const invalidState = (message, details = null) => new ApiError(409, "INVALID_STATE", message, details);

/**
 * Translate a PostgREST / Postgres error (as returned by supabase-js) into an ApiError.
 * Contract from DATABASE_HANDOFF.md §20:
 *   42501 forbidden · 23514 business rule (message is human-readable) · 23505 duplicate
 *   23503 missing reference · PGRST116 no rows for .single()
 * Raw SQL, constraint internals and stack traces are never forwarded.
 */
export function fromDbError(error, context = "Operation") {
  if (!error) return null;
  const code = error.code || "";
  const msg = typeof error.message === "string" ? error.message : "";
  switch (code) {
    case "42501":
      return forbidden("You are not permitted to perform this action");
    case "23514":
      // Trigger-raised rule violations carry a readable, non-sensitive message
      // (e.g. "projects: invalid status transition ..."). CHECK violations do not.
      return invalidState(sanitizeRuleMessage(msg) || `${context} violates a business rule`);
    case "23505":
      return conflict("A record with these values already exists", "DUPLICATE");
    case "23503":
      return conflict("A referenced record does not exist or is still in use", "REFERENCE_ERROR");
    case "22P02":
    case "22007":
    case "22008":
      return badRequest("A value has an invalid format");
    case "P0002":
    case "PGRST116":
      return notFound();
    case "PGRST301":
    case "PGRST303":
      return unauthenticated("Session expired or invalid");
    default:
      return new ApiError(500, "DATABASE_ERROR", `${context} failed due to a server error`);
  }
}

/** Keep only the human-readable part of a trigger message; drop anything that looks like SQL internals. */
function sanitizeRuleMessage(message) {
  if (!message) return "";
  if (/violates (check|foreign key|unique)|constraint|relation "|column "|\bselect\b|\binsert\b|\bupdate\b/i.test(message)) {
    return "";
  }
  return message.slice(0, 300);
}

/** Throw an ApiError if a supabase-js result has an error. */
export function assertDb(result, context) {
  if (result?.error) throw fromDbError(result.error, context);
  return result;
}
