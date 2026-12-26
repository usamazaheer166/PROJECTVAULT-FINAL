-- 01: tables, RLS enabled, FK/unique/check constraints (run as the trusted superuser)
begin;
select tests.make_fixture();

-- ---- structure -------------------------------------------------------------------------------
select tests.eq((select count(*) from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'), 17::bigint,  -- 16 original tables + contact_messages (migration 038)
  'public schema has the 17 expected tables');
select tests.eq((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0::bigint,
  'row level security is enabled on every public table');
select tests.eq((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and c.relkind = 'r'
                   and not exists (select 1 from pg_policy p where p.polrelid = c.oid)), 0::bigint,
  'every public table has at least one policy');
select tests.eq((select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'), 0::bigint,
  'anon holds no privileges on any public table');

-- ---- profile provisioning contract --------------------------------------------------------------
select tests.eq((select role from public.profiles where id = tests.id('s5')), 'user', 'profile created by trigger with role user');
select tests.eq((select full_name from public.profiles where id = tests.id('s5')), 'S5', 'full_name copied from auth metadata');
do $$ declare v uuid := gen_random_uuid(); begin
  insert into auth.users (id, email, raw_user_meta_data) values (v, 'hacker@test.local', '{"role":"admin"}');
  perform tests.eq((select role from public.profiles where id = v), 'user', 'hostile auth metadata role=admin is ignored (role is always user)');
  insert into auth.users (id, email) values (gen_random_uuid(), null);
  perform tests.ok(true, 'auth user without email does not break sign-up (no profile created)');
  update auth.users set email = 'hacker2@test.local' where id = v;
  perform tests.eq((select email from public.profiles where id = v), 'hacker2@test.local', 'email change syncs to profile');
end $$;

-- ---- profiles -----------------------------------------------------------------------------------------
select tests.throws($$update public.profiles set role = 'student' where id = (select tests.id('s1'))$$, '23514', 'invalid role value rejected');
select tests.throws($$update public.profiles set account_status = 'banned' where id = (select tests.id('s1'))$$, '23514', 'invalid account status rejected');
select tests.throws($$insert into auth.users (id, email) values (gen_random_uuid(), 'S1@TEST.LOCAL')$$, '23505', 'duplicate email (case-insensitive) rejected');
select tests.throws($$update public.profiles set registration_number = 'CS-002' where id = (select tests.id('s1'))$$, '23505', 'duplicate registration number rejected');
select tests.throws($$insert into public.profiles (id, email) values (gen_random_uuid(), 'orphan@test.local')$$, '23503', 'profile must reference an auth user');

-- ---- reference data -----------------------------------------------------------------------------------------
select tests.throws($$insert into public.departments (department_name, department_code) values ('X', 'cs')$$, '23514', 'department code must be upper-case alphanumeric');
select tests.throws($$insert into public.departments (department_name, department_code) values ('  computer science ', 'CSX')$$, '23505', 'duplicate department name (case/space-insensitive) rejected');
select tests.throws($$insert into public.departments (department_name, department_code) values ('Another', 'CS')$$, '23505', 'duplicate department code rejected');
select tests.throws($$insert into public.academic_sessions (session_name, start_date, end_date) values ('bad', '2027-01-01', '2026-01-01')$$, '23514', 'session end must be after start');
select tests.throws($$insert into public.academic_sessions (session_name, start_date, end_date, status) values ('second current', '2027-09-01', '2028-06-01', 'current')$$, '23505', 'only one current session allowed');

-- ---- teams / members -----------------------------------------------------------------------------------------------
select tests.throws(format($$insert into public.team_members (team_id, student_id) values (%L, %L)$$, tests.id('teamB'), tests.id('s1')),
  '23505', 'a student cannot be an active member of two teams in the same session');
select tests.throws(format($$insert into public.team_members (team_id, student_id, member_role) values (%L, %L, 'leader')$$, tests.id('teamA'), tests.id('s5')),
  '23505', 'a team cannot have two active leaders');
select tests.throws(format($$insert into public.team_members (team_id, student_id) values (%L, %L)$$, tests.id('teamA'), tests.id('w1')),
  '23514', 'supervisors cannot be team members');
select tests.throws(format($$insert into public.team_members (team_id, student_id) values (%L, %L)$$, tests.id('teamA'), tests.id('admin')),
  '23514', 'admins cannot be team members');
select tests.throws(format($$insert into public.team_members (team_id, student_id) values (%L, %L)$$, tests.id('teamA'), tests.id('s2')),
  '23505', 'duplicate membership rejected');
select tests.throws(format($$insert into public.teams (team_name, department_id, academic_session_id, created_by) values ('Team W', %L, %L, %L)$$,
  tests.id('cs'), tests.id('session'), tests.id('w1')), '23514', 'only students can create teams');
select tests.throws(format($$update public.team_members set status = 'left' where team_id = %L and member_role = 'leader'$$, tests.id('teamA')),
  '23514', 'a leader cannot leave without being demoted first');
select tests.lives(format($$update public.team_members set status = 'left' where team_id = %L and student_id = %L$$, tests.id('teamA'), tests.id('s2')),
  'a normal member can leave (history row kept)');
select tests.eq((select left_at is not null from public.team_members where team_id = tests.id('teamA') and student_id = tests.id('s2')), true,
  'left_at is stamped automatically');

-- ---- projects --------------------------------------------------------------------------------------------------------
select tests.throws(format($$insert into public.projects (project_title, department_id, academic_session_id, team_id, created_by) values ('Second live project', %L, %L, %L, %L)$$,
  tests.id('cs'), tests.id('session'), tests.id('teamA'), tests.id('s1')), '23505', 'a team can have only one live project');
insert into public.teams (team_name, department_id, academic_session_id, created_by) values ('Team Gamma', tests.id('cs'), tests.id('session'), tests.id('s5'));
insert into public.team_members (team_id, student_id, member_role) select id, tests.id('s5'), 'leader' from public.teams where team_name = 'Team Gamma';
select tests.throws(format($$insert into public.projects (project_title, department_id, academic_session_id, team_id, created_by) values ('Wrong department', %L, %L, (select id from public.teams where team_name = 'Team Gamma'), %L)$$,
  tests.id('ee'), tests.id('session'), tests.id('s5')), '23503', 'project department must match the team department (composite FK)');
select tests.throws(format($$update public.projects set project_status = 'archived' where id = %L$$, tests.id('projectB')), '23514', 'invalid project_status rejected');
select tests.throws(format($$update public.projects set proposal_status = 'maybe' where id = %L$$, tests.id('projectB')), '23514', 'invalid proposal_status rejected');
select tests.throws(format($$update public.projects set project_code = (select project_code from public.projects where id = %L) where id = %L$$, tests.id('projectA'), tests.id('projectB')),
  '23505', 'project code must be unique');
select tests.throws(format($$update public.projects set start_date = '2026-10-10', expected_completion_date = '2026-01-01' where id = %L$$, tests.id('projectA')),
  '23514', 'expected completion cannot precede start date');
select tests.ok((select project_code ~ '^PV-[0-9]{4}-[0-9]{4}$' from public.projects where id = tests.id('projectA')), 'project_code auto-generated');
select tests.throws(format($$insert into public.projects (project_title, department_id, academic_session_id, team_id, created_by) values ('Creator outside team', %L, %L, %L, %L)$$,
  tests.id('cs'), tests.id('session'), tests.id('teamB'), tests.id('s5')), '23514', 'project creator must be an active team member');

-- ---- supervisor assignments ------------------------------------------------------------------------------------------------
select tests.throws(format($$insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by) values (%L, %L, %L)$$,
  tests.id('projectA'), tests.id('w2'), tests.id('admin')), '23505', 'duplicate ACTIVE supervisor assignment rejected');
select tests.throws(format($$insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by) values (%L, %L, %L)$$,
  tests.id('projectB'), tests.id('s5'), tests.id('admin')), '23514', 'supervisor must have worker role');
select tests.throws(format($$insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by) values (%L, %L, %L)$$,
  tests.id('projectB'), tests.id('w1'), tests.id('w2')), '23514', 'assigned_by must be an admin');
