-- =============================================================================
-- 040  Fix projects_select RLS policy for INSERT ... RETURNING
-- =============================================================================
-- Previously, projects_select called private.can_read_project(id), which queries
-- public.projects inside a STABLE function. In PostgreSQL, STABLE functions see
-- the snapshot taken BEFORE the current INSERT statement begins, so INSERT ...
-- RETURNING failed with 42501 for students even when projects_insert passed.
-- Checking private.is_team_member_read(team_id) directly uses the row's team_id
-- column without re-querying public.projects.

drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects for select to authenticated
  using (private.is_team_member_read(team_id) or private.can_read_project(id));
