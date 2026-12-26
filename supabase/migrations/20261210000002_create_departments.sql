-- =============================================================================
-- 002  departments
-- =============================================================================
create table public.departments (
  id               uuid        primary key default gen_random_uuid(),
  department_name  text        not null,
  department_code  text        not null,
  description      text,
  status           text        not null default 'active',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint departments_code_key         unique (department_code),
  constraint departments_name_not_blank   check (length(btrim(department_name)) between 2 and 200),
  constraint departments_code_format      check (department_code ~ '^[A-Z0-9]{2,10}$'),
  constraint departments_status_check     check (status in ('active', 'inactive'))
);

-- Case/whitespace-insensitive duplicate-name protection ("Computer Science" vs " computer science ").
create unique index departments_name_unique_idx
  on public.departments (lower(btrim(department_name)));

comment on table  public.departments is 'University departments. Referenced by profiles, teams and projects.';
comment on column public.departments.department_code is 'Short unique upper-case code, e.g. CS, SE, EE.';
