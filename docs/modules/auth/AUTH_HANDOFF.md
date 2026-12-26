# ProjectVault - Authentication Handoff (Cloud 2)

Real Supabase Auth + role-based authorization on top of the Cloud 1 frontend and the Cloud 1 (database) module. JavaScript only, Next.js 16.5 App Router, `@supabase/ssr` cookie sessions. Nothing here talks to a real Supabase project until you supply credentials (see "Known limitations").

## 1. Architecture
```
Browser form -> Server Action (app/actions/auth.js) -> lib/auth/services.js (injected clients) -> Supabase Auth / PostgREST
Every request to /student|/supervisor|/admin|/login|/register|/forgot-password|/reset-password
  -> proxy.js (Next 16 "proxy", ex-middleware) -> lib/supabase/proxy-session.js
       refresh session cookies, require session, load profile {role, account_status}, enforce role, no-store
  -> segment layout.js (server) -> requireRole() re-checks with getUser() + profile (authoritative)
  -> Postgres RLS (Cloud 1) is the final gate for data
```
Three independent layers: proxy (fast first gate), server components/actions (authoritative), RLS (data). Client conditional rendering is never relied on.

## 2. Dependencies
`@supabase/supabase-js ^2.120`, `@supabase/ssr ^0.10` (added). No other new dependencies.

## 3. Environment variables (`.env.example`)
| Name | Exposure | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | anon key (RLS protects data) |
| `NEXT_PUBLIC_SITE_URL` | public | base URL for e-mail links (falls back to request host) |
| `SUPABASE_SERVICE_ROLE_KEY` | **secret, server only** | see section 12 |

`NEXT_PUBLIC_*` values are inlined at build time: set them before `next build`.

## 4. File map
| Path | Role |
|---|---|
| `lib/supabase/client.js` | browser client (anon) |
| `lib/supabase/server.js` | server client bound to request cookies (`createClient()`) |
| `lib/supabase/admin.js` | service-role client, `server-only`, never imported by client code |
| `lib/supabase/proxy-session.js`, `proxy.js` | session refresh + route gate |
| `lib/supabase/env.js` | env access, `isSupabaseConfigured()`, session-only cookie helpers |
| `lib/auth/roles.js` | canonical roles, dashboard paths, display labels |
| `lib/auth/permissions.js` | `hasPermission`, `canAccessPath`, protected prefixes |
| `lib/auth/session.js` | `getCurrentUser`, `getCurrentProfile`, `getCurrentRole`, `requireAuth`, `requireRole`, `requirePermission`, `redirectIfAuthenticated` |
| `lib/auth/services.js` | login/register/reset/profile/provisioning logic (unit-testable) |
| `lib/auth/validation.js`, `errors.js`, `redirects.js`, `profile.js` | shared validators, safe messages, open-redirect guard, profile mapping |
| `app/actions/auth.js` | Server Actions |
| `app/auth/confirm/route.js` | e-mail link landing route |
| `app/(auth)/reset-password/page.js` | new route |
| `components/auth/*` | forms, SignOutButton, ProfileDialog, ViewerContext |
| `scripts/bootstrap-admin.mjs` | first-admin bootstrap |

## 5. Authentication functions (server)
`getCurrentUser()` (validates JWT with Supabase), `getCurrentProfile()` (RLS-scoped, normalized), `getCurrentRole()` (null unless active), `requireAuth()`, `requireRole(role|roles)` (wrong role -> own dashboard), `requirePermission(name)` (for Server Actions; returns profile or null), `hasPermission(role, name)`. All use canonical DB roles `admin | worker | user`.

## 6. Flows
**Login**: `loginAction` -> validate -> `signInWithPassword` -> read profile (RLS) -> reject missing profile / suspended / deactivated / pending (and sign out) -> redirect by DB role; `?next=` honoured only if same-origin and the role may open it. "Remember me" off => session cookies (marker cookie `pv-session-only`).
**Registration**: client + server validation -> department checked server-side (service role, active only) -> registration number uniqueness check -> `signUp` with metadata `{full_name}` only -> DB trigger creates profile with role `user` -> service role writes `department_id`/`registration_number` (students cannot) -> verification e-mail. Existing e-mail returns the same neutral success (no enumeration). If the profile write fails the Auth user is deleted (rollback).
**Forgot password**: always the same neutral success for valid e-mail syntax (rate-limit/network errors are shown).
**Reset password**: `/auth/confirm` verifies the token and opens a recovery session -> `/reset-password` (expired-link state if no session) -> `updateUser({password})` -> `signOut({scope:"global"})` -> "Go to sign in".
**Session refresh**: proxy calls `getClaims()` (refreshes tokens, rotates cookies) on protected/auth routes only; public marketing pages never touch Supabase. Server components call `getUser()` (authoritative).
**Logout**: `logoutAction` -> `signOut()` (revokes refresh token, clears cookies) -> full page reload to `/login`; protected responses are `Cache-Control: no-store` so back-navigation cannot restore data.
**Profile provisioning**: DB trigger on `auth.users` (Cloud 1) -> role `user`. See `AUTH_API_CONTRACT.md` for supervisors/admins.

