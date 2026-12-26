# Dependency Audit (Phase 2)

Method: every bare import in `app/ components/ lib/ proxy.js scripts/ tests/ qa/` and the config files was extracted and compared with `package.json`; installed versions read from `npm ls`; `npm audit --omit=dev` run.

## Runtime dependencies (all imported)
| Package | Range | Installed | Used by |
|---|---|---|---|
| next | ^16.5.1 | 16.5.3 | everything |
| react / react-dom | ^19.3.1 | 19.3.1 | UI |
| @supabase/ssr | ^0.10.3 | 0.10.3 | `lib/supabase/{server,client,proxy-session}.js` |
| @supabase/supabase-js | ^2.120.1 | 2.120.1 | `lib/supabase/admin.js`, tests, `scripts/bootstrap-admin.mjs` |
| framer-motion | ^15.0.2 | 15.0.3 | components |
| lucide-react | ^1.89.0 | 1.94.0 | components, app |
| sonner | ^2.0.8 | — | toasts |
| @fontsource-variable/sora, manrope | ^5.3.x | — | `app/layout.js` |

## Dev dependencies
`tailwindcss`, `@tailwindcss/postcss`, `postcss` (build, config-driven) · `eslint`, `eslint-config-next` (lint) · `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event` (QA suites).

## Decisions
- **Supabase versions**: highest set (`ssr 0.10.3`, `js 2.120.1`) from the auth module. The backend's `ssr ^0.5.2` is dropped: the backend no longer imports `@supabase/ssr` directly (see AUTH_INTEGRATION_DECISION.md). Verified by build + 134 passing unit tests + live 401/307 behaviour, not by real-Supabase calls.
- **`"type": "module"`** (from backend): required by its `tests/backend/*.test.js` ESM tests; the Next.js build, ESLint and the auth tests work with it.
- **Lockfile**: regenerated from scratch; `npm ci` succeeds (464 packages). The backend's stale lockfile was discarded.
- **`server-only`**: imported by `lib/supabase/{server,admin}.js`; resolved internally by Next.js (build passes). Not added as a package. Vitest uses a stub (`qa/helpers/server-only-stub.js`).
- **`@playwright/test`**: imported only by `qa/e2e/*` (not part of any npm script). Deliberately **not installed**: it needs browser binaries and a live app. E2E remains unrun.
- **PGlite**: `supabase/tests/runner/package.json` is a separate, self-contained package (`@electric-sql/pglite`), installed by `npm run test:db`; not a dependency of the app.

## Findings
- `npm audit --omit=dev`: **0 vulnerabilities**. Dev tooling not separately audited.
- Install prints npm peer-dependency override warnings (`ERESOLVE overriding peer dependency`, mentioning `eslint-config-next`); install and lint succeed. Not investigated further.
- Declared-but-not-imported: only config-driven tooling (tailwind/postcss/eslint/jsdom). No unnecessary packages.
- No TypeScript packages in `package.json` and no `.ts`/`.tsx`/`tsconfig` files found by `find` (checked this session).
