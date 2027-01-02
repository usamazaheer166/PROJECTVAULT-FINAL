import { v, isUuid } from "../server/validation.js";

export const TASK_STATUSES = ["backlog", "todo", "in_progress", "in_review", "completed"];
export const TASK_PRIORITIES = ["low", "medium", "high", "critical"];
export const MEETING_STATUSES = ["scheduled", "completed", "cancelled"];
export const RSVP_STATUSES = ["invited", "attending", "declined"];
export const ATTENDANCE_STATUSES = ["pending", "present", "absent"];

export const createTaskBody = {
  title: v.string({ min: 2, max: 200 }),
  description: v.string({ min: 0, max: 10000 }).optional(),
  status: v.oneOf(TASK_STATUSES).optional(),
  priority: v.oneOf(TASK_PRIORITIES).optional(),
  position: v.int({ min: 0, max: 10000 }).optional(),
  assigneeId: v.uuid().nullable().optional(),
  labels: v.string({ min: 0, max: 500 }).optional(), // comma-separated labels parsed cleanly server-side
  category: v.string({ min: 1, max: 60 }).optional(),
  startDate: v.date().nullable().optional(),
  dueDate: v.date().nullable().optional(),
};

export const updateTaskBody = {
  title: v.string({ min: 2, max: 200 }).optional(),
  description: v.string({ min: 0, max: 10000 }).optional(),
  status: v.oneOf(TASK_STATUSES).optional(),
  priority: v.oneOf(TASK_PRIORITIES).optional(),
  position: v.int({ min: 0, max: 10000 }).optional(),
  assigneeId: v.uuid().nullable().optional(),
  labels: v.string({ min: 0, max: 500 }).optional(),
  category: v.string({ min: 1, max: 60 }).optional(),
  startDate: v.date().nullable().optional(),
  dueDate: v.date().nullable().optional(),
};

export const createChecklistBody = {
  title: v.string({ min: 1, max: 200 }),
  position: v.int({ min: 0, max: 1000 }).optional(),
};

export const updateChecklistBody = {
  title: v.string({ min: 1, max: 200 }).optional(),
  isCompleted: v.bool().optional(),
  position: v.int({ min: 0, max: 1000 }).optional(),
};

export const createCommentBody = {
  body: v.string({ min: 1, max: 4000 }),
  parentId: v.uuid().nullable().optional(),
};

export const updateCommentBody = {
  body: v.string({ min: 1, max: 4000 }),
};

export const createDiscussionBody = {
  topic: v.string({ min: 0, max: 160 }).nullable().optional(),
  body: v.string({ min: 1, max: 5000 }),
  parentId: v.uuid().nullable().optional(),
  isPinned: v.bool().optional(),
};

export const updateDiscussionBody = {
  topic: v.string({ min: 0, max: 160 }).nullable().optional(),
  body: v.string({ min: 1, max: 5000 }).optional(),
  isPinned: v.bool().optional(),
};

export const createNoteBody = {
  title: v.string({ min: 2, max: 200 }),
  content: v.string({ min: 0, max: 40000 }).optional(),
  category: v.string({ min: 1, max: 60 }).optional(),
  isPinned: v.bool().optional(),
};

export const updateNoteBody = {
  title: v.string({ min: 2, max: 200 }).optional(),
  content: v.string({ min: 0, max: 40000 }).optional(),
  category: v.string({ min: 1, max: 60 }).optional(),
  isPinned: v.bool().optional(),
};

export const createMeetingBody = {
  title: v.string({ min: 2, max: 200 }),
  description: v.string({ min: 0, max: 4000 }).optional(),
  scheduledAt: v.string({ min: 10, max: 40 }),
  durationMinutes: v.int({ min: 5, max: 480 }).optional(),
  locationOrLink: v.string({ min: 0, max: 500 }).optional(),
  agenda: v.string({ min: 0, max: 10000 }).optional(),
  participantIds: v.string({ min: 0, max: 2000 }).optional(), // comma-separated UUIDs
};

export const updateMeetingBody = {
  title: v.string({ min: 2, max: 200 }).optional(),
  description: v.string({ min: 0, max: 4000 }).optional(),
  scheduledAt: v.string({ min: 10, max: 40 }).optional(),
  durationMinutes: v.int({ min: 5, max: 480 }).optional(),
  locationOrLink: v.string({ min: 0, max: 500 }).optional(),
  agenda: v.string({ min: 0, max: 10000 }).optional(),
  minutes: v.string({ min: 0, max: 20000 }).optional(),
  status: v.oneOf(MEETING_STATUSES).optional(),
  participantUserId: v.uuid().optional(),
  rsvpStatus: v.oneOf(RSVP_STATUSES).optional(),
  attendanceStatus: v.oneOf(ATTENDANCE_STATUSES).optional(),
};

export const updateDocFolderBody = {
  folderName: v.string({ min: 1, max: 60 }).optional(),
  taskId: v.uuid().nullable().optional(),
};

export function parseLabels(raw) {
  if (!raw) return [];
  return [...new Set(String(raw).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8))];
}

export function parseUuidList(raw) {
  if (!raw) return [];
  return [...new Set(String(raw).split(",").map((s) => s.trim().toLowerCase()).filter(isUuid))];
}
