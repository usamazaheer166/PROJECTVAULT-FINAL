/**
 * Application-level audit events.
 * The database already audits profiles, departments, academic_sessions, teams, team_members, projects,
 * supervisor_assignments and evaluations via triggers (migration 022). `audit_logs` is NOT writable by
 * `authenticated`, and this layer deliberately does not use the service role to write it.
 * Remaining sensitive operations (document upload/delete/download, review decisions, release) are emitted as
 * structured server logs so Vercel Log Drains / observability can retain them.
 */
export function auditEvent(ctx, action, entity, details = {}) {
  try {
    console.info(JSON.stringify({
      type: "audit", at: new Date().toISOString(), actor: ctx?.user?.id || null, role: ctx?.role || null,
      action, entity_type: entity?.type || null, entity_id: entity?.id || null, details,
    }));
  } catch {
    /* logging must never break a request */
  }
}
