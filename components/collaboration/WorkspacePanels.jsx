"use client";

import { useMemo, useState } from "react";
import {
  Activity, AlertCircle, AtSign, Calendar as CalIcon, CheckCircle2, ChevronLeft, ChevronRight,
  Clock, Download, FileText, Folder, FolderOpen, Link2, MessageSquare, Pin, Plus, Reply,
  Send, StickyNote, Trash2, Upload, Users, Video,
} from "lucide-react";
import { AnalyticsCard, StatCard, StatGrid } from "@/components/dashboard/Widgets";
import { AreaChart, BarChart, DonutChart, RadialGauge } from "@/components/charts/Charts";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { FileUpload } from "@/components/ui/FileUpload";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { api } from "@/lib/api-client/client";
import { openDocument, uploadFiles } from "@/lib/api-client/uploads";
import { cn, formatDate } from "@/lib/utils";
import { toast } from "sonner";

/* ============================================================================
   A. OVERVIEW PANEL
   ============================================================================ */
export function OverviewPanel({ project, members, supervisor, analytics, onGoTab }) {
  return (
    <div className="space-y-6">
      <StatGrid cols={5}>
        <StatCard label="Overall progress" value={analytics.completionRate} suffix="%" icon={CheckCircle2} hint="Based on Kanban tasks" />
        <StatCard label="Total tasks" value={analytics.totalTasks} icon={FileText} hint="Tracked in workspace" />
        <StatCard label="Completed tasks" value={analytics.completedTasks} icon={CheckCircle2} hint="Done & verified" />
        <StatCard label="Pending tasks" value={analytics.pendingTasks} icon={Clock} hint="Active across columns" />
        <StatCard label="Overdue tasks" value={analytics.overdueTasks} icon={AlertCircle} hint="Past due date" />
      </StatGrid>

      <div className="grid gap-6 xl:grid-cols-3">
        <AnalyticsCard className="xl:col-span-2" title={project.project_title} description={[project.project_code, project.category, project.department?.department_name, project.session?.session_name].filter(Boolean).join(" · ")}>
          <p className="text-sm leading-relaxed text-frost/90">{project.description || "No project description provided yet."}</p>
          <div className="mt-5">
            <ProgressBar value={analytics.completionRate} label="Task completion progress" />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onGoTab("tasks")}>Open Kanban Board</Button>
            <Button size="sm" variant="secondary" onClick={() => onGoTab("meetings")}>Schedule Meeting</Button>
            <Button size="sm" variant="secondary" onClick={() => onGoTab("files")}>Shared Files</Button>
          </div>
        </AnalyticsCard>

        <AnalyticsCard title="Team & Supervisor" description={project.team?.team_name || "Project Team"}>
          <ul className="space-y-3">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-deep/55 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={m.name} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{m.name}</p>
                    <p className="truncate text-xs text-mist">{m.email}</p>
                  </div>
                </div>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase", m.isLeader ? "bg-electric/20 text-aqua" : "bg-panel text-mist")}>
                  {m.isLeader ? "Leader" : "Member"}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-line pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-mist">Assigned Supervisor</p>
            {supervisor ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-glow/30 bg-electric/10 px-3 py-2.5">
                <Avatar name={supervisor.name} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-frost">{supervisor.name}</p>
                  <p className="truncate text-xs text-mist">{supervisor.designation} · {supervisor.email}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-mist">No supervisor assigned yet.</p>
            )}
          </div>
        </AnalyticsCard>
      </div>

      <AnalyticsCard title="Upcoming deadlines & meetings" description="Combined live schedule of tasks, milestones, and team meetings">
        {analytics.upcomingDeadlines.length === 0 ? (
          <p className="text-sm text-mist">No upcoming deadlines or scheduled meetings yet.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {analytics.upcomingDeadlines.map((item) => (
              <div key={item.id} className={cn("rounded-xl border p-3 text-xs", item.overdue ? "border-danger/45 bg-danger/[0.07]" : "border-line bg-deep/55")}>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-panel px-2 py-0.5 text-[10px] font-bold uppercase text-glow">{item.kind}</span>
                  <span className={item.overdue ? "font-semibold text-danger" : "text-mist"}>{formatDate(item.date, true)}</span>
                </div>
                <p className="mt-2 font-semibold text-frost">{item.title}</p>
              </div>
            ))}
          </div>
        )}
      </AnalyticsCard>
    </div>
  );
}

