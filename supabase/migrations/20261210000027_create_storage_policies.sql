-- =============================================================================
-- 027  storage.objects policies
-- =============================================================================
-- Path contract (enforced here AND by documents.documents_path_convention):
--   project-documents  : <project_id>/general/<file_name>
--   project-submissions: <project_id>/<submission_id>/<file_name>
--   avatars            : <user_id>/<file_name>
-- There is deliberately NO UPDATE policy on the project buckets: files are immutable (no overwrite /
-- upsert). Upload a new file name instead. Private buckets => use signed URLs (createSignedUrl), never public URLs.

-- READ / signed-URL creation: anyone who can read the project.
create policy "project files: read if you can read the project"
  on storage.objects for select to authenticated
  using (private.can_read_storage_object(bucket_id, name));

-- UPLOAD: admin, the active supervisor, or an active team member (for submissions: while still 'submitted').
create policy "project files: upload if you can contribute to the project"
  on storage.objects for insert to authenticated
  with check (private.can_upload_storage_object(bucket_id, name));

-- DELETE: admin, or the original uploader while the project/submission is still editable.
create policy "project files: delete own or admin"
  on storage.objects for delete to authenticated
  using (private.can_delete_storage_object(bucket_id, name, owner_id::text));

-- Avatars: private bucket; any signed-in user may view avatars, but only write inside their own folder.
create policy "avatars: authenticated read"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars');
create policy "avatars: write own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: update own folder"
  on storage.objects for update to authenticated
  using      (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: delete own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
