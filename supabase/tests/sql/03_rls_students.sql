-- 03: RLS from the student's point of view (negative security tests)
begin;
select tests.make_fixture();
-- extra data created as the trusted role
insert into public.feedback (project_id, supervisor_id, student_id, feedback_text, feedback_type)
  values (tests.id('projectA'), tests.id('w1'), tests.id('s1'), 'Private note for s1', 'general');
insert into public.feedback (project_id, supervisor_id, feedback_text) values (tests.id('projectA'), tests.id('w1'), 'Team-wide note');
insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (tests.id('projectA'), tests.id('w1'), 'final', 80, 100);
insert into public.submissions (project_id, submitted_by, submission_type, title) values (tests.id('projectA'), tests.id('s1'), 'other', 'Team A private submission');

-- ======== visibility isolation =========================================================================
select tests.as_user(tests.id('s1'));
select tests.rows('select 1 from public.projects', 1, 's1 sees exactly one project (their own team''s)');
select tests.rows(format('select 1 from public.projects where id = %L', tests.id('projectB')), 0, 's1 cannot see another team''s project');
select tests.rows(format('select 1 from public.teams where id = %L', tests.id('teamB')), 0, 's1 cannot see another team');
select tests.rows(format('select 1 from public.team_members where team_id = %L', tests.id('teamB')), 0, 's1 cannot see another team''s members');
select tests.rows('select 1 from public.profiles', 3, 's1 sees only self, teammate and the project supervisor');
select tests.rows(format('select 1 from public.profiles where id = %L', tests.id('s3')), 0, 's1 cannot read an unrelated student''s profile');
select tests.rows(format('select 1 from public.profiles where id = %L', tests.id('admin')), 0, 's1 cannot read the admin profile');
select tests.rows('select 1 from public.feedback', 2, 's1 sees team-wide and own personal feedback');
select tests.rows('select 1 from public.evaluations', 0, 'unreleased marks are hidden from students');
select tests.rows('select 1 from public.audit_logs', 0, 'students cannot read audit logs');
select tests.rows('select 1 from public.notifications', (select count(*) from public.notifications where recipient_id = tests.id('s1')), 's1 sees exactly their own notifications');

select tests.as_user(tests.id('s2'));
select tests.rows('select 1 from public.feedback', 1, 's2 does NOT see feedback addressed personally to s1');
select tests.rows('select 1 from public.submissions', 1, 's2 sees the team''s submissions');

select tests.as_user(tests.id('s3'));
select tests.rows('select 1 from public.submissions', 0, 's3 cannot see team A''s submissions');
select tests.rows('select 1 from public.feedback', 0, 's3 cannot see team A''s feedback');
select tests.rows('select 1 from public.milestones', 0, 's3 cannot see team A''s milestones');
select tests.rows('select 1 from public.proposal_reviews', 0, 's3 cannot see team A''s reviews');

select tests.as_user(tests.id('s5'));
select tests.rows('select 1 from public.projects', 0, 'a student with no team sees no projects');
select tests.rows('select 1 from public.teams', 0, 'a student with no team sees no teams');

-- ======== profile / role escalation ===============================================================================
select tests.as_user(tests.id('s1'));
select tests.throws(format($$update public.profiles set role = 'admin' where id = %L$$, tests.id('s1')), '42501', 'student cannot promote themselves to admin');
select tests.throws(format($$update public.profiles set role = 'worker' where id = %L$$, tests.id('s1')), '42501', 'student cannot promote themselves to worker');
select tests.throws(format($$update public.profiles set account_status = 'active', email = 'x@y.z' where id = %L$$, tests.id('s1')), '42501', 'student cannot change email/status');
select tests.throws(format($$update public.profiles set department_id = null where id = %L$$, tests.id('s1')), '42501', 'student cannot change department');
select tests.throws(format($$update public.profiles set registration_number = 'CS-999' where id = %L$$, tests.id('s1')), '42501', 'student cannot change registration number');
select tests.affects(format($$update public.profiles set phone = '+920000000' where id = %L$$, tests.id('s1')), 1, 'student can update own phone');
select tests.affects(format($$update public.profiles set full_name = 'New Name' where id = %L$$, tests.id('s1')), 1, 'student can update own name');
select tests.affects(format($$update public.profiles set phone = 'hacked' where id = %L$$, tests.id('s2')), 0, 'student cannot edit a teammate''s profile');
select tests.throws($$insert into public.profiles (id, email) values (gen_random_uuid(), 'x@x.x')$$, '42501', 'clients cannot insert profiles');
select tests.throws(format($$delete from public.profiles where id = %L$$, tests.id('s1')), '42501', 'clients cannot delete profiles');
select tests.throws(format($$select public.admin_set_user_role(%L, 'admin')$$, tests.id('s1')), '42501', 'admin_set_user_role rejects students');
select tests.throws(format($$select public.admin_set_account_status(%L, 'suspended')$$, tests.id('s2')), '42501', 'admin_set_account_status rejects students');

