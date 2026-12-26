# Phase 3 Handoff

## 1. Where things stand
The merged app now reads all dashboard data through `GET /api/workspace` (RLS-scoped, adapted in `lib/adapters`) and writes through the existing API with atomic RPCs. No authenticated page uses mock data (enforced by a test). **Nothing has been run against a real Supabase project**; every result in this repo comes from unit/component tests with mocked clients, the PGlite database simulation, the static audit, the build and a local server without a database. Do not treat the application as production-ready until §4 is done.

### Connected to real APIs (mock-tested only)
Student: dashboard, projects (list/detail/new proposal draft+upload+submit), team (create/add by e-mail), milestones, submissions (record + upload + retry), feedback, evaluation results, notifications. Supervisor: dashboard, projects, proposal review, **milestone planner (new)**, submission review, feedback, evaluations (record / revise / release). Admin: dashboard, users (status management, add supervisor), projects (approve/reject), assignments (assign/reassign/unassign), teams, evaluations, monitoring. Public: contact form (new). Navbar: notifications, mark-all-read, profile dialog.
### Still mock data
Only the public landing-page "dashboard preview" (`lib/fixtures/*`, fictional, unauthenticated).
### No UI yet (API exists)
Departments/academic sessions admin, contact inbox, milestone edit/delete, team rename/transfer/remove, proposal editing after "changes requested", per-notification read, supervisor capacity field in the admin UI.

## 2. What changed (summary)
- **Database:** migration `20261219000038_contact_messages.sql` (forward-only; rollback = `drop table public.contact_messages;`). No historical migration edited. SQL test `07_contact_messages.sql`; table-count assertion 16→17.
- **API:** new `GET /api/workspace`, `POST/GET /api/contact`, `PATCH /api/contact/:id`; `create_team`, `review_proposal`, `review_submission`, `find_student_by_email`, `criteria_scores`, `weight_percentage`, `admin_update_supervisor_details` now used; CSRF origin check on all non-GET handlers; mp4 magic bytes; read-back verification of signed uploads; `lookup`/`public` rate-limit tiers; `lib/email.js`.
- **UI:** `WorkspaceProvider/Gate/useData`, adapters, `MilestonePlanner`, evaluation card, record/release evaluation model, real contact form, status badges for new vocabulary, Modal focus fix. Design system, layout and navigation unchanged (one dead "Settings" menu item removed).
- **Removed:** `lib/mock-data.js`, `lib/data.js`, `lib/demo.js` (fixtures moved to `lib/fixtures/` for the landing demo only).

## 3. Configure locally (no secrets in git, chat or reports)
1. Create a Supabase project (or run `supabase start` with the CLI).
2. `cp .env.example .env.local` and fill in: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` (`http://localhost:3000`), `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` (any long random string). `.env.local` is git-ignored; never paste these values into chat, source or reports.
3. Apply the **38 migrations in order** (`supabase db push`, or run each file in `supabase/migrations/` in filename order in the SQL editor). Check the two buckets `project-documents`, `project-submissions` exist and are private.
4. Hosted-project settings: password minimum **8**, e-mail confirmation **on**, Site URL + redirect URL `…/auth/confirm` (and your Vercel URL), Auth rate limits at sensible values.
5. Reference data: registration needs at least one active **department** and a **current academic session** (the dev seed `supabase/seed/01_dev_reference_data.sql` creates examples; for production insert your own).
6. First administrator: `node --env-file=.env.local scripts/bootstrap-admin.mjs you@university.edu "Your Name"` (invites by e-mail; refuses if an admin exists). Later supervisors via **Admin → Users → Add supervisor**.
7. `npm ci && npm run dev`.

## 4. First checks with a real project (in this order)
1. Register a student → confirm e-mail → login → session cookie → `/student/dashboard` loads (**`GET /api/workspace` 200**, not an error state).
2. Student creates a team, adds a second student by e-mail, creates a proposal draft with a PDF, submits it.
3. Supervisor account (via admin) sees nothing until admin assigns them; admin approves/assigns; supervisor plans milestones (weights ≤100%); student uploads a submission (small file and a >4 MB file); supervisor reviews; feedback; evaluation record → release; student sees it.
4. RLS probes through the API with two students from different teams and two supervisors: cross-access must return nothing/403 (the PGlite suite covers policies, hosted behaviour is unverified).
5. Suspended account: admin suspends → existing session gets 403 on next API call.
6. Upload edge cases: wrong extension/content (expect 415 and object removed), oversize, mp4.
7. Cron: `curl -H "Authorization: Bearer $CRON_SECRET" /api/cron/deadlines`.
8. Contact form → row in `contact_messages` visible only to admin.
Fix what breaks, then re-run `npm test`, `npm run qa:unit`, `npm run qa:contract`, `npm run test:db`, `npm run build`.

## 5. Phase 4 plan
1. Real-Supabase verification pass (§4) and bug fixing; add integration tests that run against a local `supabase start`.
2. Rewrite `qa:smoke` and `qa:e2e` (Playwright) for the authenticated app; visual/responsive review of changed pages (milestone planner, evaluation form, admin users, assignments, contact form) at 360/768/1440 px.
3. Distributed rate limiting (Upstash/Vercel KV or firewall) and nonce-based CSP.
4. Missing UIs (§1) — prioritise contact inbox, proposal editing/resubmission, milestone edit, department/session admin.
5. Scale: server-side pagination/aggregation for dashboards instead of the 1,000-row snapshot.
6. Decide on a true evaluation draft state (needs a migration) or keep record/release.
7. Final docs, `PROJECTVAULT-FINAL.zip`, Vercel deployment guide (needs your explicit go-ahead to deploy).

## 6. Decisions I need from you
- Evaluation draft: keep *record → release*, or add a draft column?
- Should a supervisor be allowed to edit their own designation/expertise (currently admin-only by the DB RPC)?
- Contact messages: is an admin inbox page wanted in Phase 4, or e-mail forwarding instead?

## 7. Useful commands
`npm run lint` · `npm test` · `npm run test:backend` · `npm run test:auth` · `npm run test:db` (PGlite) · `npm run qa:unit` · `npm run qa:contract` · `npm run qa:audit` · `npm run qa:db` · `npm run build` · `npm run test:all`
Key files: `lib/adapters/*`, `components/workspace/WorkspaceProvider.jsx`, `lib/services/workspace.service.js`, `lib/server/{auth,csrf,route}.js`, `lib/api-client/{client,uploads}.js`, `supabase/migrations/…038…`, docs in `docs/` and the reports at the repo root.