/* ============================================================================
   C. CALENDAR PANEL
   ============================================================================ */
export function CalendarPanel({ tasks, milestones, meetings, onSelectTask }) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });

  const eventsByDate = useMemo(() => {
    const map = new Map();
    const push = (date, ev) => {
      if (!date) return;
      const key = String(date).slice(0, 10);
      const list = map.get(key) || [];
      list.push(ev);
      map.set(key, list);
    };
    tasks.forEach((t) => t.due_date && push(t.due_date, { id: `t-${t.id}`, rawId: t.id, kind: "task", title: t.title, color: "bg-electric/20 text-aqua border-glow/30" }));
    milestones.forEach((m) => m.due_date && push(m.due_date, { id: `m-${m.id}`, kind: "milestone", title: m.milestone_title, color: "bg-warn/18 text-warn border-warn/35" }));
    meetings.forEach((mt) => mt.scheduled_at && push(mt.scheduled_at, { id: `mt-${mt.id}`, kind: "meeting", title: mt.title, color: "bg-success/18 text-success border-success/35" }));
    return map;
  }, [tasks, milestones, meetings]);

  const first = new Date(Date.UTC(cursor.year, cursor.month, 1));
  const startDow = first.getUTCDay();
  const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
  const cells = [...Array(startDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const monthLabel = first.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const todayKey = new Date().toISOString().slice(0, 10);

  const shift = (delta) => {
    const next = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
    setCursor({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  };

  return (
    <AnalyticsCard
      title={`Project Calendar — ${monthLabel}`}
      description="Task deadlines (teal), milestones (amber), and team meetings (emerald)"
      action={
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Button>
          <Button size="sm" variant="secondary" onClick={() => shift(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" /></Button>
        </div>
      }
    >
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-mist">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1.5">
        {cells.map((day, idx) => {
          if (!day) return <div key={`e-${idx}`} className="min-h-24 rounded-xl bg-deep/20" />;
          const key = `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const list = eventsByDate.get(key) || [];
          const isToday = key === todayKey;
          return (
            <div key={key} className={cn("min-h-24 rounded-xl border p-1.5 text-left", isToday ? "border-glow bg-electric/12" : "border-line bg-deep/50")}>
              <p className={cn("text-[11px] font-bold", isToday ? "text-aqua" : "text-mist")}>{day}</p>
              <div className="mt-1 space-y-1">
                {list.slice(0, 3).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => ev.kind === "task" && onSelectTask(ev.rawId)}
                    className={cn("block w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[10px] font-medium", ev.color, ev.kind === "task" ? "cursor-pointer hover:brightness-110" : "cursor-default")}
                    title={`${ev.kind.toUpperCase()}: ${ev.title}`}
                  >
                    {ev.title}
                  </button>
                ))}
                {list.length > 3 && <p className="text-[10px] text-mist">+{list.length - 3} more</p>}
              </div>
            </div>
          );
        })}
      </div>
    </AnalyticsCard>
  );
}

/* ============================================================================
   D. FILES & DOCUMENTS PANEL (FOLDERS + UPLOAD + DOWNLOAD + PREVIEW)
   ============================================================================ */
const DEFAULT_FOLDERS = ["General", "Proposals", "Design & Diagrams", "Code & Builds", "Meeting Docs", "Task Attachments"];

export function FilesPanel({ projectId, documents, peopleById, permissions, onRefresh }) {
  const [selectedFolder, setSelectedFolder] = useState("All");
  const [uploadFolder, setUploadFolder] = useState("General");
  const [customFolder, setCustomFolder] = useState("");
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const folders = useMemo(() => {
    const set = new Set(DEFAULT_FOLDERS);
    documents.forEach((d) => d.folder_name && set.add(d.folder_name));
    return ["All", ...set];
  }, [documents]);

  const visible = selectedFolder === "All" ? documents : documents.filter((d) => (d.folder_name || "General") === selectedFolder);

  const doUpload = async () => {
    if (!files.length) return;
    const folder = customFolder.trim() || uploadFolder;
    setBusy(true);
    try {
      const up = await uploadFiles({ files, projectId, categoryFor: () => "supporting" });
      if (up.failed.length) {
        toast.error(up.failed[0].error?.message || "Upload failed.");
      } else {
        for (const rec of up.records || []) {
          await api.patch(`/documents/${rec.id}`, { folderName: folder });
        }
        setFiles([]);
        setCustomFolder("");
        toast.success(`Uploaded to "${folder}".`);
        await onRefresh();
      }
    } catch (err) {
      toast.error(err?.message || "Could not upload files.");
    } finally {
      setBusy(false);
    }
  };

  const moveFolder = async (doc, nextFolder) => {
    try {
      await api.patch(`/documents/${doc.id}`, { folderName: nextFolder });
      toast.success(`Moved "${doc.file_name}" to ${nextFolder}.`);
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not move file.");
    }
  };

  const openPreview = async (doc) => {
    try {
      const { data } = await api.get(`/documents/${doc.id}/download`);
      setPreviewDoc(doc);
      setPreviewUrl(data?.url || null);
    } catch (err) {
      toast.error(err?.message || "Could not generate preview.");
    }
  };

  const removeDoc = async (doc) => {
    try {
      await api.del(`/documents/${doc.id}`);
      toast.success("Document deleted.");
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not delete document.");
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[240px_minmax(0,1fr)]">
      <AnalyticsCard title="Folders" className="h-fit">
        <ul className="space-y-1">
          {folders.map((f) => {
            const count = f === "All" ? documents.length : documents.filter((d) => (d.folder_name || "General") === f).length;
            const active = selectedFolder === f;
            return (
              <li key={f}>
                <button
                  type="button"
                  onClick={() => setSelectedFolder(f)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer",
                    active ? "bg-electric/20 text-frost ring-1 ring-glow/35" : "text-mist hover:bg-deep/70 hover:text-frost"
                  )}
                >
                  <span className="flex items-center gap-2 truncate">
                    {active ? <FolderOpen className="h-4 w-4 text-aqua" /> : <Folder className="h-4 w-4 text-glow" />}
                    {f}
                  </span>
                  <span className="rounded-full bg-deep px-2 py-0.5 text-[10px]">{count}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </AnalyticsCard>

      <div className="space-y-5">
        {permissions.canEdit && (
          <AnalyticsCard title="Upload team document" description="Private bucket storage with magic-byte validation and 60-second signed downloads">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField as="select" label="Destination folder" name="uploadFolder" value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value)} options={folders.filter((f) => f !== "All")} />
              <FormField label="Or new folder name (optional)" name="customFolder" value={customFolder} onChange={(e) => setCustomFolder(e.target.value)} placeholder="e.g. Sprint 2 Assets" />
            </div>
            <div className="mt-3">
              <FileUpload label="Select files (PDF, DOCX, PPTX, PNG, JPG, ZIP)" accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.zip" maxSizeMB={10} files={files} onChange={setFiles} />
            </div>
            {files.length > 0 && (
              <div className="mt-3 flex justify-end">
                <Button size="sm" disabled={busy} onClick={doUpload}><Upload className="h-4 w-4" /> {busy ? "Uploading…" : "Upload to folder"}</Button>
              </div>
            )}
          </AnalyticsCard>
        )}

        <AnalyticsCard title={`${selectedFolder} (${visible.length} files)`}>
          {visible.length === 0 ? (
            <p className="text-sm text-mist">No files in this folder yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {visible.map((d) => {
                const uploader = peopleById.get(d.uploaded_by);
                const isImg = ["png", "jpg", "jpeg"].includes(String(d.file_type || "").toLowerCase());
                return (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-deep/55 px-3.5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-frost">{d.file_name}</p>
                      <p className="mt-0.5 text-xs text-mist">
                        Folder: <span className="text-aqua">{d.folder_name || "General"}</span> · Uploaded by {uploader?.name || "Member"} · {formatDate(d.created_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {permissions.canEdit && (
                        <select
                          aria-label={`Move ${d.file_name} to folder`}
                          value={d.folder_name || "General"}
                          onChange={(e) => moveFolder(d, e.target.value)}
                          className="h-8 rounded-lg border border-line bg-panel px-2 text-xs text-frost"
                        >
                          {folders.filter((f) => f !== "All").map((f) => <option key={f} value={f}>{f}</option>)}
                        </select>
                      )}
                      {isImg && (
                        <Button size="sm" variant="secondary" onClick={() => openPreview(d)}>Preview</Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => openDocument(d.id).catch((e) => toast.error(e.message || "Download failed"))}>
                        <Download className="h-3.5 w-3.5" /> Download
                      </Button>
                      {permissions.canManageAllTasks && (
                        <button type="button" onClick={() => removeDoc(d)} aria-label="Delete document" className="rounded-lg p-1.5 text-mist hover:text-danger cursor-pointer">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </AnalyticsCard>
      </div>

      <Modal open={Boolean(previewDoc)} onClose={() => { setPreviewDoc(null); setPreviewUrl(null); }} size="lg" title={previewDoc?.file_name || "Document preview"}>
        {previewUrl && (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt={previewDoc?.file_name || "Preview"} className="max-h-[65vh] w-full rounded-xl border border-line object-contain" />
            <div className="flex justify-end">
              <Button size="sm" onClick={() => openDocument(previewDoc.id)}>Download original</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ============================================================================
   E. TEAM DISCUSSIONS PANEL (THREADS + REPLIES + @MENTIONS)
   ============================================================================ */
export function DiscussionsPanel({ projectId, me, discussions, people, peopleById, permissions, onRefresh }) {
  const [topic, setTopic] = useState("");
  const [body, setBody] = useState("");
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyBody, setReplyBody] = useState("");
  const [busy, setBusy] = useState(false);

  const threads = discussions.filter((d) => !d.parent_id);
  const repliesFor = (id) => discussions.filter((d) => d.parent_id === id).reverse();

  const postThread = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await api.post(`/projects/${projectId}/discussions`, { topic: topic.trim() || null, body: body.trim() });
      setTopic("");
      setBody("");
      toast.success("Discussion posted and team notified.");
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not post discussion.");
    } finally {
      setBusy(false);
    }
  };

  const postReply = async (parentId) => {
    if (!replyBody.trim()) return;
    setBusy(true);
    try {
      await api.post(`/projects/${projectId}/discussions`, { body: replyBody.trim(), parentId });
      setReplyBody("");
      setReplyTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not post reply.");
    } finally {
      setBusy(false);
    }
  };

  const togglePin = async (d) => {
    try {
      await api.patch(`/projects/${projectId}/discussions/${d.id}`, { isPinned: !d.is_pinned });
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not pin discussion.");
    }
  };

  const remove = async (id) => {
    try {
      await api.del(`/projects/${projectId}/discussions/${id}`);
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not delete message.");
    }
  };

  return (
    <div className="space-y-5">
      {permissions.canEdit && (
        <AnalyticsCard title="Start a team discussion" description="Use @name to mention any teammate or your supervisor">
          <form onSubmit={postThread} className="space-y-3">
            <FormField label="Topic (optional)" name="topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Database schema review, Sprint 3 priorities..." />
            <FormField as="textarea" label="Message" name="body" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share updates, ask questions, or @mention a teammate..." required />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <span className="inline-flex items-center gap-1 text-xs text-mist"><AtSign className="h-3.5 w-3.5" /> Mention:</span>
                {people.map((p) => (
                  <button key={p.id} type="button" onClick={() => setBody((c) => `${c}${c && !c.endsWith(" ") ? " " : ""}@${String(p.name).split(/\s+/)[0]} `)} className="rounded-full border border-line bg-deep px-2.5 py-0.5 text-xs text-aqua hover:border-glow/60 cursor-pointer">
                    @{String(p.name).split(/\s+/)[0]}
                  </button>
                ))}
              </div>
              <Button type="submit" size="sm" disabled={busy}><Send className="h-3.5 w-3.5" /> {busy ? "Posting…" : "Post message"}</Button>
            </div>
          </form>
        </AnalyticsCard>
      )}

      <div className="space-y-4">
        {threads.length === 0 && (
          <AnalyticsCard title="Discussions"><p className="text-sm text-mist">No discussions yet. Start the first thread above!</p></AnalyticsCard>
        )}
        {threads.map((d) => {
          const author = peopleById.get(d.author_id);
          const replies = repliesFor(d.id);
          const canDel = d.author_id === me?.id || permissions.canManageAllTasks;
          return (
            <div key={d.id} className={cn("surface rounded-2xl p-5", d.is_pinned && "border-glow/55")}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name={author?.name || "Member"} size="sm" />
                  <div>
                    <p className="text-sm font-semibold text-frost">
                      {d.topic || "Team Update"}
                      {d.is_pinned && <span className="ml-2 rounded-full bg-electric/20 px-2 py-0.5 text-[10px] font-bold text-aqua">Pinned</span>}
                    </p>
                    <p className="text-xs text-mist">{author?.name || "Member"} · {formatDate(d.created_at)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {permissions.canManageAllTasks && (
                    <button type="button" onClick={() => togglePin(d)} title="Pin/Unpin" className="rounded-lg p-1.5 text-mist hover:text-aqua cursor-pointer"><Pin className="h-4 w-4" /></button>
                  )}
                  {permissions.canEdit && (
                    <button type="button" onClick={() => setReplyTarget(replyTarget === d.id ? null : d.id)} className="inline-flex items-center gap-1 rounded-lg bg-deep px-2.5 py-1 text-xs font-semibold text-glow hover:bg-electric/15 cursor-pointer">
                      <Reply className="h-3.5 w-3.5" /> Reply ({replies.length})
                    </button>
                  )}
                  {canDel && (
                    <button type="button" onClick={() => remove(d.id)} aria-label="Delete thread" className="rounded-lg p-1.5 text-mist hover:text-danger cursor-pointer"><Trash2 className="h-4 w-4" /></button>
                  )}
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-frost/90">{d.body}</p>

              {replies.length > 0 && (
                <div className="mt-4 space-y-2.5 border-l-2 border-glow/30 pl-4">
                  {replies.map((r) => {
                    const rAuth = peopleById.get(r.author_id);
                    return (
                      <div key={r.id} className="rounded-xl border border-line bg-deep/60 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-frost">{rAuth?.name || "Member"} <span className="font-normal text-mist">· {formatDate(r.created_at, true)}</span></span>
                          {(r.author_id === me?.id || permissions.canManageAllTasks) && (
                            <button type="button" onClick={() => remove(r.id)} className="text-mist hover:text-danger cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                          )}
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-frost/90">{r.body}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {replyTarget === d.id && (
                <div className="mt-3 flex gap-2">
                  <input value={replyBody} onChange={(e) => setReplyBody(e.target.value)} placeholder="Write a reply..." className="h-9 flex-1 rounded-xl border border-line bg-deep px-3 text-xs text-frost focus:border-glow/75 focus:outline-none" />
                  <Button size="sm" disabled={busy} onClick={() => postReply(d.id)}>Reply</Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   F. SHARED PROJECT NOTES PANEL
   ============================================================================ */
export function NotesPanel({ projectId, me, notes, peopleById, permissions, onRefresh }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ title: "", category: "General", content: "", isPinned: false });
  const [busy, setBusy] = useState(false);

  const startNew = () => { setEditing(null); setForm({ title: "", category: "Architecture", content: "", isPinned: false }); setOpen(true); };
  const startEdit = (n) => { setEditing(n); setForm({ title: n.title, category: n.category || "General", content: n.content || "", isPinned: Boolean(n.is_pinned) }); setOpen(true); };

  const save = async (e) => {
    e.preventDefault();
    if (form.title.trim().length < 2) { toast.error("Enter a note title."); return; }
    setBusy(true);
    try {
      if (editing) await api.patch(`/projects/${projectId}/notes/${editing.id}`, { ...form, title: form.title.trim() });
      else await api.post(`/projects/${projectId}/notes`, { ...form, title: form.title.trim() });
      toast.success(editing ? "Note updated." : "Shared note created.");
      setOpen(false);
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not save note.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    try {
      await api.del(`/projects/${projectId}/notes/${id}`);
      toast.success("Note deleted.");
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not delete note.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold">Shared Project Notes</h3>
          <p className="text-xs text-mist">Collaborative wiki for architecture specs, meeting summaries, and links.</p>
        </div>
        {permissions.canEdit && <Button size="sm" onClick={startNew}><Plus className="h-4 w-4" /> New note</Button>}
      </div>

      {notes.length === 0 ? (
        <AnalyticsCard title="No notes yet"><p className="text-sm text-mist">Create your first shared project note to keep decisions documented.</p></AnalyticsCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {notes.map((n) => {
            const updater = peopleById.get(n.updated_by);
            const canDel = n.created_by === me?.id || permissions.canManageAllTasks;
            return (
              <div key={n.id} className={cn("surface flex flex-col justify-between rounded-2xl p-5", n.is_pinned && "border-glow/55")}>
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-electric/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-aqua">
                      <StickyNote className="h-3 w-3" /> {n.category}
                    </span>
                    <div className="flex items-center gap-1">
                      {permissions.canEdit && <button type="button" onClick={() => startEdit(n)} className="rounded-lg px-2 py-1 text-xs font-semibold text-glow hover:bg-electric/15 cursor-pointer">Edit</button>}
                      {canDel && <button type="button" onClick={() => remove(n.id)} aria-label="Delete note" className="rounded-lg p-1 text-mist hover:text-danger cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  </div>
                  <h4 className="mt-3 font-display text-base font-semibold text-frost">{n.title}</h4>
                  <p className="mt-2 line-clamp-6 whitespace-pre-wrap text-xs leading-relaxed text-mist">{n.content || "Empty note."}</p>
                </div>
                <p className="mt-4 border-t border-line pt-3 text-[11px] text-mist/80">
                  Updated by {updater?.name || "Member"} · {formatDate(n.updated_at)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} size="lg" title={editing ? "Edit project note" : "New shared note"}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Note title" name="title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
            <FormField label="Category" name="category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
          </div>
          <FormField as="textarea" label="Content" name="content" rows={8} value={form.content} onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))} placeholder="Write technical notes, API endpoints, research links..." />
          <label className="flex items-center gap-2 text-xs text-frost cursor-pointer">
            <input type="checkbox" checked={form.isPinned} onChange={(e) => setForm((f) => ({ ...f, isPinned: e.target.checked }))} />
            Pin this note to the top
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save note"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================================
   G. TEAM MEETINGS PANEL (AGENDA, MINUTES, LINK, INVITES, ATTENDANCE)
   ============================================================================ */
export function MeetingsPanel({ projectId, me, meetings, participants, people, peopleById, permissions, onRefresh }) {
  const [createOpen, setCreateOpen] = useState(false);
  const [minutesModal, setMinutesModal] = useState(null);
  const [minutesText, setMinutesText] = useState("");
  const [minutesStatus, setMinutesStatus] = useState("completed");
  const [form, setForm] = useState({ title: "", description: "", scheduledAt: "", durationMinutes: "45", locationOrLink: "", agenda: "" });
  const [busy, setBusy] = useState(false);

  const schedule = async (e) => {
    e.preventDefault();
    if (form.title.trim().length < 2 || !form.scheduledAt) { toast.error("Enter meeting title and date/time."); return; }
    setBusy(true);
    try {
      await api.post(`/projects/${projectId}/meetings`, {
        title: form.title.trim(),
        description: form.description.trim(),
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        durationMinutes: Number(form.durationMinutes) || 45,
        locationOrLink: form.locationOrLink.trim(),
        agenda: form.agenda.trim(),
        participantIds: people.map((p) => p.id).join(","),
      });
      toast.success("Meeting scheduled and invitations sent!");
      setCreateOpen(false);
      setForm({ title: "", description: "", scheduledAt: "", durationMinutes: "45", locationOrLink: "", agenda: "" });
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not schedule meeting.");
    } finally {
      setBusy(false);
    }
  };

  const saveMinutes = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch(`/projects/${projectId}/meetings/${minutesModal.id}`, { minutes: minutesText, status: minutesStatus });
      toast.success("Meeting minutes saved.");
      setMinutesModal(null);
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not save minutes.");
    } finally {
      setBusy(false);
    }
  };

  const setAttendance = async (meetingId, userId, patch) => {
    try {
      await api.patch(`/projects/${projectId}/meetings/${meetingId}`, { participantUserId: userId, ...patch });
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not update attendance.");
    }
  };

  const remove = async (id) => {
    try {
      await api.del(`/projects/${projectId}/meetings/${id}`);
      toast.success("Meeting deleted.");
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not delete meeting.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold">Team &amp; Supervisor Meetings</h3>
          <p className="text-xs text-mist">Schedule syncs, share meeting links, record agendas &amp; minutes, and track attendance.</p>
        </div>
        {permissions.canEdit && <Button size="sm" onClick={() => setCreateOpen(true)}><Video className="h-4 w-4" /> Schedule meeting</Button>}
      </div>

      {meetings.length === 0 ? (
        <AnalyticsCard title="No meetings scheduled"><p className="text-sm text-mist">Schedule a kickoff or weekly check-in with your team and supervisor.</p></AnalyticsCard>
      ) : (
        <div className="space-y-4">
          {meetings.map((mt) => {
            const mtParts = participants.filter((p) => p.meeting_id === mt.id);
            const canDel = mt.created_by === me?.id || permissions.canManageAllTasks;
            return (
              <div key={mt.id} className="surface rounded-2xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-display text-base font-semibold text-frost">{mt.title}</h4>
                      <StatusBadge status={mt.status === "scheduled" ? "upcoming" : mt.status} label={mt.status} />
                    </div>
                    <p className="mt-1 text-xs text-mist">
                      <CalIcon className="mr-1 inline h-3.5 w-3.5 text-glow" />
                      {new Date(mt.scheduled_at).toLocaleString()} · {mt.duration_minutes} mins
                    </p>
                    {mt.location_or_link && (
                      <p className="mt-1 text-xs text-aqua">
                        <Link2 className="mr-1 inline h-3.5 w-3.5" />
                        {mt.location_or_link.startsWith("http") ? (
                          <a href={mt.location_or_link} target="_blank" rel="noopener noreferrer" className="underline">{mt.location_or_link}</a>
                        ) : mt.location_or_link}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {permissions.canEdit && (
                      <Button size="sm" variant="secondary" onClick={() => { setMinutesModal(mt); setMinutesText(mt.minutes || ""); setMinutesStatus(mt.status === "scheduled" ? "completed" : mt.status); }}>
                        Record minutes
                      </Button>
                    )}
                    {canDel && (
                      <button type="button" onClick={() => remove(mt.id)} aria-label="Delete meeting" className="rounded-lg p-1.5 text-mist hover:text-danger cursor-pointer"><Trash2 className="h-4 w-4" /></button>
                    )}
                  </div>
                </div>

                {mt.agenda && (
                  <div className="mt-3 rounded-xl border border-line bg-deep/55 p-3 text-xs">
                    <p className="font-semibold text-glow">Agenda</p>
                    <p className="mt-1 whitespace-pre-wrap text-frost/90">{mt.agenda}</p>
                  </div>
                )}
                {mt.minutes && (
                  <div className="mt-2.5 rounded-xl border border-success/30 bg-success/[0.06] p-3 text-xs">
                    <p className="font-semibold text-success">Meeting Minutes</p>
                    <p className="mt-1 whitespace-pre-wrap text-frost/90">{mt.minutes}</p>
                  </div>
                )}

                <div className="mt-4 border-t border-line pt-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-mist"><Users className="h-3.5 w-3.5" /> Participants &amp; Attendance ({mtParts.length})</p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {mtParts.map((pt) => {
                      const person = peopleById.get(pt.user_id);
                      return (
                        <div key={pt.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-deep/50 px-3 py-2 text-xs">
                          <span className="truncate font-medium text-frost">{person?.name || "Participant"}</span>
                          {permissions.canEdit ? (
                            <select
                              aria-label={`Attendance for ${person?.name || "participant"}`}
                              value={pt.attendance_status}
                              onChange={(e) => setAttendance(mt.id, pt.user_id, { attendanceStatus: e.target.value })}
                              className="h-7 rounded-lg border border-line bg-panel px-2 text-[11px] text-frost"
                            >
                              <option value="pending">Pending</option>
                              <option value="present">Present</option>
                              <option value="absent">Absent</option>
                            </select>
                          ) : (
                            <span className="text-[11px] text-mist">{pt.attendance_status}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} size="lg" title="Schedule team meeting" description="All team members and the assigned supervisor will be invited and notified.">
        <form onSubmit={schedule} className="space-y-4">
          <FormField label="Meeting title" name="title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Weekly Supervisor Progress Check-in" required />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Date & time" name="scheduledAt" type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))} required />
            <FormField label="Duration (minutes)" name="durationMinutes" type="number" min={5} max={480} value={form.durationMinutes} onChange={(e) => setForm((f) => ({ ...f, durationMinutes: e.target.value }))} />
          </div>
          <FormField label="Location or online link (Zoom / Meet / Room)" name="locationOrLink" value={form.locationOrLink} onChange={(e) => setForm((f) => ({ ...f, locationOrLink: e.target.value }))} placeholder="https://meet.google.com/... or Room CS-204" />
          <FormField as="textarea" label="Agenda" name="agenda" rows={3} value={form.agenda} onChange={(e) => setForm((f) => ({ ...f, agenda: e.target.value }))} placeholder="Key discussion points..." />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Scheduling…" : "Schedule & invite"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(minutesModal)} onClose={() => setMinutesModal(null)} size="lg" title={`Minutes — ${minutesModal?.title || ""}`}>
        <form onSubmit={saveMinutes} className="space-y-4">
          <FormField as="select" label="Meeting status" name="status" value={minutesStatus} onChange={(e) => setMinutesStatus(e.target.value)} options={[{ value: "scheduled", label: "Scheduled" }, { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" }]} />
          <FormField as="textarea" label="Meeting minutes & action items" name="minutes" rows={6} value={minutesText} onChange={(e) => setMinutesText(e.target.value)} placeholder="Decisions made, next steps, assigned tasks..." />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMinutesModal(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save minutes"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================================
   H. PROJECT ANALYTICS PANEL (REAL DB CHARTS)
   ============================================================================ */
export function AnalyticsPanel({ analytics }) {
  const statusSegments = [
    { label: "Backlog", value: analytics.byStatus.backlog, color: "#78939A" },
    { label: "To Do", value: analytics.byStatus.todo, color: "#4389C5" },
    { label: "In Progress", value: analytics.byStatus.in_progress, color: "#0E7490" },
    { label: "In Review", value: analytics.byStatus.in_review, color: "#E5A43B" },
    { label: "Completed", value: analytics.byStatus.completed, color: "#22A06B" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-3">
        <AnalyticsCard className="xl:col-span-2" title="Weekly task activity" description="Tasks created versus tasks completed over the past 6 weeks">
          <AreaChart
            labels={analytics.weeklyActivity.labels}
            series={[
              { name: "Completed", data: analytics.weeklyActivity.completed, color: "#22D3C5" },
              { name: "Created", data: analytics.weeklyActivity.created, color: "#0E7490" },
            ]}
            ariaLabel="Weekly task creation and completion trend"
          />
        </AnalyticsCard>
        <AnalyticsCard title="Workspace completion">
          <RadialGauge value={analytics.completionRate} label="Tasks completed" sublabel={`${analytics.completedTasks} of ${analytics.totalTasks} done`} />
          <div className="mt-5 grid grid-cols-2 gap-2.5 text-center text-xs">
            <div className="rounded-xl border border-line bg-deep/55 p-2.5">
              <p className="text-mist">Pending</p>
              <p className="mt-0.5 font-display text-lg font-bold text-frost">{analytics.pendingTasks}</p>
            </div>
            <div className="rounded-xl border border-danger/35 bg-danger/[0.06] p-2.5">
              <p className="text-mist">Overdue</p>
              <p className="mt-0.5 font-display text-lg font-bold text-danger">{analytics.overdueTasks}</p>
            </div>
          </div>
        </AnalyticsCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <AnalyticsCard title="Task status distribution">
          <DonutChart segments={statusSegments} centerValue={analytics.totalTasks} centerLabel="tasks" />
        </AnalyticsCard>
        <AnalyticsCard title="Member-wise task workload" description="Assigned vs completed tasks per team member">
          {analytics.memberWorkload.length === 0 ? (
            <p className="text-sm text-mist">No active team members yet.</p>
          ) : (
            <div className="space-y-4">
              <BarChart
                labels={analytics.memberWorkload.map((m) => String(m.name).split(/\s+/)[0])}
                data={analytics.memberWorkload.map((m) => m.total)}
                ariaLabel="Tasks assigned per member"
              />
              <ul className="space-y-2 border-t border-line pt-3 text-xs">
                {analytics.memberWorkload.map((m) => (
                  <li key={m.id} className="flex items-center justify-between">
                    <span className="font-semibold text-frost">{m.name}</span>
                    <span className="text-mist">{m.completed}/{m.total} done{m.overdue > 0 ? ` · ${m.overdue} overdue` : ""}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </AnalyticsCard>
      </div>
    </div>
  );
}

/* ============================================================================
   I. ACTIVITY TIMELINE PANEL
   ============================================================================ */
export function ActivityPanel({ activities, peopleById }) {
  return (
    <AnalyticsCard title="Workspace Activity Timeline" description="Real-time audit trail of tasks, comments, files, notes, and meetings">
      {activities.length === 0 ? (
        <p className="text-sm text-mist">No workspace activity recorded yet. Create a task or post a discussion to get started.</p>
      ) : (
        <ol className="space-y-3">
          {activities.map((a) => {
            const actor = peopleById.get(a.actor_id);
            return (
              <li key={a.id} className="flex items-start gap-3 rounded-xl border border-line bg-deep/50 px-3.5 py-3 text-sm">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-electric/15 text-aqua">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-frost">{a.summary}</p>
                  <p className="mt-0.5 text-xs text-mist">{actor?.name || "Member"} · {new Date(a.created_at).toLocaleString()}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </AnalyticsCard>
  );
}
