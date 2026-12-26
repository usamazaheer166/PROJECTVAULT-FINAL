-- 05: document metadata RLS + storage.objects policies + bucket configuration
begin;
select tests.make_fixture();
insert into public.submissions (project_id, submitted_by, submission_type, title) values (tests.id('projectA'), tests.id('s1'), 'other', 'Team A submission');
insert into tests.fx select 'subA', id from public.submissions where title = 'Team A submission';

-- ---- bucket configuration --------------------------------------------------------------------------
select tests.eq((select count(*) from storage.buckets where id in ('project-documents', 'project-submissions', 'avatars') and not public), 3::bigint, 'all three buckets are private');
select tests.ok((select file_size_limit from storage.buckets where id = 'project-documents') = 26214400, 'project-documents limited to 25 MB');
select tests.ok((select file_size_limit from storage.buckets where id = 'project-submissions') = 52428800, 'project-submissions limited to 50 MB');
select tests.ok(array_position((select allowed_mime_types from storage.buckets where id = 'project-documents'), 'application/x-msdownload') is null, 'executables are not an allowed MIME type');
select tests.eq((select allowed_mime_types from storage.buckets where id = 'avatars'), array['image/png', 'image/jpeg', 'image/webp'], 'avatars accept images only');

-- ---- uploads ------------------------------------------------------------------------------------------
select tests.as_user(tests.id('s1'));
select tests.lives(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-documents', %L, %L)$$, tests.id('projectA')::text || '/general/proposal.pdf', tests.id('s1')::text),
  'team member can upload to their project folder');
select tests.lives(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-submissions', %L, %L)$$, tests.id('projectA')::text || '/' || tests.id('subA')::text || '/report.pdf', tests.id('s1')::text),
  'team member can upload to their submission folder');
select tests.throws(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-documents', %L, %L)$$, tests.id('projectB')::text || '/general/steal.pdf', tests.id('s1')::text),
  '42501', 'student cannot upload into another team''s project folder');
