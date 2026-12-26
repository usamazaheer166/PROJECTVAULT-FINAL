import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { AmbientBackground } from "@/components/effects/AmbientBackground";

export function PublicShell({ children }) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <AmbientBackground className="h-[1100px]" />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-lg focus:bg-electric focus:px-4 focus:py-2">Skip to content</a>
      <Navbar />
      <main id="main" className="relative flex-1">{children}</main>
      <Footer />
    </div>
  );
}
