-- =============================================================================
-- 029  Registration: accept an (optional, validated) department at sign-up
-- =============================================================================
-- DEFECT: the frontend register form (components/auth/AuthForms.jsx) has a required `department`
-- field, but profiles.department_id is read-only for browser sessions (guard_profile_update) and the
-- original handle_new_user() ignored metadata. A freshly registered student therefore had
-- department_id = NULL, and could not create a team (teams_insert requires department_id = my_department_id()).
--
-- FIX: handle_new_user() now reads raw_user_meta_data->>'department_id' ONLY at profile creation and
-- ONLY if it is the id of an ACTIVE department. Department is not a privilege (unlike role/status);
-- after creation it stays admin-only (guard_profile_update is unchanged).
-- role is STILL always 'user' and account_status the default; metadata is never used for either.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dept uuid := private.safe_uuid(new.raw_user_meta_data ->> 'department_id');
begin
  if new.email is null or btrim(new.email) = '' then
    return new;
  end if;

  if v_dept is not null and not exists (
       select 1 from public.departments d where d.id = v_dept and d.status = 'active') then
    v_dept := null;
  end if;

  insert into public.profiles (id, email, full_name, department_id)
  values (
    new.id,
    btrim(new.email),
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), ''), 200),
    v_dept
  )
  on conflict (id) do nothing;

  return new;
end;
$$;
