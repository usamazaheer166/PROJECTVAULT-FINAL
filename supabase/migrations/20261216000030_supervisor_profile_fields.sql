-- =============================================================================
-- 030  Supervisor profile fields: designation, expertise, supervision capacity
-- =============================================================================
-- DEFECT (frontend gap): the admin "Add supervisor" form and the assignment/ dashboard screens use
-- designation, expertise[] and capacity (assignment load bars, "3 of 5 teams"). No columns existed.
-- These are persistent, admin-managed attributes. Browser sessions still cannot write them (column GRANT on
-- profiles is limited to full_name/phone/avatar_url); admins use admin_update_supervisor_details().
alter table public.profiles
  add column designation          text,
  add column expertise            text[] not null default '{}',
  add column supervision_capacity integer;

alter table public.profiles
  add constraint profiles_designation_length check (designation is null or length(btrim(designation)) between 1 and 100),
  add constraint profiles_expertise_size     check (coalesce(array_length(expertise, 1), 0) <= 20),
  add constraint profiles_capacity_range     check (supervision_capacity is null or supervision_capacity between 0 and 50);

comment on column public.profiles.designation          is 'Staff title (e.g. Lecturer). Admin-managed; meaningful for role worker/admin.';
comment on column public.profiles.expertise            is 'Areas of expertise (supervisors). Admin-managed.';
comment on column public.profiles.supervision_capacity is 'Advisory maximum of concurrently supervised projects. NOT enforced by assign_supervisor(); drives UI load bars.';

-- Defence in depth: extend the direct-update guard to the new admin-managed columns.
create or replace function private.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() then
    return new;
  end if;

  if new.id                  is distinct from old.id
     or new.role             is distinct from old.role
     or new.account_status   is distinct from old.account_status
     or new.email            is distinct from old.email
     or new.department_id    is distinct from old.department_id
     or new.registration_number is distinct from old.registration_number
     or new.designation      is distinct from old.designation
     or new.expertise        is distinct from old.expertise
     or new.supervision_capacity is distinct from old.supervision_capacity
     or new.created_at       is distinct from old.created_at then
    raise exception 'profiles: role, account_status, email, department, registration number, staff details and id cannot be changed directly'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.admin_update_supervisor_details(
  p_user_id uuid, p_designation text, p_expertise text[], p_capacity integer)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if not private.is_admin() then
    raise exception 'only an active admin can update supervisor details' using errcode = '42501';
  end if;
  update public.profiles
     set designation = nullif(btrim(p_designation), ''),
         expertise = coalesce(p_expertise, '{}'),
         supervision_capacity = p_capacity
   where id = p_user_id and role in ('worker', 'admin')
   returning * into v_row;
  if not found then
    raise exception 'staff profile % not found', p_user_id using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

revoke execute on function public.admin_update_supervisor_details(uuid, text, text[], integer) from public, anon;
grant  execute on function public.admin_update_supervisor_details(uuid, text, text[], integer) to authenticated;
