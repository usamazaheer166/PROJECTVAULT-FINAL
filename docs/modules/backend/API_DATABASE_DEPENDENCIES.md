# API ↔ Database Dependencies

Verified from `supabase/migrations`: **16 tables, 28 migrations**, two private buckets. Nothing was added or altered in `supabase/` (unmodified copy of Cloud 1's package is included for convenience).

## Tables used
`profiles`, `departments`, `academic_sessions`, `teams`, `team_members`, `projects`, `proposal_revisions`, `proposal_reviews`, `supervisor_assignments`, `milestones`, `submissions`, `documents`, `feedback`, `evaluations`, `notifications`; view `v_project_final_marks`. `audit_logs` is **not** accessed (admin-read only; DB triggers write it).

## RPCs called
`admin_set_user_role(p_user_id,p_role)`, `admin_set_account_status(p_user_id,p_status)`, `admin_update_profile_details(p_user_id,p_department_id,p_registration_number)`, `assign_supervisor(p_project_id,p_supervisor_id)`, `transfer_team_leadership(p_team_id,p_new_leader)`, `find_student_by_registration(p_registration_number)`, `mark_overdue_milestones()` and `notify_upcoming_milestone_deadlines(p_days_ahead)` (service role, cron only).

## Storage
`project-documents` (private, 25 MB, no zip) and `project-submissions` (private, 50 MB). Path `<project_id>/<submission_id|general>/<file_name>`; `file_name` = last path segment (DB CHECK). Names are made unique with an 8-hex suffix (`report-1a2b3c4d.pdf`) because uploads never overwrite; the original base name is preserved in front of the suffix.

## Behaviour owned by the database (API relies on it)
Proposal/project/milestone/submission lifecycle triggers; revision snapshots on submit; reviewer stamping; milestone → `submitted` on student submission; evaluation revisioning (`supersedes_id`, `is_current`); feedback validation (active assigned supervisor); students see evaluations only when released; **all notifications** (proposal decisions, assignments, milestones, feedback, submissions, released evaluations); audit rows.

## Gaps and recommended additions (for Cloud 1 — not invented here)
| # | Gap | Current API behaviour | Recommended |
|---|---|---|---|
| 1 | No atomic proposal review | review insert then status update; retry-safe, `REVIEW_PARTIAL` on failure | RPC `review_proposal(project, decision, comments)` |
| 2 | No atomic team creation | team insert then leader insert; `TEAM_PARTIAL` + `claim-leadership` recovery | RPC `create_team_with_leader` |
| 3 | No atomic submission review | submission → milestone → feedback; failures in steps 2–3 returned as `meta.warnings` | RPC `review_submission` |
| 4 | Evaluation rubric breakdown not stored (schema has `marks_obtained`/`total_marks` only) | rubric `scores` summed to a total of 100; breakdown discarded | add per-criterion columns or a `scores jsonb` |
| 5 | Evaluation "draft" does not exist | no draft endpoint; create then release | optional `status` column |
| 6 | Milestone `weight` missing | progress = average `completion_percentage` | add `weight` |
| 7 | Supervisor `capacity` / designation / expertise missing | no capacity enforcement | add columns if the UI bars must be real |
| 8 | Team size limit not in DB | optional env `TEAM_MAX_MEMBERS` | add a trigger if a limit is a business rule |
| 9 | Lookup of students only by registration number | frontend invite-by-email must change to registration number | RPC `find_student_by_email` if email is required |
| 10 | No contact-message table | `/api/contact` not provided | add table + insert policy |
| 11 | No activity feed table | dashboards use recent submissions/feedback | optional `activity` view |
| 12 | Aggregates run as many head-count queries | fine for small data | views/RPC for department/session/status stats |
| 13 | Embedded selects assume default FK constraint names | — | confirm on first run (e.g. `team_members_student_id_fkey`, `feedback_supervisor_id_fkey`, `documents_uploaded_by_fkey`, `evaluations_evaluator_id_fkey`, `submissions_submitted_by_fkey`, `supervisor_assignments_supervisor_id_fkey`, `proposal_reviews_reviewer_id_fkey`, `projects_assigned_supervisor_id_fkey`) |
| 14 | Role mapping (frontend student/supervisor/admin ↔ `user/worker/admin`) | implemented in docs/mapping only | confirmed consistent with migrations |
| 15 | Public department list for registration (pre-auth) | `/api/departments` requires auth | public read policy / RPC (Cloud 1/2) |
