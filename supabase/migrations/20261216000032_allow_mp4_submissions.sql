-- =============================================================================
-- 032  Allow video/mp4 for project submissions
-- =============================================================================
-- DEFECT (frontend/storage mismatch): the milestone-submission uploader accepts
-- .pdf .doc .docx .zip .pptx .mp4 (app/student/submissions/page.js) but neither documents_mime_check nor the
-- project-submissions bucket allowed video/mp4, so demo videos would be rejected. Only project-submissions
-- (50 MB) gets mp4; project-documents (25 MB, proposals/general files) stays document-only.
alter table public.documents drop constraint documents_mime_check;
alter table public.documents add constraint documents_mime_check check (mime_type in (
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'image/png', 'image/jpeg',
    'application/zip', 'application/x-zip-compressed', 'video/mp4'));

-- video only in the submissions bucket
alter table public.documents add constraint documents_video_only_in_submissions
  check (mime_type <> 'video/mp4' or bucket_name = 'project-submissions');

update storage.buckets
   set allowed_mime_types = array['application/pdf', 'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/plain', 'image/png', 'image/jpeg',
          'application/zip', 'application/x-zip-compressed', 'video/mp4']
 where id = 'project-submissions';
