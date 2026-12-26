-- =============================================================================
-- Test helpers (schema `tests`). Safe to run on a LOCAL database only.
-- Assertions RAISE NOTICE 'PASS: ...' or RAISE EXCEPTION 'FAIL: ...'.
-- =============================================================================
create schema if not exists tests;
grant usage on schema tests to public;

create table if not exists tests.fx (key text primary key, id uuid not null);
grant select on tests.fx to public;

create or replace function tests.id(p_key text) returns uuid language sql stable as
$$ select id from tests.fx where key = p_key $$;

-- ---- identity switching -----------------------------------------------------------------
create or replace function tests.as_user(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
end $$;

create or replace function tests.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role service_role';
end $$;

create or replace function tests.as_postgres() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

-- ---- assertions ----------------------------------------------------------------------------
create or replace function tests.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is true then raise notice 'PASS: %', p_msg;
  else raise exception 'FAIL: %', p_msg; end if;
end $$;

create or replace function tests.eq(p_actual anyelement, p_expected anyelement, p_msg text) returns void language plpgsql as $$
begin
  if p_actual is not distinct from p_expected then raise notice 'PASS: %', p_msg;
  else raise exception 'FAIL: % (expected %, got %)', p_msg, p_expected, p_actual; end if;
end $$;

-- statement must fail with the given SQLSTATE
create or replace function tests.throws(p_sql text, p_sqlstate text, p_msg text) returns void language plpgsql as $$
declare v_state text; v_text text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_text = message_text;
    v_state := sqlstate;
  end;
  if v_state is null then
    raise exception 'FAIL: % (statement succeeded, expected SQLSTATE %)', p_msg, p_sqlstate;
  elsif v_state <> p_sqlstate then
    raise exception 'FAIL: % (expected SQLSTATE %, got % - %)', p_msg, p_sqlstate, v_state, v_text;
  end if;
  raise notice 'PASS: %', p_msg;
end $$;

-- statement must succeed
create or replace function tests.lives(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise notice 'PASS: %', p_msg;
exception when others then
  raise exception 'FAIL: % (unexpected error % - %)', p_msg, sqlstate, sqlerrm;
end $$;

-- number of rows a SELECT returns (as the current role, so RLS applies)
create or replace function tests.rows(p_sql text, p_expected bigint, p_msg text) returns void language plpgsql as $$
declare v bigint;
begin
  execute 'select count(*) from (' || p_sql || ') s' into v;
  if v = p_expected then raise notice 'PASS: %', p_msg;
  else raise exception 'FAIL: % (expected % rows, got %)', p_msg, p_expected, v; end if;
end $$;

-- number of rows an INSERT/UPDATE/DELETE affects (0 = silently filtered by RLS)
create or replace function tests.affects(p_sql text, p_expected bigint, p_msg text) returns void language plpgsql as $$
declare v bigint;
begin
  execute p_sql;
  get diagnostics v = row_count;
  if v = p_expected then raise notice 'PASS: %', p_msg;
  else raise exception 'FAIL: % (expected % affected rows, got %)', p_msg, p_expected, v; end if;
end $$;

-- ---- fixtures -------------------------------------------------------------------------------------
create or replace function tests.mk_user(p_key text, p_role text, p_dept uuid default null, p_reg text default null)
returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values (v, p_key || '@test.local', jsonb_build_object('full_name', initcap(p_key), 'role', 'admin'));  -- hostile metadata on purpose
  update public.profiles set role = p_role, department_id = p_dept, registration_number = p_reg where id = v;
  insert into tests.fx values (p_key, v);
  return v;
end $$;

-- Builds: 2 departments, 1 current session, admin, 2 supervisors (w1,w2), 4 students (s1..s4),
-- teamA (s1 leader, s2), teamB (s3 leader, s4), projectA (approved, in_progress, supervised by w1, milestone m1),
-- projectB (draft). MUST run as the superuser (trusted) role.
create or replace function tests.make_fixture() returns void language plpgsql as $$
declare
  v_cs uuid; v_ee uuid; v_ses uuid; v_ta uuid; v_tb uuid; v_pa uuid; v_pb uuid;
  v_admin uuid; v_w1 uuid;
begin
  delete from tests.fx;
  insert into public.departments (department_name, department_code) values ('Computer Science', 'CS') returning id into v_cs;
  insert into public.departments (department_name, department_code) values ('Electrical Engineering', 'EE') returning id into v_ee;
  insert into public.academic_sessions (session_name, start_date, end_date, status)
    values ('2026-2027', '2026-09-01', '2027-06-30', 'current') returning id into v_ses;
  insert into tests.fx values ('cs', v_cs), ('ee', v_ee), ('session', v_ses);

  v_admin := tests.mk_user('admin', 'admin');
  v_w1 := tests.mk_user('w1', 'worker');
  perform tests.mk_user('w2', 'worker');
  perform tests.mk_user('s1', 'user', v_cs, 'CS-001');
  perform tests.mk_user('s2', 'user', v_cs, 'CS-002');
  perform tests.mk_user('s3', 'user', v_cs, 'CS-003');
  perform tests.mk_user('s4', 'user', v_cs, 'CS-004');
  perform tests.mk_user('s5', 'user', v_cs, 'CS-005');   -- student with no team

  insert into public.teams (team_name, department_id, academic_session_id, created_by)
    values ('Team Alpha', v_cs, v_ses, tests.id('s1')) returning id into v_ta;
  insert into public.team_members (team_id, student_id, member_role) values (v_ta, tests.id('s1'), 'leader'), (v_ta, tests.id('s2'), 'member');
  insert into public.teams (team_name, department_id, academic_session_id, created_by)
    values ('Team Beta', v_cs, v_ses, tests.id('s3')) returning id into v_tb;
  insert into public.team_members (team_id, student_id, member_role) values (v_tb, tests.id('s3'), 'leader'), (v_tb, tests.id('s4'), 'member');
  insert into tests.fx values ('teamA', v_ta), ('teamB', v_tb);

  -- project A through the legitimate lifecycle
  insert into public.projects (project_title, abstract, department_id, academic_session_id, team_id, created_by)
    values ('Smart Campus Navigator', 'Indoor navigation for campus.', v_cs, v_ses, v_ta, tests.id('s1')) returning id into v_pa;
  update public.projects set proposal_status = 'submitted' where id = v_pa;
  insert into public.proposal_reviews (project_id, reviewer_id, review_status, comments) values (v_pa, v_admin, 'approved', 'Good scope');
  update public.projects set proposal_status = 'approved' where id = v_pa;
  insert into public.supervisor_assignments (project_id, supervisor_id, assigned_by) values (v_pa, v_w1, v_admin);
  update public.projects set project_status = 'in_progress' where id = v_pa;
  insert into public.milestones (project_id, milestone_title, milestone_number, due_date, created_by)
    values (v_pa, 'Requirements', 1, current_date + 14, v_w1);

  insert into public.projects (project_title, department_id, academic_session_id, team_id, created_by)
    values ('Library Seat Tracker', v_cs, v_ses, v_tb, tests.id('s3')) returning id into v_pb;

  insert into tests.fx values ('projectA', v_pa), ('projectB', v_pb),
    ('m1', (select id from public.milestones where project_id = v_pa and milestone_number = 1));
end $$;

-- put a storage object in place (what the Storage API would do after an upload)
create or replace function tests.put_object(p_bucket text, p_name text, p_owner uuid default null) returns void language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name, owner_id) values (p_bucket, p_name, p_owner::text);
end $$;

-- statement must be REJECTED by authorisation: either RLS/privilege (42501) or a validation trigger that
-- runs before RLS (23514 check_violation). Used where BEFORE INSERT triggers pre-empt the RLS WITH CHECK.
create or replace function tests.denied(p_sql text, p_msg text) returns void language plpgsql as $$
declare v_state text;
begin
  begin
    execute p_sql;
  exception when others then
    v_state := sqlstate;
  end;
  if v_state in ('42501', '23514') then raise notice 'PASS: % [%]', p_msg, v_state;
  else raise exception 'FAIL: % (expected rejection, got %)', p_msg, coalesce(v_state, 'success'); end if;
end $$;
