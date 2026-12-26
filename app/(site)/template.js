import { PageTransition } from "@/components/effects/PageTransition";

export default function SiteTemplate({ children }) {
  return <PageTransition>{children}</PageTransition>;
}
