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
  themeColor: "#211C18",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-night text-frost antialiased">
        <ThemeProvider>
          {children}
          <ClickRipple />
        </ThemeProvider>
      </body>
    </html>
  );
}
