-- =============================================================================
-- 001  Foundation: private schema + shared trigger helpers
-- ProjectVault database foundation (Cloud 2)
-- =============================================================================
-- The `private` schema holds helper/trigger functions. It is NOT exposed through
-- the Supabase Data API (PostgREST only exposes `public`), so nothing in it can
-- be called as an RPC by API clients.
--
-- No extra extensions are required: gen_random_uuid() is built into PostgreSQL 13+.

create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;
grant usage on schema private to authenticated, service_role;

comment on schema private is
  'ProjectVault internal helpers (RLS helper functions, trigger functions). Not exposed via the Data API.';

-- Generic updated_at maintenance (attached to tables in migration 019).
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function private.set_updated_at() is
  'BEFORE UPDATE trigger function: stamps updated_at with now().';
