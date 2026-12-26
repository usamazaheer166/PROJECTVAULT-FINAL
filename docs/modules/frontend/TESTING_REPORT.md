# ProjectVault Cloud 1 — Testing, Build and Known Issues

## Environment
Linux sandbox, Node 22, Next.js 16.5.1 production build (`next build` + `next start`), headless Chromium (`@sparticuz/chromium` via puppeteer-core). No real mobile devices, Safari or Firefox were available.

## Build report
- `npm install`: succeeded (reinstalled for Linux; Windows-built `node_modules` was discarded).
- `npm run lint` (`eslint .`): **clean, 0 errors, 0 warnings.**
- `npm run build`: **succeeded**, 32 pages generated (static, plus dynamic `[id]` routes).
- `npm run dev` was not run separately; testing used the production server.

## Route and layout sweep
All 32 routes (plus an unknown dashboard id and an unknown URL) loaded at **1440, 1280, 1024, 768, 390 and 360 px**. Results of the final sweep after all code changes:
- Horizontal overflow: **none** at any width (measured with `scrollWidth - clientWidth`).
- Console errors / page errors: **none**. The only logged error is the expected 404 for the deliberately missing URL.
- HTTP status 200 for every real route.

## Interaction tests (scripted)
Passed: public navbar route links, new page starts at top, active nav state, ripple spawn + cleanup, reduced-motion disables ripple, login/register/forgot/contact validation and success states, password show/hide, no public role selection on register, honest "not connected" messages, project search + status filter + card/table toggle, modal open/Escape close, proposal approve confirmation + "preview only" toast, reject requires comment, evaluation total (75/100 for the first mock project), admin role filter, staged assignment counter, notification dropdown, breadcrumb and sidebar active state on detail pages, mobile dashboard drawer and public mobile menu (navigate + close), direct URL load and refresh.

Run in the last cycle: sweeps at all six widths and the interaction suite. Two scripted checks did not pass **in the automated browser**:
1. *Cursor glow.* Headless Chromium reports no fine pointer, so the component disables itself by design. With `matchMedia('(pointer: fine)')` stubbed it tracked the pointer correctly (positions eased toward the cursor, opacity 1). Not verified on a real mouse.
2. *Dashboard preview role switch.* With a 0.9–1.2 s wait the DOM was sometimes still on the previous role; with 3.5 s it switched correctly for all three roles. This is software-rendering slowness (heavy backdrop blur), not a logic error, but it means the transition may feel sluggish on low-end hardware.

## Visual review
Screenshots reviewed by eye: home hero, student dashboard (1440 and 390), admin dashboard, login, how-it-works (1440 and 390). Issues found and fixed: timeline layout collapse on desktop, admin stat-row grid, chart axis ticks, donut legend overflow. The final admin dashboard and login layouts were not re-viewed after the last fixes.

## Not tested
Real devices, Safari/Firefox, screen readers, keyboard-only walkthrough of every page (focus management in modals and the drawer is implemented but only spot-checked), Lighthouse/performance profiling, Vercel deployment.

## Known issues
- Faint horizontal lines can appear inside glass cards where the drifting background grid shows through the blur (cosmetic).
- Stat cards are single-column at 390 px (two-column from 420 px); acceptable but long.
- Sample data only; nothing persists (by design for Cloud 1).
- Dashboards are unauthenticated until the auth agent adds guards.
- `useSearchParams` wrapper requires Suspense (documented in the handoff).
