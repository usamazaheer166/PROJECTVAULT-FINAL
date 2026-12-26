# ProjectVault - Authentication Security Report

| Threat | Mitigation | Evidence |
|---|---|---|
| Self-assigned privilege at sign-up | No role field in UI; server sends only `full_name` as metadata; DB trigger forces `user`; extra `role` input ignored | tests #1, #15 (request body inspected) |
| Privilege escalation via profile update | Only `full_name`/`phone` sent; DB column GRANTs + guard trigger reject `role` | test #16 (direct `role` update denied with 42501 in mock) |
| Unauthorized privileged provisioning | Caller re-verified as active admin from DB; students/supervisors/suspended admins/anonymous rejected; role change via audited RPC under the admin's session; rollback on failure | tests #15 |
| Route access by URL | proxy + layout `requireRole` + RLS; wrong role redirected | integration role matrix |
| Stale access after logout/suspension | `signOut()` revokes refresh token; reset signs out globally; proxy checks `account_status` each request; `no-store` on protected responses | integration #8/#20 |
| Open redirect | `sanitizeNext` (rejects `//`, schemes, backslashes, encoded forms, control chars, auth pages) + role check in `resolvePostLoginPath`; `/auth/confirm` sanitizes `next` | unit #18, integration |
| Account enumeration | Neutral registration and forgot-password responses; login uses one generic message | tests #2, #4, #7 |
| Service-role exposure | `server-only` import guard; only server files import it; no `NEXT_PUBLIC` use | grep audit + bundle scan test |
| Token storage | Cookie sessions via `@supabase/ssr`; no manual localStorage | code review |
| Fake password reset | Password actually updated via `updateUser`; verified in mock state | test #8 |
| Trusting cookie contents | Server components use `getUser()` (validated by Supabase); proxy uses `getClaims()` only as first gate | design |
| Input abuse | Shared validators server-side (email, 8-72 char password with letter+digit, UUID department, registration pattern, phone) | unit tests |
| Half-provisioned accounts | Delete Auth user if profile write fails | code review (not fault-injected) |

**Found and fixed during testing:** the proxy initially compared a database role with a URL-segment role, redirecting authenticated users in a loop; the HTTP role-matrix test caught it before delivery.

**Residual risks:** see "Known limitations" in `AUTH_HANDOFF.md` (mock-only verification, no CAPTCHA, access-token lifetime after suspension, SMTP not configured/tested, registration-number existence disclosure, `getClaims` falls back to a network `getUser` for HS256-signed projects).
