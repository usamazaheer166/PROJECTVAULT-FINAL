-- =============================================================================
-- 039  Explicit service_role grants on public schema objects
-- =============================================================================
-- WHY: Hosted Supabase projects provisioned in 2025/2026 may not automatically
-- attach default table/sequence/function privileges to `service_role` for tables
-- created via the SQL Editor. While `service_role` has BYPASSRLS, PostgreSQL
-- still requires explicit GRANT privileges to read/write tables.
--
-- SECURITY: Touches `service_role` ONLY. `anon` keeps ZERO privileges and
-- `authenticated` keeps its exact least-privilege grants from migrations 024-038.

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select, update on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
