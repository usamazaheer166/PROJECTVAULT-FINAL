-- 02: project lifecycle, proposal history, supervisor assignment history, completion rules
begin;
select tests.make_fixture();
-- a third team/project (no supervisor yet) to walk through the proposal workflow
insert into public.teams (team_name, department_id, academic_session_id, created_by) values ('Team Gamma', tests.id('cs'), tests.id('session'), tests.id('s5'));
insert into public.team_members (team_id, student_id, member_role) select id, tests.id('s5'), 'leader' from public.teams where team_name = 'Team Gamma';
insert into public.projects (project_title, department_id, academic_session_id, team_id, created_by)
  select 'Gamma Project', tests.id('cs'), tests.id('session'), t.id, tests.id('s5') from public.teams t where t.team_name = 'Team Gamma';
insert into tests.fx select 'projectC', id from public.projects where project_title = 'Gamma Project';

-- ---- proposal workflow -----------------------------------------------------------------------------
select tests.throws(format($$update public.projects set proposal_status = 'approved' where id = %L$$, tests.id('projectC')), '23514', 'draft -> approved is not a valid proposal transition');
select tests.throws(format($$update public.projects set project_status = 'approved' where id = %L$$, tests.id('projectC')), '23514', 'project_status approved cannot be set directly');
select tests.throws(format($$update public.projects set project_status = 'in_progress' where id = %L$$, tests.id('projectC')), '23514', 'draft -> in_progress is not a valid project transition');

select tests.lives(format($$update public.projects set proposal_status = 'submitted' where id = %L$$, tests.id('projectC')), 'leader/trusted can submit a proposal');
select tests.eq((select project_status from public.projects where id = tests.id('projectC')), 'pending_review', 'project_status derived: pending_review');
select tests.eq((select proposal_revision from public.projects where id = tests.id('projectC')), 1, 'submission bumps proposal_revision to 1');
select tests.eq((select count(*) from public.proposal_revisions where project_id = tests.id('projectC')), 1::bigint, 'proposal snapshot stored');

select tests.throws(format($$update public.projects set proposal_status = 'approved' where id = %L$$, tests.id('projectC')), '23514', 'approval without a review row is rejected');
select tests.throws(format($$insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (%L, %L, 'rejected', '')$$, tests.id('projectC'), tests.id('admin')),
  '23514', 'a rejection must carry a reason');
select tests.throws(format($$insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (%L, %L, 'approved', 'ok')$$, tests.id('projectC'), tests.id('w1')),
  '23514', 'a supervisor who is not assigned cannot review');
select tests.throws(format($$insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (%L, %L, 'approved', 'ok')$$, tests.id('projectC'), tests.id('s1')),
  '23514', 'a student cannot be a reviewer');

-- request a revision, resubmit -> revision 2, old review/snapshot preserved
insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (tests.id('projectC'), tests.id('admin'), 'revision_requested', 'Clarify scope');
select tests.throws(format($$update public.projects set proposal_status = 'rejected' where id = %L$$, tests.id('projectC')), '23514', 'decision must match the review that was recorded');
update public.projects set proposal_status = 'revision_requested' where id = tests.id('projectC');
select tests.eq((select project_status from public.projects where id = tests.id('projectC')), 'draft', 'revision_requested returns the project to draft');
update public.projects set project_title = 'Gamma Project (revised)', proposal_status = 'submitted' where id = tests.id('projectC');
select tests.eq((select proposal_revision from public.projects where id = tests.id('projectC')), 2, 'resubmission creates revision 2');
select tests.eq((select count(*) from public.proposal_revisions where project_id = tests.id('projectC')), 2::bigint, 'both proposal revisions are kept');
select tests.eq((select project_title from public.proposal_revisions where project_id = tests.id('projectC') and revision_number = 1), 'Gamma Project', 'revision 1 keeps the ORIGINAL title');
insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (tests.id('projectC'), tests.id('admin'), 'approved', 'Looks good');
select tests.eq((select revision_number from public.proposal_reviews where review_status = 'approved' and project_id = tests.id('projectC')), 2, 'review is tied to the revision that was reviewed');
select tests.eq((select count(*) from public.proposal_reviews where project_id = tests.id('projectC')), 2::bigint, 'review history preserved');
update public.projects set proposal_status = 'approved' where id = tests.id('projectC');
select tests.eq((select project_status from public.projects where id = tests.id('projectC')), 'approved', 'approved proposal => approved project');

