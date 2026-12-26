/**
 * Scheduled maintenance (Vercel Cron → GET /api/cron/deadlines).
 * This is the ONLY place the service-role key is used. Reason: mark_overdue_milestones() and
 * notify_upcoming_milestone_deadlines() are granted to service_role only (migration 024). The caller is authenticated by
 * a shared secret (CRON_SECRET), not by a user session; no user input reaches the RPCs except a fixed lookahead.
 */
import { timingSafeEqual } from "node:crypto";
import { assertDb, unauthenticated, ApiError } from "../server/errors.js";

export function verifyCronSecret(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new ApiError(500, "SERVER_MISCONFIGURED", "Server configuration is incomplete");
  const got = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw unauthenticated("Invalid cron credentials");
}

export async function runDeadlineJobs(client = null) {
  const db = client || (await import("@/lib/supabase/admin")).createAdminClient();
  const overdue = assertDb(await db.rpc("mark_overdue_milestones"), "Marking overdue milestones").data;
  const reminders = assertDb(await db.rpc("notify_upcoming_milestone_deadlines", { p_days_ahead: 3 }), "Sending deadline reminders").data;
  return { overdueMarked: overdue ?? 0, remindersSent: reminders ?? 0 };
}