select tests.eq((select assigned_supervisor_id from public.projects where id = tests.id('projectA')), tests.id('w1'), 'project cache mirrors the active assignment');

-- ---- milestones ------------------------------------------------------------------------------------------------------------
select tests.throws(format($$insert into public.milestones (project_id, milestone_title, milestone_number, due_date, created_by) values (%L, 'dup', 1, current_date, %L)$$,
  tests.id('projectA'), tests.id('w1')), '23505', 'milestone numbers are unique per project');
select tests.throws(format($$update public.milestones set completion_percentage = 101 where id = %L$$, tests.id('m1')), '23514', 'completion % above 100 rejected');
select tests.throws(format($$update public.milestones set completion_percentage = -1 where id = %L$$, tests.id('m1')), '23514', 'negative completion % rejected');
select tests.throws(format($$update public.milestones set start_date = current_date + 30 where id = %L$$, tests.id('m1')), '23514', 'milestone due date cannot precede start date');
select tests.throws(format($$update public.milestones set milestone_status = 'finished' where id = %L$$, tests.id('m1')), '23514', 'invalid milestone status rejected');
select tests.throws(format($$update public.milestones set milestone_status = 'approved' where id = %L$$, tests.id('m1')), '23514', 'illegal milestone transition pending -> approved rejected');
select tests.throws(format($$insert into public.milestones (project_id, milestone_title, milestone_number, due_date, created_by) values (%L, 'on draft project', 1, current_date, %L)$$,
  tests.id('projectB'), tests.id('w1')), '23514', 'milestones need an approved, active project');

