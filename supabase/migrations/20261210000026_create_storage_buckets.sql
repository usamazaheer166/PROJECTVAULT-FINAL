-- =============================================================================
-- 026  Storage buckets
-- =============================================================================
-- Consolidation rationale (5 requested purposes -> 3 buckets):
--   project-documents   proposal documents + general project files   (private, 25 MB)
--   project-submissions milestone + final submissions + proposal-submission attachments (private, 50 MB)
--   avatars             profile pictures                              (private, 2 MB, images only)
-- Proposal / milestone / final submissions share identical access rules (project team + assigned
-- supervisor + admin); the distinction is metadata (documents.document_category / submissions.submission_type),
-- not security, so separate buckets would only duplicate policies. Size and MIME limits differ, hence 3 buckets.
-- NOTE: the global Supabase upload cap (Dashboard > Storage > Settings) also applies; raise it for 50 MB files.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('project-documents', 'project-documents', false, 26214400,
    array['application/pdf', 'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/plain', 'image/png', 'image/jpeg']),
  ('project-submissions', 'project-submissions', false, 52428800,
    array['application/pdf', 'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/plain', 'image/png', 'image/jpeg',
          'application/zip', 'application/x-zip-compressed']),
  ('avatars', 'avatars', false, 2097152,
    array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
