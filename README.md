<div align="center">

# ProjectVault
### University Final Year Project (FYP) Management SaaS Platform

**One centralized platform for students, faculty supervisors, and university administrators to manage the entire Final Year Project lifecycle — from team formation and proposal review to weighted milestones, versioned deliverables, structured feedback, rubric grading, and institutional oversight.**

<br />

[![Live Demo](https://img.shields.io/badge/Live_Demo-projectvault--final.vercel.app-0E7490?style=for-the-badge&logo=vercel&logoColor=F0FAFA)](https://projectvault-final.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16_App_Router-082F3A?style=for-the-badge&logo=next.js&logoColor=22D3C5)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-22D3EE?style=for-the-badge&logo=react&logoColor=0B1020)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=0B1020)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_+_RLS_+_Storage-3ECF8E?style=for-the-badge&logo=supabase&logoColor=0B1020)](https://supabase.com/)
[![JavaScript](https://img.shields.io/badge/Language-100%25_Pure_JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=0B1020)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)

<br />

**[Live Production App](https://projectvault-final.vercel.app)** · **[Complete User & System Guide (PDF)](./docs/ProjectVault_Complete_Guide.pdf)** · **[API Documentation](./API_DOCUMENTATION.md)** · **[Supabase Setup](./SUPABASE_SETUP.md)** · **[Vercel Deployment](./VERCEL_DEPLOYMENT.md)**

</div>

---

## Visual Showcase

Built with the **Deep Ocean – Modern Technology** design system — **Dark Mode** (`#061F27` Deep Ocean + `#082F3A` Sidebar + `#103541` Cards + `#0E7490` Ocean Teal + `#22D3C5` Aqua Accent) paired with **Light Mode** (`#F4FAFA` Ocean Mist + `#FFFFFF` Clean White Cards + `#0E7490` Ocean Teal + `#102A32` Deep Text), zero-flash SSR theme persistence, an animated pill theme switcher + global `Ctrl+K` Command Palette in the navbar, Framer Motion transitions, and full responsiveness across **360px mobile**, **768px tablet**, and **1440px desktop**.

### Landing Page — Deep Ocean Dark Mode (Deep Teal + Ocean Surfaces + Aqua Accents)
![ProjectVault Landing Page — Dark Mode](public/screenshots/landing-dark.png)

### Landing Page — Deep Ocean Light Mode (Ocean Mist + White Cards + Ocean Teal)
![ProjectVault Landing Page — Light Mode](public/screenshots/landing-light.png)

### Core Modules & Authentication Portal
| Core Platform Features | Role-Aware Authentication |
| :---: | :---: |
| ![ProjectVault Core Features](public/screenshots/features-dark.png) | ![ProjectVault Login Portal](public/screenshots/login-dark.png) |

---

## Why ProjectVault?

University FYP coordination typically breaks down across scattered emails, Google Drives, and manual spreadsheets. **ProjectVault** unifies every stakeholder in a single, database-enforced academic workflow:

- **Zero Mock Data in Authenticated Portals:** Every metric, table, chart, notification, and file comes live from **Supabase PostgreSQL** and **Private Supabase Storage**.
- **Defense-in-Depth RBAC (3 Canonical Roles):** Permissions are enforced simultaneously in **Next.js `proxy.js`**, **55 server-side API route handlers**, and **PostgreSQL Row Level Security (RLS)** policies.
- **Complete Academic Lifecycle:** Draft → Submitted → Revision Requested → Approved → In Progress → Completed (or Rejected), with full revision snapshots, weighted milestones (`<= 100%`), multi-file versioned submissions, append-only feedback history, and rubric evaluation release.
- **Private Academic File Vault:** Documents and deliverables (`.pdf`, `.doc`, `.docx`, `.ppt`, `.pptx`, `.zip`, `.mp4`, `.png`, `.jpg`, `.jpeg`) are validated by extension, MIME type, and **magic-byte signatures**, stored in private buckets, and downloaded exclusively via **60-second signed URLs**.

---

## Role-Based Workspaces (3 Database Roles)

| Portal | DB Role | Key Responsibilities & Pages |
| :--- | :---: | :--- |
| **Student Portal** (`/student/*`) | `user` | Form & manage teams (up to 4 members, transfer/claim leadership), draft & submit proposals with attachments, revise & resubmit after feedback, track weighted milestones, upload multi-file/image deliverables, view supervisor feedback, released final grades & notifications. |
| **Supervisor Portal** (`/supervisor/*`) | `worker` | Review assigned proposals (Approve / Reject / Request Changes), plan & edit/delete weighted milestones, review versioned student submissions, write & edit structured feedback, record & revise rubric evaluations, and release final grades. |
| **Administrator Portal** (`/admin/*`) | `admin` | Full institutional dashboard & analytics, manage users (invite supervisors, suspend/reactivate, tune supervision capacity), govern departments & academic sessions, assign/reassign supervisors with live workload bars, oversee teams/projects/evaluations, monitor delayed milestones, and triage the public Contact Inbox. |

---

## System Architecture

```mermaid
flowchart LR
    U[Browser: Student / Supervisor / Admin] --> PX[Next.js 16 Proxy & App Router]
    PX --> RSC[React 19 RSC & Client Dashboards]
    PX --> API[55 Next.js API Route Handlers]
    API --> VAL[Server Validation & Role Guards]
    VAL --> SVC[Business Services Layer]
    SVC --> DB[(Supabase PostgreSQL\n17 Tables · 39 Migrations · RLS · RPCs)]
    SVC --> AUTH[Supabase Auth\n@supabase/ssr · PKCE Cookies]
    SVC --> ST[(Private Supabase Storage\nproject-documents & project-submissions)]
```

### Project Directory Structure

```text
PROJECTVAULT-FINAL/
├── app/
│   ├── (site)/                 # Public landing, About, Features, How It Works, Contact
│   ├── (auth)/                 # Login, Register, Forgot Password, Reset Password, /auth/confirm
│   ├── student/                # Student workspace (8 pages + dynamic [id] project workspace)
│   ├── supervisor/             # Supervisor workspace (6 pages + dynamic [id] review workspace)
│   ├── admin/                  # Admin workspace (11 pages + dynamic [id] oversight workspace)
│   └── api/                    # 55 REST API Route Handlers (Auth, Projects, Teams, Milestones, etc.)
├── components/
│   ├── ui/                     # Centralized Design System (Button, Modal, Drawer, Table, Charts, etc.)
│   ├── layout/                 # Persistent Dark Slate Sidebar, Navbar, Notifications Drawer, Theme Toggle
│   ├── landing/                # 13-section product showcase & interactive preview
│   └── workspace/              # Role-shared ProjectDetail, MilestonePlanner, Lists & Evaluation flows
├── lib/
│   ├── supabase/               # Browser, Server & Server-Only Admin Supabase clients
│   ├── server/                 # Auth guards, CSRF protection, validation, magic-byte file verifier
│   └── services/               # Domain business services & response adapters
├── supabase/
│   ├── migrations/             # 39 ordered forward-only PostgreSQL migrations (001–039)
│   ├── seed/                   # Reference departments & academic sessions seed
│   └── RUN_ONCE_ALL_MIGRATIONS_AND_SEED.sql  # Single-click SQL Editor installer
├── docs/                       # Complete User & System Guide PDF
├── public/                     # Self-hosted Sora & Manrope variable fonts + screenshots
├── tests/ & qa/                # Unit, Backend, Contract, Security Audit, PGlite DB & Playwright E2E suites
└── proxy.js                    # Next.js 16 session refresh & role-based route protection
```

---

## Tech Stack

| Category | Technologies |
| :--- | :--- |
| **Core Framework** | Next.js `16.5.3` (App Router, Turbopack, `proxy.js`, Route Handlers, `next/link`, `next/image`) |
| **Frontend & UI** | React `19.3.1`, Pure JavaScript (`.js`/`.jsx` — zero TypeScript), Tailwind CSS `v4`, Framer Motion `15`, Lucide React, Sonner |
| **Database & Backend** | Supabase PostgreSQL (`17` tables, `39` migrations, Row Level Security, Triggers, Atomic RPCs, Dashboard Views) |
| **Authentication** | Supabase Auth + `@supabase/ssr` (PKCE confirmation flow, HTTP-only session cookies, suspended-user lockout) |
| **File Storage** | Private Supabase Storage (`project-documents` & `project-submissions`) with 60s signed URLs & magic-byte verification |
| **Testing & QA** | Vitest, Testing Library, PGlite (real PostgreSQL in-process), Node Test Runner, Playwright Chromium (E2E at `360px`/`768px`/`1440px`) |
| **Deployment** | GitHub & Vercel (`https://projectvault-final.vercel.app`) |

---

## Environment Variables

Copy `.env.example` to `.env.local` for local development, and configure the same keys in **Vercel → Project Settings → Environment Variables**. **Never commit `.env.local` or real secrets.**

| Variable Name | Vercel Type | Required | Description |
| :--- | :---: | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | `Config` | Yes | Supabase project API URL (`https://<project-ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `Config` | Yes | Supabase Publishable / Anon public key (secured by PostgreSQL RLS) |
| `NEXT_PUBLIC_SITE_URL` | `Config` | Yes | Deployed base URL (`http://localhost:3000` locally, `https://projectvault-final.vercel.app` in prod) |
| `SUPABASE_SERVICE_ROLE_KEY` | `Secret` | Yes | Server-only Supabase Secret / Service Role key (used strictly inside `server-only` provisioning & cron routes) |
| `CRON_SECRET` | `Secret` | Prod | Bearer token protecting `/api/cron/deadlines` scheduled reminder endpoint |
| `DIRECT_UPLOAD_MAX_BYTES` | `Config` | Optional | Direct multipart upload threshold (`4194304` = 4 MB; larger uploads use signed URLs automatically) |
| `TEAM_MAX_MEMBERS` | `Config` | Optional | Leave empty — PostgreSQL trigger authoritatively enforces max 4 active team members |

---

## Quick Start (Local Development on Windows / VS Code)

### Prerequisites
- **Node.js 20.9+** (tested on Node `v22.14.0`)
- A **Supabase** project ([supabase.com](https://supabase.com))

### 1. Clone & Install
```bash
git clone https://github.com/usamazaheer166/PROJECTVAULT-FINAL.git
cd PROJECTVAULT-FINAL
npm ci
```
*(On Windows PowerShell if execution policy blocks `npm`, run `npm.cmd ci` or double-click `setup.bat`.)*

### 2. Configure `.env.local`
Copy [.env.example](./.env.example) to `.env.local` and fill in your Supabase URL, Publishable/Anon key, Service Role/Secret key, and `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.

### 3. Apply Database Schema (One-Click SQL)
1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Paste the entire contents of [`supabase/RUN_ONCE_ALL_MIGRATIONS_AND_SEED.sql`](./supabase/RUN_ONCE_ALL_MIGRATIONS_AND_SEED.sql) and click **Run** once.
   - Creates all **17 tables**, **39 migrations**, **triggers**, **RPCs**, **RLS policies**, **private storage buckets**, and **starter departments + academic sessions**.
3. Open **Supabase → Authentication → URL Configuration** and add:
   - **Site URL:** `http://localhost:3000` (or your Vercel URL in production)
   - **Redirect URLs:** `http://localhost:3000/auth/confirm` and `https://projectvault-final.vercel.app/auth/confirm`

### 4. Bootstrap the First Administrator
```bash
node --env-file=.env.local scripts/bootstrap-admin.mjs admin@university.edu "Admin Name"
```

### 5. Launch the App
```bash
npm run dev
```
Visit **http://localhost:3000**.

---

## Verification & Automated QA Summary

All automated verification suites pass cleanly in the repository:

| Suite | Command | Verified Result |
| :--- | :--- | :---: |
| **ESLint (Zero Warnings)** | `npm run lint` | **PASS** (0 errors, 0 warnings) |
| **Production Build (Next.js 16)** | `npm run build` | **PASS** (55 pages + 55 API routes + Proxy) |
| **Authentication & Guards** | `npm run test:auth` | **28 / 28 PASS** |
| **Backend Services & Routes** | `npm run test:backend` | **138 / 138 PASS** |
| **UI & Feature Unit Tests** | `npm run qa:unit` | **159 / 159 PASS** |
| **API Contract Suite** | `npm run qa:contract` | **18 / 18 PASS** |
| **Static Security Audit** | `npm run qa:audit` | **14 / 14 PASS** (0 findings) |
| **PostgreSQL Schema & RLS (PGlite)** | `npm run test:db` & `npm run qa:db` | **476 / 476 & 21 / 21 PASS** |
| **Live Next.js HTTP Integration** | `npm run test:integration` | **15 / 15 PASS** |
| **Playwright Smoke & Responsive E2E** | `npm run qa:smoke` & `npm run qa:e2e` | **35 / 35 & 21 / 21 PASS** (`360px`/`768px`/`1440px`) |

---

## Documentation Library

| Guide | Purpose |
| :--- | :--- |
| **[Complete User & System Guide (PDF)](./docs/ProjectVault_Complete_Guide.pdf)** | Full visual handbook covering Admin, Supervisor, Student & Public workflows |
| **[WINDOWS_SETUP.md](./WINDOWS_SETUP.md)** | Step-by-step Windows 10/11 & VS Code setup |
| **[SUPABASE_SETUP.md](./SUPABASE_SETUP.md)** | Migrations, RLS policies, Storage buckets & Auth URLs |
| **[VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md)** | Production Vercel configuration, env vars & rollback |
| **[API_DOCUMENTATION.md](./API_DOCUMENTATION.md)** | Reference for all 55 API endpoints, payloads & status codes |
| **[SECURITY_AUDIT_REPORT.md](./SECURITY_AUDIT_REPORT.md)** | Threat model, RLS audit, CSRF & file upload security |
| **[TESTING_GUIDE.md](./TESTING_GUIDE.md)** | Commands and methodology for all 10 QA suites |
| **[FINAL_COMPLETION_REPORT.md](./FINAL_COMPLETION_REPORT.md)** | Complete feature matrix & engineering sign-off |

---

<div align="center">

**Built with precision by Zaheer Ul Islam Usama**  
*Web Application Development Course Project · National Textile University*  
Live at **[projectvault-final.vercel.app](https://projectvault-final.vercel.app)**

</div>
