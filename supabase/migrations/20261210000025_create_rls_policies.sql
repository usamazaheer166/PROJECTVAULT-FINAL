-- =============================================================================
-- 025  Row Level Security policies
-- =============================================================================
-- Conventions
--   * Identity always comes from auth.uid(); wrapped as (select auth.uid()) so Postgres caches it per statement.
--   * Cross-table checks go through private.* SECURITY DEFINER helpers (no policy recursion).
--   * Policies are PERMISSIVE and additive; every table lists SELECT/INSERT/UPDATE/DELETE explicitly.
--     A command with no policy is denied.
--   * Column-level rules live in GRANTs + guard triggers (see migrations 019-021, 024).

-- ---- departments ------------------------------------------------------------------------
create policy departments_select on public.departments for select to authenticated
  using (status = 'active' or (select private.is_admin()));
create policy departments_insert on public.departments for insert to authenticated
  with check ((select private.is_admin()));
create policy departments_update on public.departments for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy departments_delete on public.departments for delete to authenticated
  using ((select private.is_admin()));

-- ---- academic_sessions --------------------------------------------------------------------
create policy academic_sessions_select on public.academic_sessions for select to authenticated
  using (status <> 'archived' or (select private.is_admin()));
create policy academic_sessions_insert on public.academic_sessions for insert to authenticated
  with check ((select private.is_admin()));
create policy academic_sessions_update on public.academic_sessions for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy academic_sessions_delete on public.academic_sessions for delete to authenticated
  using ((select private.is_admin()));

-- ---- profiles -----------------------------------------------------------------------------
-- No INSERT/DELETE policies: profiles are provisioned by the auth trigger / service role.
create policy profiles_select on public.profiles for select to authenticated
  using (private.can_view_profile(id));
-- Own row only; the column GRANT limits this to full_name / phone / avatar_url.
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---- teams ---------------------------------------------------------------------------------
create policy teams_select on public.teams for select to authenticated
  using ((select private.is_admin())
         or created_by = (select auth.uid())
         or private.is_team_member_read(id)
         or private.is_team_supervisor_read(id));
-- A student creates a team for THEIR OWN department, as themselves, in 'forming' state.
create policy teams_insert on public.teams for insert to authenticated
  with check ((select private.is_admin())
              or ((select private.is_student())
                  and created_by = (select auth.uid())
                  and status = 'forming'
                  and department_id = (select private.my_department_id())));
create policy teams_update on public.teams for update to authenticated
  using ((select private.is_admin()) or private.is_team_leader(id))
  with check ((select private.is_admin()) or private.is_team_leader(id));
create policy teams_delete on public.teams for delete to authenticated
  using ((select private.is_admin()));

-- ---- team_members ----------------------------------------------------------------------------
create policy team_members_select on public.team_members for select to authenticated
  using ((select private.is_admin())
         or student_id = (select auth.uid())
         or private.is_team_member_read(team_id)
         or private.is_team_supervisor_read(team_id));
-- Insert paths: (1) admin; (2) the team creator bootstraps themselves as the first (leader) member;
-- (3) the active leader adds ordinary members. Nobody can add themselves to someone else's team.
create policy team_members_insert on public.team_members for insert to authenticated
  with check ((select private.is_admin())
              or (student_id = (select auth.uid())
                  and member_role = 'leader' and status = 'active'
                  and private.is_team_creator(team_id)
                  and not private.team_has_members(team_id))
              or (member_role = 'member' and status = 'active' and private.is_team_leader(team_id)));
-- Row-level scope only; exactly which transitions are allowed is enforced by guard_team_member_update.
create policy team_members_update on public.team_members for update to authenticated
  using ((select private.is_admin()) or student_id = (select auth.uid()) or private.is_team_leader(team_id))
  with check ((select private.is_admin()) or student_id = (select auth.uid()) or private.is_team_leader(team_id));
-- No DELETE policy: membership history is permanent (leave/remove = status change).

-- ---- projects ---------------------------------------------------------------------------------
create policy projects_select on public.projects for select to authenticated
  using (private.can_read_project(id));
create policy projects_insert on public.projects for insert to authenticated
  with check ((select private.is_admin())
              or (created_by = (select auth.uid())
                  and private.is_team_leader(team_id)
                  and proposal_status = 'draft' and project_status = 'draft'
                  and assigned_supervisor_id is null));
-- Who: admin, the ACTIVE supervisor, or the team leader while the proposal is editable.
-- What exactly may change (content vs status vs planning fields): guard_project_update.
create policy projects_update on public.projects for update to authenticated
  using ((select private.is_admin())
         or private.is_project_supervisor(id)
         or (private.is_project_leader(id) and proposal_status in ('draft', 'revision_requested')))
  with check ((select private.is_admin())
              or private.is_project_supervisor(id)
              or private.is_project_leader(id));
-- Deleting is only for never-submitted drafts (or admins).
create policy projects_delete on public.projects for delete to authenticated
  using ((select private.is_admin())
         or (private.is_project_leader(id) and project_status = 'draft' and proposal_revision = 0));

