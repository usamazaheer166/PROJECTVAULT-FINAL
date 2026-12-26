-- =============================================================================
-- 020  Triggers: project lifecycle, proposal reviews, supervisor assignments
-- =============================================================================
-- Pattern used below:
--   * Guard triggers that decide "who is calling" are SECURITY INVOKER, so
--     current_user / auth.uid() reflect the real caller.
--   * Data lookups they need (which RLS would filter) go through tiny
--     SECURITY DEFINER helpers that take explicit ids.

-- ---- lifecycle maps ------------------------------------------------------------
create or replace function private.proposal_transition_allowed(p_old text, p_new text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select 1 from (values
      ('draft',              'submitted'),
      ('submitted',          'under_review'),
      ('submitted',          'approved'),
      ('submitted',          'rejected'),
      ('submitted',          'revision_requested'),
      ('under_review',       'approved'),
      ('under_review',       'rejected'),
      ('under_review',       'revision_requested'),
      ('revision_requested', 'submitted')
    ) as t(o, n) where t.o = p_old and t.n = p_new);
$$;

-- Manual (post-approval) project transitions. draft/pending_review/approved/rejected are DERIVED from proposal_status.
create or replace function private.project_transition_allowed(p_old text, p_new text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select 1 from (values
      ('draft',          'cancelled'),
      ('pending_review', 'cancelled'),
      ('approved',       'in_progress'),
      ('approved',       'cancelled'),
      ('in_progress',    'under_review'),
      ('in_progress',    'completed'),
      ('in_progress',    'cancelled'),
      ('under_review',   'in_progress'),
      ('under_review',   'completed'),
      ('under_review',   'cancelled')
    ) as t(o, n) where t.o = p_old and t.n = p_new);
$$;

-- ---- definer lookups used by the guards ------------------------------------------
create or replace function private.active_supervisor_id(p_project uuid)
returns uuid language sql stable security definer set search_path = ''
as $$
  select a.supervisor_id from public.supervisor_assignments a
  where a.project_id = p_project and a.assignment_status = 'active';
$$;

create or replace function private.has_matching_review(p_project uuid, p_revision int, p_status text, p_reviewer uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.proposal_reviews r
    where r.project_id = p_project and r.revision_number = p_revision
      and r.review_status = p_status
      and (p_reviewer is null or r.reviewer_id = p_reviewer));
$$;

create or replace function private.has_current_final_evaluation(p_project uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.evaluations e
                 where e.project_id = p_project and e.evaluation_type = 'final' and e.is_current);
$$;

create or replace function private.student_in_team(p_student uuid, p_team uuid, p_active_only boolean)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.team_members tm
                 where tm.team_id = p_team and tm.student_id = p_student
                   and (tm.status = 'active' or (not p_active_only and tm.status = 'left')));
$$;

