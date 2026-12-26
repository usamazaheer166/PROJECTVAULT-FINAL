# ProjectVault — Supabase Setup Guide

ProjectVault requires a live **Supabase PostgreSQL + Auth + Private Storage** project. All 17 tables enforce Row Level Security (RLS), and `anon` has zero table or function privileges.

---

## 1. Provision & Collect Keys

In **Supabase Dashboard → Project Settings → API**:
- `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
- `anon` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (**Server-only. Never prefix with `NEXT_PUBLIC_`. Never commit.**)

---

## 2. Apply All 38 Migrations in Exact Order

Files are in `supabase/migrations/` (`20261210000001_create_extensions_and_schemas.sql` → `20261219000038_contact_messages.sql`).

### Option A — Supabase CLI
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

### Option B — Supabase SQL Editor
Run each file in `supabase/migrations/` sequentially from `001` to `038`. Never edit historical migrations.

---

## 3. Verify Storage Buckets

Confirm in **Storage → Buckets** that both buckets exist and have **Public bucket = OFF**:
- `project-documents` (private, max 25 MB, proposals capped at 10 MB, blocks `.zip` and `.mp4`)
- `project-submissions` (private, max 50 MB, allows `.pdf`, `.doc`, `.docx`, `.ppt`, `.pptx`, `.xls`, `.xlsx`, `.txt`, `.png`, `.jpg`, `.jpeg`, `.zip`, `.mp4`)

---

## 4. Configure Auth Settings

- **Authentication → URL Configuration**:
  - Site URL: `http://localhost:3000` (local) or `https://your-domain.vercel.app` (prod)
  - Redirect URLs: `http://localhost:3000/auth/confirm` and `https://your-domain.vercel.app/auth/confirm`
- **Authentication → Providers → Email**:
  - Enable email confirmation (`ON`)
  - Minimum password length: `8`
  - Keep Supabase Auth rate limits enabled

---

## 5. Reference Data & First Administrator

1. Insert active departments and one `current` academic session (or run `supabase/seed/01_dev_reference_data.sql` for development).
2. Bootstrap the first admin:
   ```bash
   node --env-file=.env.local scripts/bootstrap-admin.mjs admin@university.edu "FYP Coordinator"
   ```
3. Add supervisors later via **Admin → Users → Add supervisor**.

---

## 6. Live Post-Setup Verification Sequence

1. Register a student → verify email via `/auth/confirm` → sign in → `/student/dashboard` loads `GET /api/workspace` (`200`).
2. Student creates a team, adds a teammate by email, drafts + uploads proposal PDF, submits proposal.
3. Admin reviews proposal (`Approve` / `Request changes` / `Reject`), assigns supervisor, adjusts supervisor capacity, manages departments & academic sessions.
4. Supervisor creates/edits/deletes milestones (weight ≤ 100%), reviews student milestone submissions (including >4 MB signed upload and `.mp4`), posts/edits feedback, records and releases rubric evaluation.
5. Verify cross-team RLS isolation with two students in different teams (`403` / empty data).
6. Suspend a test user and confirm active session immediately receives `403`.
7. Submit `/contact` form and verify it appears in **Admin → Contact inbox**.
8. Test cron endpoint: `curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/deadlines`.
