# CHANGELOG — ProjectVault database (Cloud 1 audit)

Baseline: 28 migrations / 16 tables / 331 assertions (PGlite). Result: **37 migrations / 16 tables + 4 views / 461 assertions**. No historical migration was edited, no table recreated, no existing test removed; every item below is a new migration (or a documentation/config/seed change).

## Added migrations
| Migration | Change | Reason (actual defect or gap) |
|---|---|---|
| `20261216000029_profile_provisioning_department` | `handle_new_user()` also copies `department_id` from sign-up metadata when it is an active department | Register form's `department` could not be saved (guarded column) → new students had `department_id = NULL` and could not create teams |
| `…030_supervisor_profile_fields` | `profiles.designation`, `expertise text[]`, `supervision_capacity`; guard trigger extended; RPC `admin_update_supervisor_details` | Admin "Add supervisor" form and assignment load bars need persistent values |
| `…031_evaluation_criteria_scores` | `evaluations.criteria_scores jsonb` (+ validity check Σ = `marks_obtained`, immutable) | Six-criterion rubric (15/20/30/15/10/10) in `EvaluationForm` could not be persisted |
| `…032_allow_mp4_submissions` | `video/mp4` in `documents_mime_check` and `project-submissions` bucket; CHECK keeps mp4 out of `project-documents` | Submission uploader accepts `.mp4`; DB/Storage rejected it |
| `…033_milestone_weight_and_team_size` | `milestones.weight_percentage` (0–100, Σ ≤ 100 trigger); max-4 active team members trigger | UI shows milestone weights/weighted progress; team size rule existed only in the UI |
| `…034_workflow_rpcs` | `create_team`, `review_proposal`, `review_submission` (SECURITY INVOKER), `find_student_by_email` | PostgREST cannot run multi-statement transactions; UI invites teammates by e-mail but only a registration-number lookup existed |
| `…035_dashboard_views` | `v_project_overview`, `v_project_activity`, `v_supervisor_load` (security_invoker) | Dashboards need derived status/progress/delay, a role-safe activity feed and supervisor load; `audit_logs` is admin-only |
| `…036_suspended_users_profile_visibility` | `can_view_profile()` requires an active caller except for the caller's own row | **Security:** suspended/deactivated users could still read profile rows (name, e-mail, phone, reg. no.) of teammates and supervisor — found by the new suspended-user probe |
| `…037_suspended_users_notifications` | notification SELECT/UPDATE/DELETE policies require an active account | **Security:** suspended users could still read their notification feed — found by the same probe |

## Other changes
* `supabase/config.toml`: `minimum_password_length = 8`, `password_requirements = "letters_digits"` (matches the register form); comment path updated.
* `supabase/seed/01_dev_reference_data.sql`: + Data Science (DS), Textile Engineering (TE) (listed by the frontend).
* `.env.example`: + `CRON_SECRET` placeholder.
* Tests: new `supabase/tests/sql/06_integration_additions.sql` (130 assertions); `supabase/tests/runner/introspect.mjs` (schema dump for docs); `tests/README.md`, `tests/TEST_REPORT.md` updated.
* Docs moved to `docs/` and updated/created: DATABASE_HANDOFF, DATABASE_ERD (regenerated from the live schema, with `gen_erd.py`), DATABASE_SECURITY, FRONTEND_DATABASE_COMPATIBILITY, DATABASE_FUNCTION_CONTRACT, AUTH_INTEGRATION_CONTRACT, API_DATABASE_CONTRACT, DATABASE_TEST_REPORT, DATABASE_SETUP.
* Previous "known limitation 4: team size limits are not enforced" is **resolved** (033).

## Deliberately NOT changed
Table set, roles, lifecycle machines, RLS design, storage layout, existing RPC names/signatures; frontend files (untouched); no API route handlers or auth code were written; no contact-form table was added; `supervision_capacity` is not enforced.

## Known limitations
See DATABASE_HANDOFF.md §8 and DATABASE_SECURITY.md §10 (chiefly: not run on a real Supabase stack).
