"use client";

import { useMemo, useState } from "react";
import { AlertCircle, Calendar, CheckSquare, GripVertical, MessageSquare, Paperclip, Plus, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { cn, formatDate } from "@/lib/utils";

export const KANBAN_COLUMNS = [
  { id: "backlog", label: "Backlog", accent: "border-mist/30" },
  { id: "todo", label: "To Do", accent: "border-info/45" },
  { id: "in_progress", label: "In Progress", accent: "border-electric/60" },
  { id: "in_review", label: "In Review", accent: "border-warn/55" },
  { id: "completed", label: "Completed", accent: "border-success/55" },
];

export const PRIORITY_STYLE = {
  low: "bg-frost/8 text-mist ring-line",
  medium: "bg-electric/15 text-glow ring-glow/30",
  high: "bg-warn/15 text-warn ring-warn/35",
  critical: "bg-danger/15 text-danger ring-danger/40",
};

const PRIORITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
const EMPTY_TASK = { title: "", description: "", status: "todo", priority: "medium", assigneeId: "", category: "Development", labels: "", startDate: "", dueDate: "" };

export function KanbanBoard({
  tasks,
  checklists,
  comments,
  documents,
  members,
  peopleById,
  canEdit,
  onCreateTask,
  onMoveTask,
  onSelectTask,
}) {
  const [search, setSearch] = useState("");
  const [memberFilter, setMemberFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState("position");

  const [draggedId, setDraggedId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_TASK);
  const [formErr, setFormErr] = useState({});
  const [busy, setBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  const checkByTask = useMemo(() => {
    const map = new Map();
    for (const c of checklists) {
      const list = map.get(c.task_id) || [];
      list.push(c);
      map.set(c.task_id, list);
    }
    return map;
  }, [checklists]);

  const commentCountByTask = useMemo(() => {
    const map = new Map();
    for (const c of comments) map.set(c.task_id, (map.get(c.task_id) || 0) + 1);
    return map;
  }, [comments]);

  const docCountByTask = useMemo(() => {
    const map = new Map();
    for (const d of documents) if (d.task_id) map.set(d.task_id, (map.get(d.task_id) || 0) + 1);
    return map;
  }, [documents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (memberFilter !== "all" && (memberFilter === "unassigned" ? Boolean(t.assignee_id) : t.assignee_id !== memberFilter)) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (overdueOnly && !(t.status !== "completed" && t.due_date && t.due_date < today)) return false;
      if (q) {
        const hay = `${t.title} ${t.description} ${t.category} ${(t.labels || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "due") return String(a.due_date || "9999-12-31").localeCompare(String(b.due_date || "9999-12-31"));
      if (sortBy === "priority") return (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
      if (sortBy === "newest") return String(b.created_at).localeCompare(String(a.created_at));
      return (a.position ?? 0) - (b.position ?? 0) || String(a.created_at).localeCompare(String(b.created_at));
    });
  }, [tasks, search, memberFilter, priorityFilter, statusFilter, overdueOnly, sortBy, today]);

  const completedCount = tasks.filter((t) => t.status === "completed").length;
  const overdueCount = tasks.filter((t) => t.status !== "completed" && t.due_date && t.due_date < today).length;
  const pct = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

  const openCreate = (colStatus = "todo") => {
    setForm({ ...EMPTY_TASK, status: colStatus });
    setFormErr({});
    setCreateOpen(true);
  };

  const submitCreate = async (e) => {
    e.preventDefault();
    const er = {};
    if (form.title.trim().length < 2) er.title = "Enter a task title (at least 2 characters).";
    if (form.startDate && form.dueDate && form.dueDate < form.startDate) er.dueDate = "Due date cannot be before start date.";
    setFormErr(er);
    if (Object.keys(er).length) return;

    setBusy(true);
    const ok = await onCreateTask({
      title: form.title.trim(),
      description: form.description.trim(),
      status: form.status,
      priority: form.priority,
      assigneeId: form.assigneeId || null,
      category: form.category.trim() || "General",
      labels: form.labels.trim(),
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
    });
    setBusy(false);
    if (ok) setCreateOpen(false);
  };

  const onDropColumn = async (e, colId) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData("text/plain") || draggedId;
    setDraggedId(null);
    setDragOverCol(null);
    if (!taskId || !canEdit) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === colId) return;
    const colLen = tasks.filter((t) => t.status === colId).length;
    await onMoveTask(taskId, colId, colLen);
  };

  return (
    <div className="space-y-4">
      <div className="surface rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[220px] flex-1">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-frost">Board completion ({completedCount}/{tasks.length} tasks)</span>
              {overdueCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-danger">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> {overdueCount} overdue
                </span>
              )}
            </div>
            <ProgressBar value={pct} showValue={false} size="sm" label="Kanban completion" />
          </div>
          {canEdit && (
            <Button size="sm" onClick={() => openCreate("todo")}>
              <Plus className="h-4 w-4" aria-hidden="true" /> New task
            </Button>
          )}
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, labels, categories..."
              aria-label="Search tasks"
              className="h-9 w-full rounded-xl border border-line bg-deep/75 pl-9 pr-3 text-xs text-frost placeholder:text-mist/60 focus:border-glow/75 focus:outline-none"
            />
          </div>
          <select aria-label="Filter by member" value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} className="h-9 rounded-xl border border-line bg-deep/75 px-2.5 text-xs text-frost">
            <option value="all" className="bg-panel">All members</option>
            <option value="unassigned" className="bg-panel">Unassigned</option>
            {members.map((m) => <option key={m.id} value={m.id} className="bg-panel">{m.name}</option>)}
          </select>
          <select aria-label="Filter by priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="h-9 rounded-xl border border-line bg-deep/75 px-2.5 text-xs text-frost">
            <option value="all" className="bg-panel">All priorities</option>
            <option value="critical" className="bg-panel">Critical</option>
            <option value="high" className="bg-panel">High</option>
            <option value="medium" className="bg-panel">Medium</option>
            <option value="low" className="bg-panel">Low</option>
          </select>
          <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 rounded-xl border border-line bg-deep/75 px-2.5 text-xs text-frost">
            <option value="all" className="bg-panel">All columns</option>
            {KANBAN_COLUMNS.map((c) => <option key={c.id} value={c.id} className="bg-panel">{c.label}</option>)}
          </select>
          <div className="flex items-center gap-2">
            <select aria-label="Sort tasks" value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="h-9 flex-1 rounded-xl border border-line bg-deep/75 px-2.5 text-xs text-frost">
              <option value="position" className="bg-panel">Board order</option>
              <option value="due" className="bg-panel">Deadline</option>
              <option value="priority" className="bg-panel">Priority</option>
              <option value="newest" className="bg-panel">Newest</option>
            </select>
            <button
              type="button"
              onClick={() => setOverdueOnly((v) => !v)}
              className={cn(
                "h-9 shrink-0 rounded-xl border px-2.5 text-xs font-semibold transition-colors cursor-pointer",
                overdueOnly ? "border-danger/60 bg-danger/15 text-danger" : "border-line bg-deep/75 text-mist hover:text-frost"
              )}
            >
              Overdue
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-5">
        {KANBAN_COLUMNS.map((col) => {
          const colTasks = filtered.filter((t) => t.status === col.id);
          const isOver = dragOverCol === col.id;
          return (
            <div
              key={col.id}
              onDragOver={(e) => { if (canEdit) { e.preventDefault(); setDragOverCol(col.id); } }}
              onDragLeave={() => setDragOverCol((cur) => (cur === col.id ? null : cur))}
              onDrop={(e) => onDropColumn(e, col.id)}
              className={cn(
                "flex min-h-[340px] flex-col rounded-2xl border bg-deep/45 p-3 transition-colors",
                col.accent,
                isOver && "border-glow bg-electric/12 ring-2 ring-glow/30"
              )}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-sm font-semibold text-frost">{col.label}</h3>
                  <span className="rounded-full bg-panel px-2 py-0.5 text-[11px] font-semibold text-mist">{colTasks.length}</span>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openCreate(col.id)}
                    aria-label={`Add task to ${col.label}`}
                    className="rounded-lg p-1 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex-1 space-y-2.5">
                {colTasks.length === 0 && (
                  <div className="rounded-xl border border-dashed border-line/80 px-3 py-6 text-center text-xs text-mist/70">
                    {canEdit ? "Drop a task here or click +" : "No tasks"}
                  </div>
                )}
                {colTasks.map((t) => {
                  const assignee = t.assignee_id ? peopleById.get(t.assignee_id) : null;
                  const checks = checkByTask.get(t.id) || [];
                  const doneChecks = checks.filter((c) => c.is_completed).length;
                  const cCount = commentCountByTask.get(t.id) || 0;
                  const dCount = docCountByTask.get(t.id) || 0;
                  const isOverdue = t.status !== "completed" && t.due_date && t.due_date < today;

                  return (
                    <article
                      key={t.id}
                      draggable={canEdit}
                      onDragStart={(e) => {
                        setDraggedId(t.id);
                        e.dataTransfer.setData("text/plain", t.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragEnd={() => { setDraggedId(null); setDragOverCol(null); }}
                      onClick={() => onSelectTask(t.id)}
                      className={cn(
                        "group cursor-pointer rounded-xl border border-line bg-panel/95 p-3 shadow-sm transition-all hover:border-glow/55 hover:shadow-glow",
                        draggedId === t.id && "opacity-50"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset", PRIORITY_STYLE[t.priority])}>
                          {t.priority}
                        </span>
                        <div className="flex items-center gap-1">
                          {t.is_supervisor_task && (
                            <span title="Assigned by Supervisor" className="inline-flex items-center gap-0.5 rounded-full bg-aqua/15 px-1.5 py-0.5 text-[10px] font-semibold text-aqua">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Sup
                            </span>
                          )}
                          {canEdit && <GripVertical className="h-3.5 w-3.5 text-mist/50 group-hover:text-mist" aria-hidden="true" />}
                        </div>
                      </div>

                      <p className="mt-2 text-sm font-semibold leading-snug text-frost group-hover:text-aqua">{t.title}</p>
                      {t.category && <p className="mt-1 text-[11px] text-mist">{t.category}</p>}

                      {(t.labels || []).length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {t.labels.slice(0, 3).map((lb) => (
                            <span key={lb} className="rounded-md bg-deep/90 px-1.5 py-0.5 text-[10px] text-mist ring-1 ring-line">
                              {lb}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-[11px] text-mist">
                        <div className="flex items-center gap-2.5">
                          {t.due_date && (
                            <span className={cn("inline-flex items-center gap-1 font-medium", isOverdue ? "text-danger" : "text-mist")}>
                              <Calendar className="h-3 w-3" aria-hidden="true" />
                              {formatDate(t.due_date, true)}
                            </span>
                          )}
                          {checks.length > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <CheckSquare className="h-3 w-3 text-glow" aria-hidden="true" />
                              {doneChecks}/{checks.length}
                            </span>
                          )}
                          {cCount > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <MessageSquare className="h-3 w-3" aria-hidden="true" />
                              {cCount}
                            </span>
                          )}
                          {dCount > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <Paperclip className="h-3 w-3" aria-hidden="true" />
                              {dCount}
                            </span>
                          )}
                        </div>
                        {assignee ? <Avatar name={assignee.name} size="sm" className="h-6 w-6 text-[10px]" /> : <span className="text-[10px] text-mist/60">Unassigned</span>}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} size="lg" title="Create workspace task" description="Assign work, set priority and dates, and track progress on the Kanban board.">
        <form noValidate onSubmit={submitCreate} className="space-y-4">
          <FormField label="Task title" name="title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} error={formErr.title} required />
          <FormField as="textarea" label="Description" name="description" rows={3} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Detailed implementation notes, acceptance criteria, or links..." />
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField as="select" label="Column / Status" name="status" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} options={KANBAN_COLUMNS.map((c) => ({ value: c.id, label: c.label }))} />
            <FormField as="select" label="Priority" name="priority" value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))} options={[{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }, { value: "critical", label: "Critical" }]} />
            <FormField as="select" label="Assignee" name="assigneeId" value={form.assigneeId} onChange={(e) => setForm((f) => ({ ...f, assigneeId: e.target.value }))} options={[{ value: "", label: "Unassigned" }, ...members.map((m) => ({ value: m.id, label: m.name }))]} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Category" name="category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} placeholder="Frontend, Backend, Docs, Testing..." />
            <FormField label="Labels (comma separated)" name="labels" value={form.labels} onChange={(e) => setForm((f) => ({ ...f, labels: e.target.value }))} placeholder="api, ui, urgent" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Start date" name="startDate" type="date" value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
            <FormField label="Deadline" name="dueDate" type="date" value={form.dueDate} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} error={formErr.dueDate} />
          </div>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create task"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
