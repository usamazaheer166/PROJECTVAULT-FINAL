# ProjectVault - Authentication API Contract

Scope: **authentication operations only**. Project, team, milestone, submission, feedback, evaluation and notification APIs belong to Cloud 3 and are not defined here. Operations are Next.js Server Actions in `app/actions/auth.js` (import and call from client components) plus one route handler. All return `{ ok: boolean, code?, message?, fieldErrors?, ... }`; they never throw for expected failures. Messages are safe to display.

| Operation | Caller | Input | Success | Failure codes |
|---|---|---|---|---|
| `loginAction` | anyone | `{email, password, remember?, next?}` | `{ok, role, redirectTo}` | `invalid_credentials`, `email_not_confirmed`, `suspended`, `deactivated`, `pending`, `missing_profile`, `rate_limited`, `network`, `not_configured` |
| `registerAction` | anyone | `{fullName, email, department (uuid), registrationNumber?, password, confirmPassword}` - **no role accepted** | `{ok, status: "confirmation_sent"}` (also for already-registered e-mail) or `{ok, status:"signed_in", redirectTo}` when confirmations are off | `department_invalid`, `registration_taken`, `weak_password`, field errors |
| `forgotPasswordAction` | anyone | `{email}` | `{ok:true}` (identical for unknown e-mail) | field error, `rate_limited`, `network` |
| `resetPasswordAction` | recovery/invite session | `{password, confirmPassword}` | `{ok:true}` (all sessions revoked) | `link_expired`, `weak_password`, `same_password` |
| `logoutAction` | signed in | - | `{ok:true}` | - |
| `updateProfileAction` | signed in | `{fullName, phone?}` | `{ok:true}` | `forbidden`, `session_expired`, field errors |
| `provisionAccountAction` | **active admin only** | `{email, fullName, role: "worker"\|"admin", departmentId?}` | `{ok, userId, role}` | `forbidden`, `department_invalid`, `generic` ("account already exists") |
| `GET /auth/confirm` | e-mail link | `?token_hash=&type=` or `?code=`, optional `&next=` (same-origin, sanitized) | 307 to `/reset-password` (recovery/invite) or `next`/`/login` | 307 to `/login?error=link_expired` (recovery: `/forgot-password?error=link_expired`) |

## Rules for Cloud 3 (API/server code)
1. Authenticate with `getCurrentUser()` / `requireAuth()`; authorize with `requireRole()` / `requirePermission()` / `hasPermission()`. Never trust role, user id, department or status sent by the client.
2. Use the cookie-bound client `createClient()` from `lib/supabase/server.js` so RLS applies; `lib/supabase/admin.js` only for operations that genuinely need to bypass RLS, after an explicit authorization check.
3. For Route Handlers return `401` when `getCurrentUser()` is null, `403` for wrong role / non-`active` profile.
4. Role/status/department changes must go through the existing admin RPCs (`admin_set_user_role`, `admin_set_account_status`-style RPCs from `DATABASE_HANDOFF.md`) under the admin's own session so `audit_logs` records the actor.
5. `getCurrentProfile()` returns `{id, fullName, email, role, roleLabel, accountStatus, registrationNumber, phone, avatarUrl, department:{id,name,code}|null}`.
6. Replace sample data page-by-page; client pages can read the viewer with `useViewer()` (`components/auth/ViewerContext.jsx`). Dashboard pages that are Client Components cannot call server helpers: fetch through your API/Server Actions, which must authorize themselves.
7. Do not add roles other than `admin`, `worker`, `user`.
