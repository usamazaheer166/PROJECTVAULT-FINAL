-- =============================================================================
-- 031  Evaluations: per-criterion rubric scores
-- =============================================================================
-- DEFECT (frontend gap): the evaluation form (components/dashboard/views/Evaluation.jsx) records six rubric
-- scores (problem, design, implementation, testing, documentation, presentation = 15/20/30/15/10/10).
-- evaluations only stored the total, so the breakdown could not be persisted or re-displayed.
-- criteria_scores is an optional flat JSON object {criterion: number >= 0}; when present its values must add up
-- to marks_obtained, so the total can never disagree with the breakdown. Per-criterion maxima stay an
-- application rule (rubric config), not a database rule.
create or replace function private.criteria_scores_valid(p_scores jsonb, p_total numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_scores is null then true
    when jsonb_typeof(p_scores) <> 'object' then false      -- CASE guarantees evaluation order (AND does not)
    else
      (select count(*) from jsonb_object_keys(p_scores)) between 1 and 20
      and not exists (select 1 from jsonb_each(p_scores) e
                      where case when jsonb_typeof(e.value) = 'number' then (e.value #>> '{}')::numeric < 0 else true end)
      and (select coalesce(sum(case when jsonb_typeof(e.value) = 'number' then (e.value #>> '{}')::numeric else 0 end), 0)
             from jsonb_each(p_scores) e) = p_total
  end;
$$;
revoke execute on function private.criteria_scores_valid(jsonb, numeric) from public, anon;
grant  execute on function private.criteria_scores_valid(jsonb, numeric) to authenticated, service_role;

alter table public.evaluations add column criteria_scores jsonb;
alter table public.evaluations
  add constraint evaluations_criteria_scores_check check (private.criteria_scores_valid(criteria_scores, marks_obtained));
comment on column public.evaluations.criteria_scores is
  'Optional rubric breakdown {criterion: score}. Sum must equal marks_obtained. Immutable like the other marks columns.';

create or replace function private.guard_evaluation_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_caller() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.project_id      is distinct from old.project_id
     or new.milestone_id    is distinct from old.milestone_id
     or new.evaluator_id    is distinct from old.evaluator_id
     or new.evaluation_type is distinct from old.evaluation_type
     or new.marks_obtained  is distinct from old.marks_obtained
     or new.total_marks     is distinct from old.total_marks
     or new.criteria_scores is distinct from old.criteria_scores
     or new.comments        is distinct from old.comments
     or new.evaluation_date is distinct from old.evaluation_date
     or new.revision_number is distinct from old.revision_number
     or new.is_current      is distinct from old.is_current
     or new.supersedes_id   is distinct from old.supersedes_id then
    raise exception 'evaluations: marks are immutable; insert a new revision instead' using errcode = '42501';
  end if;
  return new;
end;
$$;
