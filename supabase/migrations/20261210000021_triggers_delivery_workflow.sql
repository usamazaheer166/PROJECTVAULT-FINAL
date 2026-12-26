-- =============================================================================
-- 021  Triggers: milestones, submissions, documents, feedback, evaluations
-- =============================================================================

-- ---- milestones ------------------------------------------------------------------------
create or replace function private.milestone_transition_allowed(p_old text, p_new text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select 1 from (values
      ('pending',            'in_progress'),
      ('pending',            'submitted'),
      ('pending',            'overdue'),
      ('in_progress',        'submitted'),
      ('in_progress',        'overdue'),
      ('submitted',          'under_review'),
      ('submitted',          'approved'),
      ('submitted',          'revision_requested'),
      ('under_review',       'approved'),
      ('under_review',       'revision_requested'),
      ('revision_requested', 'in_progress'),
      ('revision_requested', 'submitted'),
      ('revision_requested', 'overdue'),
      ('approved',           'completed'),
      ('approved',           'revision_requested'),
      ('overdue',            'in_progress'),
      ('overdue',            'submitted')
    ) as t(o, n) where t.o = p_old and t.n = p_new);
$$;

create or replace function private.project_state(p_project uuid)
returns table (proposal_status text, project_status text)
language sql stable security definer set search_path = ''
as $$ select pr.proposal_status, pr.project_status from public.projects pr where pr.id = p_project; $$;

create or replace function private.validate_milestone_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_state record;
  v_role  text;
begin
  select * into v_state from private.project_state(new.project_id);
  if not found or v_state.proposal_status <> 'approved' or v_state.project_status not in ('approved', 'in_progress', 'under_review') then
    raise exception 'milestones: the project must have an approved proposal and be active' using errcode = '23514';
  end if;
  select role into v_role from private.profile_role(new.created_by);
  if v_role is null or v_role not in ('admin', 'worker') then
    raise exception 'milestones.created_by must be an admin or supervisor' using errcode = '23514';
  end if;
  -- new milestones always start pending (status moves through the workflow)
  if not private.is_trusted_caller() and (new.milestone_status <> 'pending' or new.completion_percentage <> 0) then
    raise exception 'milestones: new milestones must start as pending with 0%% completion' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function private.profile_role(p_profile uuid)
returns table (role text) language sql stable security definer set search_path = ''
as $$ select p.role from public.profiles p where p.id = p_profile and p.account_status = 'active'; $$;

create trigger validate_milestone_insert
  before insert on public.milestones
  for each row execute function private.validate_milestone_insert();

create or replace function private.guard_milestone_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.project_id is distinct from old.project_id
     or new.created_by is distinct from old.created_by
     or new.id is distinct from old.id then
    raise exception 'milestones: project and creator are immutable' using errcode = '23514';
  end if;

  if new.milestone_status is distinct from old.milestone_status then
    if not private.milestone_transition_allowed(old.milestone_status, new.milestone_status) then
      raise exception 'milestones: invalid status transition % -> %', old.milestone_status, new.milestone_status using errcode = '23514';
    end if;
    -- only the scheduled job (trusted) may mark a milestone overdue
    if new.milestone_status = 'overdue' and not private.is_trusted_caller() then
      raise exception 'milestones: overdue is set automatically by the deadline job' using errcode = '42501';
    end if;
    if new.milestone_status = 'completed' then
      new.completion_percentage := 100;
      new.completion_date := coalesce(new.completion_date, current_date);
    end if;
  elsif old.milestone_status = 'completed' then
    raise exception 'milestones: a completed milestone is frozen' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger guard_milestone_update
  before update on public.milestones
  for each row execute function private.guard_milestone_update();

-- ---- submissions ---------------------------------------------------------------------------
create or replace function private.validate_submission_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_state record;
  v_ms_status text;
  v_next int;