-- ======== project rules ==================================================================================================
select tests.as_user(tests.id('s3'));       -- leader of team B (draft project B)
select tests.affects(format($$update public.projects set project_title = 'Library Seat Tracker v2' where id = %L$$, tests.id('projectB')), 1, 'leader can edit their draft proposal');
select tests.throws(format($$update public.projects set assigned_supervisor_id = %L where id = %L$$, tests.id('w1'), tests.id('projectB')), '42501', 'student cannot assign themselves a supervisor');
select tests.throws(format($$update public.projects set proposal_status = 'approved' where id = %L$$, tests.id('projectB')), '23514', 'student cannot approve a draft');
select tests.throws(format($$update public.projects set priority = 'high' where id = %L$$, tests.id('projectB')), '42501', 'student cannot change priority');
select tests.throws(format($$update public.projects set project_code = 'PV-HACK' where id = %L$$, tests.id('projectB')), '42501', 'student cannot change project_code');
select tests.throws(format($$update public.projects set team_id = %L where id = %L$$, tests.id('teamA'), tests.id('projectB')), '42501', 'student cannot move a project to another team');
select tests.affects(format($$update public.projects set proposal_status = 'submitted' where id = %L$$, tests.id('projectB')), 1, 'leader can submit their proposal');
select tests.affects(format($$update public.projects set proposal_status = 'approved' where id = %L$$, tests.id('projectB')), 0, 'after submitting, the student can no longer touch the proposal (self-approval blocked)');
select tests.affects(format($$update public.projects set project_title = 'sneaky edit after submit' where id = %L$$, tests.id('projectB')), 0, 'proposal content is frozen after submission');
select tests.affects(format($$delete from public.projects where id = %L$$, tests.id('projectB')), 0, 'a submitted proposal cannot be deleted by the student');
select tests.throws(format($$insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (%L, %L, 'approved', 'self')$$, tests.id('projectB'), tests.id('s3')),
  '23514', 'student cannot write a proposal review (rejected by validation before RLS)');

select tests.as_user(tests.id('s4'));       -- ordinary member of team B
select tests.throws(format($$insert into public.projects (project_title, department_id, academic_session_id, team_id, created_by) values ('Member proposal', %L, %L, %L, %L)$$,
  tests.id('cs'), tests.id('session'), tests.id('teamB'), tests.id('s4')), '42501', 'ordinary members cannot create proposals (leader only)');

-- ======== supervisor assignment / milestone / evaluation writes ================================================================
select tests.as_user(tests.id('s1'));
select tests.throws(format($$insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by) values (%L, %L, %L)$$, tests.id('projectA'), tests.id('w2'), tests.id('s1')),
  '23514', 'student cannot create supervisor assignments (assigned_by must be an admin)');
