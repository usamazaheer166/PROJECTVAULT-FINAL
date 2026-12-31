import { cookies } from "next/headers";
import { ClickRipple } from "@/components/effects/ClickRipple";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import "./globals.css";

export const metadata = {
  title: {
    default: "ProjectVault — Final Year Project Management",
    template: "%s · ProjectVault",
  },
  description:
    "ProjectVault connects students, supervisors, and university administrators in one platform to manage proposals, teams, milestones, submissions, feedback, and project progress.",
};

export const viewport = {
  themeColor: "#061F27",
};

export default async function RootLayout({ children }) {
  const cookieStore = await cookies();
  const initialTheme = cookieStore.get("pv_theme")?.value === "light" ? "light" : "dark";

  return (
    <html lang="en" data-theme={initialTheme} suppressHydrationWarning>
      <body className="min-h-screen bg-night text-frost antialiased">
        <ThemeProvider initialTheme={initialTheme}>
          {children}
          <ClickRipple />
        </ThemeProvider>
      </body>
    </html>
  );
}
