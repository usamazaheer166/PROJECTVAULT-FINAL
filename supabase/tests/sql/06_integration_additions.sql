-- 06: migrations 029-035 (integration additions) + extra security-boundary checks
begin;
select tests.make_fixture();

-- ======== 029 registration with department ==========================================================
do $$ declare v uuid := gen_random_uuid(); v2 uuid := gen_random_uuid(); v3 uuid := gen_random_uuid(); v4 uuid := gen_random_uuid(); d_inactive uuid;
begin
  insert into auth.users (id, email, raw_user_meta_data)
    values (v, 'dept1@test.local', jsonb_build_object('full_name','D One','role','admin','department_id', tests.id('cs')::text));
  perform tests.eq((select department_id from public.profiles where id = v), tests.id('cs'), 'registration metadata department_id is applied');
  perform tests.eq((select role from public.profiles where id = v), 'user', 'role in metadata still ignored when department supplied');
  insert into auth.users (id, email, raw_user_meta_data) values (v2, 'dept2@test.local', '{"department_id":"not-a-uuid"}');
  perform tests.ok((select department_id from public.profiles where id = v2) is null, 'garbage department_id ignored');
  insert into auth.users (id, email, raw_user_meta_data) values (v3, 'dept3@test.local', jsonb_build_object('department_id', gen_random_uuid()::text));
  perform tests.ok((select department_id from public.profiles where id = v3) is null, 'unknown department_id ignored');
  insert into public.departments (department_name, department_code, status) values ('Closed', 'ZZ', 'inactive') returning id into d_inactive;
  insert into auth.users (id, email, raw_user_meta_data) values (v4, 'dept4@test.local', jsonb_build_object('department_id', d_inactive::text));
  perform tests.ok((select department_id from public.profiles where id = v4) is null, 'inactive department_id ignored');
end $$;

-- ======== 030 supervisor fields ======================================================================
select tests.as_user(tests.id('w1'));
select tests.throws(format($$update public.profiles set supervision_capacity = 99 where id = %L$$, tests.id('w1')), '42501', 'supervisor cannot set own capacity (column grant)');
select tests.throws(format($$select public.admin_update_supervisor_details(%L, 'Prof', '{ai}', 5)$$, tests.id('w1')), '42501', 'worker cannot call admin_update_supervisor_details');
select tests.as_user(tests.id('s1'));
select tests.throws(format($$select public.admin_update_supervisor_details(%L, 'Prof', '{ai}', 5)$$, tests.id('w1')), '42501', 'student cannot call admin_update_supervisor_details');
select tests.as_anon();
select tests.throws(format($$select public.admin_update_supervisor_details(%L, 'Prof', '{ai}', 5)$$, tests.id('w1')), '42501', 'anon cannot execute admin_update_supervisor_details');
select tests.as_user(tests.id('admin'));
select tests.lives(format($$select public.admin_update_supervisor_details(%L, 'Senior Lecturer', '{ai,iot}', 5)$$, tests.id('w1')), 'admin updates supervisor details');
select tests.eq((select supervision_capacity from public.profiles where id = tests.id('w1')), 5, 'capacity stored');
select tests.throws(format($$select public.admin_update_supervisor_details(%L, 'x', '{}', 5)$$, tests.id('s1')), 'P0002', 'cannot set staff details on a student');
select tests.throws(format($$select public.admin_update_supervisor_details(%L, 'x', '{}', 500)$$, tests.id('w1')), '23514', 'capacity range enforced');

-- ======== 031 evaluation criteria =====================================================================
select tests.as_user(tests.id('w1'));
select tests.throws(format($$insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks, criteria_scores)
  values (%L, %L, 'final', 75, 100, '{"problem":14,"design":18}')$$, tests.id('projectA'), tests.id('w1')), '23514', 'criteria breakdown must add up to marks_obtained');
select tests.throws(format($$insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks, criteria_scores)
  values (%L, %L, 'final', 10, 100, '{"problem":"ten"}')$$, tests.id('projectA'), tests.id('w1')), '23514', 'non-numeric criterion rejected');