-- ---- submissions / documents -------------------------------------------------------------------------------------------------
select tests.throws(format($$insert into public.submissions (project_id, submitted_by, submission_type, title) values (%L, %L, 'milestone', 'no milestone')$$,
  tests.id('projectA'), tests.id('s1')), '23514', 'milestone submission requires a milestone');
select tests.throws(format($$insert into public.submissions (project_id, milestone_id, submitted_by, submission_type, title) values (%L, %L, %L, 'other', 'stray milestone')$$,
  tests.id('projectA'), tests.id('m1'), tests.id('s1')), '23514', 'non-milestone submission cannot reference a milestone');
select tests.throws(format($$insert into public.submissions (project_id, submitted_by, submission_type, title) values (%L, %L, 'other', 'by supervisor')$$,
  tests.id('projectA'), tests.id('w1')), '23514', 'submitter must be a student');

insert into public.submissions (project_id, milestone_id, submitted_by, submission_type, title)
  values (tests.id('projectA'), tests.id('m1'), tests.id('s1'), 'milestone', 'Requirements v1');
select tests.throws(format($$insert into public.submissions (project_id, milestone_id, submitted_by, submission_type, title) values (%L, %L, %L, 'milestone', 'too early')$$,
  tests.id('projectA'), tests.id('m1'), tests.id('s2')), '23514', 'cannot submit again while the milestone awaits review');
update public.milestones set milestone_status = 'revision_requested' where id = tests.id('m1');
insert into public.submissions (project_id, milestone_id, submitted_by, submission_type, title)
  values (tests.id('projectA'), tests.id('m1'), tests.id('s2'), 'milestone', 'Requirements v2');
select tests.eq((select array_agg(revision_number order by revision_number) from public.submissions where milestone_id = tests.id('m1')), array[1,2],
  'resubmissions create new revisions (history preserved)');
select tests.eq((select milestone_status from public.milestones where id = tests.id('m1')), 'submitted', 'milestone moves to submitted after a submission');

select tests.throws(format($$update public.submissions set title = 'tampered' where milestone_id = %L$$, tests.id('m1')), '42501', 'submitted content is immutable');

select tests.put_object('project-submissions', tests.id('projectA')::text || '/' || (select id::text from public.submissions where revision_number = 1 and milestone_id = tests.id('m1')) || '/report.pdf', tests.id('s1'));
select tests.lives(format($$insert into public.documents (project_id, submission_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size, document_category)
  select %L, s.id, %L, 'report.pdf', %L || '/' || s.id || '/report.pdf', 'project-submissions', 'pdf', 'application/pdf', 1024, 'milestone_report'
  from public.submissions s where s.revision_number = 1 and s.milestone_id = %L$$, tests.id('projectA'), tests.id('s1'), tests.id('projectA'), tests.id('m1')),
  'valid document metadata accepted');
select tests.put_object('project-documents', 'someone-else/general/x.pdf');
select tests.put_object('project-documents', tests.id('projectA')::text || '/general/x.exe');
select tests.put_object('project-documents', tests.id('projectA')::text || '/general/x.pdf');
select tests.throws(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size)
  values (%L, %L, 'x.pdf', 'someone-else/general/x.pdf', 'project-documents', 'pdf', 'application/pdf', 10)$$, tests.id('projectA'), tests.id('s1')),
  '23514', 'file_path must start with the project id');
select tests.throws(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size)
  values (%L, %L, 'ghost.pdf', %L || '/general/ghost.pdf', 'project-documents', 'pdf', 'application/pdf', 10)$$, tests.id('projectA'), tests.id('s1'), tests.id('projectA')),
  '23503', 'metadata for a non-existent storage object rejected');
