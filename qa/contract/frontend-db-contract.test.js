// Contract tests: the ADAPTER layer (lib/adapters) must translate every value the database can hold into a vocabulary
// the UI can display, and every UI intent into a value the database accepts. Enums are parsed from the REAL migrations.
// Needs the DB migrations: set QA_DB_DIR=/path/to/supabase (default: ./supabase).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { migrationsSql, dbEnums } from "../helpers/paths";
import {
  uiProjectStatus, deriveProjectUiStatus, uiSubmissionStatus, submissionDecisionToDb, uiFeedbackType, feedbackTypeToDb,
  uiUserStatus, uiMilestoneStatus, uiEvaluationStatus, uiRole, ROLE_TO_DB, PROPOSAL_DECISION_TO_API, USER_STATUSES,
} from "@/lib/adapters";
import { STATUS_TONE } from "@/components/ui/StatusBadge";
import { PROJECT_STATUSES, EVALUATION_CRITERIA } from "@/lib/ui-constants";
import { REVIEW_DECISIONS } from "@/lib/services/projects.service.js";

const sql = migrationsSql();
const enums = sql ? dbEnums(sql) : {};
const d = sql ? describe : describe.skip;
const displayable = (v) => Object.hasOwn(STATUS_TONE, v) || ["approval", "revision", "comment", "student", "supervisor", "admin"].includes(v);

d("adapters: DB vocabulary -> UI vocabulary (every DB value is displayable)", () => {
  it("parser found the expected constraints", () => {
    for (const k of ["projects_project_status_check", "projects_proposal_status_check", "milestones_status_check", "submissions_status_check", "feedback_type_check", "profiles_account_status_check"]) expect(enums[k], k).toBeTruthy();
  });
  it("BUG-001 projects: every (project_status x proposal_status) combination maps to a displayable UI status", () => {
    for (const ps of enums.projects_project_status_check) for (const pr of enums.projects_proposal_status_check) {
      const ui = deriveProjectUiStatus({ project_status: ps, proposal_status: pr });
      expect(displayable(ui), `${ps}/${pr} -> ${ui}`).toBe(true);
    }
  });
  it("BUG-001 projects: the view's ui_status wins; revision_requested -> changes_requested, pending_review -> pending", () => {
    expect(uiProjectStatus({ project_status: "draft", proposal_status: "draft" }, { ui_status: "pending" })).toBe("pending");
    expect(deriveProjectUiStatus({ project_status: "draft", proposal_status: "revision_requested" })).toBe("changes_requested");
    expect(deriveProjectUiStatus({ project_status: "pending_review", proposal_status: "submitted" })).toBe("pending");
    expect(PROJECT_STATUSES.every(displayable)).toBe(true);
  });
  it("derivation uses the same rule words as migration 035's v_project_overview.ui_status", () => {
    const view = sql.match(/case([\s\S]*?)end\s+as ui_status/i)?.[0] || "";
    for (const w of ["revision_requested", "pending_review", "in_progress"]) expect(view).toContain(w);
  });
  it("BUG-002 submissions: every DB status maps (approved -> accepted; DB semantics unchanged)", () => {
    for (const st of enums.submissions_status_check) expect(displayable(uiSubmissionStatus(st)), st).toBe(true);
    expect(uiSubmissionStatus("approved")).toBe("accepted");
    expect(uiSubmissionStatus("rejected")).toBe("rejected");
    expect(uiSubmissionStatus("revision_requested")).toBe("revision_requested");
  });
  it("BUG-003 feedback: revision_request -> revision, general -> comment, approval -> approval", () => {
    for (const t of enums.feedback_type_check) expect(displayable(uiFeedbackType(t)), t).toBe(true);
    expect(uiFeedbackType("revision_request")).toBe("revision");
    expect(uiFeedbackType("general")).toBe("comment");
    expect(uiFeedbackType("approval")).toBe("approval");
  });
  it("BUG-004 accounts: active, pending, suspended and deactivated stay distinct and displayable", () => {
    expect([...USER_STATUSES].sort()).toEqual([...enums.profiles_account_status_check].sort());
    const out = enums.profiles_account_status_check.map(uiUserStatus);
    expect(new Set(out).size).toBe(out.length);
    for (const st of out) expect(displayable(st), st).toBe(true);
  });
  it("milestones: every DB status maps to a displayable UI status", () => {
    for (const st of enums.milestones_status_check) expect(displayable(uiMilestoneStatus(st)), st).toBe(true);
  });
  it("roles map 1:1 both ways onto the DB roles", () => {
    expect(sql).toMatch(/role in \('admin', 'worker', 'user'\)/);
    for (const [ui, db] of Object.entries(ROLE_TO_DB)) { expect(uiRole(db)).toBe(ui); expect(["admin", "worker", "user"]).toContain(db); }
  });
  it("unknown DB values never throw and fall back safely", () => {
    expect(uiSubmissionStatus("brand_new")).toBe("under_review");
    expect(uiFeedbackType(undefined)).toBe("comment");
    expect(uiMilestoneStatus(null)).toBe("pending");
    expect(uiUserStatus("???")).toBe("pending");
    expect(deriveProjectUiStatus(undefined)).toBe("draft");
  });
});

