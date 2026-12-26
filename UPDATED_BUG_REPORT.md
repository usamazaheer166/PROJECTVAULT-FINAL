# Updated Bug Report (after Phase 3)

Status: ✅ fixed and covered by a test · 🟡 fixed, depends on real-Supabase verification · ❌ open.

## From the QA package
| ID | Issue | Status |
|---|---|---|
| BUG-001 | project status vocabulary | ✅ adapters + view `ui_status` (contract test) |
| BUG-002 | submission `approved` vs UI `accepted` | ✅ |
| BUG-003 | feedback types | ✅ |
| BUG-004 | user status `inactive` | ✅ four distinct statuses |
| BUG-005 | rubric not storable | ✅ `criteria_scores` written and shown |
| BUG-006 | mp4 rejected | ✅ bucket (032) **and** server magic bytes (new fix) |
| BUG-007 | department at sign-up | 🟡 DB 029 + auth flow |
| BUG-008 | team size | ✅/🟡 trigger 033; UI disables add at 4 |
| BUG-009 | no error boundary | ✅ (Phase 2) |
| BUG-010 | e-mail `a@b..com` accepted | ✅ shared strict rule (UI, auth, API) |
| BUG-012 | `formatDate` throws | ✅ |
| BUG-013 | sign-out was a link | 🟡 auth module `SignOutButton` |
| BUG-014 | remember-me no effect | 🟡 |
| BUG-011 | (other QA finding) | ❌ not re-triaged in this phase; see `docs/qa/BUG_REPORT.md` |

## Found and fixed during Phase 3
| # | Sev | Bug | Fix / test |
|---|---|---|---|
| P3-1 | **High** | `.mp4` direct uploads always rejected (`magicBytesMatch` had no mp4 case) | added `ftyp` check; unit test |
| P3-2 | **High** | Signed-URL uploads were never content-verified | read-back verification + delete on mismatch; tests |
| P3-3 | **High** | No UI to create milestones, so no student could ever submit work on a real project | `MilestonePlanner` on the supervisor project page; test |
| P3-4 | Medium | `Modal` lost focus on every keystroke when the parent re-rendered (effect depended on `onClose`) → typing in review/add dialogs dropped characters | ref-based `onClose`, focus only if not already inside; regression test |
| P3-5 | Medium | Contact form claimed "message ready" but sent nothing | wired to `POST /api/contact`; tests |
| P3-6 | Medium | Students had no screen showing evaluation results | Evaluation card on project detail; tests |
| P3-7 | Medium | `getMilestones(undefined)` returned all milestones | returns none; test |
| P3-8 | Low | Hard-coded "of 6 milestones complete", null `regNo`/designation rendering | fixed |
| P3-9 | Low | Provider effect depended on router identity (potential refetch loop) | ref-based; test counts one fetch |
| P3-10 | Low | Proposals in "changes requested" were offered for supervisor review | only `pending` is reviewable |
| P3-11 | Low | Dead "Settings" menu item | removed (profile dialog remains) |

## Open
| # | Sev | Issue |
|---|---|---|
| O-1 | High | **No real-Supabase verification** of any workflow |
| O-2 | Medium | Rate limiter is per-instance memory (best-effort on Vercel) |
| O-3 | Medium | Evaluation "draft" not possible (product decision; see adapter report) |
| O-4 | Medium | Dashboards load ≤1,000 rows per collection; counts/filters are client-side on the loaded rows |
| O-5 | Low | Multi-file submissions download only the first file |
| O-6 | Low | No UI for contact inbox, department/session admin, milestone edit/delete, proposal editing after "changes requested", per-notification read |
| O-7 | Low | CSP keeps `script-src 'unsafe-inline'` |
| O-8 | Low | `qa:smoke` / `qa:e2e` stale for the authenticated app |
| O-9 | Info | `npm install` prints peer-dependency override warnings |
