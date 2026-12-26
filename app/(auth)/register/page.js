import { RegisterForm } from "@/components/auth/AuthForms";
import { redirectIfAuthenticated } from "@/lib/auth/session";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { UrlNotice } from "@/components/auth/AuthForms";

export const metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

/** Departments are not readable by anonymous users (RLS), so they are listed server-side with the service role. */
async function loadDepartments() {
  if (!isSupabaseConfigured() || !isAdminClientConfigured()) return { departments: [], error: "not_configured" };
  const { data, error } = await createAdminClient().from("departments").select("id, department_name").eq("status", "active").order("department_name");
  if (error) return { departments: [], error: "generic" };
  return { departments: data.map((d) => ({ id: d.id, name: d.department_name })), error: null };
}

export default async function Page() {
  await redirectIfAuthenticated();
  const { departments, error } = await loadDepartments();
  return (
    <>
      {error && <UrlNotice code={error} />}
      <RegisterForm departments={departments} />
    </>
  );
}
