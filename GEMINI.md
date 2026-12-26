# ProjectVault — Strict Engineering & Architecture Rules

All code, configuration, and UI in **ProjectVault** must strictly adhere to the rules below. Do not deviate from these constraints under any circumstances.

---

## 1. Language & Runtime: Pure JavaScript Only
- **Zero TypeScript**: Use `.js` and `.jsx` files exclusively.
- **No `.ts`, `.tsx`, `tsconfig.json`, or TypeScript packages** (`typescript`, `@types/*`).
- Do not use type annotations, interfaces, enums, generics, or `as` casts anywhere in the codebase.
- Use standard ES Modules (`import` / `export`) and modern JavaScript (ES2022+).

---

## 2. Framework & Architecture: Next.js App Router
- Use the **Next.js App Router** (`src/app/` or `app/`). Do not use the legacy `pages/` router.
- Default to **React Server Components (RSC)** for layouts, pages, and initial data fetching.
- Add `'use client'` at the top of a file **only** when client interactivity, React hooks (`useState`, `useEffect`, etc.), Framer Motion, or browser APIs are required.
- Use Next.js Route Handlers (`route.js`) and Server Actions (`'use server'`) cleanly with proper error handling and HTTP status codes.

---

## 3. Styling, UI/UX & Component Libraries
- **Tailwind CSS**: All styling must use Tailwind CSS utility classes. Avoid inline `style` attributes and custom CSS unless required for global keyframes/variables in `globals.css`.
- **Modern SaaS UI/UX**:
  - Maintain a clean, high-craft SaaS dashboard aesthetic with clear visual hierarchy, generous spacing, subtle borders, and responsive layouts.
  - **Dark Slate Sidebar**: Primary navigation must use a persistent dark slate sidebar (e.g., `bg-slate-900` / `bg-slate-950`, `text-slate-100`/`slate-400`, subtle `border-slate-800`) paired with a crisp main content workspace.
  - **Skeleton Loaders**: Every asynchronous data view, table, card grid, and detail panel must render structured skeleton loaders (e.g., `animate-pulse` placeholder blocks) during loading states—never blank screens or bare text `"Loading..."`.
- **Framer Motion (`framer-motion`)**: Use Framer Motion for purposeful micro-interactions, modal/drawer transitions, sidebar/tab indicators, and list/card entrance animations.
- **Lucide Icons (`lucide-react`)**: Use `lucide-react` exclusively for all UI icons. Do not mix icon libraries or embed arbitrary inline SVG icon sets.
- **Sonner (`sonner`)**: Mount `<Toaster />` in the root layout and use `toast.success`, `toast.error`, `toast.loading`, etc. from `sonner` for all user-facing action feedback. Never use native `window.alert()`, `window.confirm()`, or `window.prompt()`.

---

## 4. Database, Auth & Storage: Real Supabase Only (Zero Dummy Data)
- **Zero Dummy / Mock Data**: Never hardcode mock arrays, placeholder records, fake user profiles, static JSON fixtures, or simulated delays (`setTimeout` faking API responses). Every metric, list, file, and state must come from or persist to live Supabase.
- **Supabase PostgreSQL**:
  - Use official Supabase packages (`@supabase/supabase-js` and `@supabase/ssr`) with separate browser and server client helpers (`createBrowserClient` / `createServerClient`).
  - All CRUD operations must query and mutate real PostgreSQL tables with proper error checking (`if (error) throw ...` / `toast.error(...)`).
  - Enforce **Row Level Security (RLS)** on all tables in PostgreSQL migrations/schemas.
- **Supabase Storage**:
  - All file uploads, downloads, previews, signed URLs, and deletions must operate against real Supabase Storage buckets.
  - Validate file size/type and handle upload progress/errors cleanly with Sonner notifications.
- **Empty States**: When a real query returns 0 rows, display a clean, intentional empty state UI (with an icon and clear CTA if applicable)—never backfill with sample rows.

---

## 5. Role-Based Access Control (3 Roles)
The system strictly supports **three database roles** stored and enforced in Supabase (e.g., `profiles.role` / custom enum or check constraint `('admin', 'worker', 'user')` and RLS policies):
1. **`admin`** — Full administrative control over workspace settings, users, role assignments, projects, and storage resources.
2. **`worker`** — Operational access to assigned projects, task execution, and authorized file uploads/management.
3. **`user`** — Standard client/member access scoped strictly to their own permitted projects, records, and files.

- Enforce role permissions **both** at the database layer (Supabase RLS policies) **and** in server-side route/action guards—never rely solely on hiding UI buttons on the client.

---

## 6. Code Quality & Security Guardrails
- Never expose `SUPABASE_SERVICE_ROLE_KEY` or other secrets to client components or `NEXT_PUBLIC_*` environment variables.
- Validate all inputs on the server before writing to PostgreSQL or Storage.
- Keep components modular, readable, and strictly in `.js`/`.jsx`.
