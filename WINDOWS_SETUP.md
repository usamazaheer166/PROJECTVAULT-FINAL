# ProjectVault — Windows 10/11 Setup Guide

ProjectVault runs natively on **Windows 10 and Windows 11** with Node.js `>= 20.9` (verified on Node `v22.14.0`, npm `10.9.2`). **Python is NOT required.**

---

## 1. Quick Start (`setup.bat`)

1. Extract `PROJECTVAULT-FINAL.zip` to a local folder (e.g., `C:\Projects\ProjectVault`).
2. Open Command Prompt (`cmd.exe`) or PowerShell in that folder and run:
   ```cmd
   setup.bat
   ```
   `setup.bat` automatically:
   - Detects Node.js on `PATH` or common Windows install paths (`%LOCALAPPDATA%\Programs\nodejs`, `C:\Program Files\nodejs`) and verifies version `>= 20.9`.
   - Copies `.env.example` to `.env.local` if missing (never overwrites an existing `.env.local`).
   - Checks which required environment keys in `.env.local` are still empty (without printing any secrets).
   - Installs dependencies safely via `npm.cmd ci`.

> **PowerShell Policy Tip:** If Windows PowerShell blocks `npm.ps1`, run `npm.cmd` / `npx.cmd`, use `cmd.exe`, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

---

## 2. Configure `.env.local`

Open `.env.local` and supply your Supabase project values (placeholders only exist in `.env.example`):

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
CRON_SECRET=replace-with-long-random-secret
DIRECT_UPLOAD_MAX_BYTES=4194304
```

---

## 3. Apply Database Migrations & Bootstrap Admin

1. Apply all **38 SQL migrations** in `supabase\migrations\` in strict filename order (`20261210000001` through `20261219000038`) — see [SUPABASE_SETUP.md](./SUPABASE_SETUP.md).
2. Seed at least one active department and one `current` academic session (for development: `supabase\seed\01_dev_reference_data.sql`).
3. Create the first administrator account:
   ```cmd
   node --env-file=.env.local scripts\bootstrap-admin.mjs admin@university.edu "FYP Administrator"
   ```

---

## 4. Exact Run & Build Commands

```cmd
REM Development server (http://localhost:3000)
npm.cmd run dev

REM Production build & start
npm.cmd run build
npm.cmd run start

REM Full verification suite (see TESTING_GUIDE.md)
npm.cmd run lint
npm.cmd test
npm.cmd run qa:unit
npm.cmd run qa:contract
npm.cmd run qa:audit
npm.cmd run test:db
npm.cmd run qa:db
npm.cmd run test:integration
```
