-- =============================================================================
-- 037  Suspended / deactivated users must not read or change their notifications
-- =============================================================================
-- DEFECT (found by the suspended-user probe in tests/sql/06): notifications_*_own only checked recipient_id = auth.uid().
-- A suspended user kept reading a live feed of project/milestone/submission events (titles and messages).
-- FIX: the three own-row policies additionally require an ACTIVE account (private.app_role() IS NOT NULL).
-- Rows are untouched; a reactivated user sees them again.
drop policy notifications_select_own on public.notifications;
drop policy notifications_update_own on public.notifications;
drop policy notifications_delete_own on public.notifications;

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (recipient_id = (select auth.uid()) and (select private.app_role()) is not null);

create policy notifications_update_own on public.notifications
  for update to authenticated
  using      (recipient_id = (select auth.uid()) and (select private.app_role()) is not null)
  with check (recipient_id = (select auth.uid()) and (select private.app_role()) is not null);

create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (recipient_id = (select auth.uid()) and (select private.app_role()) is not null);