select tests.throws(format($$insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks, criteria_scores)
  values (%L, %L, 'final', 10, 100, '[10]')$$, tests.id('projectA'), tests.id('w1')), '23514', 'criteria must be an object');
select tests.lives(format($$insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks, criteria_scores, comments)
  values (%L, %L, 'final', 75, 100, '{"problem":14,"design":18,"implementation":27,"testing":6,"documentation":5,"presentation":5}', 'solid work')$$,
  tests.id('projectA'), tests.id('w1')), 'valid rubric evaluation inserted');
select tests.denied(format($$update public.evaluations set criteria_scores = '{"a":75}' where project_id = %L$$, tests.id('projectA')), 'supervisor cannot edit criteria_scores afterwards');
select tests.as_user(tests.id('s1'));
select tests.rows(format($$select 1 from public.evaluations where project_id = %L$$, tests.id('projectA')), 0, 'student cannot see unreleased evaluation (criteria not leaked)');
select tests.denied(format($$update public.evaluations set criteria_scores = '{"a":75}' where project_id = %L$$, tests.id('projectA')), 'student cannot edit criteria_scores');
select tests.as_user(tests.id('w1'));
select tests.lives(format($$update public.evaluations set released_to_students = true where project_id = %L$$, tests.id('projectA')), 'supervisor releases the evaluation');
select tests.as_user(tests.id('s1'));
select tests.eq((select (criteria_scores ->> 'implementation')::int from public.evaluations where project_id = tests.id('projectA')), 27, 'student sees rubric after release');

-- ======== 032 mp4 ====================================================================================
select tests.as_postgres();
select tests.lives(format($$insert into public.submissions (project_id, submitted_by, submission_type, title) values (%L, %L, 'other', 'demo video')$$, tests.id('projectA'), tests.id('s1')), 'plain submission for mp4 test');
select tests.put_object('project-submissions', tests.id('projectA')::text || '/' || (select id from public.submissions where title = 'demo video')::text || '/demo.mp4', tests.id('s1'));
select tests.lives(format($$insert into public.documents (project_id, submission_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size, document_category)
  select %L, id, %L, 'demo.mp4', %L || '/' || id::text || '/demo.mp4', 'project-submissions', 'mp4', 'video/mp4', 1000, 'other' from public.submissions where title = 'demo video'$$,
  tests.id('projectA'), tests.id('s1'), tests.id('projectA')::text), 'mp4 metadata accepted in project-submissions');
select tests.put_object('project-documents', tests.id('projectA')::text || '/general/demo.mp4', tests.id('s1'));
select tests.throws(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size, document_category)
  values (%L, %L, 'demo.mp4', %L, 'project-documents', 'mp4', 'video/mp4', 1000, 'other')$$, tests.id('projectA'), tests.id('s1'), tests.id('projectA')::text || '/general/demo.mp4'), '23514', 'mp4 refused in project-documents');
select tests.ok(array_position((select allowed_mime_types from storage.buckets where id = 'project-submissions'), 'video/mp4') is not null, 'submissions bucket allows video/mp4');
select tests.ok(array_position((select allowed_mime_types from storage.buckets where id = 'project-documents'), 'video/mp4') is null, 'documents bucket still refuses video/mp4');
select tests.ok(array_position((select allowed_mime_types from storage.buckets where id = 'project-submissions'), 'application/x-msdownload') is null, 'executables still refused');