select tests.throws($$insert into storage.objects (bucket_id, name, owner_id) values ('project-documents', 'not-a-uuid/general/x.pdf', 'x')$$, '42501', 'malformed project folder rejected');
select tests.throws(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-documents', %L, 'x')$$, tests.id('projectA')::text || '/elsewhere/x.pdf'), '42501', 'project-documents only accepts the "general" folder');
select tests.throws(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-documents', %L, 'x')$$, tests.id('projectA')::text || '/x.pdf'), '42501', 'path must have three segments');
select tests.throws(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-submissions', %L, 'x')$$, tests.id('projectA')::text || '/' || gen_random_uuid()::text || '/x.pdf'), '42501', 'submission folder must be a real submission of that project');
select tests.throws(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-submissions', %L, 'x')$$, tests.id('projectB')::text || '/' || tests.id('subA')::text || '/x.pdf'), '42501', 'submission id cannot be paired with a different project folder');
select tests.affects(format($$update storage.objects set name = %L where name like %L$$, tests.id('projectA')::text || '/general/renamed.pdf', '%/proposal.pdf'), 0, 'files cannot be renamed/overwritten (no UPDATE policy)');

select tests.as_user(tests.id('w2'));   -- supervisor of nothing
select tests.throws(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-documents', %L, 'x')$$, tests.id('projectA')::text || '/general/w2.pdf'), '42501', 'unassigned supervisor cannot upload');
select tests.rows('select 1 from storage.objects', 0, 'unassigned supervisor sees no project files');
select tests.as_user(tests.id('w1'));
select tests.lives(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-documents', %L, %L)$$, tests.id('projectA')::text || '/general/feedback.pdf', tests.id('w1')::text), 'assigned supervisor can upload');

-- ---- download / list ---------------------------------------------------------------------------------------
select tests.as_user(tests.id('s2'));
select tests.rows('select 1 from storage.objects', 3, 'teammate can read all of the project''s files');
select tests.as_user(tests.id('s3'));
select tests.rows('select 1 from storage.objects', 0, 'another team cannot read or sign URLs for these files');
select tests.as_user(tests.id('w1'));
select tests.rows('select 1 from storage.objects', 3, 'assigned supervisor can read the project''s files');
select tests.as_user(tests.id('admin'));
select tests.rows('select 1 from storage.objects', 3, 'admin can read all project files');
select tests.as_anon();
select tests.throws('select 1 from storage.objects', '42501', 'anon cannot read storage objects');
select tests.as_postgres();

-- ---- documents metadata ---------------------------------------------------------------------------------------
select tests.as_user(tests.id('s1'));
select tests.lives(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size, document_category)
  values (%L, %L, 'proposal.pdf', %L, 'project-documents', 'pdf', 'application/pdf', 2048, 'proposal')$$, tests.id('projectA'), tests.id('s1'), tests.id('projectA')::text || '/general/proposal.pdf'),
  'uploader can register metadata for an uploaded object');
select tests.lives(format($$insert into public.documents (project_id, submission_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size, document_category)
  values (%L, %L, %L, 'report.pdf', %L, 'project-submissions', 'pdf', 'application/pdf', 4096, 'milestone_report')$$, tests.id('projectA'), tests.id('subA'), tests.id('s1'),
  tests.id('projectA')::text || '/' || tests.id('subA')::text || '/report.pdf'), 'submission attachment metadata accepted');
select tests.denied(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size)
  values (%L, %L, 'proposal.pdf', %L, 'project-documents', 'pdf', 'application/pdf', 1)$$, tests.id('projectA'), tests.id('s2'), tests.id('projectA')::text || '/general/proposal.pdf'),
  'cannot register metadata in someone else''s name');
select tests.rows('select 1 from public.documents', 2, 'team sees its documents');
select tests.as_user(tests.id('s3'));
select tests.rows('select 1 from public.documents', 0, 'other team cannot see these documents');
select tests.denied(format($$insert into public.documents (project_id, uploaded_by, file_name, file_path, bucket_name, file_type, mime_type, file_size)
  values (%L, %L, 'proposal.pdf', %L, 'project-documents', 'pdf', 'application/pdf', 1)$$, tests.id('projectA'), tests.id('s3'), tests.id('projectA')::text || '/general/proposal.pdf'),
  'other team cannot register documents against project A');
select tests.as_user(tests.id('s1'));
select tests.throws(format($$update public.documents set file_name = 'x.pdf' where project_id = %L$$, tests.id('projectA')), '42501', 'document metadata is immutable (no UPDATE privilege)');

-- ---- reviewed submissions freeze attachments ------------------------------------------------------------------------
select tests.as_user(tests.id('w1'));
select tests.lives(format($$update public.submissions set submission_status = 'approved' where id = %L$$, tests.id('subA')), 'supervisor approves submission');
select tests.as_user(tests.id('s1'));
select tests.throws(format($$insert into storage.objects (bucket_id, name, owner_id) values ('project-submissions', %L, 'x')$$, tests.id('projectA')::text || '/' || tests.id('subA')::text || '/late.pdf'),
  '42501', 'students cannot add files to an already-reviewed submission');
select tests.affects(format($$delete from storage.objects where name = %L$$, tests.id('projectA')::text || '/' || tests.id('subA')::text || '/report.pdf'), 0, 'students cannot delete files of a reviewed submission');
select tests.affects(format($$delete from public.documents where submission_id = %L$$, tests.id('subA')), 0, 'students cannot delete metadata of a reviewed submission');

-- ---- deletion ------------------------------------------------------------------------------------------------------------------
select tests.as_user(tests.id('s2'));
select tests.affects(format($$delete from storage.objects where name = %L$$, tests.id('projectA')::text || '/general/proposal.pdf'), 0, 'a teammate cannot delete a file they did not upload');
select tests.as_user(tests.id('s1'));
select tests.affects(format($$delete from storage.objects where name = %L$$, tests.id('projectA')::text || '/general/proposal.pdf'), 1, 'uploader can delete their own file');
select tests.affects(format($$delete from public.documents where file_path = %L$$, tests.id('projectA')::text || '/general/proposal.pdf'), 1, 'uploader can delete their own metadata');
select tests.as_user(tests.id('admin'));
select tests.affects(format($$delete from storage.objects where name = %L$$, tests.id('projectA')::text || '/general/feedback.pdf'), 1, 'admin can delete any project file');
select tests.as_user(tests.id('s3'));
select tests.affects(format($$delete from storage.objects where name = %L$$, tests.id('projectA')::text || '/' || tests.id('subA')::text || '/report.pdf'), 0, 'another team cannot delete files');

-- ---- avatars ---------------------------------------------------------------------------------------------------------------------------
select tests.as_user(tests.id('s1'));
select tests.lives(format($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', %L, %L)$$, tests.id('s1')::text || '/me.png', tests.id('s1')::text), 'user can upload to their own avatar folder');
select tests.throws(format($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', %L, %L)$$, tests.id('s2')::text || '/me.png', tests.id('s1')::text), '42501', 'user cannot write into another user''s avatar folder');
select tests.affects(format($$delete from storage.objects where bucket_id = 'avatars' and name = %L$$, tests.id('s1')::text || '/me.png'), 1, 'user can delete own avatar');

rollback;
