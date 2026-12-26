# ProjectVault — Windows Local Setup Guide

This guide walks through setting up and running ProjectVault locally on **Windows 10 / Windows 11** at `http://localhost:3000`.

---

## 1. Prerequisites

- **Node.js 20.9+ or 22.x LTS** (tested on Node `v22.14.0`, npm `10.9.2`). Download from [nodejs.org](https://nodejs.org/).
- **Supabase Project** (hosted at [supabase.com](https://supabase.com/) or local via Docker + Supabase CLI).
- **Git** (optional, for version control).

Verify Node.js in **Command Prompt (`cmd.exe`)** or **PowerShell**:

```cmd
node -v
npm.cmd -v
```

> **Windows PowerShell Execution Policy Note:** If PowerShell says `npm.ps1 cannot be loaded because running scripts is disabled on this system`, either invoke `npm.cmd` / `npx.cmd` instead of `npm` / `npx`, use Command Prompt (`cmd.exe`), or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once in PowerShell.

---

## 2. Automated Setup (`setup.bat`)

Extract `PROJECTVAULT-FINAL.zip` to a clean local path (e.g. `C:\Projects\ProjectVault`), open a terminal in that folder, and run:

```cmd
setup.bat
```

`setup.bat` verifies Node.js, creates `.env.local` from `.env.example` (if missing), and runs `npm ci`.

---

## 3. Manual Setup Steps

### Step 1 — Install Dependencies

```cmd
npm ci
```

### Step 2 — Configure `.env.local`

Copy `.env.example` to `.env.local` and fill in your real Supabase values:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
CRON_SECRET=generate-a-long-random-hex-secret
DIRECT_UPLOAD_MAX_BYTES=4194304
```

Never commit `.env.local` or paste real keys into source files or chat logs.

### Step 3 — Apply Database Migrations & Reference Data

Apply all **38 migrations** in `supabase\migrations\` in strict filename order (`20261210000001` through `20261219000038`) and insert at least one active department and one `current` academic session (or run `supabase\seed\01_dev_reference_data.sql` for development). See [SUPABASE_SETUP_GUIDE.md](./SUPABASE_SETUP_GUIDE.md) for complete instructions.

### Step 4 — Create the First Administrator

```cmd
node --env-file=.env.local scripts\bootstrap-admin.mjs admin@university.edu "FYP Coordinator"
```

This invites the administrator via email (and refuses to run if an admin already exists).

### Step 5 — Run Locally

```cmd
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## 4. Running Tests & Production Build on Windows

```cmd
npm run lint
npm test
npm run qa:unit
npm run qa:contract
npm run qa:audit
npm run test:db
npm run qa:db
npm run build
```

To run Playwright E2E responsive tests (360px / 768px / 1440px):

```cmd
npx playwright install chromium
npm run build
npm run qa:e2e
```

---

## 5. Windows Troubleshooting

| Symptom | Cause & Solution |
|---|---|
| `npm.ps1 cannot be loaded` in PowerShell | Use `npm.cmd` / `npx.cmd`, run from `cmd.exe`, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
| `node` is not recognized | Restart your terminal after installing Node.js, or add `%LOCALAPPDATA%\Programs\nodejs` / `C:\Program Files\nodejs` to your Windows User `PATH`. |
| `NEXT_PUBLIC_*` changes not reflected in production build | `NEXT_PUBLIC_*` variables are inlined at build time. Run `npm run build` again after editing `.env.local`. |
| Registration shows "No active departments" | Apply `supabase\seed\01_dev_reference_data.sql` or create an active department and current academic session via the Admin portal. |
| Port 3000 already in use | Run `npx next dev -p 3001` and update `NEXT_PUBLIC_SITE_URL=http://localhost:3001` (and Supabase Auth redirect URLs). |
| Playwright browser missing | Run `npx playwright install chromium` once before `npm run qa:e2e`. |