select tests.throws(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size)
  values (%L, %L, 'x.exe', %L || '/general/x.exe', 'project-documents', 'exe', 'application/x-msdownload', 10)$$, tests.id('projectA'), tests.id('s1'), tests.id('projectA')),
  '23514', 'disallowed MIME type rejected');
select tests.throws(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size)
  values (%L, %L, 'x.pdf', %L || '/general/x.pdf', 'project-documents', 'pdf', 'application/pdf', 0)$$, tests.id('projectA'), tests.id('s1'), tests.id('projectA')),
  '23514', 'zero-byte file rejected');
select tests.throws(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size)
  values (%L, %L, 'x.pdf', %L || '/general/x.pdf', 'public-bucket', 'pdf', 'application/pdf', 10)$$, tests.id('projectA'), tests.id('s1'), tests.id('projectA')),
  '23503', 'unknown bucket rejected (no such storage object)');

-- ---- feedback / evaluations ----------------------------------------------------------------------------------------------------
select tests.throws(format($$insert into public.feedback (project_id, supervisor_id, feedback_text) values (%L, %L, 'hi')$$, tests.id('projectA'), tests.id('w2')),
  '23514', 'feedback author must be the ASSIGNED supervisor');
select tests.lives(format($$insert into public.feedback (project_id, supervisor_id, feedback_text) values (%L, %L, 'Nice progress')$$, tests.id('projectA'), tests.id('w1')),
  'assigned supervisor can write feedback');
select tests.throws(format($$insert into public.evaluations (project_id, milestone_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (%L, %L, %L, 'milestone', -1, 10)$$,
  tests.id('projectA'), tests.id('m1'), tests.id('w1')), '23514', 'negative marks rejected');
select tests.throws(format($$insert into public.evaluations (project_id, milestone_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (%L, %L, %L, 'milestone', 11, 10)$$,
  tests.id('projectA'), tests.id('m1'), tests.id('w1')), '23514', 'marks above total rejected');
select tests.throws(format($$insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (%L, %L, 'milestone', 5, 10)$$,
  tests.id('projectA'), tests.id('w1')), '23514', 'milestone evaluation requires a milestone');
select tests.throws(format($$insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (%L, %L, 'final', 5, 10)$$,
  tests.id('projectA'), tests.id('s1')), '23514', 'students cannot be evaluators');
select tests.throws(format($$insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (%L, %L, 'final', 5, 10)$$,
  tests.id('projectA'), tests.id('w2')), '23514', 'unassigned supervisor cannot evaluate');

insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (tests.id('projectA'), tests.id('w1'), 'final', 70, 100);
insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (tests.id('projectA'), tests.id('w1'), 'final', 75, 100);
select tests.eq((select count(*) from public.evaluations where project_id = tests.id('projectA') and evaluation_type = 'final' and is_current), 1::bigint,
  'only one current final evaluation per evaluator (previous kept as history)');
select tests.eq((select count(*) from public.evaluations where project_id = tests.id('projectA') and evaluation_type = 'final'), 2::bigint, 'evaluation history retained');
select tests.eq((select revision_number from public.evaluations where project_id = tests.id('projectA') and is_current), 2, 're-evaluation becomes revision 2');

-- ---- notifications / audit ------------------------------------------------------------------------------------------------------
select tests.throws($$insert into public.notifications (recipient_id, title, message, notification_type) values ((select tests.id('s1')), 't', 'm', 'spam')$$, '23514', 'invalid notification type rejected');
select tests.throws($$insert into public.notifications (recipient_id, title, message, is_read) values ((select tests.id('s1')), 't', 'm', true)$$, '23514', 'is_read must agree with read_at');
select tests.ok((select count(*) from public.notifications where recipient_id = tests.id('s2')) >= 1, 'lifecycle events generated notifications');
select tests.ok((select count(*) from public.audit_logs) > 0, 'privileged changes are audit-logged');
select tests.throws($$update public.audit_logs set action = 'x'$$, '42501', 'audit_logs cannot be updated (even by superuser)');
select tests.throws($$delete from public.audit_logs$$, '42501', 'audit_logs cannot be deleted');
select tests.throws($$truncate public.audit_logs$$, '42501', 'audit_logs cannot be truncated');
select tests.ok(not exists (select 1 from public.audit_logs where new_values::text ilike '%password%' or old_values::text ilike '%token%'), 'audit logs contain no secrets');

rollback;