select tests.throws(format($$select public.assign_supervisor(%L, %L)$$, tests.id('projectA'), tests.id('w2')), '42501', 'assign_supervisor rejects students');
select tests.denied(format($$insert into public.milestones (project_id, milestone_title, milestone_number, due_date, created_by) values (%L, 'mine', 2, current_date, %L)$$, tests.id('projectA'), tests.id('s1')), 'student cannot create milestones');
select tests.affects(format($$update public.milestones set milestone_status = 'approved' where id = %L$$, tests.id('m1')), 0, 'student cannot approve their own milestone');
select tests.denied(format($$insert into public.feedback (project_id, supervisor_id, feedback_text) values (%L, %L, 'self feedback')$$, tests.id('projectA'), tests.id('s1')), 'student cannot write feedback');
select tests.denied(format($$insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (%L, %L, 'final', 100, 100)$$, tests.id('projectA'), tests.id('s1')), 'student cannot write evaluations');
select tests.throws(format($$update public.evaluations set marks_obtained = 100 where project_id = %L$$, tests.id('projectA')), '42501', 'student cannot edit marks (no column privilege)');

-- ======== submissions ==================================================================================================================
select tests.lives(format($$insert into public.submissions (project_id, milestone_id, submitted_by, submission_type, title) values (%L, %L, %L, 'milestone', 'M1 work')$$,
  tests.id('projectA'), tests.id('m1'), tests.id('s1')), 'team member can submit milestone work');
select tests.throws(format($$insert into public.submissions (project_id, submitted_by, submission_type, title) values (%L, %L, 'other', 'into B')$$, tests.id('projectB'), tests.id('s1')),
  '42501', 'student cannot submit into another team''s project');
select tests.throws(format($$insert into public.submissions (project_id, submitted_by, submission_type, title) values (%L, %L, 'other', 'impersonation')$$, tests.id('projectA'), tests.id('s2')),
  '42501', 'student cannot submit on behalf of a teammate (submitted_by must be auth.uid())');
insert into public.submissions (project_id, submitted_by, submission_type, title, submission_status)
  values (tests.id('projectA'), tests.id('s1'), 'other', 'pre-approved', 'approved');
select tests.eq((select submission_status from public.submissions where title = 'pre-approved'), 'submitted', 'a student-supplied "approved" status is overridden to submitted');
select tests.affects(format($$update public.submissions set submission_status = 'approved' where project_id = %L$$, tests.id('projectA')), 0, 'student cannot approve submissions');
select tests.throws(format($$delete from public.submissions where project_id = %L$$, tests.id('projectA')), '42501', 'submissions are never deletable by clients (no privilege)');

-- ======== team membership manipulation ========================================================================================================
select tests.as_user(tests.id('s5'));
select tests.throws(format($$insert into public.team_members (team_id, student_id) values (%L, %L)$$, tests.id('teamA'), tests.id('s5')), '42501', 'student cannot add themselves to someone else''s team');
select tests.throws(format($$insert into public.team_members (team_id, student_id, member_role) values (%L, %L, 'leader')$$, tests.id('teamA'), tests.id('s5')), '42501', 'student cannot add themselves as leader of an existing team');
select tests.throws(format($$insert into public.teams (team_name, department_id, academic_session_id, created_by) values ('Impostor', %L, %L, %L)$$, tests.id('cs'), tests.id('session'), tests.id('s1')),
  '42501', 'student cannot create a team in someone else''s name');
select tests.throws(format($$insert into public.teams (team_name, department_id, academic_session_id, created_by) values ('Wrong dept', %L, %L, %L)$$, tests.id('ee'), tests.id('session'), tests.id('s5')),
  '42501', 'student cannot create a team in a foreign department');
select tests.lives(format($$insert into public.teams (team_name, department_id, academic_session_id, created_by) values ('Team Gamma', %L, %L, %L)$$, tests.id('cs'), tests.id('session'), tests.id('s5')), 'student can create a team');
select tests.lives(format($$insert into public.team_members (team_id, student_id, member_role) select id, %L, 'leader' from public.teams where team_name = 'Team Gamma'$$, tests.id('s5')),
  'team creator bootstraps themselves as leader');
select tests.throws(format($$insert into public.team_members (team_id, student_id, member_role) select id, %L, 'leader' from public.teams where team_name = 'Team Gamma'$$, tests.id('s4')),
  '42501', 'nobody else can become leader through insert');

