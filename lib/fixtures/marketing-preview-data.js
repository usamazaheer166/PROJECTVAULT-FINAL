/**
 * MARKETING-PREVIEW FIXTURES ONLY (fictional people and projects). Not a data source for any authenticated page.
 */
/**
 * ProjectVault centralized mock data (Cloud 1 — frontend only).
 *
 * Every dashboard reads from this file through the selectors in `lib/data.js`.
 * When the backend lands, replace the selectors with API calls; components
 * should not need to change. Shapes mirror the proposed API contracts in
 * FRONTEND_HANDOFF.md. Nothing here is persisted.
 */

export const DEPARTMENTS = [
  "Computer Science",
  "Software Engineering",
  "Data Science",
  "Electrical Engineering",
  "Textile Engineering",
];

export const PROJECT_CATEGORIES = [
  "Artificial Intelligence",
  "Web Application",
  "Mobile Application",
  "Internet of Things",
  "Data Science",
  "Cyber Security",
];

export const PROJECT_STATUSES = [
  "pending",
  "changes_requested",
  "approved",
  "in_progress",
  "completed",
  "rejected",
];

/** Demo identities used to render each role's dashboard. */
export const CURRENT_USER_IDS = {
  student: "u-st-01",
  supervisor: "u-sv-01",
  admin: "u-ad-01",
};

export const USERS = [
  { id: "u-st-01", name: "Usman Tariq", email: "usman.tariq@uni.edu.pk", role: "student", department: "Computer Science", regNo: "CS-22-041", status: "active", joinedAt: "2026-02-14" },
  { id: "u-st-02", name: "Ayesha Siddiqui", email: "ayesha.siddiqui@uni.edu.pk", role: "student", department: "Computer Science", regNo: "CS-22-017", status: "active", joinedAt: "2026-02-14" },
  { id: "u-st-03", name: "Hamza Rauf", email: "hamza.rauf@uni.edu.pk", role: "student", department: "Computer Science", regNo: "CS-22-058", status: "active", joinedAt: "2026-02-15" },
  { id: "u-st-04", name: "Fatima Noor", email: "fatima.noor@uni.edu.pk", role: "student", department: "Software Engineering", regNo: "SE-22-009", status: "active", joinedAt: "2026-02-16" },
  { id: "u-st-05", name: "Bilal Ahmed", email: "bilal.ahmed@uni.edu.pk", role: "student", department: "Software Engineering", regNo: "SE-22-033", status: "active", joinedAt: "2026-02-16" },
  { id: "u-st-06", name: "Zainab Khalid", email: "zainab.khalid@uni.edu.pk", role: "student", department: "Data Science", regNo: "DS-22-012", status: "active", joinedAt: "2026-02-18" },
  { id: "u-st-07", name: "Ali Raza", email: "ali.raza@uni.edu.pk", role: "student", department: "Data Science", regNo: "DS-22-027", status: "inactive", joinedAt: "2026-02-18" },
  { id: "u-st-08", name: "Hira Javed", email: "hira.javed@uni.edu.pk", role: "student", department: "Electrical Engineering", regNo: "EE-22-004", status: "active", joinedAt: "2026-02-20" },
  { id: "u-st-09", name: "Saad Mehmood", email: "saad.mehmood@uni.edu.pk", role: "student", department: "Electrical Engineering", regNo: "EE-22-019", status: "active", joinedAt: "2026-02-20" },
  { id: "u-st-10", name: "Maryam Iqbal", email: "maryam.iqbal@uni.edu.pk", role: "student", department: "Textile Engineering", regNo: "TE-22-031", status: "active", joinedAt: "2026-02-22" },
  { id: "u-st-11", name: "Hassan Shah", email: "hassan.shah@uni.edu.pk", role: "student", department: "Computer Science", regNo: "CS-22-066", status: "pending", joinedAt: "2026-11-28" },
  { id: "u-st-12", name: "Noor Fatima", email: "noor.fatima@uni.edu.pk", role: "student", department: "Software Engineering", regNo: "SE-22-045", status: "pending", joinedAt: "2026-12-02" },
  { id: "u-st-13", name: "Omer Farooq", email: "omer.farooq@uni.edu.pk", role: "student", department: "Computer Science", regNo: "CS-22-072", status: "active", joinedAt: "2026-12-05" },
  { id: "u-st-14", name: "Sana Malik", email: "sana.malik@uni.edu.pk", role: "student", department: "Data Science", regNo: "DS-22-040", status: "active", joinedAt: "2026-12-08" },
  { id: "u-sv-01", name: "Dr. Imran Qureshi", email: "imran.qureshi@uni.edu.pk", role: "supervisor", department: "Computer Science", designation: "Associate Professor", expertise: ["Machine Learning", "Computer Vision"], capacity: 5, status: "active", joinedAt: "2024-08-01" },
  { id: "u-sv-02", name: "Dr. Sadia Anwar", email: "sadia.anwar@uni.edu.pk", role: "supervisor", department: "Software Engineering", designation: "Assistant Professor", expertise: ["Web Systems", "Software Architecture"], capacity: 4, status: "active", joinedAt: "2024-08-01" },
  { id: "u-sv-03", name: "Dr. Kamran Yousaf", email: "kamran.yousaf@uni.edu.pk", role: "supervisor", department: "Electrical Engineering", designation: "Professor", expertise: ["IoT", "Embedded Systems"], capacity: 4, status: "active", joinedAt: "2023-02-01" },
  { id: "u-sv-04", name: "Ms. Rabia Hussain", email: "rabia.hussain@uni.edu.pk", role: "supervisor", department: "Data Science", designation: "Lecturer", expertise: ["Data Analytics", "NLP"], capacity: 3, status: "active", joinedAt: "2025-01-10" },
  { id: "u-sv-05", name: "Mr. Adeel Akhtar", email: "adeel.akhtar@uni.edu.pk", role: "supervisor", department: "Computer Science", designation: "Lecturer", expertise: ["Cyber Security", "Networks"], capacity: 3, status: "inactive", joinedAt: "2025-01-10" },
  { id: "u-ad-01", name: "Prof. Nadia Rehman", email: "fyp.office@uni.edu.pk", role: "admin", department: "FYP Coordination Office", designation: "FYP Coordinator", status: "active", joinedAt: "2022-09-01" },
];

