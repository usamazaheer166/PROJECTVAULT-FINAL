import { ExpiredLink, ResetPasswordForm } from "@/components/auth/AuthForms";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata = { title: "Choose a new password" };
export const dynamic = "force-dynamic";

/** Reachable only with a recovery/invite session created by /auth/confirm; otherwise shows the expired state. */
export default async function Page() {
  const user = await getCurrentUser();
  return user ? <ResetPasswordForm /> : <ExpiredLink />;
}