d("adapters: UI intents -> values the database/API accepts", () => {
  it("submission decisions map to valid submissions.submission_status values", () => {
    for (const ui of ["accepted", "revision_requested", "rejected"]) expect(enums.submissions_status_check).toContain(submissionDecisionToDb(ui));
    expect(submissionDecisionToDb("bogus")).toBeNull();
  });
  it("feedback types map to valid feedback.feedback_type values", () => {
    for (const ui of ["approval", "revision", "comment"]) expect(enums.feedback_type_check).toContain(feedbackTypeToDb(ui));
  });
  it("proposal review decisions map to decisions the API service accepts", () => {
    for (const api of Object.values(PROPOSAL_DECISION_TO_API)) expect(REVIEW_DECISIONS).toContain(api);
  });
});

d("frontend data shape vs DB columns", () => {
  it("evaluations table can store the 6 rubric criteria scores", () => {
    // Final schema: migration 031 adds evaluations.criteria_scores (jsonb, must sum to marks_obtained).
    expect(/alter table public\.evaluations\s+add column criteria_scores jsonb/i.test(sql)).toBe(true);
  });
  it("evaluations have NO draft state in the DB; the UI models record/release (released_to_students) instead of pretending", () => {
    const evalTable = sql.match(/create table public\.evaluations \(([\s\S]*?)\n\);/)[1];
    expect(evalTable).not.toMatch(/\bdraft\b/);
    expect(evalTable).toMatch(/released_to_students/);
    expect(uiEvaluationStatus(false)).toBe("recorded");
    expect(uiEvaluationStatus(true)).toBe("released");
    const ui = readFileSync("components/dashboard/views/Evaluation.jsx", "utf8");
    expect(ui).not.toMatch(/Save draft|Finalize|demoAction/);
  });
  it("UI rubric keys and maxima equal the server rubric (single contract, total 100)", async () => {
    const { EVALUATION_RUBRIC } = await import("@/lib/server/constants.js");
    expect(Object.fromEntries(EVALUATION_CRITERIA.map((c) => [c.key, c.max]))).toEqual(EVALUATION_RUBRIC);
  });
});

d("frontend upload contract vs storage bucket MIME allow-list", () => {
  const buckets = sql.match(/insert into storage\.buckets[\s\S]*?on conflict/)[0];
  it("milestone uploads allow .mp4 in the UI -> bucket must allow video/mp4", () => {
    // Migration 032 adds video/mp4 to the project-submissions bucket allow-list (026 holds the original list).
    const update = sql.match(/update storage\.buckets[\s\S]*?where id = 'project-submissions'/);
    expect(update, "no UPDATE of project-submissions allowed_mime_types found").not.toBeNull();
    expect(update[0]).toMatch(/video\/mp4/);
  });
  it("UI-accepted .pptx/.zip/.pdf/.doc/.docx are allowed by project-submissions", () => {
    for (const mime of ["application/pdf", "application/msword", "wordprocessingml.document", "presentationml.presentation", "application/zip"]) expect(buckets).toContain(mime);
  });
});
