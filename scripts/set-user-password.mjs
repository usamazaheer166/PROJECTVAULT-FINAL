#!/usr/bin/env node
/**
 * Owner-controlled local CLI utility to set or reset a user's password
 * (useful on Supabase free tier when the 2-emails/hour rate limit blocks reset emails).
 *
 *   node --env-file=.env.local scripts/set-user-password.mjs user@university.edu "NewPassword123"
 *
 * - Runs locally from a trusted machine using SUPABASE_SERVICE_ROLE_KEY in .env.local.
 * - Looks up the existing user by email via Supabase Admin API, confirms email if needed,
 *   and sets the new password without triggering an outbound email.
 */
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

async function setUserPassword({ admin, email, password }) {
  const normalized = (email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
    throw new Error("A valid email address is required.");
  }
  if (!password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error("Password must be at least 8 characters and include at least one letter and one number.");
  }

  // Locate the user in auth.users via paginated admin list
  let target = null;
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Could not list users: ${error.message}`);
    const users = data?.users || [];
    target = users.find((u) => (u.email || "").toLowerCase() === normalized) || null;
    if (target || users.length < 200) break;
  }

  if (!target) {
    throw new Error(`No user found with email "${normalized}". Invite or register the user first.`);
  }

  const { data: updated, error: updateError } = await admin.auth.admin.updateUserById(target.id, {
    password,
    email_confirm: true,
  });
  if (updateError || !updated?.user) {
    throw new Error(`Could not update password: ${updateError?.message || "unknown error"}`);
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("role, full_name, status")
    .eq("id", target.id)
    .maybeSingle();

  return {
    userId: target.id,
    email: normalized,
    role: profile?.role || "unknown",
    fullName: profile?.full_name || "",
    status: profile?.status || "active",
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const [email, password] = process.argv.slice(2);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !email || !password) {
    console.error('Usage: node --env-file=.env.local scripts/set-user-password.mjs <email> "<Password123>"\nRequires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.');
    process.exit(1);
  }
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  setUserPassword({ admin, email, password })
    .then((r) => {
      console.log(`Password updated successfully for ${r.email} (role: ${r.role}, status: ${r.status}). You can now sign in at /login.`);
    })
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
