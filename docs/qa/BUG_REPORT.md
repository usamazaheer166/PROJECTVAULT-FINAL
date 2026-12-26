# ProjectVault — BUG_REPORT.md (Cloud 4)

Date: 2026-12-18. Scope: Cloud 1 frontend (Next.js 16.5.1 / React 19.3.1) and database migrations (Supabase). Nothing was fixed by QA: **all items are Open**. Code was not modified.

"Verified" = reproduced by an executed test or by reading the exact source line. "Suspected" = not reproduced here.

## Verified bugs

| ID | Sev | Module | Title | Evidence |
|---|---|---|---|---|
| BUG-001 | High | Integration (UI↔DB) | UI project statuses `pending`, `changes_requested` do not exist in the DB | `qa/contract` test 2 fails: DB `project_status` = draft/pending_review/approved/rejected/in_progress/under_review/completed/cancelled; `proposal_status` = draft/submitted/under_review/approved/rejected/revision_requested |
| BUG-002 | Medium | Integration | UI submission status `accepted` ≠ DB `approved` | contract test 4 |
| BUG-003 | Medium | Integration | UI feedback types `revision`, `comment` ≠ DB `revision_request`, `general` | contract test 5 |
| BUG-004 | Medium | Integration | UI user status `inactive` has no DB equivalent (DB: active/pending/suspended/deactivated) | contract test 6 |
| BUG-005 | High | Integration | Evaluation rubric (6 criteria scores + `draft/finalized`) cannot be stored: DB `evaluations` has only `marks_obtained`, `total_marks`, `comments`, `evaluation_type`, `released_to_students` | contract tests 8–9 |
| BUG-006 | Medium | Upload/Storage | UI allows `.mp4` milestone submissions (≤50 MB) but `project-submissions` bucket MIME allow-list has no `video/mp4`; upload would be rejected by Storage | contract test 11; migration 026 |
| BUG-007 | Medium | Registration | Register form collects `department`, but `private.handle_new_user` stores only `id,email,full_name`; and `anon` cannot read `departments` (QA-DB-22), so the dropdown cannot be fed from the DB pre-login | migration 019 lines 23–48; DB test QA-DB-22. DATABASE_HANDOFF §19 documents that department must be set server-side after sign-up, so this is a required integration step, not a DB defect |
| BUG-008 | Medium | Team management | UI limits a team to 4 members (client-side only); DB does not enforce a size limit (DATABASE_HANDOFF §21 item 4) | handoff text; no CHECK/trigger found in migrations 005/006/019 |
| BUG-009 | Medium | Frontend resilience | No `error.js` / `global-error.js` anywhere in `app/`: any render exception shows the default Next error page | `find app -name error.js` returned nothing |
| BUG-010 | Low | Validation | `EMAIL_PATTERN` accepts `a@b..com` | `qa/unit/utils.test.js` (characterisation test) |
| BUG-011 | Low | Repo hygiene | `.gitignore` pattern `.env*` also ignores `.env.example` | `.gitignore` line "`.env*`"; static-audit S14 |
| BUG-012 | Low | Utils | `formatDate("not-a-date")` throws `RangeError` — a malformed API date would crash the whole page | `qa/unit/utils.test.js` |
| BUG-013 | Medium | Auth (PENDING) | "Sign out" is a plain link to `/login`; no session is ended | DashboardSidebar.jsx:78, DashboardNavbar.jsx:139 |
| BUG-014 | Low | Login | "Remember me" checkbox is checked by default and has no effect | `AuthForms.jsx`; test "has a Remember-me checkbox…" |
| BUG-015 | Informational | Docs | AuthForms.jsx comment suggests sending `role: "student"` in signUp metadata (DB ignores it — safe — but the comment invites copy-paste of a pattern that must never be trusted) | AuthForms.jsx:14 |
| BUG-016 | Informational | Docs | Agent naming is inconsistent: Cloud 4 prompt calls the DB agent "Cloud 1", DATABASE_HANDOFF says "Cloud 2", FRONTEND_HANDOFF says "Cloud 1 = frontend" | the three documents |

## Suspected / not verified (no browser available)
- SUS-001: Contrast, focus-visible and screen-reader behaviour (not testable without a browser; handoff says not audited).
- SUS-002: Dashboard preview role-switch lag and cursor glow on real hardware (reported by Cloud 1's TESTING_REPORT; not reproduced by QA).
- SUS-003: Supabase default minimum password length may be 6 (config.toml sets no `minimum_password_length`), weaker than the UI's 8-character rule. Verify on the real project.
- SUS-004: Cloud 1's claim of no overflow at 6 widths and no console errors was **not re-verified** by QA.

## Design observations (not defects)
- GEMINI.md demands "zero mock data" and a slate sidebar; the frontend deliberately uses mock data and a navy theme (documented override in FRONTEND_HANDOFF). Every write action calls `demoAction` ("preview only"); success messages observed in tests do not claim persistence.
- `DB zip` also contains an older frontend scaffold (`app/`, `components/ui/{Button,Logo,Reveal}.jsx`, `lib/`). Merging it over the real frontend would overwrite files. Cloud 5 should take only `supabase/` and the three DATABASE_*.md files.
