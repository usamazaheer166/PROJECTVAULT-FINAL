-- =============================================================================
-- 019  Triggers: updated_at, profile provisioning, profile/team guards
-- =============================================================================

-- ---- updated_at on every table that has the column ---------------------------
do $$
declare t text;
begin
  foreach t in array array['departments','academic_sessions','profiles','teams','projects',
                           'milestones','submissions','feedback','evaluations']
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function private.set_updated_at()', t);
  end loop;
end $$;

-- ---- Profile provisioning contract (auth.users -> profiles) -------------------
-- SAFE DEFAULT. Cloud 3 (auth) may extend it but must keep these rules:
--   * role is ALWAYS 'user' for self-registration; auth metadata is user-controlled and is NEVER used for role
--   * promotion to worker/admin happens only via public.admin_set_user_role() or the service role
--   * users without an email (phone/anonymous auth) get NO profile and therefore NO access (fail closed)
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or btrim(new.email) = '' then
    return new;
  end if;

  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    btrim(new.email),
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), ''), 200)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Keep profiles.email aligned with auth.users.email (email change flow).
create or replace function private.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and btrim(new.email) <> '' then
    update public.profiles set email = btrim(new.email)
    where id = new.id and email is distinct from btrim(new.email);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_profile_email();

-- ---- profiles: privileged columns are read-only for client sessions ----------
-- Defence in depth on top of column-level GRANTs: even if a GRANT or policy is
-- loosened by mistake, role/status/email/department/registration cannot be changed
-- by an `authenticated` session. Admins use the admin_* RPCs (SECURITY DEFINER,
-- which run as the table owner and are therefore "trusted" here).
create or replace function private.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() then
    return new;
  end if;

  if new.id                  is distinct from old.id
     or new.role             is distinct from old.role
     or new.account_status   is distinct from old.account_status
     or new.email            is distinct from old.email
     or new.department_id    is distinct from old.department_id
     or new.registration_number is distinct from old.registration_number
     or new.created_at       is distinct from old.created_at then
    raise exception 'profiles: role, account_status, email, department, registration number and id cannot be changed directly'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_profile_update
  before update on public.profiles
  for each row execute function private.guard_profile_update();

-- ---- teams --------------------------------------------------------------------
create or replace function private.validate_team()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_dept_status text;
  v_session_status text;
begin
  if tg_op = 'INSERT' or new.created_by is distinct from old.created_by then
    select role into v_role from public.profiles where id = new.created_by;
    if v_role is distinct from 'user' then
      raise exception 'teams.created_by must be a student (role user)' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'INSERT' then
    select status into v_dept_status from public.departments where id = new.department_id;
    select status into v_session_status from public.academic_sessions where id = new.academic_session_id;
    if v_dept_status is distinct from 'active' then
      raise exception 'teams: department is not active' using errcode = '23514';
    end if;
    if v_session_status not in ('upcoming', 'current') then
      raise exception 'teams: academic session is not open for new teams' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger validate_team
  before insert or update of created_by on public.teams
  for each row execute function private.validate_team();

-- Non-admin team leaders may only rename the team.
create or replace function private.guard_team_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() or private.is_admin() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.team_code is distinct from old.team_code
     or new.department_id is distinct from old.department_id
     or new.academic_session_id is distinct from old.academic_session_id
     or new.created_by is distinct from old.created_by
     or new.status is distinct from old.status
     or new.created_at is distinct from old.created_at then
    raise exception 'teams: only the team name can be changed by team leaders' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_team_update
  before update on public.teams
  for each row execute function private.guard_team_update();

-- ---- team_members -------------------------------------------------------------
create or replace function private.validate_team_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_student_dept uuid;
  v_team record;
begin
  -- left_at is derived from status (keeps the CHECK satisfiable for every caller)
  if new.status = 'active' then
    new.left_at := null;
  else
    new.left_at := coalesce(new.left_at, now());
  end if;

  if tg_op = 'INSERT' then
    select t.academic_session_id, t.department_id, t.status
      into v_team
      from public.teams t where t.id = new.team_id;
    if not found then
      raise exception 'team_members: team not found' using errcode = '23503';
    end if;
    new.academic_session_id := v_team.academic_session_id;

    select p.role, p.department_id into v_role, v_student_dept
      from public.profiles p where p.id = new.student_id;
    if v_role is distinct from 'user' then
      raise exception 'team_members: only students (role user) can be team members' using errcode = '23514';
    end if;
    if v_student_dept is not null and v_student_dept <> v_team.department_id then
      raise exception 'team_members: student belongs to a different department than the team' using errcode = '23514';
    end if;
    if new.status = 'active' and v_team.status not in ('forming', 'active') then
      raise exception 'team_members: team is % and cannot accept new active members', v_team.status using errcode = '23514';
    end if;
  else
    -- identity of a membership row never changes
    if new.team_id is distinct from old.team_id
       or new.student_id is distinct from old.student_id
       or new.academic_session_id is distinct from old.academic_session_id then
      raise exception 'team_members: team, student and session are immutable' using errcode = '23514';
    end if;
    if new.status = 'active' and old.status <> 'active' then
      select t.status into v_team from public.teams t where t.id = new.team_id;
      if v_team.status not in ('forming', 'active') then
        raise exception 'team_members: team is % and cannot re-activate members', v_team.status using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger validate_team_member
  before insert or update on public.team_members
  for each row execute function private.validate_team_member();

-- Who may change a membership row (RLS only decides row visibility).
create or replace function private.guard_team_member_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() or private.is_admin() then
    return new;
  end if;

  -- everything except status is frozen for non-admins (roles change via transfer_team_leadership())
  if new.member_role is distinct from old.member_role or new.joined_at is distinct from old.joined_at then
    raise exception 'team_members: member role can only be changed by an admin or transfer_team_leadership()' using errcode = '42501';
  end if;

  -- a student leaving the team themselves
  if old.student_id = auth.uid() and old.member_role = 'member' and old.status = 'active' and new.status = 'left' then
    return new;
  end if;

  -- the team leader managing OTHER members
  if private.is_team_leader(old.team_id) and old.student_id <> auth.uid() and old.member_role = 'member' then
    if old.status = 'active' and new.status = 'removed' then return new; end if;
    if old.status = 'left'   and new.status = 'active'  then return new; end if;  -- re-invite someone who left
  end if;

  raise exception 'team_members: this membership change is not permitted' using errcode = '42501';
end;
$$;

create trigger guard_team_member_update
  before update on public.team_members
  for each row execute function private.guard_team_member_update();
