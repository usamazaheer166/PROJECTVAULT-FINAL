# ProjectVault — QA_SETUP.md

## 1. Install the QA package into the app repo
```bash
# from the Next.js app root (where package.json lives)
cp -r /path/to/ProjectVault-QA/qa ./qa
cp /path/to/ProjectVault-QA/.env.example ./.env.example   # then FIX .gitignore: add "!.env.example" (BUG-011)
npm i -D vitest@^3.2.7 jsdom@^31.3.0 @testing-library/react@^16.3.3 @testing-library/user-event@^14.6.15
# merge the "scripts" from qa/package.scripts.json into package.json
```
Only 4 devDependencies are added. Nothing in `app/`, `components/`, `lib/` is modified. All QA code is JavaScript.

## 2. Commands
| Command | What | Needs |
|---|---|---|
| `npm run qa:unit` | 92 unit + component tests | nothing |
| `QA_DB_DIR=../supabase npm run qa:contract` | UI ↔ DB vocabulary (7 known failures) | migrations on disk |
| `npm run qa:audit` | static security audit | nothing |
| `npm run build && npx next start -p 3100 &` then `npm run qa:smoke` | HTTP smoke + header/auth exposure | built app |
| `QA_DB_DIR=../supabase npm run qa:db` | 21 extra SQL checks on PGlite | `npm install` inside `supabase/tests/runner` first |
| `cd supabase/tests/runner && npm i && npm test` | Cloud 2's 331 assertions | – |
| `npm i -D @playwright/test && npx playwright install chromium && npm run qa:e2e` | browser E2E | a machine that can download the browser |

`QA_DB_DIR` defaults to `../supabase` then `./supabase`.

## 3. Test data / environment
- All fixtures are fake (`@test.local`, `example` names). Mock data lives only in `lib/mock-data.js`; DB tests create and **roll back** their own fixtures inside a transaction.
- Live tests (when auth/API exist) must use a **separate Supabase test project**; put credentials in `.env.local` (git-ignored), never in source. Template: `.env.example`.
- Reset: DB tests need no reset (rollback). For a hosted test project: `supabase db reset` against the **local/test** instance only. Never run against production; never use the service-role key in browser code or reports.

## 4. Troubleshooting
| Symptom | Fix |
|---|---|
| `Cannot find module @electric-sql/pglite` | run `npm i` in `supabase/tests/runner` |
| Contract suite skipped | set `QA_DB_DIR` to the folder that contains `migrations/` |
| Smoke test: `fetch failed` | start `next start -p 3100` first, or set `QA_BASE_URL` |
| Playwright download failure | network blocks the browser CDN; run on another machine/CI |
| `eslint` flags `qa/` | `qa/` is lint-clean as delivered; keep it so |
