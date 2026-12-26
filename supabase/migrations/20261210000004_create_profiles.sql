-- =============================================================================
-- 004  profiles  (application-level identity; 1:1 with auth.users)
-- =============================================================================
-- Supabase Auth owns credentials. This table holds NO passwords or tokens.
create table public.profiles (
  id                   uuid        primary key references auth.users (id) on delete cascade,
  full_name            text        not null default '',
  email                text        not null,
  role                 text        not null default 'user',
  department_id        uuid        references public.departments (id) on delete restrict,
  registration_number  text,
  phone                text,
  avatar_url           text,
  account_status       text        not null default 'active',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  -- Canonical roles: admin (administrator), worker (supervisor), user (student).
  constraint profiles_role_check           check (role in ('admin', 'worker', 'user')),
  constraint profiles_account_status_check check (account_status in ('active', 'pending', 'suspended', 'deactivated')),
  constraint profiles_email_format_check   check (position('@' in email) > 1 and length(email) <= 320),
  constraint profiles_full_name_length     check (length(full_name) <= 200),
  constraint profiles_phone_length         check (phone is null or length(phone) <= 32),
  constraint profiles_avatar_url_length    check (avatar_url is null or length(avatar_url) <= 2048),
  constraint profiles_registration_not_blank
    check (registration_number is null or length(btrim(registration_number)) > 0)
);

-- Email uniqueness is case-insensitive.
create unique index profiles_email_unique_idx on public.profiles (lower(email));

-- A registration number identifies one person (NULLs allowed, e.g. for staff).
create unique index profiles_registration_number_unique_idx
  on public.profiles (registration_number)
  where registration_number is not null;

comment on table  public.profiles is 'One row per Supabase Auth user. Role and status are changed only by admins (RPC) or trusted server code.';
comment on column public.profiles.role is 'admin | worker | user. NEVER taken from client input or auth metadata.';
