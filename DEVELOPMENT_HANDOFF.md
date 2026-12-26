# ProjectVault — Development Handoff

## 1. Current State

`04_OUTPUT/PROJECTVAULT-FINAL/` is a complete, standalone, build-verified, pure-JavaScript Next.js 16 + Supabase SaaS application packaged as `04_OUTPUT/PROJECTVAULT-FINAL.zip`.

All offline-verifiable layers (ESLint, Auth tests, Backend tests, Vitest unit/component tests, DB↔UI contract tests, static security audit, PGlite 38-migration PostgreSQL & RLS suites, production Turbopack build, live HTTP smoke suite, and Playwright responsive E2E tests at `360px`/`768px`/`1440px`) are **100% passing**.

---

## 2. Immediate Next Steps for the Project Owner

1. **Provision Supabase & Configure `.env.local`**:
   - Follow [SUPABASE_SETUP_GUIDE.md](./SUPABASE_SETUP_GUIDE.md) to create/link your Supabase project and populate `.env.local` (never commit `.env.local`).
   - Apply all 38 migrations in `supabase/migrations/` in exact order (`001` → `038`).
   - Seed at least one active department and one `current` academic session (or run `supabase/seed/01_dev_reference_data.sql` for development).
   - Bootstrap your first administrator:
     ```cmd
     node --env-file=.env.local scripts\bootstrap-admin.mjs admin@university.edu "Your Name"
     ```
2. **Run Live End-to-End Verification**:
   - Start locally (`npm run dev` → `http://localhost:3000`) and walk through the 8-step checklist in [SUPABASE_SETUP_GUIDE.md](./SUPABASE_SETUP_GUIDE.md) §7 (student signup, team creation, proposal submission/revision, supervisor assignment & capacity edit, milestone planning, small + >4 MB uploads including `.mp4`, evaluation record/release, suspended-account 403 check, contact inbox triage, and cron trigger).
3. **Production Deployment (When Approved)**:
   - Follow [VERCEL_DEPLOYMENT_GUIDE.md](./VERCEL_DEPLOYMENT_GUIDE.md) to configure Vercel environment variables, Supabase Auth redirect URLs, and post-deploy `qa:smoke` verification.

---

## 3. Key Maintenance Guardrails

- **Pure JavaScript Only (`GEMINI.md`)**: Keep all files `.js`/`.jsx`/`.mjs` — never add TypeScript.
- **Forward-Only Migrations**: Never edit migrations `001`–`038`; add any future schema changes as `2026...000039_*.sql`.
- **Zero Browser Token Storage**: Never add `localStorage` or `sessionStorage` calls (`qa:audit` S03 enforces this).
- **Zero Client Supabase Imports**: Keep all DB/storage mutations routed through `app/api/**` or `app/actions/**` (`no-mock-data.test.js` enforces this).
