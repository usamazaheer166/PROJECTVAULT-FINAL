# ProjectVault — Known Limitations & External Dependencies

This document candidly lists every remaining external dependency, architectural boundary, and non-blocking limitation.

---

## 1. External Configuration Dependencies (Blockers for Live Verification)

1. **Supabase Credentials & Live Database**: No `.env.local` or hosted Supabase project exists in this workspace. All 38 migrations, triggers, RPCs, views, and RLS policies passed on local PGlite (`476/476` + `21/21`), and SSR/proxy auth passed against an in-memory mock (`15/15`), but live hosted Supabase Auth email confirmation, Storage signed URLs, and Cron execution must be verified after configuring `.env.local` (see [SUPABASE_SETUP.md](./SUPABASE_SETUP.md)).
2. **Vercel Live Deployment**: Build compatibility is verified locally (`npm run build` exit `0`), but actual cloud deployment has not been executed pending explicit approval (see [VERCEL_DEPLOYMENT.md](./VERCEL_DEPLOYMENT.md)).

---

## 2. Architectural & Product Boundaries

1. **Workspace Snapshot Cap (1,000 Rows/Collection)**: `GET /api/workspace` caps each collection at `1,000` rows (RLS-scoped) and displays a clear warning banner if truncation occurs. UI tables and grids paginate locally (`DataTable`, `ProjectsBrowser`, `AdminTeams`). Very large multi-campus deployments should migrate dashboard lists to server-side cursor pagination (already supported on individual REST list endpoints).
2. **Evaluation Model (`recorded` → `released`)**: The PostgreSQL `evaluations` table has no mutable `draft` column; evaluations are stored as immutable staff-only revisions (`recorded`) until explicitly released (`released`) to students. Adding a mutable draft state would require a product decision and a future migration `039`.
3. **In-Memory Rate Limiter**: `lib/server/rate-limit.js` enforces limits per server instance. On multi-region serverless Vercel deployments, pair with Vercel Firewall rate rules or Upstash Redis.
4. **CSP `script-src 'unsafe-inline'`**: Preserved for Next.js App Router inline bootstrap scripts; nonce-based CSP in `proxy.js` is a recommended future hardening step.
5. **Dev-Only Test Package Advisories**: `dependencies` (production runtime) have **0** vulnerabilities; `devDependencies` (`vitest@3.2.7`, `jsdom@26.1.0`) carry dev-only advisories because `jsdom@31` breaks on Node `< 22.19`. None of these ship to production.
6. **Public Landing Preview Fixtures**: Only the unauthenticated landing page's interactive `DashboardPreview` uses clearly labeled fictional sample data (`lib/fixtures/*`). Authenticated dashboards contain zero mock data.
