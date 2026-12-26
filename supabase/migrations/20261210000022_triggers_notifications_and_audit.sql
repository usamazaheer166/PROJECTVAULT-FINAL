-- =============================================================================
-- 022  Triggers: notifications for key lifecycle events + audit logging
-- =============================================================================
-- Kept deliberately small: only events a user must be told about.

-- ---- notifications -----------------------------------------------------------------------
create or replace function private.notify_on_project_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.proposal_status is distinct from old.proposal_status then
    if new.proposal_status = 'submitted' then
      -- tell every active admin (and the assigned supervisor, if any) that a proposal awaits review
      insert into public.notifications (recipient_id, notification_type, title, message, related_project_id)
      select p.id, 'project_update', 'Proposal submitted for review',
             'Project "' || new.project_title || '" (' || new.project_code || ') was submitted for review.', new.id
      from public.profiles p
      where p.role = 'admin' and p.account_status = 'active';

      perform private.notify_user(new.assigned_supervisor_id, 'project_update', 'Proposal submitted for review',
                                  'Project "' || new.project_title || '" (' || new.project_code || ') was submitted for review.', new.id);
    else
      perform private.notify_project_team(
        new.id, 'proposal_decision',
        case new.proposal_status
          when 'under_review'       then 'Proposal is under review'
          when 'approved'           then 'Proposal approved'
          when 'rejected'           then 'Proposal rejected'
          when 'revision_requested' then 'Proposal revisions requested'
          else 'Proposal updated' end,
        'Your project "' || new.project_title || '" proposal status is now ' || replace(new.proposal_status, '_', ' ') || '.');
    end if;
  elsif new.project_status is distinct from old.project_status then
    perform private.notify_project_team(
      new.id, 'project_update', 'Project status updated',
      'Project "' || new.project_title || '" is now ' || replace(new.project_status, '_', ' ') || '.');
  end if;
  return new;
end;
$$;

create trigger notify_on_project_change
  after update on public.projects
  for each row execute function private.notify_on_project_change();

create or replace function private.notify_on_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_title text; v_code text;
begin
  if new.assignment_status = 'active' then
    select project_title, project_code into v_title, v_code from public.projects where id = new.project_id;
    perform private.notify_user(new.supervisor_id, 'assignment', 'New project assigned',
                                'You were assigned to supervise "' || v_title || '" (' || v_code || ').', new.project_id);
    perform private.notify_project_team(new.project_id, 'assignment', 'Supervisor assigned',
                                'A supervisor has been assigned to your project "' || v_title || '".');
  end if;
  return new;
end;
$$;

create trigger notify_on_assignment
  after insert on public.supervisor_assignments
  for each row execute function private.notify_on_assignment();

create or replace function private.notify_on_milestone_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_project_team(new.project_id, 'project_update', 'New milestone',
            'Milestone ' || new.milestone_number || ': "' || new.milestone_title || '" is due ' || new.due_date::text || '.',
            null, new.id);
  return new;
end;
$$;

create trigger notify_on_milestone_created
  after insert on public.milestones
  for each row execute function private.notify_on_milestone_created();

create or replace function private.notify_on_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.student_id is not null then
    perform private.notify_user(new.student_id, 'supervisor_feedback', 'New supervisor feedback',
                                'Your supervisor left feedback on your project.', new.project_id, new.submission_id, new.milestone_id);
  else
    perform private.notify_project_team(new.project_id, 'supervisor_feedback', 'New supervisor feedback',
                                'Your supervisor left feedback on your project.', new.submission_id, new.milestone_id);
  end if;
  return new;
end;
$$;

create trigger notify_on_feedback
  after insert on public.feedback
  for each row execute function private.notify_on_feedback();

create or replace function private.notify_on_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_supervisor uuid;
begin
  if tg_op = 'INSERT' then
    select assigned_supervisor_id into v_supervisor from public.projects where id = new.project_id;
    perform private.notify_user(v_supervisor, 'submission_update', 'New submission',
                                'A new submission "' || new.title || '" is awaiting your review.', new.project_id, new.id);
  elsif new.submission_status is distinct from old.submission_status then
    perform private.notify_project_team(new.project_id, 'submission_update', 'Submission ' || replace(new.submission_status, '_', ' '),
                                'Your submission "' || new.title || '" is now ' || replace(new.submission_status, '_', ' ') || '.',
                                new.id, null, new.reviewed_by);
  end if;
  return new;
