-- =============================================================================
-- 028  Views
-- =============================================================================
-- security_invoker = true => the view runs with the CALLER's rights, so evaluations RLS still applies
-- (students only see released marks; supervisors only their projects; admins all).
create view public.v_project_final_marks
with (security_invoker = true) as
select
  e.project_id,
  count(*)                                                           as evaluator_count,
  round(avg(e.marks_obtained / e.total_marks * 100), 2)              as final_percentage,
  sum(e.marks_obtained)                                              as total_marks_obtained,
  sum(e.total_marks)                                                 as total_marks_possible,
  max(e.evaluation_date)                                             as last_evaluated_on
from public.evaluations e
where e.evaluation_type = 'final' and e.is_current
group by e.project_id;

comment on view public.v_project_final_marks is
  'Current FINAL evaluations aggregated per project (average % across evaluators). Respects evaluations RLS.';

revoke all on public.v_project_final_marks from anon, authenticated;
grant select on public.v_project_final_marks to authenticated;
