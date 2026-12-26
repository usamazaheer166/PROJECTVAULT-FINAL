# ProjectVault — Authentication Integration Contract (for Cloud 2)

Everything here is read from the actual SQL (`supabase/migrations/004`, `018`, `019`, `023`–`025`, `029`, `030`) and the actual frontend (`components/auth/AuthForms.jsx`, `DashboardLayout`, `DashboardSidebar`, `DashboardNavbar`). The database does **no** authentication itself: credentials, sessions and e-mail flows live in **Supabase Auth**; the database only provisions and authorises profiles.

Canonical roles (never rename): `admin`, `worker` (UI label *Supervisor*), `user` (UI label *Student*).

## 1. `auth.users` ↔ `public.profiles`

* `profiles.id` is a primary key **and** a foreign key to `auth.users(id)` (`ON DELETE CASCADE`). One profile per auth user.
* **Profile provisioning is automatic.** Trigger `private.handle_new_user()` (AFTER INSERT on `auth.users`, SECURITY DEFINER) inserts `profiles(id, email, full_name, department_id)` with **`role = 'user'`** and **`account_status = 'active'`** (column defaults).
  * `full_name` ← `raw_user_meta_data->>'full_name'` (trimmed, max 200 chars).
  * `department_id` ← `raw_user_meta_data->>'department_id'` **only if** it is the UUID of an *active* department; otherwise left NULL (migration 029; before 029 it was always NULL, which blocked team creation). It is applied **only at sign-up**.
  * **Everything else in metadata is ignored — in particular `role`, `registration_number`, `account_status`.** The test suite signs users up with hostile metadata `{"role":"admin"}` and asserts the profile is `user`.
  * A user without an e-mail (phone / anonymous sign-in) gets **no profile** → `app_role()` is NULL → no access.
* E-mail changes in Auth sync to `profiles.email` (`sync_profile_email`).
* Cloud 2 must **not** create profiles itself and must not add a second profile-creation path.

## 2. Registration (frontend: `RegisterForm`)

Fields: `fullName`, `email`, `department`, `password`, `confirmPassword`. **No role field — students only.**

1. Browser posts to a Route Handler/Server Action (never call `signUp` with a role). Validate: name ≥ 3, e-mail, department chosen, password ≥ 8 with a letter and a number, passwords match.
2. Departments for the dropdown: `anon` has **no** table access and the `departments` RLS policy is `TO authenticated`, so the register page must obtain the list **server-side with the service-role client** (e.g. `GET /api/public/departments` returning only `id, department_name, department_code` of `status='active'`). Never ship the service-role key to the browser. (The frontend currently hard-codes names; map the selected name/code to the `id`.)
3. `supabase.auth.signUp({ email, password, options: { data: { full_name, department_id }, emailRedirectTo } })`.
4. `supabase/config.toml` has `enable_confirmations = true`: no session is returned until the e-mail link is clicked. Show "check your e-mail". Set the equivalent in the hosted dashboard. `minimum_password_length = 8`, `password_requirements = letters_digits` were added to `config.toml` to match the form; **hosted projects must be set manually**.
5. `registration_number` is **not collected** by the form and students cannot write it (column guard). An admin sets it with `admin_update_profile_details`. It is optional for everything except `find_student_by_registration`.
6. Duplicate e-mail: Auth returns its own error; profile `lower(email)` is unique as a second line of defence.

## 3. Login (frontend: `LoginForm`: `email`, `password`, `remember`)

1. `signInWithPassword({ email, password })`. "Remember me" is a session-persistence choice in Cloud 2's cookie handling.
2. **Immediately read the caller's own profile** with the user's client: `from('profiles').select('id, role, account_status, full_name, department_id').eq('id', user.id).single()`. A user can always read their own profile row (`can_view_profile`: `p_profile_id = auth.uid()`), **even when suspended** — so this is the reliable place to detect it.
3. Allow the dashboard only if `account_status = 'active'`. For `suspended` / `deactivated` / `pending`: sign out and show a neutral message. (All data RLS already returns nothing for them, because `private.app_role()` is NULL unless `account_status = 'active'`; the check is for UX.)
4. Redirect by role: `user → /student/dashboard`, `worker → /supervisor/dashboard`, `admin → /admin/dashboard`.

## 4. Sessions and server-side checks