end;
$$;

create trigger notify_on_submission
  after insert or update on public.submissions
  for each row execute function private.notify_on_submission();

create or replace function private.notify_on_evaluation_release()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.released_to_students and not old.released_to_students then
    perform private.notify_project_team(new.project_id, 'evaluation', 'Evaluation results available',
                                        'An evaluation of your project has been released.', null, new.milestone_id);
  end if;
  return new;
end;
$$;

create trigger notify_on_evaluation_release
  after update of released_to_students on public.evaluations
  for each row execute function private.notify_on_evaluation_release();

-- ---- audit logging --------------------------------------------------------------------------
-- Usage: create trigger ... execute function private.audit_change('col1', 'col2', ...)
-- Only the listed (non-secret) columns are snapshotted; UPDATEs that touch none of them are not logged.
create or replace function private.audit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old     jsonb := '{}'::jsonb;
  v_new     jsonb := '{}'::jsonb;
  v_changed boolean := false;
  c         text;
  v_row     jsonb;
  v_actor   uuid;
begin
  foreach c in array tg_argv loop
    if tg_op = 'INSERT' then
      v_new := v_new || jsonb_build_object(c, to_jsonb(new) -> c);
    elsif tg_op = 'DELETE' then
      v_old := v_old || jsonb_build_object(c, to_jsonb(old) -> c);
    elsif (to_jsonb(old) -> c) is distinct from (to_jsonb(new) -> c) then
      v_old := v_old || jsonb_build_object(c, to_jsonb(old) -> c);
      v_new := v_new || jsonb_build_object(c, to_jsonb(new) -> c);
      v_changed := true;
    end if;
  end loop;

  if tg_op = 'UPDATE' and not v_changed then
    return null;
  end if;

  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  select p.id into v_actor from public.profiles p where p.id = auth.uid();

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_actor, tg_table_name || '.' || lower(tg_op), tg_table_name,
          (v_row ->> 'id')::uuid,
          nullif(v_old, '{}'::jsonb), nullif(v_new, '{}'::jsonb));
  return null;
end;
$$;

create trigger audit_profiles after insert or update on public.profiles
  for each row execute function private.audit_change('role', 'account_status', 'department_id', 'registration_number', 'email');
create trigger audit_departments after insert or update or delete on public.departments
  for each row execute function private.audit_change('department_name', 'department_code', 'status');
create trigger audit_academic_sessions after insert or update or delete on public.academic_sessions
  for each row execute function private.audit_change('session_name', 'start_date', 'end_date', 'status');
create trigger audit_teams after insert or update or delete on public.teams
  for each row execute function private.audit_change('team_name', 'status', 'department_id', 'academic_session_id');
create trigger audit_team_members after insert or update on public.team_members
  for each row execute function private.audit_change('team_id', 'student_id', 'member_role', 'status');
create trigger audit_projects after insert or update or delete on public.projects
  for each row execute function private.audit_change('project_status', 'proposal_status', 'assigned_supervisor_id', 'priority');
create trigger audit_supervisor_assignments after insert or update on public.supervisor_assignments
  for each row execute function private.audit_change('project_id', 'supervisor_id', 'assigned_by', 'assignment_status');
create trigger audit_evaluations after insert or update on public.evaluations
  for each row execute function private.audit_change('project_id', 'milestone_id', 'evaluator_id', 'evaluation_type',
    'marks_obtained', 'total_marks', 'revision_number', 'is_current', 'released_to_students');

-- Audit rows are immutable for EVERYONE (including service role / admins).
create or replace function private.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only' using errcode = '42501';
end;
$$;

create trigger audit_logs_no_update_delete
  before update or delete on public.audit_logs
  for each row execute function private.prevent_audit_mutation();

create trigger audit_logs_no_truncate
  before truncate on public.audit_logs
  for each statement execute function private.prevent_audit_mutation();
