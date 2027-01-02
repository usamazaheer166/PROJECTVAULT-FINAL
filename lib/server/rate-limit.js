/**
 * Fixed-window, in-memory rate limiter.
 * LIMITATION: state is per serverless instance (Vercel may run many). It blunts bursts and abuse from a single
 * instance but is not a global limit. For a hard guarantee, back `hit()` with Vercel KV / Upstash Redis.
 */
import { tooManyRequests } from "./errors.js";

const buckets = new Map();
const MAX_KEYS = 10000;

export function hit(key, limit, windowMs, now = Date.now()) {
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) {
      for (const [k, val] of buckets) if (val.resetAt <= now) buckets.delete(k);
      if (buckets.size >= MAX_KEYS) buckets.clear();
    }
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count += 1;
  if (b.count > limit) throw tooManyRequests(Math.max(1, Math.ceil((b.resetAt - now) / 1000)));
}

export function resetRateLimits() {
  buckets.clear();
}

export const LIMITS = {
  sensitive: { limit: 30, windowMs: 60_000 },   // reviews, assignments, role/status changes
  upload: { limit: 20, windowMs: 60_000 },
  write: { limit: 120, windowMs: 60_000 },
  ai: { limit: 20, windowMs: 60_000 },          // Gemini AI chatbot turns per user
  lookup: { limit: 15, windowMs: 600_000 },     // student / e-mail lookups (enumeration guard)
  public: { limit: 5, windowMs: 600_000 },      // unauthenticated writes (contact form)
};