* Use `@supabase/ssr` (`createServerClient` / `createBrowserClient`) as `GEMINI.md` requires; refresh tokens in middleware.
* **Authenticate with `supabase.auth.getUser()` (validates the JWT with Auth), not `getSession()`**, in middleware, Server Components and Route Handlers.
* **Role must come from `profiles.role` in the database, never from JWT claims or metadata** (`user_metadata` is user-editable). Do not copy role into the JWT/cookie as the source of truth. The database re-checks everything on every query anyway.
* Middleware (`middleware.js` / Next 16 `proxy`): unauthenticated requests to `/student/*`, `/supervisor/*`, `/admin/*` → redirect to `/login`; a signed-in user whose profile role does not match the route segment → redirect to their own dashboard (UI convenience only; **RLS is the security boundary**).
* Wrap `DashboardLayout` in the session/role guard (frontend handoff §7). Sign-out must call `supabase.auth.signOut()` before navigating to `/login` (the current "Sign out" link only navigates).
* The service-role client (`SUPABASE_SERVICE_ROLE_KEY`, server-only env var, never `NEXT_PUBLIC_`) is used only for: reading the public department list, inviting/creating users, cron RPCs, custom notifications. When a *service-role* connection calls an `admin_*` RPC, `auth.uid()` is NULL → `is_admin()` is false → **denied**. Those RPCs must be called with the **admin's own session client**.

## 5. Password reset (frontend: `ForgotPasswordForm`: `email`)

* `resetPasswordForEmail(email, { redirectTo })` → Auth e-mail → a `/reset-password` page calls `updateUser({ password })`. (The frontend has no reset-password page yet; Cloud 2 must add one.) Respond with the same message whether or not the e-mail exists.
* Nothing in `public` is involved; no database change needed.

## 6. Role assignment

| Action | How | Who |
|---|---|---|
| New student | Sign-up (automatic `user`) | anyone |
| **First admin** | Trusted, owner-controlled SQL on the hosted DB (SQL editor / `psql` as `postgres`): `update public.profiles set role = 'admin' where email = 'owner@example.edu';` — `postgres`/`service_role` are *trusted callers*, so the guard trigger permits it. There is deliberately no API for this. | project owner |
| Promote user → supervisor | **Admin session** → `rpc('admin_set_user_role', { p_user_id, p_role: 'worker' })` | admin |
| Add supervisor (frontend "Add supervisor": `fullName,email,department,designation,expertise`) | 1) service role: `auth.admin.inviteUserByEmail(email, { data: { full_name, department_id } })` (profile appears via trigger as `user`); 2) admin session: `admin_set_user_role(id,'worker')`; 3) admin session: `admin_update_supervisor_details(id, designation, expertise[], capacity)` (department already set from metadata, or `admin_update_profile_details`) | admin via Route Handler that first verifies the caller is admin |
| Suspend / reactivate | admin: `rpc('admin_set_account_status', { p_user_id, p_status })` | admin |

Rules enforced by the database: admins cannot change their **own** role or status; a student who has team history cannot be re-roled; a supervisor with active assignments cannot be demoted; clients cannot write `role`, `account_status`, `email`, `department_id`, `registration_number`, `designation`, `expertise`, `supervision_capacity` directly (column grants **and** guard trigger).

## 7. Profile updates

Self-service (profile/settings page): `update profiles set full_name, phone, avatar_url where id = auth.uid()` — **only those three columns** are granted. Avatars: Storage bucket `avatars`, path `<user_id>/<file>`, png/jpeg/webp ≤ 2 MB. Everything else is admin-only via the RPCs in §6.

## 8. Account-status behaviour

| `account_status` | Can sign in (Auth) | Data access (RLS) |
|---|---|---|
| `active` | yes | per role |
| `pending` / `suspended` / `deactivated` | Auth still issues a session unless you also ban the Auth user | **none** (every policy fails closed); can still read own profile row |

For immediate lock-out also call `auth.admin.updateUserById(id, { ban_duration: '876000h' })` (service role) when suspending; the database alone already denies all data.

## 9. What the database does NOT do (Cloud 2 / hosting must)

E-mail templates and SMTP; rate limiting and CAPTCHA on sign-up/login; MFA; OAuth providers; session cookie handling; the middleware itself; unbanning Auth users; setting the hosted password policy and redirect URLs (`site_url`, `additional_redirect_urls` in `config.toml` are for local dev only).

## 10. Exact objects Cloud 2 may rely on

`auth.users` (Supabase) · `public.profiles(id, email, full_name, role, account_status, department_id, registration_number, phone, avatar_url, designation, expertise, supervision_capacity, created_at, updated_at)` · trigger `on_auth_user_created` → `private.handle_new_user()` · RPCs `admin_set_user_role`, `admin_set_account_status`, `admin_update_profile_details`, `admin_update_supervisor_details` (see DATABASE_FUNCTION_CONTRACT.md).
