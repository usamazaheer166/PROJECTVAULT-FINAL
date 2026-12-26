-- 04: RLS from the supervisor's and admin's point of view
begin;
select tests.make_fixture();
insert into public.submissions (project_id, submitted_by, submission_type, title) values (tests.id('projectA'), tests.id('s1'), 'other', 'Team A doc');

-- ======== supervisor scope ============================================================================
select tests.as_user(tests.id('w1'));
select tests.rows('select 1 from public.projects', 1, 'w1 sees only the project they supervise');
select tests.rows(format('select 1 from public.projects where id = %L', tests.id('projectB')), 0, 'w1 cannot see an unassigned project');
select tests.rows('select 1 from public.teams', 1, 'w1 sees only the team of their project');
select tests.rows('select 1 from public.team_members', 2, 'w1 sees the members of their team only');
select tests.rows('select 1 from public.profiles', 3, 'w1 sees self + the two students they supervise');
select tests.rows(format('select 1 from public.profiles where id = %L', tests.id('s3')), 0, 'w1 cannot read unrelated student profiles');
select tests.rows(format('select 1 from public.profiles where id = %L', tests.id('admin')), 0, 'w1 cannot read the admin profile');
select tests.rows('select 1 from public.submissions', 1, 'w1 sees submissions of their project');
select tests.rows('select 1 from public.audit_logs', 0, 'supervisors cannot read audit logs');
select tests.lives(format($$insert into public.milestones (project_id, milestone_title, milestone_number, due_date, created_by) values (%L, 'Design', 2, current_date + 30, %L)$$, tests.id('projectA'), tests.id('w1')),
  'assigned supervisor can create milestones');
select tests.denied(format($$insert into public.milestones (project_id, milestone_title, milestone_number, due_date, created_by) values (%L, 'sneaky', 1, current_date + 30, %L)$$, tests.id('projectB'), tests.id('w1')),
  'supervisor cannot create milestones on an unassigned project');
select tests.lives(format($$update public.submissions set submission_status = 'under_review' where project_id = %L$$, tests.id('projectA')), 'supervisor can review submissions');
select tests.eq((select reviewed_by from public.submissions where project_id = tests.id('projectA')), tests.id('w1'), 'reviewer is recorded from auth.uid(), not from the client');
select tests.throws(format($$update public.submissions set title = 'edited by supervisor' where project_id = %L$$, tests.id('projectA')), '42501', 'supervisor cannot rewrite submission content');
select tests.lives(format($$insert into public.feedback (project_id, supervisor_id, feedback_text) values (%L, %L, 'Please add tests')$$, tests.id('projectA'), tests.id('w1')), 'supervisor can give feedback');
select tests.denied(format($$insert into public.feedback (project_id, supervisor_id, feedback_text) values (%L, %L, 'x')$$, tests.id('projectB'), tests.id('w1')), 'supervisor cannot give feedback on an unassigned project');
select tests.denied(format($$insert into public.feedback (project_id, supervisor_id, feedback_text) values (%L, %L, 'spoofed author')$$, tests.id('projectA'), tests.id('w2')), 'supervisor cannot post feedback as another supervisor');
select tests.lives(format($$insert into public.evaluations (project_id, milestone_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (%L, %L, %L, 'milestone', 8, 10)$$,
  tests.id('projectA'), tests.id('m1'), tests.id('w1')), 'supervisor can record a milestone evaluation');
select tests.denied(format($$insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks, released_to_students) values (%L, %L, 'final', 9, 10, true)$$,
  tests.id('projectA'), tests.id('w1')), 'new evaluations cannot be created pre-released');
