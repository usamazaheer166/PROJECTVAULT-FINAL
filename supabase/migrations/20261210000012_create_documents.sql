-- =============================================================================
-- 012  documents  (metadata for objects stored in Supabase Storage)
-- =============================================================================
-- Path convention (enforced by CHECK):
--   project-documents  : <project_id>/general/<file_name>
--   project-submissions: <project_id>/<submission_id>/<file_name>
create table public.documents (
  id                uuid        primary key default gen_random_uuid(),
  project_id        uuid        not null references public.projects (id) on delete restrict,
  submission_id     uuid,
  uploaded_by       uuid        not null references public.profiles (id) on delete restrict,
  file_name         text        not null,
  file_path         text        not null,
  bucket_name       text        not null,
  file_type         text        not null,
  mime_type         text        not null,
  file_size         bigint      not null,
  document_category text        not null default 'other',
  created_at        timestamptz not null default now(),

  constraint documents_bucket_path_key unique (bucket_name, file_path),
  constraint documents_bucket_check    check (bucket_name in ('project-documents', 'project-submissions')),
  -- submission attachments live in project-submissions, everything else in project-documents
  constraint documents_bucket_matches_submission check ((bucket_name = 'project-submissions') = (submission_id is not null)),
  constraint documents_file_name_check check (length(file_name) between 1 and 255 and position('/' in file_name) = 0),
  constraint documents_file_type_check check (file_type ~ '^[a-z0-9]{1,10}$'),
  constraint documents_extension_matches check (right(lower(file_name), length(file_type) + 1) = '.' || file_type),
  constraint documents_size_check      check (file_size > 0 and file_size <= 104857600),
  constraint documents_mime_check      check (mime_type in (
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'image/png', 'image/jpeg',
    'application/zip', 'application/x-zip-compressed')),
  constraint documents_category_check  check (document_category in
    ('proposal', 'milestone_report', 'final_report', 'source_code', 'presentation', 'supporting', 'other')),
  -- file_path = <project_id>/<general | submission_id>/<file_name>
  constraint documents_path_convention check (
    array_length(string_to_array(file_path, '/'), 1) = 3
    and (string_to_array(file_path, '/'))[1] = project_id::text
    and (string_to_array(file_path, '/'))[2] = coalesce(submission_id::text, 'general')
    and (string_to_array(file_path, '/'))[3] = file_name),
  -- Submission (if any) must belong to the same project.
  constraint documents_submission_project_fkey
    foreign key (submission_id, project_id) references public.submissions (id, project_id) on delete restrict
);

comment on table public.documents is 'Metadata only. Binary files live in Supabase Storage; file_path is the storage object name.';
