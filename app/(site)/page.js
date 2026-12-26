import {
  BenefitsSection,
  FeatureOverview,
  FinalCta,
  Hero,
  LandingContactSection,
  PlatformStatsSection,
  ProductIntroduction,
  RolesSection,
  WorkflowPreview,
} from "@/components/landing/HomeSections";
import { getPublicPlatformStats } from "@/lib/services/public-stats.service";

export default async function HomePage() {
  const stats = await getPublicPlatformStats();
  return (
    <>
      <Hero />
      <ProductIntroduction />
      <FeatureOverview />
      <RolesSection />
      <WorkflowPreview />
      <PlatformStatsSection stats={stats} />
      <BenefitsSection />
      <LandingContactSection />
      <FinalCta />
    </>
  );
}
