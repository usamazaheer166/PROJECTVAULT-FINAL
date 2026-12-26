-- =============================================================================
-- 023  RPC functions (public schema => callable through the Data API)
-- =============================================================================
-- Only operations that cannot be expressed safely as plain table writes live here.
-- Every function authorises with auth.uid() itself; none accepts a "who am I" argument.
-- EXECUTE is revoked from PUBLIC/anon and granted selectively in migration 024.

-- ---- admin profile management --------------------------------------------------------------
create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can change roles' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('admin', 'worker', 'user') then
    raise exception 'invalid role %', p_role using errcode = '22023';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'admins cannot change their own role' using errcode = '42501';
  end if;

  select * into v_row from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile % not found', p_user_id using errcode = 'P0002';
  end if;
  if v_row.role = p_role then
    return v_row;
  end if;
  if v_row.role = 'user' and exists (select 1 from public.team_members where student_id = p_user_id) then
    raise exception 'student has team history; role cannot be changed (create a new account instead)' using errcode = '23514';
  end if;
  if v_row.role = 'worker' and exists (
       select 1 from public.supervisor_assignments where supervisor_id = p_user_id and assignment_status = 'active') then
    raise exception 'supervisor still has active assignments; reassign them first' using errcode = '23514';
  end if;

  update public.profiles set role = p_role where id = p_user_id returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.admin_set_account_status(p_user_id uuid, p_status text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can change account status' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('active', 'pending', 'suspended', 'deactivated') then
    raise exception 'invalid account status %', p_status using errcode = '22023';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'admins cannot change their own account status' using errcode = '42501';
  end if;
  update public.profiles set account_status = p_status where id = p_user_id returning * into v_row;
  if not found then
    raise exception 'profile % not found', p_user_id using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

create or replace function public.admin_update_profile_details(
  p_user_id uuid, p_department_id uuid, p_registration_number text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can update department/registration details' using errcode = '42501';
  end if;
  update public.profiles
     set department_id = p_department_id,
         registration_number = nullif(btrim(p_registration_number), '')
   where id = p_user_id
   returning * into v_row;
  if not found then
    raise exception 'profile % not found', p_user_id using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

-- ---- supervisor assignment (atomic reassignment keeping history) -----------------------------
create or replace function public.assign_supervisor(p_project_id uuid, p_supervisor_id uuid)
returns public.supervisor_assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.supervisor_assignments;
  v_new      public.supervisor_assignments;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can assign supervisors' using errcode = '42501';
  end if;

  perform 1 from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'project % not found', p_project_id using errcode = 'P0002';
  end if;

  select * into v_existing from public.supervisor_assignments
   where project_id = p_project_id and assignment_status = 'active';
  if found then
    if v_existing.supervisor_id = p_supervisor_id then
      return v_existing;
    end if;
    update public.supervisor_assignments set assignment_status = 'reassigned' where id = v_existing.id;
  end if;

  insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by)
  values (p_project_id, p_supervisor_id, auth.uid())
  returning * into v_new;
  return v_new;
end;
$$;

-- ---- team leadership transfer ---------------------------------------------------------------------
create or replace function public.transfer_team_leadership(p_team_id uuid, p_new_leader uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (private.is_admin() or private.is_team_leader(p_team_id)) then
    raise exception 'only the team leader or an admin can transfer leadership' using errcode = '42501';
  end if;
  if not exists (select 1 from public.team_members
                 where team_id = p_team_id and student_id = p_new_leader and status = 'active') then
    raise exception 'new leader must be an active member of the team' using errcode = '23514';
  end if;

  -- demote first: the "one active leader" unique index is checked per statement
  update public.team_members set member_role = 'member'
   where team_id = p_team_id and member_role = 'leader' and status = 'active' and student_id <> p_new_leader;
  update public.team_members set member_role = 'leader'
   where team_id = p_team_id and student_id = p_new_leader and status = 'active';
end;
$$;

-- ---- student lookup for team invitations -----------------------------------------------------------
-- Students cannot browse other profiles (RLS). This returns the minimum needed to invite a
-- classmate: exact registration number match, same department, active students only.
create or replace function public.find_student_by_registration(p_registration_number text)
returns table (id uuid, full_name text, registration_number text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.app_role() is null or private.app_role() not in ('user', 'admin') then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.registration_number
    from public.profiles p
    where p.role = 'user'
      and p.account_status = 'active'
      and p.registration_number = btrim(p_registration_number)
      and (private.is_admin() or p.department_id = private.my_department_id());
end;
$$;

-- ---- scheduled jobs (service role only; call from pg_cron / Edge Function / Vercel cron) --------------
create or replace function public.mark_overdue_milestones()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with upd as (
    update public.milestones m
       set milestone_status = 'overdue'
     where m.due_date < current_date
       and m.milestone_status in ('pending', 'in_progress', 'revision_requested')
       and exists (select 1 from public.projects pr
                   where pr.id = m.project_id and pr.project_status in ('approved', 'in_progress', 'under_review'))
    returning m.id, m.project_id, m.milestone_title
  ), n as (
    insert into public.notifications (recipient_id, notification_type, title, message, related_project_id, related_milestone_id)
    select r.recipient_id, 'milestone_deadline', 'Milestone overdue',
           'Milestone "' || u.milestone_title || '" is past its due date.', u.project_id, u.id
    from upd u
    cross join lateral (
      select tm.student_id as recipient_id
        from public.projects pr join public.team_members tm on tm.team_id = pr.team_id and tm.status = 'active'
       where pr.id = u.project_id
      union
      select pr.assigned_supervisor_id from public.projects pr
       where pr.id = u.project_id and pr.assigned_supervisor_id is not null
    ) r
    returning 1
  )
  select count(*) into v_count from upd;
  return v_count;
end;
$$;

create or replace function public.notify_upcoming_milestone_deadlines(p_days_ahead integer default 3)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.notifications (recipient_id, notification_type, title, message, related_project_id, related_milestone_id)
  select r.recipient_id, 'milestone_deadline', 'Milestone due soon',
         'Milestone "' || m.milestone_title || '" is due on ' || m.due_date::text || '.', m.project_id, m.id
  from public.milestones m
  cross join lateral (
    select tm.student_id as recipient_id
      from public.projects pr join public.team_members tm on tm.team_id = pr.team_id and tm.status = 'active'
     where pr.id = m.project_id
    union
    select pr.assigned_supervisor_id from public.projects pr
     where pr.id = m.project_id and pr.assigned_supervisor_id is not null
  ) r
  where m.due_date between current_date and current_date + greatest(p_days_ahead, 0)
    and m.milestone_status in ('pending', 'in_progress', 'revision_requested')
    and exists (select 1 from public.projects pr
                where pr.id = m.project_id and pr.project_status in ('approved', 'in_progress', 'under_review'))
    -- at most one reminder per milestone/recipient per day
    and not exists (select 1 from public.notifications n
                    where n.related_milestone_id = m.id and n.recipient_id = r.recipient_id
                      and n.notification_type = 'milestone_deadline' and n.created_at::date = current_date);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
