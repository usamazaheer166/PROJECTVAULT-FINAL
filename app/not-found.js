import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <LogoMark className="h-12 w-12" />
      <h1 className="mt-6 text-3xl font-semibold">Page not found</h1>
      <p className="mt-2 text-mist">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <Link href="/" className="mt-6 rounded-xl bg-electric px-5 py-2.5 text-sm font-semibold text-white">Go to the home page</Link>
    </main>
  );
}
