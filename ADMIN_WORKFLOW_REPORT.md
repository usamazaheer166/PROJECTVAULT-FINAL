# Admin Workflow Report (Phase 3F)

Same legend. Mock-API tested only; nothing run against real Supabase.

| Workflow | Status | Evidence |
|---|---|---|
| Dashboard statistics | ✅ | Computed from the RLS-scoped snapshot (counts by role/status), views for progress/delay, derived activity series. Not a server-side aggregate: with >1,000 rows in a collection a notice appears and counts cover the loaded rows only. |
| User list, search, filters | ✅ (client-side over ≤1,000 rows) | Role/status filter, search by name/e-mail/reg no./department. No server pagination in the UI. |
| User detail | ⚠ | List shows role, department, reg no./designation, status, joined date; no separate detail page. |
| Account status management | ✅ | `PATCH /users/:id {accountStatus}` → RPC `admin_set_account_status`. Active → **Suspend**; pending/suspended/deactivated → **Activate/Reactivate**. Confirmation dialog; an admin cannot act on their own row. Non-active accounts are rejected server-side by `buildContext` (only `account_status = active` is admitted); migrations 036/037 additionally cover suspended-user profile visibility and notifications. |
| Add supervisor | ✅ | Server Action `provisionAccountAction`: re-verifies an **active admin**, invites with the Supabase **Admin API** (service role stays server-side), then role=`worker` via audited RPC; invitee gets an e-mail to set a password. Then `PATCH /users/:id {designation, expertise}` → RPC `admin_update_supervisor_details`. If only the second step fails the admin is told the account exists. |
| Edit supervisor capacity/designation/expertise | ⚠ | API + RPC support it (`supervisionCapacity`); the UI only sets designation/expertise when creating. Capacity can be set through the API; UI field is Phase 4. |
| Teams | ✅ (read) | All teams, members, project link. No admin edit UI. |
| Projects | ✅ | All projects, filters, proposal **Approve / Reject** (`review_proposal`; reject needs a ≥10-char reason). |
| Supervisor assignment | ✅ | `POST /supervisor-assignments` → **RPC `assign_supervisor`** (assign/reassign, keeps history); *Unassigned* → `PATCH …/:id {status:"revoked"}`. Load bars from `v_supervisor_load`; inactive supervisors disabled. Saves one request per changed project and reports partial failures. |
| Evaluation monitoring | ✅ | Released vs recorded counts; average of **released final** evaluations. |
| Monitoring | ✅ | Delayed projects, overdue milestones, submissions, derived activity. |
| Departments / academic sessions | ❌ UI | API exists (`/api/departments`, `/api/academic-sessions`); no UI page. |
| Contact messages | ❌ UI | `GET /api/contact`, `PATCH /api/contact/:id` exist and are admin-only; no inbox UI yet. |
| Notifications | ✅ | Same menu as other roles. |

## Authorization
Every privileged API route declares its roles in `route({ roles: [...] })`, the role comes only from `profiles.role` through the cookie session, RLS applies to the caller's client, and the service role is used only in `provisionAccountAction`, the register Server Component (department list) and the contact/cron services.

## Not verified
Real Auth-Admin invite e-mail flow, real RLS for admin queries over large data, suspension end-to-end with a live session.
