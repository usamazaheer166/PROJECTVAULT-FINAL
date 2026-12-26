-- =============================================================================
-- 018  Role + relationship helper functions (used by RLS policies and triggers)
-- =============================================================================
-- Why SECURITY DEFINER here?
--   RLS policies on table A often need to look at table B (e.g. "is the caller a
--   member of this project's team?"). If those lookups ran with the caller's
--   rights they would themselves be filtered by RLS and could recurse infinitely.
--   These helpers are tiny, read-only, STABLE, pinned to search_path = '' and
--   always derive identity from auth.uid() - they never accept a user id from
--   the caller for authorization decisions about "me".

-- ---- generic -----------------------------------------------------------------
create or replace function private.safe_uuid(p_text text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_text::uuid;
exception when others then
  return null;
end;
$$;

-- True for server-side callers: SQL editor / migrations (postgres), service role key.
-- Client JWTs run as `authenticated` / `anon`, never as these roles.
create or replace function private.is_trusted_caller()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user in ('postgres', 'supabase_admin', 'service_role');
$$;

-- ---- identity ----------------------------------------------------------------
-- Role of the calling user, or NULL when not logged in / no profile / not active.
create or replace function private.app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.account_status = 'active';
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() = 'admin', false); $$;

create or replace function private.is_worker()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() = 'worker', false); $$;

create or replace function private.is_student()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() = 'user', false); $$;

create or replace function private.my_department_id()
returns uuid language sql stable security definer set search_path = ''
as $$ select p.department_id from public.profiles p where p.id = auth.uid(); $$;

-- ---- teams -------------------------------------------------------------------
-- Active membership.
create or replace function private.is_active_team_member(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1 from public.team_members tm
    where tm.team_id = p_team_id and tm.student_id = auth.uid() and tm.status = 'active');
$$;

-- Read access to a team: active OR historical ('left') members. 'removed' members lose access.
create or replace function private.is_team_member_read(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1 from public.team_members tm
    where tm.team_id = p_team_id and tm.student_id = auth.uid() and tm.status in ('active', 'left'));
$$;

create or replace function private.is_team_leader(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1 from public.team_members tm
    where tm.team_id = p_team_id and tm.student_id = auth.uid()
      and tm.member_role = 'leader' and tm.status = 'active');
$$;

create or replace function private.is_team_creator(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.teams t where t.id = p_team_id and t.created_by = auth.uid());
$$;

create or replace function private.team_has_members(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.team_members tm where tm.team_id = p_team_id); $$;

-- Supervisor (worker) assigned to any live-or-finished project of this team.
create or replace function private.is_team_supervisor_read(p_team_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'worker', false) and exists (
    select 1
    from public.projects pr
    join public.supervisor_assignments a on a.project_id = pr.id
    where pr.team_id = p_team_id
      and a.supervisor_id = auth.uid()
      and a.assignment_status in ('active', 'completed'));
$$;

-- ---- projects ----------------------------------------------------------------
-- WRITE-grade supervision: only the ACTIVE assignee.
create or replace function private.is_project_supervisor(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'worker', false) and exists (
    select 1 from public.supervisor_assignments a
    where a.project_id = p_project_id and a.supervisor_id = auth.uid() and a.assignment_status = 'active');
$$;

-- READ-grade supervision: active, or finished ('completed') assignments. Reassigned/revoked supervisors lose access.
create or replace function private.is_project_supervisor_read(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'worker', false) and exists (
    select 1 from public.supervisor_assignments a
    where a.project_id = p_project_id and a.supervisor_id = auth.uid()
      and a.assignment_status in ('active', 'completed'));
$$;

create or replace function private.is_active_project_member(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1
    from public.projects pr
    join public.team_members tm on tm.team_id = pr.team_id
    where pr.id = p_project_id and tm.student_id = auth.uid() and tm.status = 'active');
$$;

create or replace function private.is_project_member_read(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1
    from public.projects pr
    join public.team_members tm on tm.team_id = pr.team_id
    where pr.id = p_project_id and tm.student_id = auth.uid() and tm.status in ('active', 'left'));
$$;

create or replace function private.is_project_leader(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.app_role() = 'user', false) and exists (
    select 1
    from public.projects pr
    join public.team_members tm on tm.team_id = pr.team_id
    where pr.id = p_project_id and tm.student_id = auth.uid()
      and tm.member_role = 'leader' and tm.status = 'active');
