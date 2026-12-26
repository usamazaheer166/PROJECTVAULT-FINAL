# ProjectVault — REGRESSION_TEST_REPORT.md (Cloud 4)

Baseline captured 2026-12-18 on the Cloud 1 frontend + Cloud 2 database as delivered (no integration yet).

## Existing functionality checked (baseline = expected to stay green)
| Area | How | Result |
|---|---|---|
| Lint, production build, 33 page routes load (HTTP 200; role index → 307) | lint, build, `qa:smoke` | Pass |
| Nav config points to real pages | `qa/unit/navigation-routes` | Pass |
| Auth/contact form validation rules and honest "not connected"/"not sent" messaging | `qa/components` | Pass |
| FileUpload type/size/multi-file rules | `qa/components/file-upload` | Pass |
| Mock-data referential integrity, rubric = 100, p-01 evaluation = 75 | `qa/unit` | Pass |
| `demoAction` never claims saved data | `qa/components/demo-action` | Pass |
| DB constraints, lifecycle triggers, RLS, storage policies | 331 + 21 SQL assertions | Pass |

## Regression risks (where future changes are likely to break things)
1. **Replacing `lib/data.js` with API calls** — selectors are synchronous today; async data changes every consumer (loading/empty/error states, Suspense, `useParams` pages). Re-run `qa:unit`, e2e, and add API-mock tests.
2. **Status/enum adapters** (BUG-001…004): any change to either vocabulary silently breaks badges/filters. `qa:contract` must go green and stay green.
3. **Adding auth guards**: risk of redirect loops (`/login` ↔ dashboards), broken `/student|/supervisor|/admin` index redirects, and public pages becoming protected.
4. **Removing `demoAction`**: success toasts must reflect real server results; test failure paths.
5. **Deleting mock data**: `mock-data-integrity` tests then become irrelevant; replace with fixtures under `qa/fixtures` (to be created in the Supabase test project).
6. **Merging the DB zip's old scaffold**: duplicate `components/ui/{Button,Logo,Reveal}.jsx`, `app/layout.js`, `lib/` would overwrite the real frontend.
7. **New migrations**: re-run Cloud 2's suite + `qa:db`; adding a table without RLS fails QA-DB-01; a new public function executable by `authenticated` fails QA-DB-05 (update the allow-list deliberately).
8. **Next.js 16 / dependency upgrades**: `useSearchParams` Suspense wrapper in `ProjectsBrowser`, route-group layouts, `proxy.js` convention.

## Tests required after each class of change
| Change | Run |
|---|---|
| Any frontend edit | `npm run lint && npm run qa:unit && npm run build` |
| Data layer / API wiring | above + `qa:contract` + `qa:smoke` + e2e |
| Auth / route guard | `qa:smoke` (A-rows must flip to PASS), `qa:audit` (S10/S11), e2e `[PENDING AUTH]` spec (remove `test.fail`) |
| Migrations / policies | `supabase/tests/runner` + `qa:db` (+ real Supabase run) |
| next.config / headers | `qa:smoke` H-rows, `qa:audit` S12/S13 |
