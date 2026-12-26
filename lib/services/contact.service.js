import { assertDb } from "../server/errors.js";

/**
 * Stores a public contact-form message (migration 038). `anon` has no table privileges by design, so the insert runs
 * server-side with the service-role client and only the fixed, validated columns below (never client-chosen columns).
 * `db` is injectable for tests.
 */
export async function createContactMessage(b, db) {
  const client = db || (await import("@/lib/supabase/admin")).createAdminClient();
  assertDb(await client.from("contact_messages").insert({
    full_name: b.name, email: b.email.toLowerCase(), institution: b.institution || null, subject: b.subject, message: b.message,
  }), "Saving message");
  return { received: true };
}

export async function listContactMessages(ctx, { status } = {}) {
  let q = ctx.supabase.from("contact_messages").select("id, full_name, email, institution, subject, message, status, created_at")
    .order("created_at", { ascending: false }).limit(200);
  if (status) q = q.eq("status", status);
  return assertDb(await q, "Listing messages").data || [];
}

export async function setContactStatus(ctx, id, status) {
  const res = assertDb(await ctx.supabase.from("contact_messages").update({ status }).eq("id", id).select("id"), "Updating message");
  return { updated: (res.data || []).length === 1 };
}