-- ======== 033 weights + team size ======================================================================
select tests.as_user(tests.id('w1'));
select tests.lives(format($$update public.milestones set weight_percentage = 60 where id = %L$$, tests.id('m1')), 'weight 60 on m1');
select tests.lives(format($$insert into public.milestones (project_id, milestone_title, milestone_number, due_date, created_by, weight_percentage) values (%L, 'Design', 2, current_date + 30, %L, 40)$$, tests.id('projectA'), tests.id('w1')), 'second milestone brings total to exactly 100');
select tests.throws(format($$insert into public.milestones (project_id, milestone_title, milestone_number, due_date, created_by, weight_percentage) values (%L, 'Extra', 3, current_date + 40, %L, 1)$$, tests.id('projectA'), tests.id('w1')), '23514', 'weights above 100 rejected');
select tests.throws(format($$update public.milestones set weight_percentage = 101 where id = %L$$, tests.id('m1')), '23514', 'weight above 100 rejected (check)');
select tests.as_postgres();
select tests.mk_user('s6', 'user', tests.id('cs')); select tests.mk_user('s7', 'user', tests.id('cs')); select tests.mk_user('s8', 'user', tests.id('cs'));
select tests.lives(format($$insert into public.team_members (team_id, student_id, member_role) values (%L, %L, 'member')$$, tests.id('teamA'), tests.id('s5')), 'third member');
select tests.lives(format($$insert into public.team_members (team_id, student_id, member_role) values (%L, %L, 'member')$$, tests.id('teamA'), tests.id('s6')), 'fourth member');
select tests.throws(format($$insert into public.team_members (team_id, student_id, member_role) values (%L, %L, 'member')$$, tests.id('teamA'), tests.id('s7')), '23514', 'fifth active member rejected');
select tests.lives(format($$update public.team_members set status = 'left' where team_id = %L and student_id = %L$$, tests.id('teamA'), tests.id('s6')), 'a member leaves');
select tests.lives(format($$insert into public.team_members (team_id, student_id, member_role) values (%L, %L, 'member')$$, tests.id('teamA'), tests.id('s7')), 'slot freed by leaving can be reused');
select tests.throws(format($$update public.team_members set status = 'active' where team_id = %L and student_id = %L$$, tests.id('teamA'), tests.id('s6')), '23514', 'reactivation above the limit rejected');

-- ======== 034 RPCs ======================================================================================
-- create_team
select tests.as_user(tests.id('s8'));
select tests.lives($$select public.create_team('  Gamma Squad ')$$, 'student creates a team via RPC');
select tests.eq((select team_name from public.teams where created_by = tests.id('s8')), 'Gamma Squad', 'team name trimmed');
select tests.eq((select member_role from public.team_members where student_id = tests.id('s8')), 'leader', 'creator is the leader');
select tests.throws($$select public.create_team('Second')$$, '23505', 'a student cannot lead two active teams in one session');
select tests.as_user(tests.id('w1'));
select tests.throws($$select public.create_team('Staff team')$$, '42501', 'supervisor cannot create a team');
select tests.as_anon();
select tests.throws($$select public.create_team('Anon team')$$, '42501', 'anon cannot execute create_team');
select tests.as_postgres();
select tests.mk_user('nodept', 'user', null);
select tests.as_user(tests.id('nodept'));
select tests.throws($$select public.create_team('No Dept')$$, '23514', 'student without department cannot create a team');

-- find_student_by_email
select tests.as_user(tests.id('s1'));
select tests.rows($$select * from public.find_student_by_email('  S5@TEST.LOCAL ')$$, 1, 'e-mail lookup is trimmed and case-insensitive');
select tests.rows(format($$select * from public.find_student_by_email(%L)$$, 's1@test.local'), 0, 'cannot look up yourself');
select tests.rows($$select * from public.find_student_by_email('w1@test.local')$$, 0, 'supervisors are not returned');
select tests.rows($$select * from public.find_student_by_email('s%')$$, 0, 'no wildcard search');
select tests.as_postgres();
select tests.mk_user('eestud', 'user', tests.id('ee'));
select tests.as_user(tests.id('s1'));
select tests.rows($$select * from public.find_student_by_email('eestud@test.local')$$, 0, 'students of other departments are not returned');
select tests.as_user(tests.id('w1'));
select tests.throws($$select * from public.find_student_by_email('s5@test.local')$$, '42501', 'supervisor cannot use student lookup');
select tests.as_anon();
select tests.throws($$select * from public.find_student_by_email('s5@test.local')$$, '42501', 'anon cannot use student lookup');

