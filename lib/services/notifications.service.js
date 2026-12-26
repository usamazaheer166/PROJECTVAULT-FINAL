/**
 * Notifications are CREATED BY DATABASE TRIGGERS (migration 022: proposal decisions, assignments, milestones,
 * feedback, submissions, released evaluations). This layer never inserts them, which also prevents duplicates.
 */
import { one, many } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { assertDb } from "../server/errors.js";

const COLS = "id, title, message, notification_type, related_project_id, related_submission_id, related_milestone_id, is_read, read_at, created_at";

export async function listNotifications(ctx, f, paging) {
  let q = ctx.supabase.from("notifications").select(COLS, { count: "exact" }).eq("recipient_id", ctx.user.id);
  if (f.unread === true) q = q.eq("is_read", false);
  if (f.type) q = q.in("notification_type", f.type);
  return many(applyPaging(q, paging), "Listing notifications");
}

export async function unreadCount(ctx) {
  const res = assertDb(await ctx.supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", ctx.user.id).eq("is_read", false), "Counting notifications");
  return res.count ?? 0;
}

export const markRead = (ctx, id) =>
  one(ctx.supabase.from("notifications").update({ is_read: true, read_at: new Date().toISOString() }).eq("id", id).eq("recipient_id", ctx.user.id).select(COLS), "Notification");

export async function markAllRead(ctx) {
  const res = assertDb(await ctx.supabase.from("notifications").update({ is_read: true, read_at: new Date().toISOString() })
    .eq("recipient_id", ctx.user.id).eq("is_read", false).select("id"), "Marking notifications");
  return { updated: res.data?.length || 0 };
}
