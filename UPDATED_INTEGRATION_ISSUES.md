# Updated Integration Issues (after Phase 2)

Status key: ✅ resolved & verified here · 🟡 resolved but only mock/PGlite-verified · ❌ open · ⚠️ decision needed

| ID | Sev | Issue | Status | Notes |
|---|---|---|---|---|
| C-1 | Critical | UI not wired to API/DB (pages use `lib/mock-data.js`; writes call `demoAction`) | ❌ | Phase 3 |
| C-2 | Critical | Nothing run against a real Supabase | ❌ | Needs credentials. Build/lint/tests now run; DB logic covered on PGlite only |
| C-3 | High | Two auth/Supabase layers | 🟡 | Unified; real-session path untested |
| C-4 | High | API/DB vocabulary ≠ UI vocabulary | ❌ | Adapter needed; 4 contract tests encode it |
| C-5 | High | Backend written for migrations 1–28; unused RPCs/columns from 29–37 | ❌ | Services still do non-atomic multi-step writes |
| C-6 | High | Supervisor account creation, public department list, auth rate limits | ❌ | Registration reads departments via service role (works only with real Supabase) |
| C-7 | Medium | Features without DB support: contact form, evaluation draft | ⚠️ | Contact: add table + policy (new migration 038) or mark unsupported |
| C-8 | Medium | Proposal upload separate from `POST /projects`; >4 MB signed uploads | ❌ | Phase 3/5 |
| C-9 | Medium | Invite-by-email vs registration number | ❌ | RPC `find_student_by_email` exists, not called |
| C-10 | High | Stale scaffold in DB zip | ✅ | Excluded |
| C-11 | Medium | Conflicting package.json/lockfile | ✅ | `npm ci` verified |
| C-12 | Medium | Triplicated `supabase/` | ✅ | 37 migrations, byte-verified |
| C-13 | Low | `.env.example` ignored by git | ✅ | |
| C-14 | Low | Divergent `.env.example` | ✅ | Matches code |
| S-1 | High | No route protection | 🟡 | 307 redirects verified; with live session untested |
| S-2 | Medium | Missing security headers | ✅ | Observed live. CSP keeps `script-src 'unsafe-inline'` (Next bootstrap scripts); nonce CSP is a hardening item |
| S-3 | Medium | Sign-out link | 🟡 | `SignOutButton` + `logoutAction`, mock-tested |
| S-4 | Medium | Min password length 6 vs 8 | 🟡 | `config.toml` sets 8; **must also be set on the hosted project** |
| S-5 | Low | Registration-number enumeration; per-instance rate limit | ❌ | |
| S-6 | Info | Server-side file magic-byte check | ❌ | Not verified |
| S-7 | High | Service role server-only | ✅ | Static audit S02 passes; only `lib/supabase/admin.js` references it; guarded by `server-only` |
| N-1 | Medium | `qa:smoke` encodes pre-auth behaviour (dashboards open) | ❌ | Must be rewritten for auth |
| N-2 | Medium | `qa:e2e` (Playwright) unrun, dependency not installed | ❌ | Needs browser + real stack |
| N-3 | Low | npm peer-dependency override warnings on install | ❌ | Cosmetic; install/lint OK |
| N-4 | Medium | Contact form posts nowhere real; docs claim `/api/contact` not implemented | ❌ | See C-7 |
| N-5 | Medium | CSRF protection for cookie-authenticated API unverified | ❌ | Phase 4 |
| N-6 | Low | QA `.env.example` copy (`files/_.env.example`) not used | ✅ | Superseded |
| BUG-001..004 | High/Med | Enum mismatches | ❌ | = C-4 |
| BUG-010 | Low | `a@b..com` accepted by email pattern | ❌ | Verified this session: auth's `EMAIL_RE` in `lib/auth/validation.js` also accepts it. Supabase Auth is the real gate; tighten the regex in Phase 3 |
| BUG-012 | Low | `formatDate("not-a-date")` throws | ❌ | Fix with adapter |
| BUG-014 | Low | Remember-me no effect | 🟡 | Now wired to session-only cookies; untested live |