-- review_proposal : projectB lifecycle
select tests.as_user(tests.id('s3'));
select tests.lives(format($$update public.projects set proposal_status = 'submitted' where id = %L$$, tests.id('projectB')), 'student submits proposal');
select tests.as_user(tests.id('w2'));
select tests.throws(format($$select public.review_proposal(%L, 'approved', 'ok')$$, tests.id('projectB')), '42501', 'unassigned supervisor cannot review');
select tests.as_user(tests.id('s3'));
select tests.throws(format($$select public.review_proposal(%L, 'approved', 'ok')$$, tests.id('projectB')), '42501', 'student cannot review');
select tests.as_anon();
select tests.throws(format($$select public.review_proposal(%L, 'approved', 'ok')$$, tests.id('projectB')), '42501', 'anon cannot execute review_proposal');
select tests.as_user(tests.id('admin'));
select tests.lives(format($$select public.assign_supervisor(%L, %L)$$, tests.id('projectB'), tests.id('w2')), 'admin assigns supervisor to projectB');
select tests.as_user(tests.id('w2'));
select tests.throws(format($$select public.review_proposal(%L, 'revision_requested', null)$$, tests.id('projectB')), '23514', 'revision request needs a comment');
select tests.throws(format($$select public.review_proposal(%L, 'maybe', 'x')$$, tests.id('projectB')), '22023', 'unknown decision rejected');
select tests.eq((select count(*) from public.proposal_reviews where project_id = tests.id('projectB')), 0::bigint, 'failed attempts leave no review row (atomic)');
select tests.lives(format($$select public.review_proposal(%L, 'revision_requested', 'Narrow the scope')$$, tests.id('projectB')), 'assigned supervisor requests changes');
select tests.eq((select ui_status from public.v_project_overview where project_id = tests.id('projectB')), 'changes_requested', 'UI status = changes_requested');
select tests.eq((select project_status from public.projects where id = tests.id('projectB')), 'draft', 'revision_requested keeps project_status draft (student may edit)');
select tests.as_user(tests.id('s3'));
select tests.lives(format($$update public.projects set proposal_status = 'submitted' where id = %L$$, tests.id('projectB')), 'student resubmits');
select tests.eq((select ui_status from public.v_project_overview where project_id = tests.id('projectB')), 'pending', 'UI status = pending after resubmission');
select tests.as_user(tests.id('admin'));
select tests.lives(format($$select public.review_proposal(%L, 'approved', 'Looks good')$$, tests.id('projectB')), 'admin approves');
select tests.eq((select project_status from public.projects where id = tests.id('projectB')), 'approved', 'project approved');
select tests.eq((select count(*) from public.proposal_reviews where project_id = tests.id('projectB')), 2::bigint, 'two review rows recorded');

-- review_submission
select tests.as_user(tests.id('s1'));
select tests.lives(format($$insert into public.submissions (project_id, milestone_id, submitted_by, submission_type, title) values (%L, %L, %L, 'milestone', 'Requirements doc')$$, tests.id('projectA'), tests.id('m1'), tests.id('s1')), 'student submits milestone work');
select tests.eq((select milestone_status from public.milestones where id = tests.id('m1')), 'submitted', 'milestone moves to submitted');
select tests.throws($$select public.review_submission((select id from public.submissions where title = 'Requirements doc'), 'approved', null)$$, '42501', 'student cannot review a submission');
select tests.as_user(tests.id('admin'));
select tests.throws($$select public.review_submission((select id from public.submissions where title = 'Requirements doc'), 'approved', null)$$, '42501', 'admin must use direct update; RPC is supervisor-only');
select tests.as_anon();
select tests.throws($$select public.review_submission(gen_random_uuid(), 'approved', null)$$, '42501', 'anon cannot execute review_submission');
select tests.as_user(tests.id('w2'));
select tests.throws($$select public.review_submission((select id from public.submissions where title = 'Requirements doc'), 'approved', null)$$, 'P0002', 'unassigned supervisor cannot even see the submission (no existence leak)');
select tests.as_user(tests.id('w1'));
select tests.throws($$select public.review_submission((select id from public.submissions where title = 'Requirements doc'), 'revision_requested', null)$$, '23514', 'revision needs feedback');
select tests.throws($$select public.review_submission(gen_random_uuid(), 'approved', null)$$, 'P0002', 'unknown submission');
select tests.lives($$select public.review_submission((select id from public.submissions where title = 'Requirements doc'), 'revision_requested', 'Add use cases')$$, 'supervisor requests revision');
select tests.eq((select milestone_status from public.milestones where id = tests.id('m1')), 'revision_requested', 'milestone follows the decision');
select tests.eq((select feedback_type from public.feedback where project_id = tests.id('projectA') and submission_id is not null), 'revision_request', 'feedback recorded with type revision_request');
select tests.as_user(tests.id('s1'));
select tests.rows(format($$select 1 from public.feedback where project_id = %L$$, tests.id('projectA')), 1, 'student sees feedback on own project');
select tests.lives(format($$insert into public.submissions (project_id, milestone_id, submitted_by, submission_type, title) values (%L, %L, %L, 'milestone', 'Requirements doc v2')$$, tests.id('projectA'), tests.id('m1'), tests.id('s1')), 'student resubmits');
select tests.as_user(tests.id('w1'));
select tests.lives($$select public.review_submission((select id from public.submissions where title = 'Requirements doc v2'), 'approved', 'Great')$$, 'supervisor approves');
select tests.eq((select milestone_status from public.milestones where id = tests.id('m1')), 'approved', 'milestone approved');

