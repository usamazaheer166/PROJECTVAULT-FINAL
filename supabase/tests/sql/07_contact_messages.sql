-- 07: migration 038 contact_messages (public contact form storage)
begin;
select tests.make_fixture();

select tests.as_service();
select tests.lives($$insert into public.contact_messages (full_name, email, institution, subject, message)
  values ('Ayesha Khan', 'ayesha@uni.edu.pk', 'NTU', 'Demo request', 'We would like a demo of ProjectVault for our FYP office.')$$, 'service role can insert a contact message');
select tests.throws($$insert into public.contact_messages (full_name, email, subject, message) values ('A', 'a@b.co', 'Hello', 'too short message for the form field')$$, '23514', 'name length constraint');
select tests.throws($$insert into public.contact_messages (full_name, email, subject, message) values ('Ayesha Khan', 'not-an-email', 'Hello', 'a long enough message for the constraint')$$, '23514', 'email shape constraint');
select tests.throws($$insert into public.contact_messages (full_name, email, subject, message) values ('Ayesha Khan', 'a@b.co', 'Hello', 'short')$$, '23514', 'message length constraint (>= 20)');
select tests.throws($$insert into public.contact_messages (full_name, email, subject, message, status) values ('Ayesha Khan', 'a@b.co', 'Hello', 'a long enough message for the constraint', 'weird')$$, '23514', 'status enum constraint');

select tests.as_anon();
select tests.throws($$select * from public.contact_messages$$, '42501', 'anon cannot read contact messages');
select tests.throws($$insert into public.contact_messages (full_name, email, subject, message) values ('Ayesha Khan', 'a@b.co', 'Hello', 'a long enough message for the constraint')$$, '42501', 'anon cannot insert directly (server route only)');

select tests.as_user(tests.id('s1'));
select tests.rows($$select 1 from public.contact_messages$$, 0, 'student sees no contact messages (RLS)');
select tests.throws($$insert into public.contact_messages (full_name, email, subject, message) values ('Ayesha Khan', 'a@b.co', 'Hello', 'a long enough message for the constraint')$$, '42501', 'student cannot insert');
select tests.affects($$update public.contact_messages set status = 'read'$$, 0, 'student cannot triage messages');

select tests.as_user(tests.id('w1'));
select tests.rows($$select 1 from public.contact_messages$$, 0, 'supervisor sees no contact messages (RLS)');

select tests.as_user(tests.id('admin'));
select tests.rows($$select 1 from public.contact_messages$$, 1, 'admin can read contact messages');
select tests.affects($$update public.contact_messages set status = 'read'$$, 1, 'admin can mark a message read');
select tests.throws($$update public.contact_messages set message = 'tampered message text that is long enough'$$, '42501', 'admin cannot edit message content (column grant: status only)');
select tests.throws($$delete from public.contact_messages$$, '42501', 'nobody can delete messages via the API role');
rollback;