export const TEAMS = [
  { id: "t-01", name: "Neural Harvest", leaderId: "u-st-01", memberIds: ["u-st-01", "u-st-02", "u-st-03"], projectId: "p-01", createdAt: "2026-03-02" },
  { id: "t-02", name: "CodeLoom", leaderId: "u-st-04", memberIds: ["u-st-04", "u-st-05"], projectId: "p-02", createdAt: "2026-03-04" },
  { id: "t-03", name: "Insight Lab", leaderId: "u-st-06", memberIds: ["u-st-06", "u-st-07"], projectId: "p-03", createdAt: "2026-03-05" },
  { id: "t-04", name: "VoltSense", leaderId: "u-st-08", memberIds: ["u-st-08", "u-st-09"], projectId: "p-04", createdAt: "2026-03-07" },
  { id: "t-05", name: "FabricIQ", leaderId: "u-st-10", memberIds: ["u-st-10"], projectId: "p-05", createdAt: "2026-03-09" },
  { id: "t-06", name: "SecureNest", leaderId: "u-st-13", memberIds: ["u-st-13", "u-st-11"], projectId: "p-06", createdAt: "2026-11-30" },
  { id: "t-07", name: "Campus Pulse", leaderId: "u-st-14", memberIds: ["u-st-14", "u-st-12"], projectId: "p-07", createdAt: "2026-12-03" },
];

