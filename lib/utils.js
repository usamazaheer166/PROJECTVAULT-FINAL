/** Merge conditional class names without external dependencies. */
export function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

const DATE_FMT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const SHORT_FMT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Deterministic (UTC) formatting so server and client render the same text. */
export function formatDate(value, short = false) {
  if (!value) return "—";
  // BUG-012: never throw on bad input (Intl.DateTimeFormat#format throws RangeError on an invalid Date).
  const text = value instanceof Date ? value.toISOString() : String(value);
  const date = new Date(text.length === 10 ? `${text}T00:00:00Z` : text);
  if (Number.isNaN(date.getTime())) return "—";
  return (short ? SHORT_FMT : DATE_FMT).format(date);
}

export function initials(name = "") {
  return name
    .replace(/^(Dr\.|Prof\.|Mr\.|Ms\.)\s*/, "")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function titleCase(value = "") {
  return value.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export { EMAIL_RE as EMAIL_PATTERN } from "@/lib/email";
