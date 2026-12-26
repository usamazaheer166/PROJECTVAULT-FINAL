import { LoginForm } from "@/components/auth/AuthForms";
import { redirectIfAuthenticated } from "@/lib/auth/session";
import { sanitizeNext } from "@/lib/auth/redirects";

export const metadata = { title: "Sign in" };

export default async function Page({ searchParams }) {
  await redirectIfAuthenticated();
  const params = await searchParams;
  const pick = (v) => (Array.isArray(v) ? v[0] : v);
  return <LoginForm next={sanitizeNext(pick(params?.next)) || undefined} notice={pick(params?.error)} />;
}
