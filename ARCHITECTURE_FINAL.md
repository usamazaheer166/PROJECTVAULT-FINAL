# ProjectVault — Final Architecture Report

## 1. Technology Stack

- **Framework**: Next.js 16.5 (App Router, Turbopack, `proxy.js`) + React 19.3
- **Language**: 100% Pure JavaScript (`.js` / `.jsx`, ES Modules, zero TypeScript)
- **Styling & Motion**: Tailwind CSS v4 (`@theme inline` + CSS variables), Framer Motion 15, Lucide React icons, Sonner toasts
- **Database, Auth & Storage**: Supabase PostgreSQL (38 migrations, 17 tables, RLS enabled), `@supabase/ssr` cookie sessions, private Storage buckets (`project-documents`, `project-submissions`)
- **Testing**: Node built-in test runner (`tests/`), Vitest + React Testing Library + jsdom (`qa/`), PGlite in-memory PostgreSQL (`supabase/tests/`), Playwright (`qa/e2e/`)

---

## 2. Directory Structure

```
PROJECTVAULT-FINAL/
├── app/
│   ├── (site)/                 # Public marketing pages (RSC + ContactForm)
│   ├── (auth)/                 # Login, Register, Forgot Password, Reset Password
│   ├── auth/confirm/           # Supabase PKCE / OTP email verification callback
│   ├── actions/auth.js         # Server Actions for auth & admin supervisor provisioning
│   ├── student/                # Student portal (role: user)
│   ├── supervisor/             # Supervisor portal (role: worker)
│   ├── admin/                  # Admin portal (role: admin) incl. contact, departments, sessions
│   ├── api/                    # 55 REST Route Handlers
│   ├── layout.js               # Root layout with ThemeProvider + ClickRipple
│   └── globals.css             # Midnight Indigo + Electric Violet tokens & Light theme
├── components/
│   ├── ui/                     # Full design system kit (Button, Modal, Drawer, Pagination, Badge, Tooltip, ThemeProvider, Primitives...)
│   ├── dashboard/              # Role layouts, Midnight Slate sidebar, Navbar + Notifications drawer, Widgets, Views
│   ├── landing/                # 13-section Midnight Indigo landing components
│   ├── charts/                 # Dependency-free animated SVG charts (Area, Bar, Donut, RadialGauge)
│   ├── auth/                   # AuthShell, AuthForms, ProfileDialog, SignOutButton, ViewerContext
│   ├── effects/                # AmbientBackground, ClickRipple, CursorGlow, TiltCard, PageTransition
│   └── workspace/              # WorkspaceProvider & WorkspaceGate (GET /api/workspace)
├── lib/
│   ├── adapters/               # Single translation boundary: DB enums <-> UI vocabulary
│   ├── api-client/             # Same-origin fetch wrapper & direct/signed upload orchestration
│   ├── auth/                   # Session verification, role checks, profile mapping, validation
│   ├── server/                 # Route wrapper, CSRF guard, auth middleware, rate limiter, error envelopes
│   ├── services/               # 17 server-side business services (including public-stats.service.js)
│   ├── supabase/               # Browser, server, proxy-session, and server-only admin clients
│   └── validations/            # Strict server-side request schemas (rejects unknown fields)
├── public/fonts/               # Self-hosted Sora Variable & Manrope Variable woff2 fonts
├── scripts/                    # bootstrap-admin.mjs, run-integration.mjs
├── supabase/                   # 38 migrations, dev seeds, 7 SQL test suites, PGlite runner
├── tests/                      # Auth & backend Node test suites
└── qa/                         # Vitest unit/component/contract, static audit, DB probes, smoke & Playwright E2E
```

---

## 3. Data Flow & Security Boundaries

1. **Server Components by Default**: Public pages, auth pages, and role layouts execute on the server. `app/(site)/page.js` fetches real aggregate stats via server-only `getPublicPlatformStats()` with graceful fallback when unconfigured.
2. **Cookie-Based SSR Auth**: `proxy.js` refreshes Supabase sessions on protected paths and redirects unauthenticated requests to `/login`. Each role `layout.js` calls `requireRole(...)` on the server before rendering `DashboardLayout`.
3. **Zero Direct Browser DB Writes**: Client components never import `@supabase/supabase-js` or `lib/supabase/admin.js` (enforced by automated tests and `qa:audit`). All reads use `GET /api/workspace` or scoped GET endpoints; all mutations go through validated, CSRF-checked Route Handlers or Server Actions.
4. **Atomic Multi-Step Workflows**: Team creation (`create_team`), proposal review (`review_proposal`), submission review (`review_submission`), supervisor assignment (`assign_supervisor`), leadership transfer (`transfer_team_leadership`), and supervisor detail updates (`admin_update_supervisor_details`) execute atomically in PostgreSQL RPCs under RLS.