-- ---- starting the project requires a supervisor ------------------------------------------------------------------
select tests.throws(format($$update public.projects set project_status = 'in_progress' where id = %L$$, tests.id('projectC')), '23514', 'cannot start without a supervisor');
select tests.throws(format($$insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by) values (%L, %L, %L)$$, tests.id('projectC'), tests.id('w1'), tests.id('s1')),
  '23514', 'assignments must be made by an admin');

-- ---- reassignment keeps history ----------------------------------------------------------------------------------------
select tests.as_user(tests.id('admin'));
select tests.lives(format($$select public.assign_supervisor(%L, %L)$$, tests.id('projectC'), tests.id('w1')), 'admin assigns supervisor via RPC');
select tests.lives(format($$select public.assign_supervisor(%L, %L)$$, tests.id('projectC'), tests.id('w2')), 'admin reassigns supervisor via RPC');
select tests.as_postgres();
select tests.eq((select count(*) from public.supervisor_assignments where project_id = tests.id('projectC')), 2::bigint, 'both assignments are kept');
select tests.eq((select assignment_status from public.supervisor_assignments where project_id = tests.id('projectC') and supervisor_id = tests.id('w1')), 'reassigned', 'old assignment marked reassigned');
select tests.ok((select ended_at is not null from public.supervisor_assignments where project_id = tests.id('projectC') and supervisor_id = tests.id('w1')), 'old assignment has ended_at');
select tests.eq((select assigned_supervisor_id from public.projects where id = tests.id('projectC')), tests.id('w2'), 'project cache follows the new assignment');
select tests.throws(format($$update public.supervisor_assignments set assignment_status = 'active' where project_id = %L and supervisor_id = %L$$, tests.id('projectC'), tests.id('w1')),
  '23514', 'a closed assignment cannot be re-opened');
update public.projects set project_status = 'in_progress' where id = tests.id('projectC');
select tests.ok((select start_date is not null from public.projects where id = tests.id('projectC')), 'start_date defaulted when work starts');

-- ---- completion rules -----------------------------------------------------------------------------------------------------
select tests.throws(format($$update public.projects set project_status = 'completed' where id = %L$$, tests.id('projectA')), '23514', 'completion requires a final evaluation');
insert into public.evaluations (project_id, evaluator_id, evaluation_type, marks_obtained, total_marks) values (tests.id('projectA'), tests.id('w1'), 'final', 88, 100);
select tests.lives(format($$update public.projects set project_status = 'completed' where id = %L$$, tests.id('projectA')), 'project completes after a final evaluation');
select tests.eq((select actual_completion_date from public.projects where id = tests.id('projectA')), current_date, 'actual_completion_date set automatically');
select tests.throws(format($$update public.projects set project_status = 'in_progress' where id = %L$$, tests.id('projectA')), '23514', 'completed is terminal');
select tests.throws(format($$insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by) values (%L, %L, %L)$$, tests.id('projectA'), tests.id('w2'), tests.id('admin')),
  '23514', 'completed projects take no new supervisor assignments');

-- ---- milestone status machine -------------------------------------------------------------------------------------------------------
select tests.lives(format($$update public.milestones set milestone_status = 'in_progress' where id = %L$$, tests.id('m1')), 'pending -> in_progress allowed');
select tests.throws(format($$update public.milestones set milestone_status = 'completed' where id = %L$$, tests.id('m1')), '23514', 'in_progress -> completed not allowed');
select tests.lives(format($$update public.milestones set milestone_status = 'overdue' where id = %L$$, tests.id('m1')), 'trusted job may mark overdue');
select tests.lives(format($$update public.milestones set milestone_status = 'submitted' where id = %L$$, tests.id('m1')), 'overdue -> submitted allowed');
select tests.lives(format($$update public.milestones set milestone_status = 'approved' where id = %L$$, tests.id('m1')), 'submitted -> approved allowed');
select tests.lives(format($$update public.milestones set milestone_status = 'completed' where id = %L$$, tests.id('m1')), 'approved -> completed allowed');
select tests.eq((select completion_percentage from public.milestones where id = tests.id('m1')), 100.00::numeric, 'completed forces 100%');
select tests.throws(format($$update public.milestones set milestone_title = 'renamed' where id = %L$$, tests.id('m1')), '23514', 'completed milestone is frozen');

rollback;