select tests.throws(format($$update public.evaluations set marks_obtained = 10 where project_id = %L$$, tests.id('projectA')), '42501', 'marks cannot be edited in place (new revision required)');
select tests.throws(format($$update public.profiles set role = 'admin' where id = %L$$, tests.id('w1')), '42501', 'supervisor cannot escalate to admin');
select tests.throws(format($$select public.admin_set_user_role(%L, 'admin')$$, tests.id('w1')), '42501', 'supervisor cannot call admin_set_user_role');
select tests.throws(format($$select public.assign_supervisor(%L, %L)$$, tests.id('projectB'), tests.id('w1')), '42501', 'supervisor cannot assign supervisors');
select tests.throws(format($$insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by) values (%L, %L, %L)$$, tests.id('projectB'), tests.id('w1'), tests.id('w1')), '23514', 'supervisor cannot self-assign (assigned_by must be admin)');
select tests.affects(format($$update public.projects set priority = 'high' where id = %L$$, tests.id('projectB')), 0, 'supervisor cannot modify an unassigned project');
select tests.lives(format($$update public.projects set priority = 'high' where id = %L$$, tests.id('projectA')), 'supervisor can update planning fields of their project');
select tests.throws(format($$update public.projects set project_title = 'renamed by supervisor' where id = %L$$, tests.id('projectA')), '42501', 'supervisor cannot edit proposal content');
select tests.throws(format($$update public.projects set assigned_supervisor_id = %L where id = %L$$, tests.id('w2'), tests.id('projectA')), '42501', 'supervisor cannot change assigned_supervisor_id directly');
select tests.throws($$select public.mark_overdue_milestones()$$, '42501', 'scheduled-job RPCs are not callable by supervisors');

-- A supervisor whose assignment is REVOKED loses all access; the other supervisor gains it.
select tests.as_user(tests.id('admin'));
select tests.lives(format($$select public.assign_supervisor(%L, %L)$$, tests.id('projectA'), tests.id('w2')), 'admin reassigns project A to w2');
select tests.as_user(tests.id('w1'));
select tests.rows('select 1 from public.projects', 0, 'former supervisor w1 no longer sees the project');
select tests.rows('select 1 from public.submissions', 0, 'former supervisor no longer sees submissions');
select tests.denied(format($$insert into public.feedback (project_id, supervisor_id, feedback_text) values (%L, %L, 'late feedback')$$, tests.id('projectA'), tests.id('w1')), 'former supervisor cannot write feedback');
select tests.as_user(tests.id('w2'));
select tests.rows('select 1 from public.projects', 1, 'new supervisor w2 sees the project');
select tests.rows('select 1 from public.feedback', 1, 'new supervisor sees the existing feedback history');

-- ======== proposal review by supervisor / admin =================================================================
select tests.as_user(tests.id('s3'));
select tests.lives(format($$update public.projects set proposal_status = 'submitted' where id = %L$$, tests.id('projectB')), 'leader of B submits proposal');
select tests.as_user(tests.id('w1'));
select tests.denied(format($$insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (%L, %L, 'approved', 'fine')$$, tests.id('projectB'), tests.id('w1')),
  'unassigned supervisor cannot review a proposal');
select tests.as_user(tests.id('admin'));
select tests.lives(format($$insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (%L, %L, 'approved', 'Approved')$$, tests.id('projectB'), tests.id('admin')), 'admin records review');
select tests.denied(format($$insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (%L, %L, 'approved', 'forged reviewer')$$, tests.id('projectB'), tests.id('w2')),
  'reviewer_id must equal the caller');
select tests.lives(format($$update public.projects set proposal_status = 'approved' where id = %L$$, tests.id('projectB')), 'admin approves proposal');
select tests.eq((select project_status from public.projects where id = tests.id('projectB')), 'approved', 'project becomes approved');
select tests.throws(format($$update public.proposal_reviews set review_status = 'rejected' where project_id = %L$$, tests.id('projectB')), '42501', 'review history cannot be edited');
select tests.throws(format($$delete from public.proposal_reviews where project_id = %L$$, tests.id('projectB')), '42501', 'review history cannot be deleted');