export const PROJECTS = [
  {
    id: "p-01",
    title: "AgriVision: Crop Disease Detection with Edge AI",
    abstract: "A mobile-first system that detects common wheat and cotton leaf diseases from photos and recommends treatment, running a compressed CNN on-device for farms with poor connectivity.",
    description: "The project collects a labelled leaf dataset from local farms, trains and quantizes a convolutional model, and ships it in a cross-platform app with offline inference, treatment guidance in Urdu and English, and a sync dashboard for agricultural extension officers.",
    category: "Artificial Intelligence",
    status: "in_progress",
    teamId: "t-01",
    supervisorId: "u-sv-01",
    progress: 62,
    createdAt: "2026-03-10",
    updatedAt: "2026-12-07",
    dueDate: "2027-05-30",
    delayed: false,
    documents: [
      { id: "d-01", name: "Proposal_AgriVision_v2.pdf", type: "Proposal", size: "2.4 MB", uploadedAt: "2026-03-22" },
      { id: "d-02", name: "SRS_AgriVision.pdf", type: "Requirements", size: "1.8 MB", uploadedAt: "2026-05-14" },
      { id: "d-03", name: "Design_Document.pdf", type: "Design", size: "3.1 MB", uploadedAt: "2026-09-02" },
      { id: "d-04", name: "Model_Training_Report.pdf", type: "Report", size: "4.7 MB", uploadedAt: "2026-12-05" },
    ],
  },
  {
    id: "p-02",
    title: "TaskFlow: Collaborative Sprint Planner for Student Teams",
    abstract: "A web platform that helps student software teams plan sprints, estimate stories, and run retrospectives with lightweight analytics.",
    description: "Built with a modern web stack, TaskFlow offers boards, burndown charts, peer evaluation, and supervisor read-only views to make capstone teamwork measurable.",
    category: "Web Application",
    status: "in_progress",
    teamId: "t-02",
    supervisorId: "u-sv-02",
    progress: 48,
    createdAt: "2026-03-12",
    updatedAt: "2026-12-01",
    dueDate: "2027-05-30",
    delayed: true,
    documents: [
      { id: "d-05", name: "Proposal_TaskFlow.pdf", type: "Proposal", size: "1.2 MB", uploadedAt: "2026-03-25" },
      { id: "d-06", name: "Architecture_TaskFlow.pdf", type: "Design", size: "2.2 MB", uploadedAt: "2026-08-19" },
    ],
  },
  {
    id: "p-03",
    title: "Sentiment Pulse: Urdu Social Media Opinion Mining",
    abstract: "An NLP pipeline that classifies sentiment in Roman Urdu and Urdu social media posts to track public opinion on civic issues.",
    description: "The team builds a cleaned corpus, compares transformer and classical baselines, and exposes results through an analytics dashboard with topic filters.",
    category: "Data Science",
    status: "approved",
    teamId: "t-03",
    supervisorId: "u-sv-04",
    progress: 28,
    createdAt: "2026-03-14",
    updatedAt: "2026-11-20",
    dueDate: "2027-05-30",
    delayed: false,
    documents: [{ id: "d-07", name: "Proposal_SentimentPulse.pdf", type: "Proposal", size: "1.6 MB", uploadedAt: "2026-03-28" }],
  },
  {
    id: "p-04",
    title: "GridGuard: Smart Energy Metering with IoT",
    abstract: "Low-cost IoT meters that stream household consumption, detect anomalies, and suggest load shifting during peak tariff hours.",
    description: "ESP32-based sensors push readings over MQTT to a cloud dashboard. An anomaly model flags faults and theft patterns for utility staff.",
    category: "Internet of Things",
    status: "in_progress",
    teamId: "t-04",
    supervisorId: "u-sv-03",
    progress: 71,
    createdAt: "2026-03-15",
    updatedAt: "2026-12-06",
    dueDate: "2027-05-30",
    delayed: false,
    documents: [
      { id: "d-08", name: "Proposal_GridGuard.pdf", type: "Proposal", size: "2.0 MB", uploadedAt: "2026-03-29" },
      { id: "d-09", name: "Hardware_Prototype_Report.pdf", type: "Report", size: "5.3 MB", uploadedAt: "2026-10-11" },
    ],
  },
  {
    id: "p-05",
    title: "FabricIQ: Automated Fabric Defect Inspection",
    abstract: "A camera rig and vision model that spots weaving defects on the production line and logs them for quality teams.",
    description: "High-speed line-scan imagery is analysed by a lightweight segmentation model, with a shift report for supervisors in the mill.",
    category: "Artificial Intelligence",
    status: "completed",
    teamId: "t-05",
    supervisorId: "u-sv-01",
    progress: 100,
    createdAt: "2026-03-18",
    updatedAt: "2026-11-30",
    dueDate: "2026-11-30",
    delayed: false,
    documents: [
      { id: "d-10", name: "Final_Thesis_FabricIQ.pdf", type: "Final Report", size: "8.9 MB", uploadedAt: "2026-11-28" },
    ],
  },
  {
    id: "p-06",
    title: "SecureNest: Phishing Detection Browser Extension",
    abstract: "A browser extension that scores links and pages for phishing risk using URL features and page structure, with campus-wide threat reporting.",
    description: "Combines a gradient-boosted classifier with a reporting portal so the IT office can review new phishing campaigns targeting students.",
    category: "Cyber Security",
    status: "pending",
    teamId: "t-06",
    supervisorId: null,
    progress: 0,
    createdAt: "2026-12-01",
    updatedAt: "2026-12-01",
    dueDate: "2027-05-30",
    delayed: false,
    documents: [{ id: "d-11", name: "Proposal_SecureNest.pdf", type: "Proposal", size: "1.1 MB", uploadedAt: "2026-12-01" }],
  },
  {
    id: "p-07",
    title: "Campus Pulse: Event and Club Engagement App",
    abstract: "A mobile app for discovering campus events, RSVPs, and club announcements with attendance insights for societies.",
    description: "Cross-platform app with QR check-in, push reminders, and a society admin console.",
    category: "Mobile Application",
    status: "pending",
    teamId: "t-07",
    supervisorId: "u-sv-01",
    progress: 0,
    createdAt: "2026-12-04",
    updatedAt: "2026-12-04",
    dueDate: "2027-05-30",
    delayed: false,
    documents: [{ id: "d-12", name: "Proposal_CampusPulse.pdf", type: "Proposal", size: "0.9 MB", uploadedAt: "2026-12-04" }],
  },
  {
    id: "p-08",
    title: "MediQueue: Hospital OPD Token System",
    abstract: "SMS and web based token management to reduce outpatient waiting times.",
    description: "Earlier proposal from Team VoltSense, superseded by GridGuard.",
    category: "Web Application",
    status: "rejected",
    teamId: "t-04",
    supervisorId: null,
    progress: 0,
    createdAt: "2026-03-08",
    updatedAt: "2026-03-14",
    dueDate: "2027-05-30",
    delayed: false,
    documents: [],
  },
  {
    id: "p-09",
    title: "Smart Irrigation Advisor",
    abstract: "Soil moisture sensing with weather forecasts to schedule irrigation for small farms.",
    description: "Earlier draft by Team Neural Harvest, revised scope requested before merging into AgriVision.",
    category: "Internet of Things",
    status: "changes_requested",
    teamId: "t-01",
    supervisorId: "u-sv-01",
    progress: 0,
    createdAt: "2026-02-28",
    updatedAt: "2026-03-06",
    dueDate: "2027-05-30",
    delayed: false,
    documents: [{ id: "d-13", name: "Proposal_SmartIrrigation.pdf", type: "Proposal", size: "0.8 MB", uploadedAt: "2026-02-28" }],
  },
];