begin
  if (select role from private.profile_role(new.submitted_by)) is distinct from 'user' then
    raise exception 'submissions: submitted_by must be an active student' using errcode = '23514';
  end if;

  select * into v_state from private.project_state(new.project_id);
  if not found or v_state.project_status in ('rejected', 'cancelled', 'completed') then
    raise exception 'submissions: project is closed' using errcode = '23514';
  end if;

  if not private.is_trusted_caller() then
    if not exists (select 1 from private.project_team_student(new.project_id, new.submitted_by)) then
      raise exception 'submissions: submitter must be an active member of the project team' using errcode = '42501';
    end if;
    new.submission_status := 'submitted';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;

  case new.submission_type
    when 'proposal' then
      if v_state.proposal_status not in ('draft', 'revision_requested', 'submitted', 'under_review') then
        raise exception 'submissions: proposal is already decided' using errcode = '23514';
      end if;
    when 'milestone' then
      if v_state.project_status not in ('approved', 'in_progress') then
        raise exception 'submissions: milestone work can only be submitted while the project is approved/in progress' using errcode = '23514';
      end if;
      select milestone_status into v_ms_status from private.milestone_status(new.milestone_id);
      if v_ms_status not in ('pending', 'in_progress', 'revision_requested', 'overdue') then
        raise exception 'submissions: milestone is % and does not accept submissions', v_ms_status using errcode = '23514';
      end if;
    when 'final_project' then
      if v_state.project_status <> 'in_progress' then
        raise exception 'submissions: the final submission requires an in-progress project' using errcode = '23514';
      end if;
    else
      null;
  end case;

  select coalesce(max(revision_number), 0) + 1 into v_next
    from private.submission_revisions(new.project_id, new.milestone_id, new.submission_type);
  new.revision_number := v_next;
  new.submitted_at := now();
  return new;
end;
$$;

create or replace function private.project_team_student(p_project uuid, p_student uuid)
returns table (ok int) language sql stable security definer set search_path = ''
as $$
  select 1 from public.projects pr
  join public.team_members tm on tm.team_id = pr.team_id and tm.status = 'active'
  where pr.id = p_project and tm.student_id = p_student;
$$;

create or replace function private.milestone_status(p_milestone uuid)
returns table (milestone_status text) language sql stable security definer set search_path = ''
as $$ select m.milestone_status from public.milestones m where m.id = p_milestone; $$;

create or replace function private.submission_revisions(p_project uuid, p_milestone uuid, p_type text)
returns table (revision_number int) language sql stable security definer set search_path = ''
as $$
  select s.revision_number from public.submissions s
  where s.project_id = p_project
    and s.milestone_id is not distinct from p_milestone
    and s.submission_type = p_type;
$$;

create trigger validate_submission_insert
  before insert on public.submissions
  for each row execute function private.validate_submission_insert();

-- After a milestone submission, move the milestone to 'submitted' (students cannot update milestones themselves).
create or replace function private.on_submission_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.submission_type = 'milestone' then
    update public.milestones
       set milestone_status = 'submitted'
     where id = new.milestone_id
       and milestone_status in ('pending', 'in_progress', 'revision_requested', 'overdue');
  end if;
  return new;
end;
$$;

create trigger on_submission_created
  after insert on public.submissions
  for each row execute function private.on_submission_created();

create or replace function private.submission_transition_allowed(p_old text, p_new text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select 1 from (values
      ('submitted',    'under_review'),
      ('submitted',    'approved'),
      ('submitted',    'rejected'),
      ('submitted',    'revision_requested'),
      ('under_review', 'approved'),
      ('under_review', 'rejected'),
      ('under_review', 'revision_requested')
    ) as t(o, n) where t.o = p_old and t.n = p_new);
$$;

-- Submissions are immutable except for the review outcome.
create or replace function private.guard_submission_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.project_id      is distinct from old.project_id
     or new.milestone_id    is distinct from old.milestone_id
     or new.submitted_by    is distinct from old.submitted_by
     or new.submission_type is distinct from old.submission_type
     or new.title           is distinct from old.title
     or new.description     is distinct from old.description
     or new.revision_number is distinct from old.revision_number
     or new.submitted_at    is distinct from old.submitted_at then
    raise exception 'submissions: submitted content is immutable; create a new revision instead' using errcode = '42501';
  end if;

  if new.submission_status is distinct from old.submission_status then
    if not private.submission_transition_allowed(old.submission_status, new.submission_status) then
      raise exception 'submissions: invalid status transition % -> %', old.submission_status, new.submission_status using errcode = '23514';
    end if;
    if not private.is_trusted_caller() then
      new.reviewed_by := auth.uid();
    else
      new.reviewed_by := coalesce(new.reviewed_by, old.reviewed_by);
    end if;
    new.reviewed_at := now();
    if new.reviewed_by is null then
      -- trusted caller without a reviewer id: keep the pair-consistency CHECK satisfiable
      new.reviewed_at := null;
    end if;
  elsif new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at then
    raise exception 'submissions: review fields are set automatically with the status' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_submission_update
  before update on public.submissions
  for each row execute function private.guard_submission_update();

