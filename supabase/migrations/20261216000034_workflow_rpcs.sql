-- =============================================================================
-- 034  Workflow RPCs (atomic multi-statement operations + one lookup)
-- =============================================================================
-- PostgREST executes one statement per request, so "insert review + change status" or "create team + add leader"
-- cannot be atomic from a Route Handler. These functions are SECURITY INVOKER: they run with the caller's rights, so
-- every RLS policy, GRANT and guard trigger still applies unchanged. Nothing here widens access.
-- (find_student_by_email is SECURITY DEFINER, mirroring find_student_by_registration, and returns the minimum.)

-- ---- create_team ------------------------------------------------------------------------------
-- Student creates a team in THEIR department for the CURRENT academic session and becomes its leader.
create or replace function public.create_team(p_team_name text)
returns public.teams
language plpgsql
set search_path = ''
as $$
declare
  v_dept uuid := private.my_department_id();
  v_ses  uuid;
  v_team public.teams;
begin
  if not private.is_student() then
    raise exception 'only students can create teams' using errcode = '42501';
  end if;
  if v_dept is null then
    raise exception 'your profile has no department yet; ask an admin to set it' using errcode = '23514';
  end if;
  select id into v_ses from public.academic_sessions where status = 'current';
  if v_ses is null then
    raise exception 'there is no current academic session' using errcode = '23514';
  end if;

  insert into public.teams (team_name, department_id, academic_session_id, created_by)
  values (btrim(p_team_name), v_dept, v_ses, auth.uid())
  returning * into v_team;

  insert into public.team_members (team_id, student_id, member_role)
  values (v_team.id, auth.uid(), 'leader');

  return v_team;
end;
$$;

-- ---- find_student_by_email --------------------------------------------------------------------
-- The UI adds teammates by e-mail (app/student/team/page.js). Students cannot browse profiles (RLS), so this returns
-- the minimum needed: exact e-mail match, active student, same department (admins: any department), never self.
create or replace function public.find_student_by_email(p_email text)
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
      and lower(p.email) = lower(btrim(p_email))
      and p.id <> auth.uid()
      and (private.is_admin() or p.department_id = private.my_department_id());
end;
$$;

-- ---- review_proposal ----------------------------------------------------------------------------
-- Atomically: insert the proposal_reviews row for the CURRENT revision, then move proposal_status.
create or replace function public.review_proposal(p_project_id uuid, p_decision text, p_comments text default null)
returns public.projects
language plpgsql
set search_path = ''
as $$
declare
  v_row public.projects;
begin
  if p_decision is null or p_decision not in ('under_review', 'approved', 'rejected', 'revision_requested') then
    raise exception 'invalid decision %', p_decision using errcode = '22023';
  end if;
  if not (private.is_admin() or private.is_project_supervisor(p_project_id)) then
    raise exception 'only an admin or the assigned supervisor can review this proposal' using errcode = '42501';
  end if;

  insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments)
  values (p_project_id, auth.uid(), p_decision, nullif(btrim(p_comments), ''));

  update public.projects set proposal_status = p_decision where id = p_project_id returning * into v_row;
  if not found then
    raise exception 'project % not found', p_project_id using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

-- ---- review_submission --------------------------------------------------------------------------
-- Assigned supervisor decides on a submission; the milestone follows and optional feedback is recorded - atomically.
--   decision approved           -> milestone approved,           feedback_type approval
--   decision revision_requested -> milestone revision_requested, feedback_type revision_request (feedback REQUIRED)
--   decision rejected           -> milestone revision_requested, feedback_type revision_request (feedback REQUIRED)
--   decision under_review       -> milestone under_review,       feedback_type submission
create or replace function public.review_submission(p_submission_id uuid, p_decision text, p_feedback text default null)
returns public.submissions
language plpgsql
set search_path = ''
as $$
declare
  v_sub public.submissions;
  v_fb  text := nullif(btrim(p_feedback), '');
begin
  if p_decision is null or p_decision not in ('under_review', 'approved', 'rejected', 'revision_requested') then
    raise exception 'invalid decision %', p_decision using errcode = '22023';
  end if;

  select * into v_sub from public.submissions where id = p_submission_id;
  if not found then
    raise exception 'submission % not found', p_submission_id using errcode = 'P0002';
  end if;
  if not private.is_project_supervisor(v_sub.project_id) then
    raise exception 'only the assigned supervisor can review submissions' using errcode = '42501';
  end if;
  if p_decision in ('rejected', 'revision_requested') and v_fb is null then
    raise exception 'feedback is required when rejecting or requesting a revision' using errcode = '23514';
  end if;

  update public.submissions set submission_status = p_decision where id = p_submission_id returning * into v_sub;

  if v_sub.milestone_id is not null then
    update public.milestones
       set milestone_status = case p_decision
                                when 'under_review' then 'under_review'
                                when 'approved'     then 'approved'
                                else 'revision_requested' end
     where id = v_sub.milestone_id
       and milestone_status in ('submitted', 'under_review');
  end if;

  if v_fb is not null then
    insert into public.feedback (project_id, milestone_id, submission_id, supervisor_id, feedback_text, feedback_type)
    values (v_sub.project_id, v_sub.milestone_id, v_sub.id, auth.uid(), v_fb,
            case p_decision when 'approved' then 'approval'
                            when 'under_review' then 'submission'
                            else 'revision_request' end);
  end if;
  return v_sub;
end;
$$;

-- default privileges in Supabase open new public functions to anon: close them explicitly
revoke execute on function public.create_team(text)                       from public, anon;
revoke execute on function public.find_student_by_email(text)             from public, anon;
revoke execute on function public.review_proposal(uuid, text, text)       from public, anon;
revoke execute on function public.review_submission(uuid, text, text)     from public, anon;
grant  execute on function public.create_team(text)                       to authenticated;
grant  execute on function public.find_student_by_email(text)             to authenticated;
grant  execute on function public.review_proposal(uuid, text, text)       to authenticated;
grant  execute on function public.review_submission(uuid, text, text)     to authenticated;
