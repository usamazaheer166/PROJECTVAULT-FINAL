-- Cloud 4 additional DB security checks. Runs AFTER the existing migrations + tests/support helpers (PGlite harness only).
begin;
select tests.make_fixture();

-- ---- catalog-level invariants (as owner) ----
do $$ declare n int; r record; begin
  select count(*) into n from pg_class c join pg_namespace s on s.oid=c.relnamespace
   where s.nspname='public' and c.relkind='r' and not c.relrowsecurity;
  perform tests.ok(n=0, 'QA-DB-01 every public table has RLS enabled (tables without: '||n||')');

  select count(*) into n from information_schema.role_table_grants where table_schema='public' and grantee='anon';
  perform tests.ok(n=0, 'QA-DB-02 anon holds no privileges on any public table ('||n||' grants)');

  select count(*) into n from pg_proc p join pg_namespace s on s.oid=p.pronamespace
   where s.nspname in ('public','private') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%');
  perform tests.ok(n=0, 'QA-DB-03 every SECURITY DEFINER function pins search_path ('||n||' without)');

  select count(*) into n from pg_proc p join pg_namespace s on s.oid=p.pronamespace
   where s.nspname='public' and has_function_privilege('anon', p.oid, 'execute');
  perform tests.ok(n=0, 'QA-DB-04 anon cannot EXECUTE any public function ('||n||')');

  select count(*) into n from pg_proc p join pg_namespace s on s.oid=p.pronamespace
   where s.nspname='public' and has_function_privilege('authenticated', p.oid, 'execute')
     and p.proname not in ('admin_set_user_role','admin_set_account_status','admin_update_profile_details','assign_supervisor','transfer_team_leadership','find_student_by_registration',
       -- added by final-DB migrations 030 and 034 (documented in docs/database/DATABASE_FUNCTION_CONTRACT.md)
       'admin_update_supervisor_details','create_team','find_student_by_email','review_proposal','review_submission',
       -- added by migration 041 (collaboration workspace notifications)
       'notify_workspace_users');
  perform tests.ok(n=0, 'QA-DB-05 authenticated can execute only the 12 documented public RPCs (extra: '||n||')');

  select count(*) into n from pg_proc p join pg_namespace s on s.oid=p.pronamespace
   where s.nspname='public' and p.proname in ('mark_overdue_milestones','notify_upcoming_milestone_deadlines')
     and has_function_privilege('authenticated', p.oid, 'execute');
  perform tests.ok(n=0, 'QA-DB-06 scheduled-job functions are not executable by authenticated');

  select count(*) into n from storage.buckets where public;
  perform tests.ok(n=0, 'QA-DB-07 no storage bucket is public');

  select count(*) into n from information_schema.role_table_grants
   where table_schema='public' and grantee='authenticated' and table_name in ('audit_logs','proposal_revisions') and privilege_type in ('INSERT','UPDATE','DELETE');
  perform tests.ok(n=0, 'QA-DB-08 authenticated cannot write audit_logs/proposal_revisions');
end $$;

-- ---- behavioural negative tests as a student ----
select tests.as_user(tests.id('s1'));
select tests.throws($$select public.admin_set_user_role(auth.uid(), 'admin')$$, '42501', 'QA-DB-10 student cannot self-promote via admin_set_user_role');
select tests.throws($$update public.profiles set role='admin' where id=auth.uid()$$, '42501', 'QA-DB-11 student cannot UPDATE profiles.role (column grant)');
select tests.throws($$update public.profiles set account_status='active', email='x@y.zz' where id=auth.uid()$$, '42501', 'QA-DB-12 student cannot UPDATE email/status columns');
select tests.throws($$select public.mark_overdue_milestones()$$, '42501', 'QA-DB-13 student cannot run scheduled job RPC');
select tests.throws($$insert into public.notifications (recipient_id, notification_type, title, message) values (auth.uid(),'system','x','y')$$, '42501', 'QA-DB-14 student cannot forge notifications');
select tests.throws($$insert into public.audit_logs default values$$, '42501', 'QA-DB-15 student cannot write audit logs');
select tests.affects(format($$update public.projects set project_title='hijacked title' where id=%L$$, tests.id('projectB')), 0, 'QA-DB-16 student cannot modify another team''s project (IDOR)');
select tests.affects(format($$delete from public.projects where id=%L$$, tests.id('projectB')), 0, 'QA-DB-17 student cannot delete another team''s project');
select tests.rows(format($$select 1 from public.documents where project_id=%L$$, tests.id('projectB')), 0, 'QA-DB-18 student cannot list another team''s documents');
select tests.rows(format($$select 1 from storage.objects where name like %L$$, tests.id('projectB')||'/%'), 0, 'QA-DB-19 student cannot list another team''s storage objects');
select tests.throws(format($$insert into public.project_tasks (project_id, title, created_by) values (%L, 'Unauthorized task', auth.uid())$$, tests.id('projectB')), '42501', 'QA-DB-23 student cannot create task in another team''s workspace');
select tests.throws(format($$select public.notify_workspace_users(%L, array[%L::uuid], 'Spam', 'Hi', 'task_update')$$, tests.id('projectB'), tests.id('s2')), '42501', 'QA-DB-24 student cannot send workspace notifications to another team');

-- ---- AI chatbot per-user conversation isolation ----
select tests.as_user(tests.id('s2'));
insert into public.ai_conversations (id, user_id, title, role_context)
  values ('99999999-0000-4000-8000-000000000042', tests.id('s2'), 'Private S2 Chat', 'user');
insert into public.ai_messages (conversation_id, user_id, role, content)
  values ('99999999-0000-4000-8000-000000000042', tests.id('s2'), 'user', 'My secret FYP question');
select tests.as_user(tests.id('s1'));
select tests.rows($$select 1 from public.ai_conversations where id='99999999-0000-4000-8000-000000000042'$$, 0, 'QA-DB-25 student cannot read another user''s AI conversation');
select tests.throws($$insert into public.ai_messages (conversation_id, user_id, role, content) values ('99999999-0000-4000-8000-000000000042', auth.uid(), 'user', 'Injected')$$, '42501', 'QA-DB-26 student cannot post into another user''s AI conversation');

-- ---- anon ----
select tests.as_anon();
select tests.throws($$select 1 from public.profiles$$, '42501', 'QA-DB-20 anon cannot read profiles');
select tests.throws($$select 1 from public.projects$$, '42501', 'QA-DB-21 anon cannot read projects');
select tests.throws($$select 1 from public.departments$$, '42501', 'QA-DB-22 anon cannot read even reference data (register form must use a server route or public view)');
rollback;
