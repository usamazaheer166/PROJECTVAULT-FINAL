-- =============================================================================
-- DEVELOPMENT SEED 1/2 - reference data only (safe, idempotent, no users)
-- Loaded automatically by `supabase db reset` (see [db.seed] in config.toml).
-- DO NOT run against production: departments/sessions there are managed by admins.
-- =============================================================================
insert into public.departments (department_name, department_code, description) values
  ('Computer Science',        'CS',  'Computer science and artificial intelligence'),
  ('Software Engineering',    'SE',  'Software engineering and information systems'),
  ('Electrical Engineering',  'EE',  'Electrical, electronic and embedded systems'),
  ('Business Administration', 'BBA', 'Business and management studies'),
  ('Data Science',            'DS',  'Data science, analytics and machine learning'),
  ('Textile Engineering',     'TE',  'Textile and fabric engineering')
on conflict (department_code) do nothing;

insert into public.academic_sessions (session_name, start_date, end_date, status) values
  ('2025-2026', '2025-09-01', '2026-06-30', 'completed'),
  ('2026-2027', '2026-09-01', '2027-06-30', 'current'),
  ('2027-2028', '2027-09-01', '2028-06-30', 'upcoming')
on conflict (session_name) do nothing;