const MILESTONE_TEMPLATE = [
  { key: "proposal", title: "Proposal defense", due: "2026-03-30", weight: 10 },
  { key: "srs", title: "Requirements specification", due: "2026-05-20", weight: 10 },
  { key: "design", title: "System design document", due: "2026-09-05", weight: 15 },
  { key: "mid", title: "Mid-term prototype demo", due: "2026-12-15", weight: 20 },
  { key: "testing", title: "Testing and evaluation report", due: "2027-03-20", weight: 15 },
  { key: "final", title: "Final thesis and demo", due: "2027-05-30", weight: 30 },
];

/** Per-project milestone states; keeps the table readable but explicit. */
const MILESTONE_STATES = {
  "p-01": ["completed", "completed", "completed", "submitted", "pending", "pending"],
  "p-02": ["completed", "completed", "overdue", "pending", "pending", "pending"],
  "p-03": ["completed", "pending", "pending", "pending", "pending", "pending"],
  "p-04": ["completed", "completed", "completed", "completed", "pending", "pending"],
  "p-05": ["completed", "completed", "completed", "completed", "completed", "completed"],
};

export const MILESTONES = Object.entries(MILESTONE_STATES).flatMap(([projectId, states]) =>
  MILESTONE_TEMPLATE.map((tpl, index) => ({
    id: `m-${projectId.slice(2)}-${index + 1}`,
    projectId,
    title: tpl.title,
    dueDate: projectId === "p-05" ? shiftForCompleted(tpl.due, index) : tpl.due,
    weight: tpl.weight,
    status: states[index],
  }))
);

function shiftForCompleted(due, index) {
  const fast = ["2026-03-30", "2026-04-30", "2026-06-15", "2026-08-20", "2026-10-15", "2026-11-30"];
  return fast[index] || due;
}

