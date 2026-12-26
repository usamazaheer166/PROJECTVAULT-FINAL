# Backend Setup

## Prerequisites
Node ≥ 20.9 (tested on 22), a Supabase project with the 28 migrations from `supabase/migrations` applied (`supabase db push` or the SQL editor, in filename order), and the two storage buckets created by migration 026.

## 1. Install
```bash
npm install          # adds @supabase/supabase-js and @supabase/ssr; package-lock.json is stale and will be regenerated
```
`package.json` now has `"type": "module"` (all existing configs are `.mjs`, so nothing else changes), a `test` script, and the two Supabase dependencies.

## 2. Environment (`.env.local`, copy from `.env.example`)
| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public by design (RLS-protected) |
| `SUPABASE_SERVICE_ROLE_KEY` | only for cron | **Server only.** Never `NEXT_PUBLIC_` |
| `CRON_SECRET` | for cron | `openssl rand -hex 32`; Vercel sends it as a Bearer token |
| `TEAM_MAX_MEMBERS` | no | Empty = no limit (DB has none) |
| `DIRECT_UPLOAD_MAX_BYTES` | no | Default 4194304 (Vercel body limit ~4.5 MB) |

On Vercel add the same variables in Project Settings → Environment Variables. `vercel.json` registers a daily cron (`0 2 * * *`) for `/api/cron/deadlines`.

## 3. Run and test
```bash
npm run dev      # API at http://localhost:3000/api/...
npm test         # 106 mocked backend tests (no Supabase needed)
npm run lint && npm run build   # not executed in the authoring sandbox — run these first
```
Smoke test with a real token:
```bash
curl -H "Authorization: Bearer $ACCESS_TOKEN" http://localhost:3000/api/users/me
curl -H "Authorization: Bearer $ACCESS_TOKEN" "http://localhost:3000/api/projects?status=approved&page=1"
```
A real-database test pass should: sign in as the seeded admin/worker/user, walk submit → review → assign → milestone → submit → review → evaluate → release, and confirm each role's RLS view.

## 4. Seed / test users
`supabase/seed` (Cloud 1) holds sample data; auth users must be created through Supabase Auth (Cloud 2's registration or the dashboard). The first admin must be promoted in SQL, as documented in `DATABASE_HANDOFF.md`.

## 5. Vercel notes
Route Handlers are plain serverless functions (no custom server). Large files must use the signed-upload flow. In-memory rate limiting is per instance. Cron requires a Vercel plan that allows the schedule.
