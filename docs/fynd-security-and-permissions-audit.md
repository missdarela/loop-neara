# FYND — Security & Permissions Audit

Consolidated security posture across all audits (Day 4.6 deep-dive +
this master sweep). Read-only findings; severities mirror prior
conventions (P0 critical … P3 low).

## Verified strong (high confidence, tested)

- **Auth:** JWT-bound identity everywhere; password hashing via
  bcryptjs; Google id_token server-verified; registration/login
  reject cleanly (401/409); anonymous guards verified e2e.
- **Mass assignment:** global `ValidationPipe(whitelist,
  forbidNonWhitelisted)` — forged `customerId`/`status`/role fields
  400 (live-verified).
- **Ownership:** every write path resolves ownership server-side —
  foreign review edit/delete 404, foreign reply 403, foreign
  conversation 403/404, foreign store/listing 404, notification
  actions recipient-scoped.
- **Uniqueness at DB level:** review-per-customer-per-store,
  reply-per-review, report-per-reporter-per-target, notification
  dedupeKey — all `@@unique`/unique-index enforced with P2002 mapping.
- **Race handling:** P2025 → 404 on edit/delete races; transactions
  on review create (+notify) and update (+revision).
- **Rate limiting:** global throttler + per-user-keyed guard + route
  budgets (comments 20/min, unread-count 120/min — e2e-verified).
- **Privacy serialization:** public review payload exposes
  displayName||username||name — never email/phone/userId; reporter
  never exposed; saved items private; hidden locations don't leak
  coordinates (LocationVisibility).
- **Location privacy:** EXACT/GENERAL/HIDDEN respected publicly.
- **Suspended-vendor enforcement:** reviews 404, reply write-paths
  403, dashboard banner (Day 4.7 + 4.8 e2e).
- **CORS:** explicit allowlist, credentials-aware.

## Security gaps (new, this audit)

| Sev | Finding |
|---|---|
| P1 | **No password recovery** — one forgotten password = permanent lockout; no revocation path for compromised credentials either. |
| P1 | **No account deletion** — GDPR erasure impossible; also a support-trap. |
| P2 | **No email verification at registration** — accounts can be opened on anyone's email; enables impersonation + poisons future notification email. |
| P2 | **JWT has no server revocation** — logout/“delete” is client-side; a leaked token is valid until exp (`JWT_EXPIRES_IN`). |
| P2 | **No security headers (helmet)** — API serves default Express headers; no CSP/HSTS anywhere (frontend or API). |
| P2 | **Admin surface design undefined** — when Admin ships it must not share the shopper JWT surface without role claims; add `User.role` + separate guard now in design. |
| P3 | **No monitoring/error tracking** — silent failure modes invisible in prod (notify loss already once burned, Day 4.6). |
| P3 | **`RESEND_API_KEY` unset in dev** — acceptable; verify the production path before launch (prod throws ServiceUnavailable — good). |
| P3 | **Reports write-only** — attackers can spam reports with no consumer-side cap visibility (reporter dedupe exists; no throttling evidence specific to reports). |
| P3 | **video-posts live API surface** — an orphaned module still exposes write endpoints; unauthenticated calls are guarded, but the dead surface should be retired to shrink attack area. |
| P3 | **Dev JWT secret + credentials in `.env`** — dev-only values, correctly gitignored; ensure distinct secrets for any deployed env. |
| Info | **Comment/report moderation data** — HIDDEN/REMOVED enforced on reads; no leakage paths found. |
| Info | **Engagement dedupe/notifications** — no self-notifications; dedupeKey prevents double-alerts. |

## Permissions matrix (verified)

| Actor | Can do | Verified boundary |
|---|---|---|
| Anonymous | browse public store/listing/feed/search | all writes 401; protected routes redirect |
| Shopper | review/react/comment/save/report/message | cannot reply (403), cannot vendor APIs (404), cannot touch foreign rows (404) |
| Creator | shopper + posts/media/followers | posts owner-only; cannot vendor endpoints |
| Vendor | shopper + stores/listings/replies/messages | own stores only (404 cross-vendor); suspended → write-paths blocked |
| Admin | — | **role does not exist** |