## 7. Protected routes
| Class | Routes | Rule |
|---|---|---|
| Public | `/`, `/about`, `/features`, `/how-it-works`, `/contact` | none |
| Auth pages | `/login`, `/register`, `/forgot-password` | signed-in active users are redirected to their dashboard |
| Recovery | `/reset-password`, `/auth/confirm` | needs recovery/invite session (expired state otherwise) |
| Student (`user`) | `/student/**` | role `user`, active |
| Supervisor (`worker`) | `/supervisor/**` | role `worker`, active |
| Admin (`admin`) | `/admin/**` | role `admin`, active |

Wrong role is redirected to its own dashboard (no redirect loops: the dashboard is always allowed for its role).

## 8. Error handling
Safe messages in `lib/auth/errors.js` (invalid credentials, unverified e-mail, suspended/deactivated/pending, missing profile, weak/same password, expired link/session, rate limit, network, not configured). Technical errors are logged server-side as `[auth:<scope>] <code>` only. Forms disable submit while pending and ignore double submits.

## 9. Database dependencies (Cloud 1, unchanged)
Tables `profiles`, `departments`; trigger `handle_new_user` (role forced to `user`); `guard_profile_update` (blocks role/status/department/e-mail edits except trusted callers); column GRANTs (users update only `full_name`, `phone`, `avatar_url`); RLS own-row select on `profiles`; `departments` readable by authenticated only (hence the service-role department list on `/register`).
**RPCs used**: `admin_set_user_role(p_user_id, p_role)` (audited; actor = calling admin), `admin_update_profile_details(p_user_id, p_department_id, p_registration_number)`.

## 10. Supabase dashboard configuration
- **Auth -> URL Configuration**: Site URL `https://<prod-domain>`; Redirect URLs: `http://localhost:3000/auth/confirm`, `https://<prod-domain>/auth/confirm`, and for Vercel previews `https://*-<team>.vercel.app/auth/confirm`.
- **Auth -> Providers -> Email**: enable "Confirm email"; minimum password length 8; enable "Secure password change" if you want re-authentication prompts.
- **Email templates** (token-hash format, works across browsers/devices):
  - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup`
  - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`
  - Invite user: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/reset-password`
  The default `{{ .ConfirmationURL }}` templates also work (PKCE `?code=` is handled by the same route) but only in the browser that requested the e-mail.
- **SMTP**: the built-in Supabase mailer is heavily rate-limited and for testing only; configure custom SMTP before real use. E-mail delivery has NOT been tested here.

## 11. Admin / supervisor provisioning
Public sign-up can only create `user`. Privileged accounts: (a) **first admin**: owner runs `node --env-file=.env.local scripts/bootstrap-admin.mjs admin@uni.edu "Full Name"` (refuses if an admin exists); alternative is the SQL in `DATABASE_HANDOFF.md`. (b) **supervisors/admins afterwards**: an active admin calls `provisionAccountAction` (Server Action) which re-verifies the caller from the DB, invites the e-mail, then sets the role through the audited RPC under the admin's own session; the invitee sets a password via the invite link. Role changes are therefore audited with the admin as actor. No admin UI was added (the dashboards were not redesigned); Cloud 3 can wire the existing "Add supervisor" form to this action.

## 12. Service-role key usage (complete list)
1. `app/(auth)/register/page.js` - list active departments. 2. `registerStudent` - validate department, check registration number, write department/registration to the new profile, rollback. 3. `provisionPrivilegedAccount` - invite + rollback after caller verified as admin. 4. `scripts/bootstrap-admin.mjs`. Never in client bundles (checked by a test that scans the shipped JS).

## 13. What changed in shared Cloud 1 files
`AuthForms.jsx`, `AuthShell.jsx` (footer text), `(auth)/*/page.js`, `app/{admin,student,supervisor}/layout.js`, `DashboardLayout.jsx` (`user` prop + provider), `DashboardSidebar.jsx` / `DashboardNavbar.jsx` (real user, real sign-out, profile dialog), `WelcomeBanner.jsx` (shows the real user's name), `package.json`, `.gitignore` (`.env.example` is committed). Styling classes are unchanged. Added one optional "Registration number" field to the register form (the schema has the column; the mock form lacked it).

## 14. Known limitations
- Verified against an in-memory **mock** of Supabase, not a real project (see `AUTH_TEST_REPORT.md`). Run the real-project checklist there before release.
- Dashboard **content** (projects, teams, milestones...) is still the sample data in `lib/mock-data.js` - Cloud 3's scope. Only identity (name, role, sign-out, profile) is real.
- Avatar upload not implemented (needs the Storage contract). Profile edit covers name and phone.
- The proxy does one small `profiles` lookup per protected request (needed for role/status gating).
- Account suspension takes effect on the next request (proxy checks status each time); an already-issued access token remains valid for Supabase APIs until it expires (default 1 h) unless RLS also checks `account_status` (Cloud 1 helper functions do).
- No CAPTCHA or app-level rate limiting beyond Supabase's built-in limits.
- A registration-number clash reveals that the number is taken (needed for a useful error).
