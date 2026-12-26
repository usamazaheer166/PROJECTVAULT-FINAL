import { v } from "../server/validation.js";
import { MILESTONE_STATUSES, SUBMISSION_STATUSES, SUBMISSION_TYPES, FEEDBACK_TYPES, EVALUATION_TYPES, EVALUATION_RUBRIC } from "../server/constants.js";
import { enumParam, uuidParam, dateParam, boolParam } from "./common.validation.js";

// Milestones
export const MILESTONE_PAGING = { sortable: ["due_date", "milestone_number", "created_at"], defaultSort: "milestone_number", defaultDir: "asc" };
export const milestoneFilters = (sp) => ({ status: enumParam(sp, "status", MILESTONE_STATUSES), from: dateParam(sp, "from"), to: dateParam(sp, "to") });
export const createMilestoneBody = {
  title: v.string({ min: 3, max: 200 }), description: v.string({ max: 5000 }).nullable().optional(),
  dueDate: v.date(), startDate: v.date().nullable().optional(), milestoneNumber: v.int({ min: 1, max: 1000 }).optional(),
  weightPercentage: v.number({ min: 0, max: 100 }).optional(),
};
export const updateMilestoneBody = {
  title: v.string({ min: 3, max: 200 }).optional(), description: v.string({ max: 5000 }).nullable().optional(),
  dueDate: v.date().optional(), startDate: v.date().nullable().optional(),
  status: v.oneOf(MILESTONE_STATUSES.filter((s) => s !== "overdue")).optional(),
  completionPercentage: v.number({ min: 0, max: 100 }).optional(), weightPercentage: v.number({ min: 0, max: 100 }).optional(),
};
export const submitMilestoneBody = { title: v.string({ min: 3, max: 200 }), description: v.string({ max: 5000 }).nullable().optional() };

// Submissions
export const SUBMISSION_PAGING = { sortable: ["submitted_at", "created_at", "revision_number"], defaultSort: "submitted_at", defaultDir: "desc" };
export const submissionFilters = (sp) => ({
  projectId: uuidParam(sp, "projectId"), milestoneId: uuidParam(sp, "milestoneId"), status: enumParam(sp, "status", SUBMISSION_STATUSES),
  type: enumParam(sp, "type", SUBMISSION_TYPES), from: dateParam(sp, "from"), to: dateParam(sp, "to"),
});
export const createSubmissionBody = {
  projectId: v.uuid(), milestoneId: v.uuid().nullable().optional(), submissionType: v.oneOf(SUBMISSION_TYPES),
  title: v.string({ min: 3, max: 200 }), description: v.string({ max: 5000 }).nullable().optional(),
};
// Frontend uses "accepted" for approve; accepted is an alias for approved.
export const reviewSubmissionBody = {
  decision: v.oneOf(["approved", "accepted", "rejected", "revision_requested", "under_review"]),
  feedback: v.string({ min: 10, max: 10000 }).optional(),
};
export const patchSubmissionBody = { status: v.oneOf(["approved", "rejected", "revision_requested", "under_review"]), feedback: v.string({ min: 10, max: 10000 }).optional() };
export const revisionBody = { feedback: v.string({ min: 10, max: 10000 }) };

// Feedback
export const FEEDBACK_PAGING = { sortable: ["created_at"], defaultSort: "created_at", defaultDir: "desc" };
export const feedbackFilters = (sp) => ({
  projectId: uuidParam(sp, "projectId"), milestoneId: uuidParam(sp, "milestoneId"), submissionId: uuidParam(sp, "submissionId"), type: enumParam(sp, "type", FEEDBACK_TYPES),
});
export const createFeedbackBody = {
  projectId: v.uuid(), feedbackText: v.string({ min: 10, max: 10000 }), feedbackType: v.oneOf(FEEDBACK_TYPES),
  milestoneId: v.uuid().nullable().optional(), submissionId: v.uuid().nullable().optional(), studentId: v.uuid().nullable().optional(),
};
export const correctFeedbackBody = { feedbackText: v.string({ min: 10, max: 10000 }).optional(), feedbackType: v.oneOf(FEEDBACK_TYPES).optional() };

// Evaluations
export const EVALUATION_PAGING = { sortable: ["created_at", "evaluation_date", "marks_obtained"], defaultSort: "created_at", defaultDir: "desc" };
export const evaluationFilters = (sp) => ({
  projectId: uuidParam(sp, "projectId"), milestoneId: uuidParam(sp, "milestoneId"), type: enumParam(sp, "type", EVALUATION_TYPES),
  history: boolParam(sp, "history") === true, released: boolParam(sp, "released"),
});
const scoresRule = v.record({ keys: Object.keys(EVALUATION_RUBRIC) });
export const createEvaluationBody = {
  projectId: v.uuid(), evaluationType: v.oneOf(EVALUATION_TYPES), milestoneId: v.uuid().nullable().optional(),
  marksObtained: v.number({ min: 0, max: 1000 }).optional(), totalMarks: v.number({ min: 0.01, max: 1000 }).optional(),
  scores: scoresRule.optional(), comments: v.string({ min: 15, max: 10000 }).nullable().optional(),
};
export const reviseEvaluationBody = {
  marksObtained: v.number({ min: 0, max: 1000 }).optional(), totalMarks: v.number({ min: 0.01, max: 1000 }).optional(),
  scores: scoresRule.optional(), comments: v.string({ min: 15, max: 10000 }).nullable().optional(),
};