export const SUBMISSIONS = [
  { id: "s-01", projectId: "p-01", milestoneId: "m-01-4", title: "Mid-term prototype build", fileName: "AgriVision_Prototype_v0.4.zip", fileSize: "18.2 MB", submittedBy: "u-st-01", submittedAt: "2026-12-07T10:24:00Z", status: "under_review", version: 1 },
  { id: "s-02", projectId: "p-01", milestoneId: "m-01-3", title: "System design document", fileName: "Design_Document.pdf", fileSize: "3.1 MB", submittedBy: "u-st-02", submittedAt: "2026-09-02T08:10:00Z", status: "accepted", version: 2 },
  { id: "s-03", projectId: "p-01", milestoneId: "m-01-2", title: "Requirements specification", fileName: "SRS_AgriVision.pdf", fileSize: "1.8 MB", submittedBy: "u-st-01", submittedAt: "2026-05-14T12:45:00Z", status: "accepted", version: 1 },
  { id: "s-04", projectId: "p-02", milestoneId: "m-02-3", title: "System design document", fileName: "Architecture_TaskFlow.pdf", fileSize: "2.2 MB", submittedBy: "u-st-04", submittedAt: "2026-12-01T15:02:00Z", status: "revision_requested", version: 1 },
  { id: "s-05", projectId: "p-04", milestoneId: "m-04-4", title: "Mid-term prototype demo", fileName: "GridGuard_Demo_Video.mp4", fileSize: "46.0 MB", submittedBy: "u-st-08", submittedAt: "2026-12-06T09:30:00Z", status: "under_review", version: 1 },
  { id: "s-06", projectId: "p-05", milestoneId: "m-05-6", title: "Final thesis and demo", fileName: "Final_Thesis_FabricIQ.pdf", fileSize: "8.9 MB", submittedBy: "u-st-10", submittedAt: "2026-11-28T11:00:00Z", status: "accepted", version: 3 },
  { id: "s-07", projectId: "p-03", milestoneId: "m-03-1", title: "Proposal defense", fileName: "Proposal_SentimentPulse.pdf", fileSize: "1.6 MB", submittedBy: "u-st-06", submittedAt: "2026-03-28T10:00:00Z", status: "accepted", version: 1 },
  { id: "s-08", projectId: "p-01", milestoneId: "m-01-1", title: "Proposal defense", fileName: "Proposal_AgriVision_v2.pdf", fileSize: "2.4 MB", submittedBy: "u-st-01", submittedAt: "2026-03-22T09:15:00Z", status: "accepted", version: 2 },
];

export const FEEDBACK = [
  { id: "f-01", projectId: "p-01", milestoneId: "m-01-3", submissionId: "s-02", authorId: "u-sv-01", type: "approval", comment: "Design is solid. The offline sync strategy is well argued. Add a sequence diagram for model updates before the mid-term demo.", createdAt: "2026-09-06T14:00:00Z" },
  { id: "f-02", projectId: "p-01", milestoneId: "m-01-2", submissionId: "s-03", authorId: "u-sv-01", type: "approval", comment: "Requirements are clear. Please define measurable accuracy targets per disease class.", createdAt: "2026-05-18T10:30:00Z" },
  { id: "f-03", projectId: "p-01", milestoneId: "m-01-1", submissionId: "s-08", authorId: "u-sv-01", type: "revision", comment: "Narrow the scope to two crops for the first release and cite the dataset licences.", createdAt: "2026-03-18T09:00:00Z" },
  { id: "f-04", projectId: "p-02", milestoneId: "m-02-3", submissionId: "s-04", authorId: "u-sv-02", type: "revision", comment: "The data model is missing sprint history. Rework the ERD and resubmit by 20 December.", createdAt: "2026-12-03T11:20:00Z" },
  { id: "f-05", projectId: "p-04", milestoneId: "m-04-3", submissionId: null, authorId: "u-sv-03", type: "comment", comment: "Good progress on calibration. Log sensor drift over at least two weeks.", createdAt: "2026-10-14T13:00:00Z" },
  { id: "f-06", projectId: "p-05", milestoneId: "m-05-6", submissionId: "s-06", authorId: "u-sv-01", type: "approval", comment: "Excellent final thesis. Results on the mill dataset are convincing.", createdAt: "2026-11-29T16:40:00Z" },
  { id: "f-07", projectId: "p-03", milestoneId: "m-03-1", submissionId: "s-07", authorId: "u-sv-04", type: "approval", comment: "Approved. Start corpus collection early; annotation will take longer than planned.", createdAt: "2026-04-02T10:00:00Z" },
];

export const EVALUATION_CRITERIA = [
  { key: "problem", label: "Problem understanding", max: 15 },
  { key: "design", label: "Design and architecture", max: 20 },
  { key: "implementation", label: "Implementation quality", max: 30 },
  { key: "testing", label: "Testing and results", max: 15 },
  { key: "documentation", label: "Documentation", max: 10 },
  { key: "presentation", label: "Presentation and viva", max: 10 },
];

