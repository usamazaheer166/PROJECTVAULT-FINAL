# ProjectVault — Source of Truth (Phase 1)

Rule: where two sources disagree, the owner below wins. Nothing here has been executed yet; this is the merge policy derived from inspection.

| Concern | Owner (wins) | Take from it | Do NOT take |
|---|---|---|---|
| Visual identity, pages, components, animations | `frontend.zip` (Cloud 1) | `app/**`, `components/**`, `lib/{animations,hooks,navigation,site-content,utils}.js`, fonts, `globals.css` | — |
| Database schema, RLS, storage, RPCs, views | `ProjectVault-database-final.zip` | `supabase/**` (37 migrations, seed, tests), `docs/**` | its `app/`, `components/`, `lib/landing-data.js`, `app/page.js` (stale scaffold) |
| Authentication, sessions, route gating | `claude2.zip` (auth) | `lib/auth/**`, `lib/supabase/**`, `proxy.js`, `app/actions/**`, `app/auth/**`, `app/(auth)/**`, role `layout.js`, modified auth/dashboard components, `scripts/bootstrap-admin.mjs`, `tests/*.mjs` | its `supabase/` copy (superseded, identical anyway) |
| REST API, services, validation | `ProjectVault-backend.zip` (Cloud 3) | `app/api/**`, `lib/server/**`, `lib/services/**`, `lib/validations/**`, `lib/api-client/**`, `tests/*.test.js`, `vercel.json` | its `supabase/` (older seed/tests), its UI copy |
| Tests and audits | `files.zip` (QA) | `qa/**`, reports (as reference) | results JSON as proof — must be re-run |
| Requirements | `GEMINI.md` + the master brief | JS-only, Next App Router, Tailwind, framer-motion, lucide, sonner, Supabase, RLS, 3 roles | "zero mock data / slate sidebar" apply to the *final* behaviour only for data; navy theme is kept (documented override) |

## Precedence decisions (pre-made, evidence-based)
1. **Roles**: DB enum `admin | worker | user` is canonical; UI labels Admin / Supervisor / Student. Confirmed consistent across DB, auth, backend.
2. **Supabase client layer**: auth's `lib/supabase/*` + `@supabase/ssr ^0.10` is the single browser/server client layer; the backend's `lib/server/supabase.js` user-client and `lib/server/auth.js` become thin adapters over it via `setAuthAdapter` (to be decided in Phase 3; see conflict C-3).
3. **Package versions**: take the highest compatible set (`@supabase/ssr ^0.10.3`, `@supabase/supabase-js ^2.120.1`); regenerate the lockfile. Backend's stale `package-lock.json` is discarded.
4. **Migrations**: use the final DB's 37 files verbatim, in order; add no file unless a verified defect requires it (then as migration 38+, never editing history).
5. **Data**: DB enums/column names (snake_case) win over UI mock shapes; the adapter in `lib/data.js` maps DB → the UI's existing shapes so the design is unchanged.
