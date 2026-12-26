import { EMAIL_RE } from "../email.js";
/**
 * Dependency-free validation helpers.
 *
 * Schemas are plain objects: { field: rule }. `validate()` is STRICT:
 *  - unknown keys are rejected (mass-assignment protection),
 *  - values are coerced/trimmed by the rule and returned as a new object,
 *  - every error is collected and reported at once as a 422.
 */
import { badRequest, validationFailed, payloadTooLarge, unsupportedMedia } from "./errors.js";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v) => typeof v === "string" && UUID_RE.test(v);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(v) {
  if (typeof v !== "string" || !DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const OPTIONAL = Symbol("optional");
const make = (rule) => {
  const r = { ...rule };
  r.optional = () => make({ ...rule, [OPTIONAL]: true });
  r.nullable = () => make({ ...rule, allowNull: true });
  return r;
};

export const v = {
  string: (opts = {}) => make({ type: "string", min: 0, max: 10000, trim: true, ...opts }),
  uuid: () => make({ type: "uuid" }),
  oneOf: (values) => make({ type: "enum", values }),
  int: (opts = {}) => make({ type: "int", min: Number.MIN_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER, ...opts }),
  number: (opts = {}) => make({ type: "number", min: -1e9, max: 1e9, ...opts }),
  bool: () => make({ type: "bool" }),
  date: () => make({ type: "date" }),
  email: () => make({ type: "email" }),
  record: (opts = {}) => make({ type: "record", ...opts }), // plain object of numbers
};

function check(name, value, rule, errors) {
  if (value === null) {
    if (rule.allowNull) return null;
    errors.push({ field: name, message: "must not be null" });
    return undefined;
  }
  switch (rule.type) {
    case "string": {
      if (typeof value !== "string") { errors.push({ field: name, message: "must be a string" }); return undefined; }
      const s = rule.trim ? value.trim() : value;
      if (s.length < rule.min) { errors.push({ field: name, message: rule.min === 1 ? "is required" : `must be at least ${rule.min} characters` }); return undefined; }
      if (s.length > rule.max) { errors.push({ field: name, message: `must be at most ${rule.max} characters` }); return undefined; }
      if (rule.pattern && !rule.pattern.test(s)) { errors.push({ field: name, message: rule.patternMessage || "has an invalid format" }); return undefined; }
      return s;
    }
    case "uuid":
      if (!isUuid(value)) { errors.push({ field: name, message: "must be a valid UUID" }); return undefined; }
      return value.toLowerCase();
    case "enum":
      if (!rule.values.includes(value)) { errors.push({ field: name, message: `must be one of: ${rule.values.join(", ")}` }); return undefined; }
      return value;
    case "int":
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) { errors.push({ field: name, message: "must be a number" }); return undefined; }
      if (rule.type === "int" && !Number.isInteger(value)) { errors.push({ field: name, message: "must be an integer" }); return undefined; }
      if (value < rule.min || value > rule.max) { errors.push({ field: name, message: `must be between ${rule.min} and ${rule.max}` }); return undefined; }
      return value;
    }
    case "bool":
      if (typeof value !== "boolean") { errors.push({ field: name, message: "must be a boolean" }); return undefined; }
      return value;
    case "date":
      if (!isIsoDate(value)) { errors.push({ field: name, message: "must be a valid date (YYYY-MM-DD)" }); return undefined; }
      return value;
    case "email": {
      const s = typeof value === "string" ? value.trim().toLowerCase() : "";
      if (!s || s.length > 320 || !EMAIL_RE.test(s)) { errors.push({ field: name, message: "must be a valid email" }); return undefined; }
      return s;
    }
    case "record": {
      if (typeof value !== "object" || Array.isArray(value)) { errors.push({ field: name, message: "must be an object" }); return undefined; }
      const out = {};
      for (const [k, val] of Object.entries(value)) {
        if (rule.keys && !rule.keys.includes(k)) { errors.push({ field: `${name}.${k}`, message: "is not an allowed key" }); continue; }
        if (typeof val !== "number" || !Number.isFinite(val)) { errors.push({ field: `${name}.${k}`, message: "must be a number" }); continue; }
        out[k] = val;
      }
      return out;
    }
    default:
      return value;
  }
}

/**
 * @param {unknown} input   parsed JSON body (or query object)
 * @param {Record<string, object>} schema
 * @param {{ requireAtLeastOne?: boolean }} [opts]
 */
export function validate(input, schema, opts = {}) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw badRequest("Request body must be a JSON object", null, "INVALID_BODY");
  }
  const errors = [];
  const out = {};
  for (const key of Object.keys(input)) {
    if (!Object.prototype.hasOwnProperty.call(schema, key)) {
      errors.push({ field: key, message: "is not an allowed field" });
    }
  }
  for (const [name, rule] of Object.entries(schema)) {
    const present = Object.prototype.hasOwnProperty.call(input, name) && input[name] !== undefined;
    if (!present) {
      if (!rule[OPTIONAL]) errors.push({ field: name, message: "is required" });
      continue;
    }
    const value = check(name, input[name], rule, errors);
    if (value !== undefined) out[name] = value;
  }
  if (!errors.length && opts.requireAtLeastOne && Object.keys(out).length === 0) {
    errors.push({ field: "_", message: "at least one field must be provided" });
  }
  if (errors.length) throw validationFailed(errors);
  return out;
}

export function requireUuid(value, name = "id") {
  if (!isUuid(value)) throw badRequest(`Invalid ${name}: must be a UUID`, [{ field: name, message: "must be a valid UUID" }], "INVALID_ID");
  return value.toLowerCase();
}

const MAX_JSON_BYTES = 256 * 1024;

/** Read and parse a JSON body with a hard size cap. */
export async function readJson(request, maxBytes = MAX_JSON_BYTES) {
  const type = request.headers.get("content-type") || "";
  if (!type.toLowerCase().includes("application/json")) {
    throw unsupportedMedia("Content-Type must be application/json");
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxBytes) throw payloadTooLarge("Request body is too large");
  const text = await request.text();
  if (text.length > maxBytes) throw payloadTooLarge("Request body is too large");
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw badRequest("Request body is not valid JSON", null, "INVALID_JSON");
  }
}

/** Escape user text for use inside a PostgREST `.or()` / ilike filter. */
export function sanitizeSearch(raw) {
  if (raw == null) return null;
  const s = String(raw).trim().slice(0, 100).replace(/[%_\\*,()"'`;:]/g, " ").replace(/\s+/g, " ").trim();
  return s.length ? s : null;
}

export function parseCsvEnum(value, allowed, name) {
  if (value == null || value === "") return null;
  const parts = String(value).split(",").map((s) => s.trim()).filter(Boolean);
  const bad = parts.filter((p) => !allowed.includes(p));
  if (bad.length) throw validationFailed([{ field: name, message: `invalid value(s): ${bad.join(", ")}. Allowed: ${allowed.join(", ")}` }]);
  return parts;
}
