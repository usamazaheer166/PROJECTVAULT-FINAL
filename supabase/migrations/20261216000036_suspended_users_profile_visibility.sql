-- =============================================================================
-- 036  Suspended / deactivated users must not see other people's profiles
-- =============================================================================
-- DEFECT (information leak, found by the suspended-user probe in tests/sql/06): can_view_profile() allowed the
-- teammate and supervisor<->student branches WITHOUT checking that the caller's own account is active. A suspended or
-- deactivated student therefore kept read access to the profile rows (full name, e-mail, phone, registration number)
-- of every teammate and of their supervisor, contradicting "suspended users must not retain ordinary access".
-- FIX: only the caller's OWN row stays visible for a non-active account (needed so the login flow can read
-- account_status and show a proper message); every other branch requires private.app_role() IS NOT NULL
-- (i.e. an active account with a profile).
create or replace function private.can_view_profile(p_profile_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    p_profile_id = auth.uid()
    or (
      private.app_role() is not null
      and (
        private.is_admin()
        -- teammate (shares a team with me, I am active/left member)
        or exists (
          select 1
          from public.team_members mine
          join public.team_members theirs on theirs.team_id = mine.team_id
          where mine.student_id = auth.uid() and mine.status in ('active', 'left')
            and theirs.student_id = p_profile_id and theirs.status in ('active', 'left'))
        -- I supervise a project of this student's team
        or exists (
          select 1
          from public.supervisor_assignments a
          join public.projects pr on pr.id = a.project_id
          join public.team_members tm on tm.team_id = pr.team_id
          where a.supervisor_id = auth.uid() and a.assignment_status in ('active', 'completed')
            and tm.student_id = p_profile_id and tm.status in ('active', 'left'))
        -- this profile supervises a project of MY team
        or exists (
          select 1
          from public.supervisor_assignments a
          join public.projects pr on pr.id = a.project_id
          join public.team_members tm on tm.team_id = pr.team_id
          where a.supervisor_id = p_profile_id and a.assignment_status in ('active', 'completed')
            and tm.student_id = auth.uid() and tm.status in ('active', 'left'))
      )
    );
$$;