-- ---- proposal_revisions / proposal_reviews --------------------------------------------------------
create policy proposal_revisions_select on public.proposal_revisions for select to authenticated
  using (private.can_read_project(project_id));

create policy proposal_reviews_select on public.proposal_reviews for select to authenticated
  using (private.can_read_project(project_id));
create policy proposal_reviews_insert on public.proposal_reviews for insert to authenticated
  with check (reviewer_id = (select auth.uid())
              and ((select private.is_admin()) or private.is_project_supervisor(project_id)));

-- ---- supervisor_assignments ------------------------------------------------------------------------
create policy supervisor_assignments_select on public.supervisor_assignments for select to authenticated
  using ((select private.is_admin())
         or supervisor_id = (select auth.uid())
         or private.is_project_member_read(project_id));
create policy supervisor_assignments_insert on public.supervisor_assignments for insert to authenticated
  with check ((select private.is_admin()) and assigned_by = (select auth.uid()));
create policy supervisor_assignments_update on public.supervisor_assignments for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---- milestones --------------------------------------------------------------------------------------
create policy milestones_select on public.milestones for select to authenticated
  using (private.can_read_project(project_id));
create policy milestones_insert on public.milestones for insert to authenticated
  with check (created_by = (select auth.uid())
              and ((select private.is_admin()) or private.is_project_supervisor(project_id)));
create policy milestones_update on public.milestones for update to authenticated
  using ((select private.is_admin()) or private.is_project_supervisor(project_id))
  with check ((select private.is_admin()) or private.is_project_supervisor(project_id));
create policy milestones_delete on public.milestones for delete to authenticated
  using ((select private.is_admin()));

-- ---- submissions ---------------------------------------------------------------------------------------
-- Team members see their TEAM's submissions (shared work); supervisors see their projects'; nobody else.
create policy submissions_select on public.submissions for select to authenticated
  using (private.can_read_project(project_id));
create policy submissions_insert on public.submissions for insert to authenticated
  with check (submitted_by = (select auth.uid())
              and submission_status = 'submitted'
              and private.is_active_project_member(project_id));
-- Review decisions only; content is frozen by guard_submission_update.
create policy submissions_update on public.submissions for update to authenticated
  using ((select private.is_admin()) or private.is_project_supervisor(project_id))
  with check ((select private.is_admin()) or private.is_project_supervisor(project_id));

-- ---- documents -------------------------------------------------------------------------------------------
create policy documents_select on public.documents for select to authenticated
  using (private.can_read_project(project_id));
create policy documents_insert on public.documents for insert to authenticated
  with check (uploaded_by = (select auth.uid())
              and private.project_is_open(project_id)
              and ((select private.is_admin())
                   or private.is_project_supervisor(project_id)
                   or (private.is_active_project_member(project_id)
                       and (submission_id is null or private.submission_accepts_documents(submission_id)))));
create policy documents_delete on public.documents for delete to authenticated
  using ((select private.is_admin())
         or (uploaded_by = (select auth.uid())
             and private.project_is_open(project_id)
             and (submission_id is null or private.submission_accepts_documents(submission_id))));

-- ---- feedback ---------------------------------------------------------------------------------------------
-- Team-wide feedback (student_id IS NULL) is visible to the team; personal feedback only to that student.
create policy feedback_select on public.feedback for select to authenticated
  using ((select private.is_admin())
         or supervisor_id = (select auth.uid())
         or private.is_project_supervisor_read(project_id)
         or (private.is_project_member_read(project_id)
             and (student_id is null or student_id = (select auth.uid()))));
create policy feedback_insert on public.feedback for insert to authenticated
  with check (supervisor_id = (select auth.uid()) and private.is_project_supervisor(project_id));

-- ---- evaluations ---------------------------------------------------------------------------------------------
-- Students only see CURRENT, RELEASED marks for their own project.
create policy evaluations_select on public.evaluations for select to authenticated
  using ((select private.is_admin())
         or evaluator_id = (select auth.uid())
         or private.is_project_supervisor_read(project_id)
         or (released_to_students and is_current and private.is_project_member_read(project_id)));
create policy evaluations_insert on public.evaluations for insert to authenticated
  with check (evaluator_id = (select auth.uid())
              and released_to_students = false
              and ((select private.is_admin()) or private.is_project_supervisor(project_id)));
-- Only the release flag can change (column GRANT + guard trigger); admin or the evaluator.
create policy evaluations_update on public.evaluations for update to authenticated
  using ((select private.is_admin()) or evaluator_id = (select auth.uid()))
  with check ((select private.is_admin()) or evaluator_id = (select auth.uid()));

-- ---- notifications -----------------------------------------------------------------------------------------------
-- No INSERT policy: notifications are created by triggers / trusted server code only.
create policy notifications_select_own on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));

-- ---- audit_logs --------------------------------------------------------------------------------------------------------
-- Admins can read. Nobody can write through the API (no INSERT/UPDATE/DELETE policy or privilege).
create policy audit_logs_select_admin on public.audit_logs for select to authenticated
  using ((select private.is_admin()));