-- ======== 035 views ========================================================================================
select tests.as_user(tests.id('s1'));
select tests.rows($$select 1 from public.v_project_overview$$, 1, 'student sees only own project overview');
select tests.eq((select ui_status from public.v_project_overview limit 1), 'in_progress', 'ui_status in_progress for delivery phase');
select tests.rows(format($$select 1 from public.v_project_activity where project_id = %L$$, tests.id('projectB')), 0, 'activity feed does not leak other teams');
select tests.ok((select count(*) from public.v_project_activity where project_id = tests.id('projectA')) >= 4, 'activity feed shows own project events');
select tests.rows($$select 1 from public.v_supervisor_load$$, 1, 'student sees only their supervisor in load view');
select tests.as_user(tests.id('w1'));
select tests.lives(format($$update public.milestones set completion_percentage = 50 where id = %L$$, tests.id('m1')), 'supervisor sets partial completion');
select tests.eq((select progress from public.v_project_overview where project_id = tests.id('projectA')), 30::numeric, 'weighted progress = 60% weight * 50% / 100% total weights = 30');
select tests.as_postgres();
select tests.lives(format($$update public.milestones set due_date = current_date - 1 where id = %L$$, tests.id('m1')), 'make milestone late');
select tests.as_user(tests.id('s1'));
select tests.ok((select is_delayed from public.v_project_overview where project_id = tests.id('projectA')) is not null, 'is_delayed computed');
select tests.as_user(tests.id('admin'));
select tests.rows($$select 1 from public.v_supervisor_load$$, 2, 'admin sees both supervisors');
select tests.eq((select active_projects from public.v_supervisor_load where supervisor_id = tests.id('w1')), 1::bigint, 'w1 has one active assignment');
select tests.eq((select active_projects from public.v_supervisor_load where supervisor_id = tests.id('w2')), 1::bigint, 'w2 has one active assignment (projectB)');
select tests.as_anon();
select tests.throws($$select * from public.v_project_overview$$, '42501', 'anon cannot read v_project_overview');
select tests.throws($$select * from public.v_project_activity$$, '42501', 'anon cannot read v_project_activity');
select tests.throws($$select * from public.v_supervisor_load$$, '42501', 'anon cannot read v_supervisor_load');

-- ======== structural: nothing new is executable by anon ====================================================
select tests.as_postgres();
select tests.eq((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname in ('public', 'private') and p.prokind = 'f'
                    and (has_function_privilege('anon', p.oid, 'execute'))), 0::bigint, 'anon can execute no function in public/private');
select tests.eq((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef = false
                    and p.proname in ('create_team', 'review_proposal', 'review_submission')), 3::bigint, 'workflow RPCs are SECURITY INVOKER (RLS stays in force)');

