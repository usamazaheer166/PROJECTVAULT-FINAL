# ProjectVault — University Final Year Project Management Platform

**ProjectVault** is a complete, full-stack SaaS platform built for university students, faculty supervisors, and FYP administrators to manage the entire Final Year Project lifecycle — from team formation and proposal submission to milestone tracking, multi-file & image uploads, structured feedback, rubric evaluations, and administrative oversight.

- **Live Vercel Link:** *(Deploy to Vercel from your GitHub repo and paste your public `https://<your-project>.vercel.app` URL here)*

---

## Screenshots

### Landing Page — Midnight Indigo Dark Mode
![ProjectVault Landing Page Dark Mode](public/screenshots/landing-dark.png)

### Landing Page — Ice White Light Mode
![ProjectVault Landing Page Light Mode](public/screenshots/landing-light.png)

### Core Modules & Authentication
| Platform Features | Secure Sign-In |
|---|---|
| ![ProjectVault Features](public/screenshots/features-dark.png) | ![ProjectVault Login](public/screenshots/login-dark.png) |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | HTML5, CSS3, Tailwind CSS v4, Pure JavaScript (`.js`/`.jsx`), React 19, Framer Motion, Lucide React, Sonner |
| **Framework** | Next.js 16 (App Router, `proxy.js`, Route Handlers, Server Actions, `next/link`, `next/image`) |
| **Database & Auth** | Supabase PostgreSQL (17 tables, 39 migrations, Row Level Security, Atomic RPCs), Supabase Auth (`@supabase/ssr`), Private Supabase Storage |
| **Roles** | 3 canonical database roles: `admin` (Administrator), `worker` (Supervisor), `user` (Student) |
| **Hosting & VCS** | Git / GitHub & Vercel |

---

## Core Features

- **3 Role-Based Workspaces:** Dedicated dashboards, sidebars, and server-enforced permissions for **Students (`user`)**, **Supervisors (`worker`)**, and **Administrators (`admin`)**.
- **Full CRUD & Real Database Persistence:** Proposals, teams, milestones, submissions, documents/images, feedback, evaluations, departments, academic sessions, user statuses, and public contact messages.
- **Private File & Image Uploads:** Supports PDFs, Word docs, PPTX, ZIP, MP4, and PNG/JPG images with magic-byte validation and 60-second signed download URLs.
- **Midnight Indigo Dark Mode + Ice White Light Mode:** Instant theme switcher with persistent dark slate sidebar and full responsive support (`360px` mobile, `768px` tablet, `1440px` desktop).

---

## Environment Variables Required

Create `.env.local` locally (copied from `.env.example`) and add the exact same variables in **Vercel → Project Settings → Environment Variables**. **Never commit real values.**

| Variable Name | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase API project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase publishable/anon key (protected by RLS) |
| `NEXT_PUBLIC_SITE_URL` | Public | App base URL (`http://localhost:3000` locally, your Vercel URL in prod) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server Only | Supabase secret/service-role key (never exposed to browser) |
| `CRON_SECRET` | Server Only | Bearer secret for `/api/cron/deadlines` |
| `DIRECT_UPLOAD_MAX_BYTES` | Optional | Direct multipart upload cap (`4194304` = 4 MB; larger files use signed URLs) |
| `TEAM_MAX_MEMBERS` | Optional | Leave empty (enforced by database trigger at max 4 active members) |

---

## How to Run Locally (Windows / VS Code)

1. **Install dependencies:**
   ```cmd
   npm.cmd ci
   ```
   *(Or run `setup.bat` on Windows 10/11.)*
2. **Configure `.env.local`:** Copy `.env.example` to `.env.local` and paste your Supabase URL and keys.
3. **Apply Database Migrations & Starter Seed:**
   - Open **Supabase Dashboard → SQL Editor → New query**
   - Paste [supabase/RUN_ONCE_ALL_MIGRATIONS_AND_SEED.sql](./supabase/RUN_ONCE_ALL_MIGRATIONS_AND_SEED.sql) and click **Run** once.
   - In **Supabase → Authentication → URL Configuration**, add `http://localhost:3000/auth/confirm` (and your Vercel `/auth/confirm` URL) to Redirect URLs.
4. **Create the first Administrator:**
   ```cmd
   node --env-file=.env.local scripts\bootstrap-admin.mjs admin@university.edu "Admin Name"
   ```
5. **Start the development server:**
   ```cmd
   npm.cmd run dev
   ```
   Open **http://localhost:3000**.

---

## Documentation

- [WINDOWS_SETUP.md](./WINDOWS_SETUP.md) — Windows 10/11 setup & troubleshooting
- [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) — Database migrations, Auth URLs & Storage buckets
- [VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md) — Vercel deployment & rollback steps
- [TESTING_GUIDE.md](./TESTING_GUIDE.md) — Running all automated test suites
- [SECURITY_AUDIT_REPORT.md](./SECURITY_AUDIT_REPORT.md) — Security audit & RLS verification
- [FINAL_COMPLETION_REPORT.md](./FINAL_COMPLETION_REPORT.md) — Feature matrix & release report
