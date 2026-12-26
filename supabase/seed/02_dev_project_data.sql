-- =============================================================================
-- DEVELOPMENT SEED 2/2 - sample teams, projects, milestones, submissions, evaluations, notifications
-- =============================================================================
-- *** DEVELOPMENT ONLY. NEVER run on production. ***
--
-- This script does NOT create auth users and contains no credentials. It attaches sample
-- academic data to profiles that ALREADY EXIST. Before running it:
--   1. Create at least 1 admin, 1 supervisor and 4 student accounts through Supabase Auth
--      (Dashboard > Authentication > Add user, or the auth agent's sign-up flow).
--      Every sign-up gets role 'user' automatically.
--   2. Promote two of them (SQL editor / service role):
--        select public.admin_set_user_role(...)   -- needs an admin session, so for the FIRST admin use:
--        update public.profiles set role = 'admin'  where email = '<first admin email>';
--        update public.profiles set role = 'worker' where email in ('<supervisor 1>', '<supervisor 2 (optional)>');
--   3. Run this file in the SQL editor (runs as the trusted `postgres` role) after seed/01.
--
-- It picks the oldest admin, the two oldest workers (one is enough) and the four oldest students,
-- puts the students in the Computer Science department, and refuses to run if they are missing.
-- All rows are labelled "[DEV]" and the script is idempotent.
do $$
declare
  v_admin uuid; v_w1 uuid; v_w2 uuid;
  v_s uuid[];
  v_cs uuid; v_ses uuid;
  v_ta uuid; v_tb uuid; v_pa uuid; v_pb uuid;
  v_m1 uuid; v_m2 uuid; v_m3 uuid; v_sub1 uuid;
begin
  if exists (select 1 from public.teams where team_name = '[DEV] Team Alpha') then
    raise notice 'Dev project data already present - nothing to do.';
    return;
  end if;

  select id into v_cs  from public.departments where department_code = 'CS';
  select id into v_ses from public.academic_sessions where status = 'current';
  if v_cs is null or v_ses is null then
    raise exception 'Run seed/01_dev_reference_data.sql first (Computer Science department and a current session are required).';
  end if;

  select id into v_admin from public.profiles where role = 'admin'  and account_status = 'active' order by created_at limit 1;
  select id into v_w1    from public.profiles where role = 'worker' and account_status = 'active' order by created_at limit 1;
  select id into v_w2    from public.profiles where role = 'worker' and account_status = 'active' and id <> v_w1 order by created_at limit 1;
  select array_agg(id) into v_s from (
    select id from public.profiles where role = 'user' and account_status = 'active' order by created_at limit 4) q;

  if v_admin is null or v_w1 is null or coalesce(array_length(v_s, 1), 0) < 4 then
    raise exception 'Need >=1 admin, >=1 worker and >=4 student profiles. Create them in Supabase Auth and set roles first (see header of this file).';
  end if;
  v_w2 := coalesce(v_w2, v_w1);

  -- students must be in the department of the teams
  update public.profiles set department_id = v_cs where id = any (v_s) and department_id is distinct from v_cs;

  -- ---- teams ----------------------------------------------------------------------------------------
  insert into public.teams (team_name, department_id, academic_session_id, created_by, status)
    values ('[DEV] Team Alpha', v_cs, v_ses, v_s[1], 'active') returning id into v_ta;
  insert into public.team_members (team_id, student_id, member_role) values (v_ta, v_s[1], 'leader'), (v_ta, v_s[2], 'member');
  insert into public.teams (team_name, department_id, academic_session_id, created_by, status)
    values ('[DEV] Team Beta', v_cs, v_ses, v_s[3], 'active') returning id into v_tb;
  insert into public.team_members (team_id, student_id, member_role) values (v_tb, v_s[3], 'leader'), (v_tb, v_s[4], 'member');

  -- ---- project A: fully approved, supervised, in progress ------------------------------------------------
  insert into public.projects (project_title, abstract, description, category, department_id, academic_session_id, team_id, created_by, priority)
    values ('[DEV] Smart Campus Navigator',
            'Indoor navigation and event discovery for the university campus.',
            'A mobile-first web app that guides students between buildings and surfaces timetable-aware routes.',
            'Mobile & Web', v_cs, v_ses, v_ta, v_s[1], 'high')
    returning id into v_pa;
  update public.projects set proposal_status = 'submitted' where id = v_pa;
  insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments)
    values (v_pa, v_admin, 'approved', 'Clear scope and feasible timeline.');
  update public.projects set proposal_status = 'approved' where id = v_pa;
  insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by) values (v_pa, v_w1, v_admin);
  update public.projects set project_status = 'in_progress', expected_completion_date = current_date + 120 where id = v_pa;

  insert into public.milestones (project_id, milestone_title, description, milestone_number, start_date, due_date, created_by)
    values (v_pa, 'Requirements & literature review', 'SRS document and related work.', 1, current_date - 20, current_date + 10, v_w1)
    returning id into v_m1;
  insert into public.milestones (project_id, milestone_title, description, milestone_number, start_date, due_date, created_by)
    values (v_pa, 'System design', 'Architecture, ER diagram, UI wireframes.', 2, current_date + 11, current_date + 40, v_w1)
    returning id into v_m2;
  insert into public.milestones (project_id, milestone_title, description, milestone_number, due_date, created_by)
    values (v_pa, 'Prototype', 'Working vertical slice.', 3, current_date + 75, v_w1)
    returning id into v_m3;

  insert into public.submissions (project_id, milestone_id, submitted_by, submission_type, title, description)
    values (v_pa, v_m1, v_s[1], 'milestone', '[DEV] SRS v1', 'First draft of the requirements document.')
    returning id into v_sub1;
  update public.milestones set milestone_status = 'under_review' where id = v_m1;
  update public.submissions set submission_status = 'revision_requested' where id = v_sub1;
  update public.milestones set milestone_status = 'revision_requested' where id = v_m1;
  insert into public.feedback (project_id, milestone_id, submission_id, supervisor_id, feedback_text, feedback_type)
    values (v_pa, v_m1, v_sub1, v_w1, 'Good start. Add non-functional requirements and a risk table.', 'revision_request');
  insert into public.evaluations (project_id, milestone_id, evaluator_id, evaluation_type, marks_obtained, total_marks, comments)
    values (v_pa, v_m1, v_w1, 'milestone', 6.5, 10, 'Provisional marks pending resubmission.');

  -- ---- project B: proposal submitted, waiting for admin review ------------------------------------------------------
  insert into public.projects (project_title, abstract, department_id, academic_session_id, team_id, created_by)
    values ('[DEV] Library Seat Tracker', 'Real-time seat availability using low-cost sensors.', v_cs, v_ses, v_tb, v_s[3])
    returning id into v_pb;
  update public.projects set proposal_status = 'submitted' where id = v_pb;

  perform private.notify_user(v_s[1], 'system', 'Welcome to ProjectVault', '[DEV] Sample notification created by the development seed.', v_pa);
  raise notice 'Dev project data created (2 teams, 2 projects, 3 milestones).';
end $$;
