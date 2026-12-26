# ProjectVault — Vercel Deployment Guide

> **Note:** Do not deploy or push to a remote repository without explicit project-owner approval.

---

## 1. Pre-Deployment Requirements

1. Supabase project provisioned with all **38 migrations (`001`–`038`)** applied and verified.
2. Both Storage buckets (`project-documents`, `project-submissions`) verified as **private**.
3. Production reference data (departments + current academic session) inserted and first admin bootstrapped.
4. Local production build verified (`npm run build` exits `0`).

---

## 2. Vercel Project Configuration

- **Framework Preset**: Next.js (App Router, Next.js 16)
- **Node.js Version**: `20.x` or `22.x` (`engines.node >= 20.9`)
- **Install Command**: `npm ci`
- **Build Command**: `npm run build`
- **Output Directory**: `.next` (default)
- **Cron Schedule (`vercel.json`)**:
  ```json
  {
    "crons": [{ "path": "/api/cron/deadlines", "schedule": "0 2 * * *" }]
  }
  ```
  Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` to `/api/cron/deadlines` daily at 02:00 UTC.

---

## 3. Environment Variables (Vercel → Settings → Environment Variables)

| Variable | Scope | Sensitive? | Example / Description |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Production, Preview | No | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production, Preview | No | Supabase anon public key (RLS enforced) |
| `NEXT_PUBLIC_SITE_URL` | Production, Preview | No | `https://projectvault.university.edu` |
| `SUPABASE_SERVICE_ROLE_KEY` | Production, Preview | **YES (Server Only)** | Supabase service-role key; never prefix with `NEXT_PUBLIC_` |
| `CRON_SECRET` | Production | **YES (Server Only)** | 64-char random hex string |
| `DIRECT_UPLOAD_MAX_BYTES` | Production (optional) | No | `4194304` (4 MB; keeps direct uploads under Vercel's ~4.5 MB body limit) |

> Because `NEXT_PUBLIC_*` values are embedded at build time, always redeploy after changing them.

---

## 4. Supabase Auth Redirect URLs

In **Supabase Dashboard → Authentication → URL Configuration**, set:
- **Site URL**: `https://your-production-domain.vercel.app`
- **Redirect URLs**:
  - `https://your-production-domain.vercel.app/auth/confirm`
  - Any custom domain `/auth/confirm` URLs

---

## 5. Post-Deployment Smoke Verification

```bash
QA_BASE_URL=https://your-production-domain.vercel.app npm run qa:smoke
```

Verify:
- Public routes (`/`, `/about`, `/features`, `/how-it-works`, `/contact`, `/login`, `/register`) return `200`.
- Protected dashboards (`/student/*`, `/supervisor/*`, `/admin/*`) redirect `307` → `/login`.
- Protected APIs return `401` without a session cookie.
- All 6 security headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) are present and `X-Powered-By` is absent.
- Cross-origin `POST /api/contact` returns `403 CSRF_ORIGIN_MISMATCH`.

---

## 6. Production Security Hardening Recommendations

- **Distributed Rate Limiting**: The built-in API rate limiter (`lib/server/rate-limit.js`) uses per-instance in-memory state. For high-traffic Vercel deployments, pair it with Vercel Firewall rate-limiting rules or Upstash Redis.
- **Nonce-based CSP**: Current `next.config.mjs` retains `script-src 'self' 'unsafe-inline'` for Next.js bootstrap scripts; migrate to per-request nonce headers in `proxy.js` if strict CSP Level 3 is mandated.

---

## 7. Rollback Procedure

1. **Application Rollback**: In **Vercel Dashboard → Deployments**, select the previous healthy deployment and click **Promote to Production** (instant zero-downtime rollback).
2. **Database Rollback**: ProjectVault uses forward-only migrations. Never edit historical migrations. To roll back a schema addition (for example migration `038`), apply a new forward migration after verifying no production rows need retention, or restore from a Supabase point-in-time recovery (PITR) snapshot.
