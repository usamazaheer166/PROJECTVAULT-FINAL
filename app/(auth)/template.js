import { PageTransition } from "@/components/effects/PageTransition";

export default function AuthTemplate({ children }) {
  return <PageTransition>{children}</PageTransition>;
}
