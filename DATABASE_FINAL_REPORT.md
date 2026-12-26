# ProjectVault — Database Final Report

## 1. Schema Summary

The PostgreSQL schema consists of **38 ordered, forward-only migrations** (`20261210000001` through `20261219000038`) defining **17 public tables**, **3 dashboard/reporting views**, **11 authenticated RPC functions**, lifecycle guard triggers, notification triggers, and private storage policies.

Migrations `001`–`037` were verified byte-for-byte identical to `ProjectVault-database-final.zip`, and migration `038` (`contact_messages`) from Phase 3 is preserved unmodified. No historical migrations were edited.

---

## 2. Tables (17 — All with RLS Enabled)

1. `departments` — Academic departments (`active` | `inactive`)
2. `academic_sessions` — FYP academic cohorts (`upcoming` | `current` | `completed` | `archived`)
3. `profiles` — User accounts linked to `auth.users` (`role ∈ ('admin','worker','user')`, `account_status ∈ ('active','pending','suspended','deactivated')`, supervisor `designation`, `expertise[]`, `supervision_capacity`)
4. `teams` — Student project teams bound to department & current session
5. `team_members` — Active/left/removed memberships (`leader` | `member`; trigger enforces max 4 active members)
6. `projects` — Proposals and active capstones (`project_status`, `proposal_status`, `proposal_revision`)
7. `proposal_revisions` — Immutable snapshots created on each proposal submission
8. `proposal_reviews` — Audit log of supervisor/admin proposal decisions and comments
9. `supervisor_assignments` — Active/completed/reassigned/revoked supervisor history
10. `milestones` — Project checkpoints with `weight_percentage` (trigger enforces sum ≤ 100% per project)
11. `submissions` — Versioned student milestone/project submissions
12. `documents` — Metadata rows pointing to private Storage objects (`file_path` regex + filename CHECK)
13. `feedback` — Append-only supervisor feedback (`supersedes_id` for corrections)
14. `evaluations` — Immutable evaluation revisions with `criteria_scores` JSONB (must sum to `marks_obtained`) and `released_to_students` boolean
15. `notifications` — Trigger-generated notifications per recipient
16. `audit_logs` — Append-only security & workflow audit trail
17. `contact_messages` — Public contact inquiries (migration `038`; admin-only read/status update; zero `anon` privileges)

---

## 3. Views & Atomic RPCs

- **Views**: `v_project_overview` (`ui_status`, weighted `progress`, milestone counts, `is_delayed`), `v_project_activity`, `v_supervisor_load`, `v_project_final_marks`.
- **Authenticated RPCs**: `create_team`, `transfer_team_leadership`, `find_student_by_email`, `find_student_by_registration`, `review_proposal`, `review_submission`, `assign_supervisor`, `admin_set_user_role`, `admin_set_account_status`, `admin_update_profile_details`, `admin_update_supervisor_details`.
- **System/Cron RPCs** (not executable by `authenticated`/`anon`): `mark_overdue_milestones`, `send_deadline_reminders`.

---

## 4. Verification Status

| Suite | Environment | Result |
|---|---|---|
| `npm run test:db` (38 migrations + 7 SQL suites + 2 seeds) | PGlite (local PostgreSQL engine) | **476 / 476 assertions passed, 0 failures** |
| `npm run qa:db` (RLS, grants, SECURITY DEFINER, IDOR probes) | PGlite | **21 / 21 probes passed, 0 failures** |
| Live hosted Supabase verification | Real Supabase project | **BLOCKED** (no `.env.local` credentials supplied in workspace) |
