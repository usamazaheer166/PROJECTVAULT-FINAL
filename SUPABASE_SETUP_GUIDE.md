# ProjectVault — Supabase Setup Guide

ProjectVault requires a real **Supabase PostgreSQL + Auth + Storage** project. All 17 tables enforce Row Level Security (RLS), and both storage buckets are private.

---

## 1. Create a Supabase Project

1. Sign in at [app.supabase.com](https://app.supabase.com) and create a new project.
2. Copy your credentials from **Project Settings → API**:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` / `public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (**server-only — never expose to the browser**)

---

## 2. Apply All 38 Migrations in Order

Migrations live in `supabase/migrations/` (`20261210000001_create_extensions_and_schemas.sql` through `20261219000038_contact_messages.sql`).

### Option A — Supabase CLI (Recommended)

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

### Option B — Supabase SQL Editor

Execute each `.sql` file in `supabase/migrations/` **in exact ascending filename order (`001` → `038`)**. Never modify historical migrations.

---

## 3. Verify Storage Buckets & Policies

Migrations `026`, `027`, and `032` create and secure two **private** buckets:

| Bucket ID | Public? | Max File Size | Allowed File Types |
|---|---|---|---|
| `project-documents` | **No (private)** | 25 MB (proposals capped at 10 MB in API) | PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, PNG, JPG |
| `project-submissions` | **No (private)** | 50 MB | PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, PNG, JPG, ZIP, MP4 (`video/mp4`) |

Verify in **Storage → Buckets** that both buckets exist and have **Public bucket = OFF**.

---

## 4. Configure Supabase Auth Settings

In **Authentication → URL Configuration**:
- **Site URL**: `http://localhost:3000` (local) or `https://your-domain.vercel.app` (production)
- **Additional Redirect URLs**:
  - `http://localhost:3000/auth/confirm`
  - `https://your-domain.vercel.app/auth/confirm`

In **Authentication → Providers → Email**:
- **Confirm email**: **ON**
- **Minimum password length**: **8** (ProjectVault also requires at least 1 letter and 1 digit)
- **Auth Rate Limits**: Keep default or stricter limits enabled for sign-in, sign-up, and password recovery.

---

## 5. Seed Reference Data (Departments & Academic Session)

Student registration requires at least one **active department**, and team creation requires one **current academic session**.

For development/staging, run:
- `supabase/seed/01_dev_reference_data.sql`

For production, insert your university's real departments and academic session (or create them directly inside **Admin → Departments** and **Admin → Sessions** after bootstrapping your first admin).

---

## 6. Bootstrap the First Administrator

```bash
node --env-file=.env.local scripts/bootstrap-admin.mjs admin@university.edu "Your Name"
```

- Sends an email invitation via the Supabase Auth Admin API.
- Promotes the profile to `role = 'admin'` via audited database RPC.
- Refuses to execute if an administrator already exists.
- Add faculty supervisors afterward from **Admin → Users → Add supervisor**.

---

## 7. First Live Verification Checklist

Once connected to a real Supabase project, verify in this order:
1. Register a student → verify email via `/auth/confirm` → sign in → `/student/dashboard` loads (`GET /api/workspace` returns `200`).
2. Student creates a team → invites teammate by email → creates proposal draft + uploads PDF → submits proposal.
3. Admin reviews proposal, assigns a supervisor, and adjusts supervisor capacity.
4. Supervisor plans weighted milestones (≤100%), reviews submissions, leaves feedback, records rubric evaluation, and releases marks.
5. Verify cross-team isolation with two students in different teams (`403` / empty results).
6. Suspend a test account and confirm its active session immediately receives `403` on the next API request.
7. Submit the public `/contact` form and confirm it appears in **Admin → Contact inbox**.
8. Probe cron: `curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/deadlines`.
