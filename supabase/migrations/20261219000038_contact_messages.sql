-- =============================================================================
-- 038  contact_messages  (public "Contact" form storage)
-- =============================================================================
-- WHY: the public contact form (components/landing/ContactForm.jsx) had no table or API (Phase 2 issue C-7/N-4).
-- DESIGN (smallest safe change, forward-only):
--   * One table, RLS enabled. Only ADMINS can read or triage rows (policies below).
--   * `anon` keeps ZERO table privileges (QA-DB-02 invariant is preserved). Rows are inserted by the server route
--     POST /api/contact, which validates input, rate-limits per IP and inserts with the service-role client. The
--     service role never reaches the browser.
--   * Length constraints are enforced here as well as in the API (defence in depth).
-- ROLLBACK (manual, destructive - only if no messages must be kept):
--   drop table public.contact_messages;
--   (nothing else depends on this table)

create table public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  email       text not null,
  institution text,
  subject     text not null,
  message     text not null,
  status      text not null default 'new',
  created_at  timestamptz not null default now(),
  constraint contact_messages_name_len        check (length(btrim(full_name)) between 2 and 120),
  constraint contact_messages_email_shape     check (position('@' in email) > 1 and length(email) <= 320),
  constraint contact_messages_institution_len check (institution is null or length(institution) <= 160),
  constraint contact_messages_subject_len     check (length(btrim(subject)) between 3 and 160),
  constraint contact_messages_message_len     check (length(btrim(message)) between 20 and 5000),
  constraint contact_messages_status_check    check (status in ('new', 'read', 'archived'))
);
create index contact_messages_status_created_idx on public.contact_messages (status, created_at desc);

alter table public.contact_messages enable row level security;

create policy contact_messages_select on public.contact_messages for select to authenticated
  using ((select private.is_admin()));
create policy contact_messages_update on public.contact_messages for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

revoke all on public.contact_messages from public, anon, authenticated;
grant select on public.contact_messages to authenticated;
grant update (status) on public.contact_messages to authenticated;
grant select, insert on public.contact_messages to service_role;

comment on table public.contact_messages is
  'Public contact-form submissions. Inserted only by the server (service role). Admins read/triage via RLS.';
