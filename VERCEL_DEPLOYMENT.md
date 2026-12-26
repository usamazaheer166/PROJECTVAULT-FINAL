# ProjectVault — Vercel Deployment Guide

> **Deployment Status:** Build and serverless compatibility are verified locally (`npm run build` exits `0`). Live Vercel deployment has **not** been executed and requires explicit project-owner approval.

---

## 1. Verified Vercel Compatibility

- **Framework**: Next.js 16.5 App Router (`next.config.mjs` sets `poweredByHeader: false` and 6 security headers).
- **Middleware / Proxy**: `proxy.js` runs cleanly on Next.js 16 Edge/Node runtime.
- **No Local-Only File Dependencies**: All fonts are self-hosted in `public/fonts/`; all uploads use Supabase Storage (direct multipart ≤ 4 MB to stay below Vercel's ~4.5 MB body limit; signed URLs for files 4 MB–50 MB).
- **Zero Client Secrets**: `tests/integration.test.mjs` verified `SUPABASE_SERVICE_ROLE_KEY` does not appear in HTML or any `/_next/static/*.js` bundle chunk.
- **Scheduled Cron (`vercel.json`)**: `0 2 * * *` → `/api/cron/deadlines` (protected by `CRON_SECRET`).

---

## 2. Required Vercel Environment Variables

Configure under **Vercel → Project Settings → Environment Variables**:

| Variable | Visibility | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public (build-time) | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (build-time) | Supabase anon key |
| `NEXT_PUBLIC_SITE_URL` | Public (build-time) | `https://your-app.vercel.app` (no trailing slash) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret (Server-only)** | Never prefix with `NEXT_PUBLIC_` |
| `CRON_SECRET` | **Secret (Server-only)** | Long random secret sent by Vercel Cron |
| `DIRECT_UPLOAD_MAX_BYTES` | Optional (`4194304`) | Keeps direct uploads safely under Vercel's ~4.5 MB request body limit |

---

## 3. Deployment & Rollback Steps

1. Apply all 38 migrations to your production Supabase project ([SUPABASE_SETUP.md](./SUPABASE_SETUP.md)).
2. Add `https://your-app.vercel.app/auth/confirm` to Supabase Auth **Redirect URLs** and set **Site URL** to `https://your-app.vercel.app`.
3. Import the repository/folder into Vercel (Install: `npm ci`, Build: `npm run build`, Node: `20.x` or `22.x`).
4. Run post-deploy smoke test:
   ```bash
   QA_BASE_URL=https://your-app.vercel.app npm run qa:smoke
   ```
5. **Rollback**: Promote the previous healthy deployment in **Vercel → Deployments** (zero downtime). Never edit historical SQL migrations; use forward-only migrations or Supabase PITR for database recovery.