select tests.as_user(tests.id('s2'));     -- ordinary member of team A
select tests.throws(format($$insert into public.team_members (team_id, student_id) values (%L, %L)$$, tests.id('teamA'), tests.id('s5')), '42501', 'ordinary members cannot add members (leader only)');
select tests.throws(format($$update public.team_members set member_role = 'leader' where team_id = %L and student_id = %L$$, tests.id('teamA'), tests.id('s2')), '42501', 'member cannot promote themselves to leader');
select tests.affects(format($$update public.team_members set status = 'removed' where team_id = %L and student_id = %L$$, tests.id('teamA'), tests.id('s1')), 0, 'member cannot remove the leader (row not updatable)');
select tests.throws(format($$select public.transfer_team_leadership(%L, %L)$$, tests.id('teamA'), tests.id('s2')), '42501', 'member cannot take over leadership via RPC');

select tests.as_user(tests.id('s1'));     -- leader of A
select tests.affects(format($$update public.team_members set status = 'removed' where team_id = %L and student_id = %L$$, tests.id('teamB'), tests.id('s4')), 0, 'leader of A cannot remove members of team B');
select tests.lives(format($$select public.transfer_team_leadership(%L, %L)$$, tests.id('teamA'), tests.id('s2')), 'leader can transfer leadership');
select tests.as_postgres();
select tests.eq((select count(*) from public.team_members where team_id = tests.id('teamA') and member_role = 'leader' and status = 'active'), 1::bigint, 'still exactly one active leader after transfer');
select tests.eq((select student_id from public.team_members where team_id = tests.id('teamA') and member_role = 'leader'), tests.id('s2'), 'leadership moved to s2');

-- ======== released evaluations ===========================================================================================================================
select tests.as_user(tests.id('w1'));
select tests.lives(format($$update public.evaluations set released_to_students = true where project_id = %L$$, tests.id('projectA')), 'evaluator can release marks');
select tests.as_user(tests.id('s2'));
select tests.rows('select 1 from public.evaluations', 1, 'team member sees RELEASED current marks');
select tests.rows('select 1 from public.v_project_final_marks', 1, 'final marks view works for the team');
select tests.as_user(tests.id('s3'));
select tests.rows('select 1 from public.evaluations', 0, 'other teams still cannot see them');
select tests.rows('select 1 from public.v_project_final_marks', 0, 'final marks view respects RLS');

-- ======== notifications ==========================================================================================================================================
select tests.as_user(tests.id('s2'));
select tests.ok((select count(*) from public.notifications) >= 1, 's2 has notifications');
select tests.rows(format('select 1 from public.notifications where recipient_id <> %L', tests.id('s2')), 0, 'notifications of other users are invisible');
select tests.affects(format($$update public.notifications set is_read = true, read_at = now() where recipient_id = %L$$, tests.id('s1')), 0, 'cannot mark someone else''s notifications');
select tests.throws($$update public.notifications set title = 'phish' where true$$, '42501', 'notification text cannot be edited by recipients');
select tests.throws(format($$insert into public.notifications (recipient_id, title, message) values (%L, 'spoof', 'spoof')$$, tests.id('s1')), '42501', 'clients cannot create notifications');
select tests.ok((select count(*) from (select 1 from public.notifications where not is_read limit 1) x) = 1, 'has unread notification');
select tests.lives($$update public.notifications set is_read = true, read_at = now() where not is_read$$, 'recipient can mark own notifications read');

-- ======== anon =============================================================================================================================================================
select tests.as_anon();
select tests.throws('select 1 from public.projects', '42501', 'anon cannot read projects');
select tests.throws('select 1 from public.profiles', '42501', 'anon cannot read profiles');
select tests.throws('select 1 from public.notifications', '42501', 'anon cannot read notifications');
select tests.throws('select 1 from public.departments', '42501', 'anon cannot read departments');
select tests.throws(format($$select public.admin_set_user_role(%L, 'admin')$$, tests.id('s1')), '42501', 'anon cannot call RPCs');
select tests.as_postgres();

rollback;