-- ======== frontend 'new proposal' flow end to end (draft project + proposal file) =============================
select tests.as_user(tests.id('s8'));
select tests.lives(format($$insert into public.projects (project_title, abstract, description, category, department_id, academic_session_id, team_id, created_by)
  select 'Smart Irrigation Controller', 'abstract text', 'long description text', 'IoT', department_id, academic_session_id, id, %L from public.teams where created_by = %L$$,
  tests.id('s8'), tests.id('s8')), 'team leader creates a draft proposal');
select tests.lives(format($$insert into storage.objects (bucket_id, name, owner_id)
  select 'project-documents', id::text || '/general/proposal.pdf', %L from public.projects where created_by = %L$$, tests.id('s8')::text, tests.id('s8')),
  'proposal file can be uploaded to a DRAFT project');
select tests.lives(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size, document_category)
  select id, %L, 'proposal.pdf', id::text || '/general/proposal.pdf', 'project-documents', 'pdf', 'application/pdf', 2048, 'proposal' from public.projects where created_by = %L$$, tests.id('s8'), tests.id('s8')),
  'proposal document metadata registered on the draft');
select tests.lives(format($$update public.projects set proposal_status = 'submitted' where created_by = %L$$, tests.id('s8')), 'leader submits the proposal');
select tests.eq((select ui_status from public.v_project_overview where project_title = 'Smart Irrigation Controller'), 'pending', 'ui_status pending after submission');

-- ======== auth contract: suspended user can read ONLY their own profile =====================================
select tests.as_user(tests.id('admin'));
select tests.lives(format($$select public.admin_set_account_status(%L, 'suspended')$$, tests.id('s2')), 'admin suspends s2');
select tests.as_user(tests.id('s2'));
select tests.eq((select account_status from public.profiles where id = tests.id('s2')), 'suspended', 'suspended user can still read own profile (status check at login)');
select tests.rows('select 1 from public.profiles', 1, 'suspended user sees no other profile');
select tests.rows('select 1 from public.teams', 0, 'suspended user sees no rows of teams');
select tests.rows('select 1 from public.team_members', 1, 'suspended user sees only their own membership row (no teammates)');
select tests.rows('select 1 from public.supervisor_assignments', 0, 'suspended user sees no rows of supervisor_assignments');
select tests.rows('select 1 from public.proposal_reviews', 0, 'suspended user sees no rows of proposal_reviews');
select tests.rows('select 1 from public.proposal_revisions', 0, 'suspended user sees no rows of proposal_revisions');
select tests.rows('select 1 from public.milestones', 0, 'suspended user sees no rows of milestones');
select tests.rows('select 1 from public.submissions', 0, 'suspended user sees no rows of submissions');
select tests.rows('select 1 from public.documents', 0, 'suspended user sees no rows of documents');
select tests.rows('select 1 from public.feedback', 0, 'suspended user sees no rows of feedback');
select tests.rows('select 1 from public.evaluations', 0, 'suspended user sees no rows of evaluations');
select tests.rows('select 1 from public.notifications', 0, 'suspended user sees no rows of notifications');
select tests.rows('select 1 from public.audit_logs', 0, 'suspended user sees no rows of audit_logs');
select tests.rows('select 1 from public.v_project_activity', 0, 'suspended user sees no rows of v_project_activity');
select tests.rows('select 1 from public.v_supervisor_load', 0, 'suspended user sees no rows of v_supervisor_load');
select tests.rows('select 1 from public.projects', 0, 'suspended user sees no projects');
select tests.rows('select 1 from public.v_project_overview', 0, 'suspended user sees nothing in dashboard views');
select tests.throws($$select public.create_team('Suspended team')$$, '42501', 'suspended user cannot create a team');

select tests.rows('select 1 from storage.objects', 0, 'suspended user sees no storage objects');
select tests.as_user(tests.id('admin'));
select tests.lives(format($$select public.admin_set_account_status(%L, 'active')$$, tests.id('s2')), 'admin reactivates s2');
select tests.as_user(tests.id('s2'));
select tests.ok((select count(*) from public.profiles) > 1, 'reactivated user sees teammates again');
select tests.ok((select count(*) from public.notifications) > 0, 'reactivated user sees notifications again');
select tests.ok((select count(*) from storage.objects) > 0, 'reactivated user sees team storage objects again');

rollback;
