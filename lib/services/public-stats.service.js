import "server-only";

/**
 * Fetches aggregate, non-PII platform counts directly from Supabase when configured.
 * Never fabricates statistics: returns `{ available: false }` if credentials are missing or the database is unreachable.
 */
export async function getPublicPlatformStats() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || url.includes("127.0.0.1:54399") || serviceKey.includes("test-key")) {
    return { available: false, counts: null };
  }
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const db = createAdminClient();
    const [projects, departments, sessions, students, supervisors] = await Promise.all([
      db.from("projects").select("id", { count: "exact", head: true }),
      db.from("departments").select("id", { count: "exact", head: true }).eq("status", "active"),
      db.from("academic_sessions").select("session_name").eq("status", "current").maybeSingle(),
      db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "user").eq("account_status", "active"),
      db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "worker").eq("account_status", "active"),
    ]);
    if (projects.error || departments.error || students.error || supervisors.error) {
      return { available: false, counts: null };
    }
    return {
      available: true,
      counts: {
        projects: projects.count ?? 0,
        departments: departments.count ?? 0,
        students: students.count ?? 0,
        supervisors: supervisors.count ?? 0,
        currentSession: sessions.data?.session_name || null,
      },
    };
  } catch {
    return { available: false, counts: null };
  }
}
