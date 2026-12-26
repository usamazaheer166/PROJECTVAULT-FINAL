/** Static UI vocabulary (labels/options). Not data: safe to ship to the browser. */
export const PROJECT_CATEGORIES = [
  "Artificial Intelligence", "Web Application", "Mobile Application", "Internet of Things", "Data Science", "Cyber Security",
];
export const PROJECT_STATUSES = ["pending", "changes_requested", "approved", "in_progress", "completed", "rejected"];
/** Same keys and maxima as EVALUATION_RUBRIC in lib/server/constants.js (total 100). */
export const EVALUATION_CRITERIA = [
  { key: "problem", label: "Problem understanding", max: 15 },
  { key: "design", label: "Design and architecture", max: 20 },
  { key: "implementation", label: "Implementation quality", max: 30 },
  { key: "testing", label: "Testing and results", max: 15 },
  { key: "documentation", label: "Documentation", max: 10 },
  { key: "presentation", label: "Presentation and viva", max: 10 },
];