-- ---- documents -------------------------------------------------------------------------------
-- Metadata must describe an object that really exists in Storage (upload first, then insert metadata).
create or replace function private.validate_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where id = new.uploaded_by and account_status = 'active';
  if v_role is null then
    raise exception 'documents: uploader must be an active user' using errcode = '23514';
  end if;

  if not exists (select 1 from storage.objects o where o.bucket_id = new.bucket_name and o.name = new.file_path) then
    raise exception 'documents: storage object %/% does not exist; upload the file first', new.bucket_name, new.file_path
      using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger validate_document
  before insert on public.documents
  for each row execute function private.validate_document();

-- ---- feedback --------------------------------------------------------------------------------
create or replace function private.validate_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev record;
  v_team uuid;
begin
  if not exists (select 1 from public.profiles p
                 where p.id = new.supervisor_id and p.role = 'worker' and p.account_status = 'active') then
    raise exception 'feedback: author must be an active supervisor' using errcode = '23514';
  end if;
  if not exists (select 1 from public.supervisor_assignments a
                 where a.project_id = new.project_id and a.supervisor_id = new.supervisor_id and a.assignment_status = 'active') then
    raise exception 'feedback: supervisor is not assigned to this project' using errcode = '23514';
  end if;

  if new.student_id is not null then
    select pr.team_id into v_team from public.projects pr where pr.id = new.project_id;
    if not exists (select 1 from public.team_members tm
                   where tm.team_id = v_team and tm.student_id = new.student_id and tm.status in ('active', 'left')) then
      raise exception 'feedback: student is not a member of the project team' using errcode = '23514';
    end if;
  end if;

  if new.supersedes_id is not null then
    select f.project_id, f.supervisor_id into v_prev from public.feedback f where f.id = new.supersedes_id;
    if not found or v_prev.project_id <> new.project_id or v_prev.supervisor_id <> new.supervisor_id then
      raise exception 'feedback: can only supersede your own earlier feedback on the same project' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger validate_feedback
  before insert on public.feedback
  for each row execute function private.validate_feedback();

-- ---- evaluations -----------------------------------------------------------------------------
-- Inserting a new evaluation for the same (project, target, evaluator) creates the next REVISION:
-- the previous row is kept but flagged is_current = false.
create or replace function private.validate_evaluation_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role   text;
  v_status text;
  v_prev   record;
begin
  select p.role into v_role from public.profiles p where p.id = new.evaluator_id and p.account_status = 'active';
  if v_role is null or v_role not in ('admin', 'worker') then
    raise exception 'evaluations: evaluator must be an active admin or supervisor' using errcode = '23514';
  end if;
  if v_role = 'worker' and not exists (
       select 1 from public.supervisor_assignments a
       where a.project_id = new.project_id and a.supervisor_id = new.evaluator_id and a.assignment_status = 'active') then
    raise exception 'evaluations: supervisor is not assigned to this project' using errcode = '23514';
  end if;

  select pr.project_status into v_status from public.projects pr where pr.id = new.project_id;
  if v_status is null or v_status not in ('in_progress', 'under_review', 'completed') then
    raise exception 'evaluations: project is % and cannot be evaluated', coalesce(v_status, 'missing') using errcode = '23514';
  end if;

  select e.id, e.revision_number into v_prev
    from public.evaluations e
   where e.project_id = new.project_id
     and e.milestone_id is not distinct from new.milestone_id
     and e.evaluation_type = new.evaluation_type
     and e.evaluator_id = new.evaluator_id
     and e.is_current
   for update;

  if found then
    update public.evaluations set is_current = false where id = v_prev.id;
    new.revision_number := v_prev.revision_number + 1;
    new.supersedes_id := v_prev.id;
  else
    new.revision_number := 1;
    new.supersedes_id := null;
  end if;
  new.is_current := true;
  return new;
end;
$$;

create trigger validate_evaluation_insert
  before insert on public.evaluations
  for each row execute function private.validate_evaluation_insert();

-- Evaluation content is immutable; only the release flag can be toggled (by admin/evaluator via RLS).
create or replace function private.guard_evaluation_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.project_id      is distinct from old.project_id
     or new.milestone_id    is distinct from old.milestone_id
     or new.evaluator_id    is distinct from old.evaluator_id
     or new.evaluation_type is distinct from old.evaluation_type
     or new.marks_obtained  is distinct from old.marks_obtained
     or new.total_marks     is distinct from old.total_marks
     or new.comments        is distinct from old.comments
     or new.evaluation_date is distinct from old.evaluation_date
     or new.revision_number is distinct from old.revision_number
     or new.is_current      is distinct from old.is_current
     or new.supersedes_id   is distinct from old.supersedes_id then
    raise exception 'evaluations: marks are immutable; insert a new revision instead' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_evaluation_update
  before update on public.evaluations
  for each row execute function private.guard_evaluation_update();
