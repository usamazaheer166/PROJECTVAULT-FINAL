-- Used by the PGlite runner only: creates throw-away auth users, runs seed 02, asserts, rolls back.
begin;
select tests.mk_user('admin', 'admin');
select tests.mk_user('w1', 'worker');
select tests.mk_user('w2', 'worker');
select tests.mk_user('s1', 'user');
select tests.mk_user('s2', 'user');
select tests.mk_user('s3', 'user');
select tests.mk_user('s4', 'user');
/*SEED02*/
select tests.eq((select count(*) from public.teams where team_name like '[DEV]%'), 2::bigint, 'seed: 2 teams');
select tests.eq((select count(*) from public.projects where project_title like '[DEV]%'), 2::bigint, 'seed: 2 projects');
select tests.eq((select count(*) from public.milestones), 3::bigint, 'seed: 3 milestones');
select tests.eq((select count(*) from public.submissions), 1::bigint, 'seed: 1 submission');
select tests.ok((select count(*) from public.notifications) >= 5, 'seed: notifications exist (trigger-generated + sample)');
select tests.eq((select count(*) from public.evaluations), 1::bigint, 'seed: 1 evaluation');
select tests.eq((select count(*) from auth.users where email not like '%@test.local'), 0::bigint, 'seed created no auth users of its own');
-- idempotent: second run is a no-op
/*SEED02*/
select tests.eq((select count(*) from public.teams where team_name like '[DEV]%'), 2::bigint, 'seed: re-running does not duplicate data');
rollback;
