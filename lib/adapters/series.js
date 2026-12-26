/** Chart series derived from REAL rows (no stored series exist). Pure functions; UTC months; never throw on empty data. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthIndex = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : d.getUTCFullYear() * 12 + d.getUTCMonth(); };
const labelOf = (idx) => MONTHS[((idx % 12) + 12) % 12];

/** Last `n` months ending at `now` (inclusive). */
export function monthWindow(now = new Date(), n = 10) {
  const end = now.getUTCFullYear() * 12 + now.getUTCMonth();
  return Array.from({ length: n }, (_, i) => end - (n - 1 - i));
}

/** Submissions per month and reviews per month. */
export function activitySeries(submissions, now = new Date(), n = 10) {
  const win = monthWindow(now, n);
  const subs = new Map(win.map((m) => [m, 0])); const revs = new Map(win.map((m) => [m, 0]));
  for (const s of submissions) {
    const a = monthIndex(s.submittedAt); if (subs.has(a)) subs.set(a, subs.get(a) + 1);
    const r = s.reviewedAt ? monthIndex(s.reviewedAt) : null; if (r !== null && revs.has(r)) revs.set(r, revs.get(r) + 1);
  }
  return { labels: win.map(labelOf), submissions: win.map((m) => subs.get(m)), reviews: win.map((m) => revs.get(m)) };
}

/**
 * Cumulative % of the plan: planned = weight of milestones due by month end; actual = weight of milestones completed by
 * month end (completion date, else due date). Falls back to equal weights when no weights are set. Window = n months
 * ending at the later of `now` and the last due date, so the whole plan is visible.
 */
export function progressSeries(milestones, now = new Date(), n = 10) {
  const total = milestones.reduce((a, m) => a + (m.weight || 0), 0);
  const w = (m) => (total > 0 ? m.weight : 100 / (milestones.length || 1));
  const lastDue = Math.max(...milestones.map((m) => monthIndex(m.dueDate) ?? -Infinity), -Infinity);
  const end = Math.max(now.getUTCFullYear() * 12 + now.getUTCMonth(), Number.isFinite(lastDue) ? lastDue : -Infinity);
  const win = Array.from({ length: n }, (_, i) => end - (n - 1 - i));
  const cum = (pick) => win.map((m) => Math.round(milestones.reduce((a, ms) => { const at = pick(ms); return at !== null && at <= m ? a + w(ms) : a; }, 0)));
  return {
    labels: win.map(labelOf),
    planned: cum((m) => monthIndex(m.dueDate)),
    actual: cum((m) => (m.status === "completed" ? monthIndex(m.completedAt || m.dueDate) : null)),
  };
}
