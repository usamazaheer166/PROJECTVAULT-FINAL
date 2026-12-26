-- =============================================================================
-- 033  Milestone weight (% of project marks) + maximum team size
-- =============================================================================
-- A. milestones.weight_percentage
-- DEFECT (frontend gap): milestone lists, the student dashboard "Milestone weights" chart and "progress weighted by
-- milestone" all use a per-milestone weight (%). No column existed. Default 0 keeps old rows valid. The weights of one
-- project may not add up to more than 100.
alter table public.milestones
  add column weight_percentage numeric(5, 2) not null default 0;
alter table public.milestones
  add constraint milestones_weight_range check (weight_percentage between 0 and 100);
comment on column public.milestones.weight_percentage is 'Share (%) of the project outcome this milestone carries. Sum per project <= 100 (trigger).';

create or replace function private.validate_milestone_weight()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_other numeric;
begin
  perform 1 from public.projects where id = new.project_id for update;   -- serialise concurrent edits
  select coalesce(sum(m.weight_percentage), 0) into v_other
    from public.milestones m
   where m.project_id = new.project_id and m.id is distinct from new.id;
  if v_other + new.weight_percentage > 100 then
    raise exception 'milestones: weights of a project cannot exceed 100%% (others use %, this one %)', v_other, new.weight_percentage
      using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger validate_milestone_weight
  before insert or update of weight_percentage on public.milestones
  for each row execute function private.validate_milestone_weight();

-- B. Maximum team size
-- DEFECT (rule only in the UI): app/student/team/page.js enforces MAX_MEMBERS = 4, the database enforced nothing, so
-- a direct API call could exceed it. Limit is one function so it is easy to change in a later migration.
create or replace function private.max_team_size() returns integer
language sql immutable set search_path = '' as $$ select 4; $$;

create or replace function private.enforce_team_size()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_active integer;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    perform 1 from public.teams where id = new.team_id for update;       -- serialise concurrent joins
    select count(*) into v_active from public.team_members
     where team_id = new.team_id and status = 'active' and id is distinct from new.id;
    if v_active >= private.max_team_size() then
      raise exception 'team_members: a team can have at most % active members', private.max_team_size() using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger enforce_team_size
  before insert or update of status on public.team_members
  for each row execute function private.enforce_team_size();

revoke execute on function private.validate_milestone_weight(), private.max_team_size(), private.enforce_team_size() from public, anon;
grant  execute on function private.validate_milestone_weight(), private.max_team_size(), private.enforce_team_size() to authenticated, service_role;
