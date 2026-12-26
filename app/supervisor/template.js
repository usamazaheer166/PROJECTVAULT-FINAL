import { PageTransition } from "@/components/effects/PageTransition";

export default function DashboardTemplate({ children }) {
  return <PageTransition>{children}</PageTransition>;
}