export const EVALUATIONS = [
  { id: "e-01", projectId: "p-05", evaluatorId: "u-sv-01", scores: { problem: 14, design: 18, implementation: 27, testing: 13, documentation: 9, presentation: 9 }, comments: "Strong industrial relevance and rigorous evaluation on real line data.", status: "finalized", evaluatedAt: "2026-11-30T12:00:00Z" },
  { id: "e-02", projectId: "p-04", evaluatorId: "u-sv-03", scores: { problem: 13, design: 16, implementation: 21, testing: 10, documentation: 7, presentation: 8 }, comments: "Mid-term evaluation. Hardware is reliable; the analytics layer needs depth.", status: "draft", evaluatedAt: "2026-12-06T15:00:00Z" },
  { id: "e-03", projectId: "p-01", evaluatorId: "u-sv-01", scores: { problem: 14, design: 17, implementation: 19, testing: 9, documentation: 8, presentation: 8 }, comments: "Mid-term evaluation. Model accuracy is promising; field testing pending.", status: "draft", evaluatedAt: "2026-12-08T10:00:00Z" },
];

export const ACTIVITIES = [
  { id: "a-01", actorId: "u-st-01", type: "submission", message: "submitted Mid-term prototype build", projectId: "p-01", createdAt: "2026-12-07T10:24:00Z" },
  { id: "a-02", actorId: "u-st-08", type: "submission", message: "submitted Mid-term prototype demo", projectId: "p-04", createdAt: "2026-12-06T09:30:00Z" },
  { id: "a-03", actorId: "u-st-14", type: "proposal", message: "submitted a new proposal", projectId: "p-07", createdAt: "2026-12-04T08:00:00Z" },
  { id: "a-04", actorId: "u-sv-02", type: "feedback", message: "requested changes on System design document", projectId: "p-02", createdAt: "2026-12-03T11:20:00Z" },
  { id: "a-05", actorId: "u-st-13", type: "proposal", message: "submitted a new proposal", projectId: "p-06", createdAt: "2026-12-01T09:00:00Z" },
  { id: "a-06", actorId: "u-sv-01", type: "evaluation", message: "finalized the evaluation", projectId: "p-05", createdAt: "2026-11-30T12:00:00Z" },
  { id: "a-07", actorId: "u-sv-01", type: "feedback", message: "approved the final thesis", projectId: "p-05", createdAt: "2026-11-29T16:40:00Z" },
  { id: "a-08", actorId: "u-ad-01", type: "assignment", message: "assigned Dr. Imran Qureshi as supervisor", projectId: "p-07", createdAt: "2026-12-05T10:00:00Z" },
];

export const NOTIFICATIONS = {
  student: [
    { id: "n-01", title: "Mid-term demo due 15 Dec", body: "Your prototype submission is under review.", createdAt: "2026-12-08T09:00:00Z", read: false },
    { id: "n-02", title: "New feedback on design document", body: "Dr. Imran Qureshi left a comment.", createdAt: "2026-09-06T14:00:00Z", read: true },
  ],
  supervisor: [
    { id: "n-03", title: "2 submissions awaiting review", body: "AgriVision and GridGuard submitted mid-term work.", createdAt: "2026-12-07T10:30:00Z", read: false },
    { id: "n-04", title: "New proposal assigned", body: "Campus Pulse needs your review.", createdAt: "2026-12-05T10:00:00Z", read: false },
  ],
  admin: [
    { id: "n-05", title: "2 proposals awaiting review", body: "SecureNest and Campus Pulse are pending.", createdAt: "2026-12-04T08:05:00Z", read: false },
    { id: "n-06", title: "TaskFlow is behind schedule", body: "Design milestone is overdue.", createdAt: "2026-12-02T08:00:00Z", read: false },
  ],
};

/** Monthly activity series (submissions and reviews) for the current academic year. */
export const ACTIVITY_SERIES = {
  labels: ["Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  submissions: [14, 9, 18, 7, 4, 11, 22, 16, 25, 19],
  reviews: [10, 8, 15, 6, 3, 9, 19, 14, 21, 12],
};

export const STUDENT_PROGRESS_SERIES = {
  labels: ["Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  planned: [8, 14, 22, 28, 32, 38, 46, 54, 62, 70],
  actual: [6, 12, 20, 24, 27, 34, 44, 50, 57, 62],
};
