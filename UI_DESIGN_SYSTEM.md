# ProjectVault — UI Design System (Midnight Indigo + Electric Violet)

## 1. Visual Identity & Color Tokens

ProjectVault uses the **Midnight Indigo + Electric Violet** SaaS visual system with **zero green primary theme**.

### Dark Theme (Default — `data-theme="dark"`)

| Token | CSS Variable | Hex / Value | Usage |
|---|---|---|---|
| Midnight Navy | `--pv-night` | `#0B1020` | Primary page canvas |
| Deep Navy Surface | `--pv-deep` | `#111A2E` | Secondary sections, inputs, sidebars |
| Dashboard Canvas | `--pv-board` | `#0D1426` | Authenticated workspace background |
| Card Surface | `--pv-panel` | `#141F38` | Dashboard cards & tables |
| Elevated Surface | `--pv-raised` | `#1B294A` | Modals, drawers, hover surfaces |
| Electric Violet | `--pv-electric` | `#7C3AED` | Primary buttons, active tabs, primary chart series |
| Lavender | `--pv-glow` | `#A78BFA` | Soft highlights, links, borders, icon accents |
| Cyan Accent | `--pv-aqua` | `#22D3EE` | Secondary highlights, approved/completed states |
| Ice White | `--pv-frost` | `#F4F6FB` | Primary headings & body copy |
| Muted Text | `--pv-mist` | `#94A3B8` | Labels, metadata, helper copy |
| Warning Amber | `--pv-warn` | `#F5B544` | Pending & revision states |
| Danger Rose | `--pv-danger` | `#FB7185` | Rejected, overdue, suspended, destructive actions |

### Light Theme (`data-theme="light"`)

| Token | Value | Usage |
|---|---|---|
| Ice White Canvas (`--pv-night`) | `#F4F6FB` | Public & landing background |
| Workspace Canvas (`--pv-board`) | `#EEF2FA` | Dashboard main content area |
| Pure White Cards (`--pv-panel`) | `#FFFFFF` | Cards, forms, tables, modals |
| Midnight Navy Text (`--pv-frost`) | `#0B1020` | High-contrast primary typography |
| Deep Slate Muted (`--pv-mist`) | `#475569` | Secondary copy (WCAG AA compliant) |
| Electric Violet (`--pv-electric`) | `#7C3AED` | Consistent primary brand accent |
| Persistent Midnight Slate Sidebar | `#111A2E → #0B1020` | Dark navigation sidebar retained in both themes |

Theme selection persists via a non-sensitive first-party cookie (`pv_theme`) — keeping browser `localStorage` and `sessionStorage` completely empty.

---

## 2. Typography

- **Display / Headings**: `Sora Variable` (self-hosted in `public/fonts/sora-*.woff2`)
- **Body / UI**: `Manrope Variable` (self-hosted in `public/fonts/manrope-*.woff2`)
- Zero external font network calls at build time or runtime.

---

## 3. Reusable Component Kit (`components/ui/` & `components/dashboard/`)

- **Actions & Controls**: `Button`, `ThemeToggle`, `SearchBar`, `FilterDropdown`, `Tabs`, `Pagination` (+ `usePagination` hook)
- **Form Primitives**: `FormField`, `Checkbox`, `Input`, `Select`, `Textarea`, `FileUpload`
- **Overlays**: `Modal` (focus-trapped, ref-stable `onClose`), `Drawer` (slide-over right/left), `ConfirmationDialog`, `Tooltip`
- **Data Display**: `Badge`, `StatusBadge`, `Avatar` / `AvatarStack`, `ProgressBar`, `DataTable` (desktop table + mobile card list + built-in pagination), `DashboardCard`, `AnalyticsCard`, `ChartContainer`, `StatCard` / `StatGrid`, `ActivityTimeline`
- **Charts (`components/charts/Charts.jsx`)**: `AreaChart`, `BarChart`, `DonutChart`, `RadialGauge`
- **Feedback & States**: `LoadingSkeleton`, `EmptyState`, `ErrorState`, Sonner `Toaster` (zero native `alert`/`confirm`/`prompt`)
- **Motion & Effects**: Framer Motion transitions, `Reveal`, `Stagger`, `AnimatedCounter`, `PageTransition`, `TiltCard`, `CursorGlow`, `ClickRipple`, `AmbientBackground` — all honoring `prefers-reduced-motion`.
