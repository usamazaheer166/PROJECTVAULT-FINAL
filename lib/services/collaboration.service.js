import { one } from "./_shared.js";
import { assertDb, badRequest, forbidden, notFound } from "../server/errors.js";
import { parseLabels, parseUuidList } from "../validations/collaboration.validation.js";

const isMissingTable = (err) => err?.code === "42P01" || /does not exist/i.test(err?.message || "");
const todayStr = () => new Date().toISOString().slice(0, 10);

/** Load project, active team members, leader & assigned supervisor (all RLS-scoped). */
async function loadProjectPeople(ctx, projectId) {
  const project = await one(
    ctx.supabase
      .from("projects")
      .select("id, project_title, project_code, description, category, project_status, proposal_status, team_id, assigned_supervisor_id, expected_completion_date, department:departments(department_name), session:academic_sessions(session_name), team:teams(id, team_name, team_code)")
      .eq("id", projectId),
    "Project"
  );
  const [tmRes, supRes] = await Promise.all([
    ctx.supabase
      .from("team_members")
      .select("student_id, member_role, status, student:profiles!team_members_student_id_fkey(id, full_name, email, registration_number, role)")
      .eq("team_id", project.team_id)
      .eq("status", "active"),
    project.assigned_supervisor_id
      ? ctx.supabase.from("profiles").select("id, full_name, email, designation, role").eq("id", project.assigned_supervisor_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const memberRows = assertDb(tmRes, "Loading team members").data || [];
  const members = memberRows
    .filter((m) => m.student)
    .map((m) => ({
      id: m.student.id,
      name: m.student.full_name,
      email: m.student.email,
      regNo: m.student.registration_number || null,
      memberRole: m.member_role,
      isLeader: m.member_role === "leader",
      role: "student",
    }));

  const supData = supRes.error ? null : supRes.data;
  const supervisor = supData
    ? { id: supData.id, name: supData.full_name, email: supData.email, designation: supData.designation || "Supervisor", role: "supervisor" }
    : null;

  const isLeader = members.some((m) => m.id === ctx.user.id && m.isLeader);
  const isMember = members.some((m) => m.id === ctx.user.id);
  const isSupervisor = supervisor?.id === ctx.user.id;
  const isAdmin = ctx.role === "admin";
  const canEdit = isAdmin || isMember || isSupervisor;

  return {
    project,
    members,
    supervisor,
    allPeople: supervisor ? [...members, supervisor] : members,
    permissions: { canEdit, isLeader, isMember, isSupervisor, isAdmin, canManageAllTasks: isAdmin || isLeader || isSupervisor },
  };
}

/** Match @Name or @email mentions against actual authorized project members & supervisor. */
function extractMentionIds(text, people) {
  if (!text || !text.includes("@")) return [];
  const lower = text.toLowerCase();
  const ids = [];
  for (const p of people) {
    const first = String(p.name || "").trim().split(/\s+/)[0]?.toLowerCase();
    const full = String(p.name || "").trim().toLowerCase();
    const handle = String(p.email || "").split("@")[0]?.toLowerCase();
    if ((full && lower.includes(`@${full}`)) || (first && first.length >= 2 && lower.includes(`@${first}`)) || (handle && lower.includes(`@${handle}`))) {
      ids.push(p.id);
    }
  }
  return [...new Set(ids)];
}

async function logActivity(ctx, projectId, { activityType, entityType, entityId = null, summary, metadata = {} }) {
  try {
    await ctx.supabase.from("workspace_activities").insert({
      project_id: projectId,
      actor_id: ctx.user.id,
      activity_type: activityType,
      entity_type: entityType,
      entity_id: entityId,
      summary: String(summary).slice(0, 500),
      metadata,
    });
  } catch {
    /* non-blocking */
  }
}

async function sendNotifications(ctx, projectId, recipientIds, title, message, type = "task_update") {
  const unique = [...new Set((recipientIds || []).filter((id) => id && id !== ctx.user.id))];
  if (!unique.length) return;
  try {
    await ctx.supabase.rpc("notify_workspace_users", {
      p_project_id: projectId,
      p_recipient_ids: unique,
      p_title: title,
      p_message: message,
      p_type: type,
    });
  } catch {
    /* non-blocking */
  }
}

function buildAnalytics(tasks, members, milestones, meetings) {
  const today = todayStr();
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "completed").length;
  const pendingTasks = totalTasks - completedTasks;
  const overdueTasks = tasks.filter((t) => t.status !== "completed" && t.due_date && t.due_date < today).length;
  const completionRate = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const byStatus = { backlog: 0, todo: 0, in_progress: 0, in_review: 0, completed: 0 };
  const byPriority = { low: 0, medium: 0, high: 0, critical: 0 };
  for (const t of tasks) {
    if (byStatus[t.status] !== undefined) byStatus[t.status] += 1;
    if (byPriority[t.priority] !== undefined) byPriority[t.priority] += 1;
  }

  const memberWorkload = members.map((m) => {
    const mine = tasks.filter((t) => t.assignee_id === m.id);
    const done = mine.filter((t) => t.status === "completed").length;
    const overdue = mine.filter((t) => t.status !== "completed" && t.due_date && t.due_date < today).length;
    return { id: m.id, name: m.name, isLeader: m.isLeader, total: mine.length, completed: done, pending: mine.length - done, overdue };
  });

  // Last 6 weeks activity series (real DB timestamps)
  const now = new Date();
  const weekLabels = [];
  const createdSeries = [];
  const completedSeries = [];
  for (let w = 5; w >= 0; w -= 1) {
    const start = new Date(now);
    start.setUTCDate(start.getUTCDate() - (w * 7 + 6));
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setUTCDate(end.getUTCDate() - w * 7);
    end.setUTCHours(23, 59, 59, 999);
    weekLabels.push(w === 0 ? "This wk" : `W-${w}`);
    createdSeries.push(tasks.filter((t) => { const d = new Date(t.created_at); return d >= start && d <= end; }).length);
    completedSeries.push(tasks.filter((t) => t.completed_at && new Date(t.completed_at) >= start && new Date(t.completed_at) <= end).length);
  }

  const upcomingDeadlines = [
    ...tasks
      .filter((t) => t.status !== "completed" && t.due_date)
      .map((t) => ({ id: `task-${t.id}`, kind: "task", title: t.title, date: t.due_date, status: t.status, priority: t.priority, overdue: t.due_date < today })),
    ...milestones
      .filter((m) => m.milestone_status !== "approved" && m.milestone_status !== "completed" && m.due_date)
      .map((m) => ({ id: `ms-${m.id}`, kind: "milestone", title: m.milestone_title, date: m.due_date, status: m.milestone_status, overdue: m.due_date < today })),
    ...meetings
      .filter((mt) => mt.status === "scheduled" && mt.scheduled_at)
      .map((mt) => ({ id: `mtg-${mt.id}`, kind: "meeting", title: mt.title, date: String(mt.scheduled_at).slice(0, 10), time: mt.scheduled_at, status: mt.status, overdue: false })),
  ]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(0, 12);

  return {
    totalTasks,
    completedTasks,
    pendingTasks,
    overdueTasks,
    completionRate,
    byStatus,
    byPriority,
    memberWorkload,
    weeklyActivity: { labels: weekLabels, created: createdSeries, completed: completedSeries },
    upcomingDeadlines,
  };
}

export async function getProjectWorkspace(ctx, projectId) {
  const { project, members, supervisor, allPeople, permissions } = await loadProjectPeople(ctx, projectId);
  const db = ctx.supabase;

  const [tasksR, checksR, commentsR, discR, notesR, meetingsR, partR, docsR, msR, actR] = await Promise.all([
    db.from("project_tasks").select("*").eq("project_id", projectId).order("position", { ascending: true }).order("created_at", { ascending: true }),
    db.from("task_checklists").select("*").eq("project_id", projectId).order("position", { ascending: true }).order("created_at", { ascending: true }),
    db.from("task_comments").select("*").eq("project_id", projectId).order("created_at", { ascending: true }),
    db.from("workspace_discussions").select("*").eq("project_id", projectId).order("is_pinned", { ascending: false }).order("created_at", { ascending: false }),
    db.from("project_notes").select("*").eq("project_id", projectId).order("is_pinned", { ascending: false }).order("updated_at", { ascending: false }),
    db.from("team_meetings").select("*").eq("project_id", projectId).order("scheduled_at", { ascending: true }),
    db.from("meeting_participants").select("*").eq("project_id", projectId),
    db.from("documents").select("id, project_id, submission_id, uploaded_by, file_name, file_type, mime_type, file_size, document_category, bucket_name, folder_name, task_id, created_at").eq("project_id", projectId).order("created_at", { ascending: false }),
    db.from("milestones").select("id, milestone_title, due_date, weight_percentage, milestone_status, completion_percentage").eq("project_id", projectId).order("due_date", { ascending: true }),
    db.from("workspace_activities").select("*").eq("project_id", projectId).order("created_at", { ascending: false }).limit(80),
  ]);

  if (isMissingTable(tasksR.error)) {
    return {
      schemaReady: false,
      project,
      members,
      supervisor,
      people: allPeople,
      permissions,
      tasks: [],
      checklists: [],
      comments: [],
      discussions: [],
      notes: [],
      meetings: [],
      participants: [],
      documents: [],
      milestones: msR.data || [],
      activities: [],
      analytics: buildAnalytics([], members, msR.data || [], []),
    };
  }

  // Fallback if folder_name/task_id not yet added to documents
  let documents = docsR.data || [];
  if (docsR.error && /column .* does not exist/i.test(docsR.error.message || "")) {
    const fb = await db.from("documents").select("id, project_id, submission_id, uploaded_by, file_name, file_type, mime_type, file_size, document_category, bucket_name, created_at").eq("project_id", projectId).order("created_at", { ascending: false });
    documents = (fb.data || []).map((d) => ({ ...d, folder_name: "General", task_id: null }));
  } else {
    assertDb(docsR, "Loading workspace documents");
  }

  const tasks = assertDb(tasksR, "Loading tasks").data || [];
  const checklists = assertDb(checksR, "Loading checklists").data || [];
  const comments = assertDb(commentsR, "Loading comments").data || [];
  const discussions = assertDb(discR, "Loading discussions").data || [];
  const notes = assertDb(notesR, "Loading notes").data || [];
  const meetings = assertDb(meetingsR, "Loading meetings").data || [];
  const participants = assertDb(partR, "Loading meeting participants").data || [];
  const milestones = assertDb(msR, "Loading milestones").data || [];
  const activities = assertDb(actR, "Loading workspace activity").data || [];

  return {
    schemaReady: true,
    project,
    members,
    supervisor,
    people: allPeople,
    permissions,
    tasks,
    checklists,
    comments,
    discussions,
    notes,
    meetings,
    participants,
    documents,
    milestones,
    activities,
    analytics: buildAnalytics(tasks, members, milestones, meetings),
  };
}

// ---- TASKS ------------------------------------------------------------------
export async function createTask(ctx, projectId, b) {
  const { members, allPeople, permissions } = await loadProjectPeople(ctx, projectId);
  if (!permissions.canEdit) throw forbidden("You do not have permission to create tasks in this workspace");
  if (b.startDate && b.dueDate && b.dueDate < b.startDate) throw badRequest("Due date cannot be before start date");
  if (b.assigneeId && !members.some((m) => m.id === b.assigneeId)) throw badRequest("Assignee must be an active member of this team");

  const status = b.status || "backlog";
  const row = {
    project_id: projectId,
    title: b.title,
    description: b.description || "",
    status,
    priority: b.priority || "medium",
    position: b.position ?? 0,
    assignee_id: b.assigneeId ?? null,
    created_by: ctx.user.id,
    is_supervisor_task: ctx.role === "worker",
    labels: parseLabels(b.labels),
    category: b.category || "General",
    start_date: b.startDate ?? null,
    due_date: b.dueDate ?? null,
    completed_at: status === "completed" ? new Date().toISOString() : null,
  };
  const task = await one(ctx.supabase.from("project_tasks").insert(row).select("*"), "Task");
  const actorName = ctx.profile?.full_name || "A member";
  await logActivity(ctx, projectId, {
    activityType: "task.created",
    entityType: "task",
    entityId: task.id,
    summary: `${actorName} created task "${task.title}"`,
    metadata: { status: task.status, priority: task.priority },
  });
  if (task.assignee_id) {
    await sendNotifications(ctx, projectId, [task.assignee_id], "New task assigned", `${actorName} assigned you "${task.title}" (${task.priority} priority).`, "task_update");
  } else if (ctx.role === "worker") {
    await sendNotifications(ctx, projectId, allPeople.map((p) => p.id), "Supervisor task created", `${actorName} added a supervisor task: "${task.title}".`, "supervisor_feedback");
  }
  return task;
}

export async function updateTask(ctx, projectId, taskId, b) {
  const { members, allPeople, permissions } = await loadProjectPeople(ctx, projectId);
  if (!permissions.canEdit) throw forbidden("You do not have permission to update tasks in this workspace");
  const prev = await one(ctx.supabase.from("project_tasks").select("*").eq("id", taskId).eq("project_id", projectId), "Task");

  const start = b.startDate !== undefined ? b.startDate : prev.start_date;
  const due = b.dueDate !== undefined ? b.dueDate : prev.due_date;
  if (start && due && due < start) throw badRequest("Due date cannot be before start date");
  if (b.assigneeId && !members.some((m) => m.id === b.assigneeId)) throw badRequest("Assignee must be an active member of this team");

  const patch = {};
  if (b.title !== undefined) patch.title = b.title;
  if (b.description !== undefined) patch.description = b.description;
  if (b.status !== undefined) {
    patch.status = b.status;
    patch.completed_at = b.status === "completed" ? (prev.completed_at || new Date().toISOString()) : null;
  }
  if (b.priority !== undefined) patch.priority = b.priority;
  if (b.position !== undefined) patch.position = b.position;
  if (b.assigneeId !== undefined) patch.assignee_id = b.assigneeId;
  if (b.labels !== undefined) patch.labels = parseLabels(b.labels);
  if (b.category !== undefined) patch.category = b.category;
  if (b.startDate !== undefined) patch.start_date = b.startDate;
  if (b.dueDate !== undefined) patch.due_date = b.dueDate;
  if (!Object.keys(patch).length) return prev;

  const updated = await one(ctx.supabase.from("project_tasks").update(patch).eq("id", taskId).eq("project_id", projectId).select("*"), "Task");
  const actorName = ctx.profile?.full_name || "A member";

  if (b.status && b.status !== prev.status) {
    const label = b.status.replace(/_/g, " ");
    await logActivity(ctx, projectId, {
      activityType: b.status === "completed" ? "task.completed" : "task.moved",
      entityType: "task",
      entityId: taskId,
      summary: `${actorName} moved "${updated.title}" to ${label}`,
    });
    const targets = b.status === "completed" || b.status === "in_review" ? allPeople.map((p) => p.id) : [updated.assignee_id, prev.created_by];
    await sendNotifications(ctx, projectId, targets, `Task ${label}`, `${actorName} moved "${updated.title}" to ${label}.`, "task_update");
  } else if (b.dueDate !== undefined && b.dueDate !== prev.due_date) {
    await logActivity(ctx, projectId, { activityType: "task.deadline", entityType: "task", entityId: taskId, summary: `${actorName} changed deadline for "${updated.title}" to ${b.dueDate || "none"}` });
  } else if (b.assigneeId && b.assigneeId !== prev.assignee_id) {
    await logActivity(ctx, projectId, { activityType: "task.assigned", entityType: "task", entityId: taskId, summary: `${actorName} reassigned "${updated.title}"` });
    await sendNotifications(ctx, projectId, [b.assigneeId], "Task assigned to you", `${actorName} assigned "${updated.title}" to you.`, "task_update");
  } else {
    await logActivity(ctx, projectId, { activityType: "task.updated", entityType: "task", entityId: taskId, summary: `${actorName} updated task "${updated.title}"` });
  }
  return updated;
}

export async function deleteTask(ctx, projectId, taskId) {
  const { permissions } = await loadProjectPeople(ctx, projectId);
  const prev = await one(ctx.supabase.from("project_tasks").select("id, title, created_by").eq("id", taskId).eq("project_id", projectId), "Task");
  if (!permissions.canManageAllTasks && prev.created_by !== ctx.user.id) {
    throw forbidden("Only the team leader, task creator, supervisor, or admin can delete this task");
  }
  const del = assertDb(await ctx.supabase.from("project_tasks").delete().eq("id", taskId).eq("project_id", projectId).select("id"), "Deleting task");
  if (!del.data?.length) throw notFound("Task");
  await logActivity(ctx, projectId, { activityType: "task.deleted", entityType: "task", entityId: taskId, summary: `${ctx.profile?.full_name || "A member"} deleted task "${prev.title}"` });
}

// ---- CHECKLISTS (SUBTASKS) --------------------------------------------------
export async function addChecklistItem(ctx, projectId, taskId, b) {
  await one(ctx.supabase.from("project_tasks").select("id").eq("id", taskId).eq("project_id", projectId), "Task");
  return one(
    ctx.supabase.from("task_checklists").insert({ task_id: taskId, project_id: projectId, title: b.title, position: b.position ?? 0, created_by: ctx.user.id }).select("*"),
    "Checklist item"
  );
}

export async function updateChecklistItem(ctx, projectId, taskId, itemId, b) {
  const patch = {};
  if (b.title !== undefined) patch.title = b.title;
  if (b.isCompleted !== undefined) patch.is_completed = b.isCompleted;
  if (b.position !== undefined) patch.position = b.position;
  return one(ctx.supabase.from("task_checklists").update(patch).eq("id", itemId).eq("task_id", taskId).eq("project_id", projectId).select("*"), "Checklist item");
}

export async function deleteChecklistItem(ctx, projectId, taskId, itemId) {
  const del = assertDb(await ctx.supabase.from("task_checklists").delete().eq("id", itemId).eq("task_id", taskId).eq("project_id", projectId).select("id"), "Deleting checklist item");
  if (!del.data?.length) throw notFound("Checklist item");
}

// ---- TASK COMMENTS (REPLIES + @MENTIONS) ------------------------------------
export async function addTaskComment(ctx, projectId, taskId, b) {
  const { allPeople, permissions } = await loadProjectPeople(ctx, projectId);
  if (!permissions.canEdit) throw forbidden("Not permitted to comment on this task");
  const task = await one(ctx.supabase.from("project_tasks").select("id, title, assignee_id, created_by").eq("id", taskId).eq("project_id", projectId), "Task");
  const mentioned = extractMentionIds(b.body, allPeople);
  const comment = await one(
    ctx.supabase.from("task_comments").insert({
      task_id: taskId, project_id: projectId, parent_id: b.parentId ?? null, author_id: ctx.user.id, body: b.body, mentioned_user_ids: mentioned,
    }).select("*"),
    "Comment"
  );
  const actorName = ctx.profile?.full_name || "A member";
  await logActivity(ctx, projectId, { activityType: "task.commented", entityType: "task", entityId: taskId, summary: `${actorName} commented on "${task.title}"` });
  if (mentioned.length) {
    await sendNotifications(ctx, projectId, mentioned, `You were mentioned on "${task.title}"`, `${actorName}: ${b.body.slice(0, 180)}`, "mention");
  }
  const others = [task.assignee_id, task.created_by].filter((id) => id && !mentioned.includes(id));
  if (others.length) {
    await sendNotifications(ctx, projectId, others, `New comment on "${task.title}"`, `${actorName}: ${b.body.slice(0, 180)}`, ctx.role === "worker" ? "supervisor_feedback" : "task_update");
  }
  return comment;
}

export async function updateTaskComment(ctx, projectId, taskId, commentId, b) {
  const { allPeople } = await loadProjectPeople(ctx, projectId);
  const mentioned = extractMentionIds(b.body, allPeople);
  return one(
    ctx.supabase.from("task_comments").update({ body: b.body, mentioned_user_ids: mentioned, is_edited: true }).eq("id", commentId).eq("task_id", taskId).eq("project_id", projectId).select("*"),
    "Comment"
  );
}

export async function deleteTaskComment(ctx, projectId, taskId, commentId) {
  const del = assertDb(await ctx.supabase.from("task_comments").delete().eq("id", commentId).eq("task_id", taskId).eq("project_id", projectId).select("id"), "Deleting comment");
  if (!del.data?.length) throw notFound("Comment");
}

// ---- TEAM DISCUSSIONS -------------------------------------------------------
export async function addDiscussion(ctx, projectId, b) {
  const { allPeople, permissions } = await loadProjectPeople(ctx, projectId);
  if (!permissions.canEdit) throw forbidden("Not permitted to post in discussions");
  const mentioned = extractMentionIds(b.body, allPeople);
  const post = await one(
    ctx.supabase.from("workspace_discussions").insert({
      project_id: projectId, parent_id: b.parentId ?? null, author_id: ctx.user.id,
      topic: b.topic || null, body: b.body, mentioned_user_ids: mentioned,
      is_pinned: Boolean(b.isPinned && permissions.canManageAllTasks),
    }).select("*"),
    "Discussion"
  );
  const actorName = ctx.profile?.full_name || "A member";
  await logActivity(ctx, projectId, {
    activityType: b.parentId ? "discussion.replied" : "discussion.created",
    entityType: "discussion",
    entityId: post.id,
    summary: b.parentId ? `${actorName} replied in team discussions` : `${actorName} started discussion "${post.topic || post.body.slice(0, 48)}"`,
  });
  if (mentioned.length) {
    await sendNotifications(ctx, projectId, mentioned, "You were mentioned in Discussions", `${actorName}: ${b.body.slice(0, 180)}`, "mention");
  }
  const rest = allPeople.map((p) => p.id).filter((id) => !mentioned.includes(id));
  await sendNotifications(ctx, projectId, rest, post.topic ? `Discussion: ${post.topic}` : "New team discussion message", `${actorName}: ${b.body.slice(0, 180)}`, "discussion");
  return post;
}

export async function updateDiscussion(ctx, projectId, discussionId, b) {
  const { allPeople, permissions } = await loadProjectPeople(ctx, projectId);
  const patch = {};
  if (b.topic !== undefined) patch.topic = b.topic;
  if (b.body !== undefined) {
    patch.body = b.body;
    patch.mentioned_user_ids = extractMentionIds(b.body, allPeople);
    patch.is_edited = true;
  }
  if (b.isPinned !== undefined && permissions.canManageAllTasks) patch.is_pinned = b.isPinned;
  return one(ctx.supabase.from("workspace_discussions").update(patch).eq("id", discussionId).eq("project_id", projectId).select("*"), "Discussion");
}

export async function deleteDiscussion(ctx, projectId, discussionId) {
  const del = assertDb(await ctx.supabase.from("workspace_discussions").delete().eq("id", discussionId).eq("project_id", projectId).select("id"), "Deleting discussion");
  if (!del.data?.length) throw notFound("Discussion");
}

// ---- SHARED PROJECT NOTES ---------------------------------------------------
export async function createNote(ctx, projectId, b) {
  const { permissions } = await loadProjectPeople(ctx, projectId);
  if (!permissions.canEdit) throw forbidden("Not permitted to create notes");
  const note = await one(
    ctx.supabase.from("project_notes").insert({
      project_id: projectId, title: b.title, content: b.content || "", category: b.category || "General",
      is_pinned: Boolean(b.isPinned), created_by: ctx.user.id, updated_by: ctx.user.id,
    }).select("*"),
    "Note"
  );
  await logActivity(ctx, projectId, { activityType: "note.created", entityType: "note", entityId: note.id, summary: `${ctx.profile?.full_name || "A member"} created note "${note.title}"` });
  return note;
}

export async function updateNote(ctx, projectId, noteId, b) {
  const patch = { updated_by: ctx.user.id };
  if (b.title !== undefined) patch.title = b.title;
  if (b.content !== undefined) patch.content = b.content;
  if (b.category !== undefined) patch.category = b.category;
  if (b.isPinned !== undefined) patch.is_pinned = b.isPinned;
  const note = await one(ctx.supabase.from("project_notes").update(patch).eq("id", noteId).eq("project_id", projectId).select("*"), "Note");
  await logActivity(ctx, projectId, { activityType: "note.updated", entityType: "note", entityId: note.id, summary: `${ctx.profile?.full_name || "A member"} edited note "${note.title}"` });
  return note;
}

export async function deleteNote(ctx, projectId, noteId) {
  const del = assertDb(await ctx.supabase.from("project_notes").delete().eq("id", noteId).eq("project_id", projectId).select("id"), "Deleting note");
  if (!del.data?.length) throw notFound("Note");
}

// ---- TEAM MEETINGS & ATTENDANCE ---------------------------------------------
export async function createMeeting(ctx, projectId, b) {
  const { allPeople, permissions } = await loadProjectPeople(ctx, projectId);
  if (!permissions.canEdit) throw forbidden("Not permitted to schedule meetings");
  const sched = new Date(b.scheduledAt);
  if (Number.isNaN(sched.getTime())) throw badRequest("Invalid meeting date/time");

  const meeting = await one(
    ctx.supabase.from("team_meetings").insert({
      project_id: projectId,
      title: b.title,
      description: b.description || "",
      scheduled_at: sched.toISOString(),
      duration_minutes: b.durationMinutes ?? 45,
      location_or_link: b.locationOrLink || "",
      agenda: b.agenda || "",
      created_by: ctx.user.id,
    }).select("*"),
    "Meeting"
  );

  const allowedIds = new Set(allPeople.map((p) => p.id));
  const requested = parseUuidList(b.participantIds).filter((id) => allowedIds.has(id));
  const inviteIds = requested.length ? [...new Set([ctx.user.id, ...requested])] : allPeople.map((p) => p.id);

  if (inviteIds.length) {
    await ctx.supabase.from("meeting_participants").insert(
      inviteIds.map((uid) => ({
        meeting_id: meeting.id,
        project_id: projectId,
        user_id: uid,
        rsvp_status: uid === ctx.user.id ? "attending" : "invited",
        attendance_status: "pending",
      }))
    );
  }
  const actorName = ctx.profile?.full_name || "A member";
  await logActivity(ctx, projectId, { activityType: "meeting.scheduled", entityType: "meeting", entityId: meeting.id, summary: `${actorName} scheduled meeting "${meeting.title}"` });
  await sendNotifications(ctx, projectId, inviteIds, `Meeting scheduled: ${meeting.title}`, `${actorName} scheduled "${meeting.title}" for ${sched.toUTCString().slice(0, 22)}.`, "meeting");
  return meeting;
}

export async function updateMeeting(ctx, projectId, meetingId, b) {
  const { allPeople, permissions } = await loadProjectPeople(ctx, projectId);
  if (!permissions.canEdit) throw forbidden("Not permitted to update meetings");

  if (b.participantUserId && (b.rsvpStatus || b.attendanceStatus)) {
    const pPatch = {};
    if (b.rsvpStatus) pPatch.rsvp_status = b.rsvpStatus;
    if (b.attendanceStatus) pPatch.attendance_status = b.attendanceStatus;
    const upd = await ctx.supabase
      .from("meeting_participants")
      .upsert({ meeting_id: meetingId, project_id: projectId, user_id: b.participantUserId, ...pPatch }, { onConflict: "meeting_id,user_id" })
      .select("*")
      .single();
    assertDb(upd, "Updating meeting participant");
  }

  const patch = {};
  if (b.title !== undefined) patch.title = b.title;
  if (b.description !== undefined) patch.description = b.description;
  if (b.scheduledAt !== undefined) {
    const d = new Date(b.scheduledAt);
    if (Number.isNaN(d.getTime())) throw badRequest("Invalid meeting date/time");
    patch.scheduled_at = d.toISOString();
  }
  if (b.durationMinutes !== undefined) patch.duration_minutes = b.durationMinutes;
  if (b.locationOrLink !== undefined) patch.location_or_link = b.locationOrLink;
  if (b.agenda !== undefined) patch.agenda = b.agenda;
  if (b.minutes !== undefined) patch.minutes = b.minutes;
  if (b.status !== undefined) patch.status = b.status;

  let meeting;
  if (Object.keys(patch).length) {
    meeting = await one(ctx.supabase.from("team_meetings").update(patch).eq("id", meetingId).eq("project_id", projectId).select("*"), "Meeting");
    await logActivity(ctx, projectId, { activityType: "meeting.updated", entityType: "meeting", entityId: meetingId, summary: `${ctx.profile?.full_name || "A member"} updated meeting "${meeting.title}"` });
    await sendNotifications(ctx, projectId, allPeople.map((p) => p.id), `Meeting updated: ${meeting.title}`, `${ctx.profile?.full_name || "A member"} updated details or minutes for "${meeting.title}".`, "meeting");
  } else {
    meeting = await one(ctx.supabase.from("team_meetings").select("*").eq("id", meetingId).eq("project_id", projectId), "Meeting");
  }
  return meeting;
}

export async function deleteMeeting(ctx, projectId, meetingId) {
  const del = assertDb(await ctx.supabase.from("team_meetings").delete().eq("id", meetingId).eq("project_id", projectId).select("id"), "Deleting meeting");
  if (!del.data?.length) throw notFound("Meeting");
}

// ---- DOCUMENT FOLDER / TASK LINK -------------------------------------------
export async function updateDocumentMeta(ctx, docId, b) {
  const patch = {};
  if (b.folderName !== undefined) patch.folder_name = b.folderName;
  if (b.taskId !== undefined) patch.task_id = b.taskId;
  return one(ctx.supabase.from("documents").update(patch).eq("id", docId).select("id, project_id, file_name, folder_name, task_id"), "Document");
}