$$;

create or replace function private.can_read_project(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
      or private.is_project_member_read(p_project_id)
      or private.is_project_supervisor_read(p_project_id);
$$;

create or replace function private.project_is_open(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.projects pr
                 where pr.id = p_project_id and pr.project_status not in ('rejected', 'cancelled', 'completed'));
$$;

-- Students may attach files to a submission only while it is still 'submitted' (not yet reviewed).
create or replace function private.submission_accepts_documents(p_submission_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.submissions s
                 where s.id = p_submission_id and s.submission_status = 'submitted');
$$;

-- ---- profiles ----------------------------------------------------------------
-- Who may SEE a profile row: self, admins, teammates, supervisors of the student's project,
-- and students of the supervisor's project. Everyone else: no.
create or replace function private.can_view_profile(p_profile_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    p_profile_id = auth.uid()
    or private.is_admin()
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
        and tm.student_id = auth.uid() and tm.status in ('active', 'left'));
$$;

-- ---- storage path helpers ----------------------------------------------------
-- Object names follow  <project_id>/<general | submission_id>/<file_name>  (see documents CHECK).
create or replace function private.storage_path_project(p_name text)
returns uuid language sql immutable set search_path = ''
as $$ select private.safe_uuid(split_part(p_name, '/', 1)); $$;

create or replace function private.can_read_storage_object(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_bucket in ('project-documents', 'project-submissions')
     and private.storage_path_project(p_name) is not null
     and private.can_read_project(private.storage_path_project(p_name));
$$;

create or replace function private.can_upload_storage_object(p_bucket text, p_name text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  v_project uuid := private.storage_path_project(p_name);
  v_seg2    text := split_part(p_name, '/', 2);
  v_sub     uuid;
begin
  if v_project is null or p_bucket not in ('project-documents', 'project-submissions') then
    return false;
  end if;
  -- exactly 3 path segments: <project>/<general|submission>/<file>
  if array_length(string_to_array(p_name, '/'), 1) is distinct from 3 or split_part(p_name, '/', 3) = '' then
    return false;
  end if;
  if not private.project_is_open(v_project) then
    return false;
  end if;

  if p_bucket = 'project-documents' then
    if v_seg2 <> 'general' then return false; end if;
    return private.is_admin() or private.is_project_supervisor(v_project) or private.is_active_project_member(v_project);
  end if;

  -- project-submissions: second segment must be an existing submission of this project
  v_sub := private.safe_uuid(v_seg2);
  if v_sub is null or not exists (select 1 from public.submissions s where s.id = v_sub and s.project_id = v_project) then
    return false;
  end if;
  return private.is_admin()
      or private.is_project_supervisor(v_project)
      or (private.is_active_project_member(v_project) and private.submission_accepts_documents(v_sub));
end;
$$;

create or replace function private.can_delete_storage_object(p_bucket text, p_name text, p_owner_id text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_bucket in ('project-documents', 'project-submissions')
     and private.storage_path_project(p_name) is not null
     and (
       private.is_admin()
       or (
         p_owner_id is not null and p_owner_id = auth.uid()::text
         and private.project_is_open(private.storage_path_project(p_name))
         and (p_bucket = 'project-documents'
              or private.submission_accepts_documents(private.safe_uuid(split_part(p_name, '/', 2))))
       )
     );
$$;

-- ---- notification helpers (used by trigger functions) -------------------------
create or replace function private.notify_user(
  p_recipient uuid, p_type text, p_title text, p_message text,
  p_project uuid default null, p_submission uuid default null, p_milestone uuid default null)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications (recipient_id, notification_type, title, message,
                                    related_project_id, related_submission_id, related_milestone_id)
  select p_recipient, p_type, p_title, p_message, p_project, p_submission, p_milestone
  where p_recipient is not null;
$$;

create or replace function private.notify_project_team(
  p_project uuid, p_type text, p_title text, p_message text,
  p_submission uuid default null, p_milestone uuid default null, p_exclude uuid default null)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications (recipient_id, notification_type, title, message,
                                    related_project_id, related_submission_id, related_milestone_id)
  select tm.student_id, p_type, p_title, p_message, p_project, p_submission, p_milestone
  from public.projects pr
  join public.team_members tm on tm.team_id = pr.team_id and tm.status = 'active'
  where pr.id = p_project
    and tm.student_id is distinct from p_exclude;
$$;
