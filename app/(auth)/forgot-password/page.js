import { ForgotPasswordForm } from "@/components/auth/AuthForms";
import { redirectIfAuthenticated } from "@/lib/auth/session";

export const metadata = { title: "Reset password" };

export default async function Page({ searchParams }) {
  await redirectIfAuthenticated();
  const params = await searchParams;
  const error = Array.isArray(params?.error) ? params.error[0] : params?.error;
  return <ForgotPasswordForm notice={error} />;
}
