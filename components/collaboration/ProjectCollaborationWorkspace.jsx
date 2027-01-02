"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, AlertTriangle, ArrowLeft, BarChart3, Calendar, FolderOpen, Kanban,
  LayoutGrid, MessageSquare, RefreshCw, StickyNote, Video,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { LoadingSkeleton } from "@/components/ui/States";
import { KanbanBoard } from "@/components/collaboration/KanbanBoard";
import { TaskDetailModal } from "@/components/collaboration/TaskDetailModal";
import {
  ActivityPanel, AnalyticsPanel, CalendarPanel, DiscussionsPanel,
  FilesPanel, MeetingsPanel, NotesPanel, OverviewPanel,
} from "@/components/collaboration/WorkspacePanels";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "tasks", label: "Kanban Board", icon: Kanban },
  { id: "calendar", label: "Calendar", icon: Calendar },
  { id: "files", label: "Files & Folders", icon: FolderOpen },
  { id: "discussions", label: "Discussions", icon: MessageSquare },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "meetings", label: "Meetings", icon: Video },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "activity", label: "Activity", icon: Activity },
];

export function ProjectCollaborationWorkspace({ projectId, backHref }) {
  const { getCurrentUser } = useData();
  const me = getCurrentUser();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("tasks");
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/projects/${projectId}/workspace`);
      setData(res.data);
    } catch (err) {
      setError(err?.message || "Could not load project collaboration workspace.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return undefined;
    let cancelled = false;
    api.get(`/projects/${projectId}/workspace`)
      .then((res) => {
        if (!cancelled) {
          setError(null);
          setData(res.data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || "Could not load project collaboration workspace.");
          setLoading(false);
        }
      });
    return () => { cancelled = true; };
  }, [projectId]);

  const peopleById = useMemo(() => {
    const map = new Map();
    for (const p of data?.people || []) map.set(p.id, p);
    return map;
  }, [data]);

  const selectedTask = useMemo(
    () => (selectedTaskId ? (data?.tasks || []).find((t) => t.id === selectedTaskId) || null : null),
    [selectedTaskId, data]
  );

  const handleCreateTask = async (payload) => {
    try {
      await api.post(`/projects/${projectId}/tasks`, payload);
      toast.success("Task created on Kanban board.");
      await load(true);
      return true;
    } catch (err) {
      toast.error(err?.message || "Could not create task.");
      return false;
    }
  };

  const handleMoveTask = async (taskId, nextStatus, nextPosition) => {
    const prevTasks = data?.tasks || [];
    // Optimistic UI update for snappy drag-and-drop, persisted immediately to Supabase
    setData((cur) =>
      cur
        ? { ...cur, tasks: cur.tasks.map((t) => (t.id === taskId ? { ...t, status: nextStatus, position: nextPosition } : t)) }
        : cur
    );
    try {
      await api.patch(`/projects/${projectId}/tasks/${taskId}`, { status: nextStatus, position: nextPosition });
      await load(true);
    } catch (err) {
      setData((cur) => (cur ? { ...cur, tasks: prevTasks } : cur));
      toast.error(err?.message || "Could not move task.");
    }
  };

  if (loading && !data) {
    return <LoadingSkeleton variant="dashboard" />;
  }

  if (error || !data) {
    return (
      <div className="surface rounded-2xl p-6 text-center">
        <p className="text-sm font-semibold text-danger">{error || "Workspace unavailable."}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="secondary" href={backHref}>Back</Button>
          <Button onClick={() => load(false)}>Retry</Button>
        </div>
      </div>
    );
  }

  const roleBadge = data.permissions.isAdmin
    ? "Admin Access"
    : data.permissions.isSupervisor
    ? "Supervisor Access"
    : data.permissions.isLeader
    ? "Team Leader"
    : "Team Member";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="surface-strong rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={backHref} className="inline-flex items-center gap-1.5 text-xs font-semibold text-mist hover:text-aqua">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to project
          </Link>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-glow/35 bg-electric/15 px-3 py-1 text-xs font-semibold text-aqua">{roleBadge}</span>
            <Button size="sm" variant="secondary" onClick={() => load(true)}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </Button>
          </div>
        </div>
        <h1 className="mt-3 font-display text-2xl font-bold text-frost sm:text-3xl">{data.project.project_title}</h1>
        <p className="mt-1 text-sm text-mist">
          Collaboration Workspace · {data.project.team?.team_name || "Project Team"} · {data.members.length} member(s)
          {data.supervisor ? ` · Supervisor: ${data.supervisor.name}` : ""}
        </p>
      </div>

      {/* Schema migration notice if SQL 041 has not been run in Supabase yet */}
      {!data.schemaReady && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-warn/45 bg-warn/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
          <div>
            <p className="font-semibold text-frost">One-time Supabase SQL setup required for Collaboration Workspace</p>
            <p className="mt-1 text-xs text-mist">
              Run <code className="rounded bg-deep px-1.5 py-0.5 text-aqua">supabase/ADD_COLLABORATION_WORKSPACE.sql</code> once in your Supabase Dashboard → SQL Editor to create the Kanban, Discussions, Notes, Meetings &amp; Activity tables, then click Refresh.
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav aria-label="Workspace sections" className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
        {TABS.map((t) => {
          const TabIcon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer",
                active
                  ? "border-glow/45 [background:var(--pv-btn-grad)] text-[var(--pv-btn-text)] shadow-glow"
                  : "border-line bg-panel/80 text-mist hover:border-line-strong hover:text-frost"
              )}
            >
              <TabIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {/* Active Section */}
      {tab === "overview" && (
        <OverviewPanel project={data.project} members={data.members} supervisor={data.supervisor} analytics={data.analytics} onGoTab={setTab} />
      )}
      {tab === "tasks" && (
        <KanbanBoard
          tasks={data.tasks}
          checklists={data.checklists}
          comments={data.comments}
          documents={data.documents}
          members={data.members}
          peopleById={peopleById}
          canEdit={data.schemaReady && data.permissions.canEdit}
          onCreateTask={handleCreateTask}
          onMoveTask={handleMoveTask}
          onSelectTask={setSelectedTaskId}
        />
      )}
      {tab === "calendar" && (
        <CalendarPanel tasks={data.tasks} milestones={data.milestones} meetings={data.meetings} onSelectTask={setSelectedTaskId} />
      )}
      {tab === "files" && (
        <FilesPanel projectId={projectId} documents={data.documents} peopleById={peopleById} permissions={data.permissions} onRefresh={() => load(true)} />
      )}
      {tab === "discussions" && (
        <DiscussionsPanel projectId={projectId} me={me} discussions={data.discussions} people={data.people} peopleById={peopleById} permissions={data.permissions} onRefresh={() => load(true)} />
      )}
      {tab === "notes" && (
        <NotesPanel projectId={projectId} me={me} notes={data.notes} peopleById={peopleById} permissions={data.permissions} onRefresh={() => load(true)} />
      )}
      {tab === "meetings" && (
        <MeetingsPanel projectId={projectId} me={me} meetings={data.meetings} participants={data.participants} people={data.people} peopleById={peopleById} permissions={data.permissions} onRefresh={() => load(true)} />
      )}
      {tab === "analytics" && <AnalyticsPanel analytics={data.analytics} />}
      {tab === "activity" && <ActivityPanel activities={data.activities} peopleById={peopleById} />}

      {/* Task Detail Collaboration Modal */}
      {selectedTask && (
        <TaskDetailModal
          key={selectedTask.id}
          task={selectedTask}
          projectId={projectId}
          me={me}
          members={data.members}
          people={data.people}
          peopleById={peopleById}
          permissions={data.permissions}
          checklists={data.checklists.filter((c) => c.task_id === selectedTask.id)}
          comments={data.comments.filter((c) => c.task_id === selectedTask.id)}
          documents={data.documents.filter((d) => d.task_id === selectedTask.id)}
          activities={data.activities.filter((a) => a.entity_id === selectedTask.id)}
          onClose={() => setSelectedTaskId(null)}
          onRefresh={() => load(true)}
        />
      )}
    </div>
  );
}
