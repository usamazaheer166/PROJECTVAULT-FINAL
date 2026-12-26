#!/usr/bin/env node
/**
 * Owner-controlled bootstrap of the FIRST administrator.
 *
 *   node --env-file=.env.local scripts/bootstrap-admin.mjs admin@university.edu "Full Name"
 *
 * - Run by the project owner from a trusted machine; reads SUPABASE_SERVICE_ROLE_KEY from the local env file.
 * - Refuses to run if an admin already exists (use the in-app admin provisioning afterwards).
 * - Invites the e-mail through Supabase Auth (the person sets their own password from the invite link),
 *   then promotes the auto-created profile to role "admin" with the service role (a trusted caller).
 * - Nothing here is reachable from the browser.
 */
import { createClient } from "@supabase/supabase-js";

export async function bootstrapAdmin({ admin, email, fullName, redirectTo }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email || "")) throw new Error("A valid e-mail address is required.");
  if (!fullName || fullName.trim().length < 3) throw new Error("A full name (3+ characters) is required.");

  const { data: existing, error: existingError } = await admin.from("profiles").select("id").eq("role", "admin").limit(1);
  if (existingError) throw new Error(`Could not check existing admins: ${existingError.message}`);
  if (existing?.length) throw new Error("An administrator already exists. Use the in-app provisioning flow instead.");

  const { data, error } = await admin.auth.admin.inviteUserByEmail(email.toLowerCase(), { data: { full_name: fullName.trim() }, redirectTo });
  if (error || !data?.user) throw new Error(`Invite failed: ${error?.message || "unknown error"}`);

  const { data: promoted, error: promoteError } = await admin.from("profiles").update({ role: "admin" }).eq("id", data.user.id).select("id, role").maybeSingle();
  if (promoteError || !promoted) {
    await admin.auth.admin.deleteUser(data.user.id).catch(() => {});
    throw new Error(`Could not promote profile: ${promoteError?.message || "profile row missing"}`);
  }
  return { userId: promoted.id, role: promoted.role };
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const [email, fullName] = process.argv.slice(2);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  if (!url || !key || !email || !fullName) {
    console.error('Usage: node --env-file=.env.local scripts/bootstrap-admin.mjs <email> "<Full Name>"\nRequires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  bootstrapAdmin({ admin, email, fullName, redirectTo: `${site}/auth/confirm?next=/reset-password` })
    .then((r) => console.log(`Invitation sent. Admin profile ${r.userId} has role "${r.role}". The invitee must open the e-mail link to set a password.`))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