create or replace function private.snapshot_proposal(
  p_project uuid, p_revision int, p_title text, p_abstract text, p_description text, p_category text, p_by uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.proposal_revisions (project_id, revision_number, project_title, abstract, description, category, submitted_by)
  values (p_project, p_revision, p_title, p_abstract, p_description, p_category, p_by);
$$;

-- ---- projects: INSERT validation ---------------------------------------------------
create or replace function private.validate_project_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The creator must be an active member of the team (admins create on behalf of a team member).
  if not private.student_in_team(new.created_by, new.team_id, true) then
    raise exception 'projects.created_by must be an active member of the team' using errcode = '23514';
  end if;

  if not private.is_trusted_caller()
     and (new.project_status <> 'draft' or new.proposal_status <> 'draft'
          or new.proposal_revision <> 0 or new.assigned_supervisor_id is not null
          or new.actual_completion_date is not null) then
    raise exception 'new projects must start as draft proposals without a supervisor' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger validate_project_insert
  before insert on public.projects
  for each row execute function private.validate_project_insert();

-- ---- projects: UPDATE guard (authorisation + lifecycle) -----------------------------
create or replace function private.guard_project_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_trusted boolean := private.is_trusted_caller();
  v_admin   boolean := false;
  v_sup     boolean := false;
  v_leader  boolean := false;
  v_uid     uuid    := auth.uid();
  v_mapped  text;
begin
  if not v_trusted then
    v_admin  := private.is_admin();
    v_sup    := private.is_project_supervisor(old.id);
    v_leader := private.is_project_leader(old.id);

    if not (v_admin or v_sup or v_leader) then
      raise exception 'projects: not permitted to modify this project' using errcode = '42501';
    end if;
    if old.project_status in ('cancelled', 'rejected') then
      raise exception 'projects: a % project is closed and cannot be modified', old.project_status using errcode = '42501';
    end if;
    if old.project_status = 'completed' and not v_admin then
      raise exception 'projects: a completed project can only be modified by an admin' using errcode = '42501';
    end if;

    -- identity / system-managed columns
    if new.id is distinct from old.id
       or new.project_code           is distinct from old.project_code
       or new.created_by             is distinct from old.created_by
       or new.team_id                is distinct from old.team_id
       or new.department_id          is distinct from old.department_id
       or new.academic_session_id    is distinct from old.academic_session_id
       or new.created_at             is distinct from old.created_at
       or new.proposal_revision      is distinct from old.proposal_revision then
      raise exception 'projects: identity and system-managed columns are read-only' using errcode = '42501';
    end if;

    -- The supervisor cache can only mirror the active assignment (maintained by trigger)
    if new.assigned_supervisor_id is distinct from private.active_supervisor_id(old.id) then
      raise exception 'projects.assigned_supervisor_id is maintained from supervisor_assignments; use assign_supervisor()' using errcode = '42501';
    end if;

    -- proposal content: admin, or the team leader while the proposal is editable
    if (new.project_title, new.abstract, new.description, new.category)
         is distinct from (old.project_title, old.abstract, old.description, old.category) then
      if not (v_admin or (v_leader and old.proposal_status in ('draft', 'revision_requested'))) then
        raise exception 'projects: proposal content can only be edited by the team leader while the proposal is draft or revision_requested' using errcode = '42501';
      end if;
    end if;

    -- planning fields: admin or active supervisor
    if (new.priority, new.start_date, new.expected_completion_date)
         is distinct from (old.priority, old.start_date, old.expected_completion_date) then
      if not (v_admin or v_sup) then
        raise exception 'projects: priority and planning dates are managed by admins and supervisors' using errcode = '42501';
      end if;
    end if;

    if new.actual_completion_date is distinct from old.actual_completion_date
       and new.project_status = old.project_status then
      raise exception 'projects.actual_completion_date is set automatically on completion' using errcode = '42501';
    end if;
  end if;

  -- ---- proposal workflow ----------------------------------------------------------
  if new.proposal_status is distinct from old.proposal_status then
    if not private.proposal_transition_allowed(old.proposal_status, new.proposal_status) then
      raise exception 'projects: invalid proposal transition % -> %', old.proposal_status, new.proposal_status using errcode = '23514';
    end if;

    if not v_trusted then
      if new.proposal_status = 'submitted' then
        if not (v_admin or v_leader) then
          raise exception 'projects: only the team leader or an admin can submit a proposal' using errcode = '42501';
        end if;
      elsif not (v_admin or v_sup) then
        raise exception 'projects: only an admin or the assigned supervisor can review a proposal' using errcode = '42501';
      end if;
    end if;

    -- A decision must be backed by a review row for THIS revision (history is never skipped).
    if new.proposal_status in ('approved', 'rejected', 'revision_requested')
       and not private.has_matching_review(old.id, old.proposal_revision, new.proposal_status,
                                           case when v_trusted then null else v_uid end) then
      raise exception 'projects: insert a matching proposal_reviews row (status %) before changing proposal_status', new.proposal_status
        using errcode = '23514';
    end if;

    v_mapped := case new.proposal_status
                  when 'draft'              then 'draft'
                  when 'submitted'          then 'pending_review'
                  when 'under_review'       then 'pending_review'
                  when 'approved'           then 'approved'
                  when 'rejected'           then 'rejected'
                  when 'revision_requested' then 'draft'
                end;
    if new.project_status is distinct from old.project_status and new.project_status is distinct from v_mapped then
      raise exception 'projects: project_status is derived from proposal_status during the proposal phase' using errcode = '23514';
    end if;
    new.project_status := v_mapped;

    if new.proposal_status = 'submitted' then
      new.proposal_revision := old.proposal_revision + 1;
      perform private.snapshot_proposal(old.id, new.proposal_revision, new.project_title, new.abstract,
                                        new.description, new.category, coalesce(v_uid, new.created_by));
    end if;

  -- ---- delivery workflow ------------------------------------------------------------
  elsif new.project_status is distinct from old.project_status then
    if new.project_status in ('draft', 'pending_review', 'approved', 'rejected') then
      raise exception 'projects: % is derived from proposal_status and cannot be set directly', new.project_status using errcode = '23514';
    end if;
    if not private.project_transition_allowed(old.project_status, new.project_status) then
      raise exception 'projects: invalid status transition % -> %', old.project_status, new.project_status using errcode = '23514';
    end if;

    if not v_trusted then
      if new.project_status = 'cancelled' then
        if not (v_admin or (v_leader and old.project_status = 'draft')) then
          raise exception 'projects: only an admin can cancel a project (leaders may cancel their own draft)' using errcode = '42501';
        end if;
      elsif not (v_admin or v_sup) then
        raise exception 'projects: only an admin or the assigned supervisor can move the project to %', new.project_status using errcode = '42501';
      end if;
    end if;

    if new.project_status = 'in_progress' and old.project_status = 'approved' then
      if new.assigned_supervisor_id is null and private.active_supervisor_id(old.id) is null then
        raise exception 'projects: assign a supervisor before starting the project' using errcode = '23514';
      end if;
      new.start_date := coalesce(new.start_date, current_date);
    end if;

    if new.project_status = 'completed' then
      if not private.has_current_final_evaluation(old.id) then
        raise exception 'projects: a final evaluation is required before completion' using errcode = '23514';
      end if;
      new.actual_completion_date := coalesce(new.actual_completion_date, current_date);
    end if;
  end if;

  return new;
end;
$$;

create trigger guard_project_update
  before update on public.projects
  for each row execute function private.guard_project_update();

-- ---- proposal_reviews ---------------------------------------------------------------
create or replace function private.validate_proposal_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer_role text;
  v_project record;
begin
  select p.role into v_reviewer_role from public.profiles p
   where p.id = new.reviewer_id and p.account_status = 'active';
  if v_reviewer_role is null or v_reviewer_role not in ('admin', 'worker') then
    raise exception 'proposal_reviews: reviewer must be an active admin or supervisor' using errcode = '23514';
  end if;

  select pr.proposal_status, pr.proposal_revision into v_project
    from public.projects pr where pr.id = new.project_id;
  if not found then
    raise exception 'proposal_reviews: project not found' using errcode = '23503';
  end if;
  if v_project.proposal_status not in ('submitted', 'under_review') then
    raise exception 'proposal_reviews: project proposal is % and cannot be reviewed', v_project.proposal_status using errcode = '23514';
  end if;

  if v_reviewer_role = 'worker' and not exists (
       select 1 from public.supervisor_assignments a
       where a.project_id = new.project_id and a.supervisor_id = new.reviewer_id and a.assignment_status = 'active') then
    raise exception 'proposal_reviews: supervisor is not assigned to this project' using errcode = '23514';
  end if;

  if new.revision_number is not null and new.revision_number <> v_project.proposal_revision then
    raise exception 'proposal_reviews: review must reference the current proposal revision (%)', v_project.proposal_revision using errcode = '23514';
  end if;
  new.revision_number := v_project.proposal_revision;
  return new;
end;
$$;

-- NOTE: revision_number is NOT NULL but has no default on purpose; the trigger above fills it
-- (NOT NULL is checked after BEFORE triggers run), so callers may simply omit it.

create trigger validate_proposal_review
  before insert on public.proposal_reviews
  for each row execute function private.validate_proposal_review();

-- ---- supervisor_assignments -----------------------------------------------------------
create or replace function private.validate_supervisor_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_status text;
begin
  if tg_op = 'INSERT' then
    select role into v_role from public.profiles where id = new.supervisor_id and account_status = 'active';
    if v_role is distinct from 'worker' then
      raise exception 'supervisor_assignments: supervisor must be an active worker' using errcode = '23514';
    end if;
    select role into v_role from public.profiles where id = new.assigned_by and account_status = 'active';
    if v_role is distinct from 'admin' then
      raise exception 'supervisor_assignments: assigned_by must be an active admin' using errcode = '23514';
    end if;
    select project_status into v_status from public.projects where id = new.project_id;
    if v_status in ('rejected', 'cancelled', 'completed') then
      raise exception 'supervisor_assignments: cannot assign a supervisor to a % project', v_status using errcode = '23514';
    end if;
  else
    if new.project_id is distinct from old.project_id
       or new.supervisor_id is distinct from old.supervisor_id
       or new.assigned_by is distinct from old.assigned_by
       or new.assigned_at is distinct from old.assigned_at then
      raise exception 'supervisor_assignments: only the status can change' using errcode = '23514';
    end if;
    if old.assignment_status <> 'active' and new.assignment_status is distinct from old.assignment_status then
      raise exception 'supervisor_assignments: a closed assignment cannot be changed' using errcode = '23514';
    end if;
    if new.assignment_status <> 'active' then
      new.ended_at := coalesce(new.ended_at, now());
    end if;
  end if;
  return new;
end;
$$;

create trigger validate_supervisor_assignment
  before insert or update on public.supervisor_assignments
  for each row execute function private.validate_supervisor_assignment();

-- Keep projects.assigned_supervisor_id in step with the active assignment.
create or replace function private.sync_project_supervisor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.projects pr
     set assigned_supervisor_id = private.active_supervisor_id(new.project_id)
   where pr.id = new.project_id
     and pr.assigned_supervisor_id is distinct from private.active_supervisor_id(new.project_id);
  return new;
end;
$$;

create trigger sync_project_supervisor
  after insert or update on public.supervisor_assignments
  for each row execute function private.sync_project_supervisor();