-- ======== admin powers ==========================================================================================
select tests.rows('select 1 from public.projects', 2, 'admin sees all projects');
select tests.rows('select 1 from public.profiles', 8, 'admin sees all profiles');
select tests.ok((select count(*) from public.audit_logs) > 0, 'admin can read audit logs');
select tests.lives(format($$select public.admin_set_user_role(%L, 'worker')$$, tests.id('s5')), 'admin can promote a student without team history to supervisor');
select tests.eq((select role from public.profiles where id = tests.id('s5')), 'worker', 'role changed');
select tests.throws(format($$select public.admin_set_user_role(%L, 'supervisor')$$, tests.id('w2')), '22023', 'non-canonical role values are rejected');
select tests.throws(format($$select public.admin_set_user_role(%L, 'worker')$$, tests.id('s1')), '23514', 'a student with team history cannot be re-roled');
select tests.throws(format($$select public.admin_set_user_role(%L, 'user')$$, tests.id('w2')), '23514', 'a supervisor with active assignments cannot be demoted');
select tests.throws(format($$select public.admin_set_user_role(%L, 'user')$$, tests.id('admin')), '42501', 'admin cannot change their own role');
select tests.throws(format($$select public.admin_set_account_status(%L, 'suspended')$$, tests.id('admin')), '42501', 'admin cannot suspend themselves');
select tests.lives(format($$select public.admin_set_account_status(%L, 'suspended')$$, tests.id('s2')), 'admin can suspend an account');
select tests.lives(format($$select public.admin_update_profile_details(%L, %L, 'CS-002X')$$, tests.id('s2'), tests.id('cs')), 'admin can update department/registration details');
select tests.ok(exists (select 1 from public.audit_logs where action = 'profiles.update' and actor_id = tests.id('admin') and new_values ? 'role'), 'role change is audit-logged with the admin as actor');
select tests.throws($$update public.audit_logs set action = 'x'$$, '42501', 'admins cannot update audit logs (no privilege)');
select tests.throws($$delete from public.audit_logs$$, '42501', 'admins cannot delete audit logs');
select tests.throws($$insert into public.audit_logs (action, entity_type) values ('forged', 'x')$$, '42501', 'admins cannot forge audit rows through the API');
select tests.lives($$insert into public.departments (department_name, department_code) values ('Mathematics', 'MATH')$$, 'admin manages departments');
select tests.lives($$update public.departments set status = 'inactive' where department_code = 'MATH'$$, 'admin can deactivate a department');

-- suspended users lose access immediately
select tests.as_user(tests.id('s2'));
select tests.rows('select 1 from public.projects', 0, 'a suspended student sees nothing');
select tests.rows('select 1 from public.profiles where id = auth.uid()', 1, '...except their own profile row');
select tests.denied(format($$insert into public.submissions (project_id, submitted_by, submission_type, title) values (%L, %L, 'other', 'x')$$, tests.id('projectA'), tests.id('s2')), 'a suspended student cannot submit');

-- department directory
select tests.as_user(tests.id('s1'));
select tests.rows('select 1 from public.departments', 2, 'students see active departments only');
select tests.denied($$insert into public.departments (department_name, department_code) values ('Rogue', 'RG')$$, 'students cannot create departments');
select tests.rows(format($$select 1 from public.find_student_by_registration('CS-003')$$), 1, 'a student can look up a classmate by exact registration number');
select tests.rows(format($$select 1 from public.find_student_by_registration('CS-0')$$), 0, 'partial registration numbers do not match (no enumeration)');
select tests.as_user(tests.id('w1'));
select tests.throws($$select * from public.find_student_by_registration('CS-003')$$, '42501', 'supervisors cannot use the student lookup');

-- ======== service role / scheduled jobs =============================================================================
select tests.as_postgres();
update public.milestones set due_date = current_date - 2 where id = tests.id('m1');
select tests.as_service();
select tests.eq((select public.mark_overdue_milestones()), 1, 'service role can run the overdue job');
select tests.as_postgres();
select tests.eq((select milestone_status from public.milestones where id = tests.id('m1')), 'overdue', 'milestone marked overdue');
select tests.ok(exists (select 1 from public.notifications where notification_type = 'milestone_deadline' and related_milestone_id = tests.id('m1')), 'overdue notification created');
select tests.as_service();
select tests.lives($$select public.notify_upcoming_milestone_deadlines(5)$$, 'service role can run the deadline reminder job');
select tests.lives(format($$update public.profiles set role = 'worker' where id = %L$$, tests.id('s4')), 'service role (trusted) may change roles directly');
select tests.as_postgres();

rollback;
