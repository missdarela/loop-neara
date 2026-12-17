# FYND — P0 DATA PROTECTION IMPLEMENTATION REPORT

**Scope:** the P0 gaps from `FYND-TECHNICAL-DATA-PROTECTION-AUDIT.md` — mandatory 18+ declaration, secure account deletion/anonymisation, and account email verification via Resend.
**Status:** all three implemented and tested against the live dev stack. **Not launch-ready** — Resend delivery is configuration-pending (no sending domain/`RESEND_API_KEY` yet); see "Remaining blockers".

---

## 1. What was built

### 1.1 Mandatory 18+ age declaration

| Layer | Behaviour |
|---|---|
| Schema | `User.ageConfirmedAt DateTime?`, `User.ageDeclarationVersion String?` — server-stamped only. No DOB, no ID documents. Migration `20261214174952_age_declaration_and_account_anonymisation`. |
| Email/password register | `RegisterDto.ageConfirmed` must be literally `true` (`@Equals(true)` → 400 otherwise). Server sets `ageConfirmedAt = now()` + `ageDeclarationVersion = '18-plus-v1'`. |
| Google OAuth register | `GoogleAuthDto.ageConfirmed` required `true` on the account-creating call. `requiresIntent` flow unchanged — client re-posts idToken + intent + ageConfirmed. |
| Existing accounts | `ageConfirmedAt = null` → every `JwtAuthGuard` route returns **403 `{ code: 'AGE_CONFIRMATION_REQUIRED' }`** except `@SkipAgeConfirmation()` routes. Nothing is backfilled. |
| Re-confirmation | `POST /api/users/me/age-confirmation` — idempotent, server-stamped. |
| Exemptions | `GET /auth/me`, `GET /users/me`, `POST /users/me/age-confirmation`, `DELETE /users/me`. Admin routes not age-gated. |
| Frontend | Unchecked-by-default checkbox "I confirm that I am 18 years or older." in RegisterForm (email + Google flows); `AgeConfirmationGate` overlay for undeclared sessions. |

### 1.2 Account deletion / anonymisation

`DELETE /api/users/me` — body `{ confirmEmail, password? }`.

**Verification:** `confirmEmail` must match the account email; `password` required when the account has a password hash; Google-only accounts verify by email match. Idempotent on repeat calls.

**What happens:**
1. Best-effort Cloudinary cleanup of every owned `public_id` (avatar, store logos/covers, listing media, creator post media, onboarding-draft assets) — failures warn-logged, never block erasure.
2. One transaction: sent messages hard-deleted; participation/reports/blocks cleared; comments soft-deleted; authored reviews hard-deleted; reactions/likes/saves/follows/notifications/interests/pending verification tokens removed; creator profile+posts deleted; onboarding draft deleted; stores deactivated + contact fields stripped; listings `ARCHIVED`; user row anonymised (email → `deleted-{id}@anonymised.fynd.invalid`, username/displayName/bio/password cleared, `deletedAt` stamped, declaration retained). Pending `EmailVerificationToken`s now also deleted.
3. `JwtStrategy` rejects `deletedAt` users → all outstanding JWTs die on next request.

**Frontend:** `DeleteAccountSection` in Account settings — two-step confirm (email + optional password), then logout.

### 1.3 Account email verification (Resend)

| Layer | Behaviour |
|---|---|
| Schema | `User.emailVerifiedAt DateTime?` + `EmailVerificationToken` model (SHA-256 `tokenHash` only, `expiresAt`, `verifiedAt`, cascade on user). Migration `20261214181726_email_verification`. |
| Token | 256-bit `crypto.randomBytes(32)`; only the hash is stored; **24 h TTL**; single-use; issuing a new token deletes all pending ones. |
| Register | Email/password signup creates the token and emails `${FRONTEND_URL}/verify-email?token=…` via `MailService.sendAccountVerificationEmail`. Delivery failure never blocks signup — the session is returned and the user can resend; the undelivered token is rolled back. Response may include `devVerificationToken` **only** in dev without `RESEND_API_KEY`. |
| Google OAuth | `verifyGoogleIdToken` already rejects `email_verified !== true`. New Google accounts get `emailVerifiedAt = now()`; existing unverified accounts that sign in via Google are stamped verified (Google attests the email) — no second email sent. |
| Confirm | `POST /api/auth/email-verification/confirm` `{ token }` — public (token is the credential), 60/min throttle, generic 400 on invalid/expired/reused. On success: token `verifiedAt` stamped, `user.emailVerifiedAt` set (server-side), all other pending tokens burned. |
| Resend | `POST /api/auth/email-verification/resend` — JWT-guarded, **5/min per user**, returns `{ status: 'sent' \| 'already-verified' }`. |
| Publishing gate | `@RequireVerifiedEmail()` metadata enforced inside `JwtAuthGuard` → 403 `{ code: 'EMAIL_VERIFICATION_REQUIRED' }` on: `POST /vendors`, `POST /vendors/onboarding/draft/complete`, `POST /vendors/me/stores`, `POST /listings`, `PATCH /listings/:id`, `POST /listings/:id/videos`, `POST /listings/:id/images`, `POST /creators/activate`, `PATCH /creators/me`, `POST /creators/me/posts`, `POST /creators/me/posts/:id/media`, `POST /creators/me/posts/:id/publish`. Browsing, messaging, saves, comments and account self-service remain available unverified. |
| Frontend | `/verify-email?token=…` page (success / invalid-or-expired states, refreshes session); `EmailVerificationSection` on the account hub shows while `emailVerifiedAt` is null with a resend button and status feedback. |

**Resend configuration (existing integration reused — no new env vars needed):**
- `RESEND_API_KEY` — absent in dev → `MailService` logs the link and returns; in production it throws `ServiceUnavailableException` (503) rather than pretending delivery.
- `MAIL_FROM` — defaults to `onboarding@resend.dev` (Resend test sender); production needs a verified domain sender, e.g. `MAIL_FROM="FYND <no-reply@fynd.example>"`.
- `MAIL_FROM_NAME` — defaults `FYND`.
- `FRONTEND_URL` — builds the verify link.

**Domain/DNS requirement (founder action):** purchase/verify a sending domain in Resend and add the SPF/DKIM DNS records Resend issues; until then only `onboarding@resend.dev` test delivery works and only to the Resend account owner's email — **production email delivery is NOT claimed working**.

---

## 2. API endpoints added or modified

| Endpoint | Change |
|---|---|
| `POST /api/auth/register` | Requires `ageConfirmed: true`; issues verification email; may return `devVerificationToken` (dev only) |
| `POST /api/auth/google` | Requires `ageConfirmed` on new accounts; stamps `emailVerifiedAt` from Google's verified claim |
| `POST /api/auth/email-verification/confirm` | **New** — public token redemption |
| `POST /api/auth/email-verification/resend` | **New** — authenticated resend, throttled |
| `GET /api/auth/me`, `GET /api/users/me` | Now include `ageConfirmedAt`, `emailVerifiedAt` |
| `POST /api/users/me/age-confirmation` | **New (prior task)** |
| `DELETE /api/users/me` | **New (prior task)** — now also clears email-verification tokens |
| Publishing routes listed in §1.3 | Now return 403 `EMAIL_VERIFICATION_REQUIRED` for unverified users |

## 3. Schema changes & migrations

- `20261214174952_age_declaration_and_account_anonymisation` — `User.ageConfirmedAt`, `User.ageDeclarationVersion`, `User.deletedAt`.
- `20261214181726_email_verification` — `User.emailVerifiedAt`, new `EmailVerificationToken` model.

## 4. Existing-account handling

- **Age:** undeclared accounts are gated (403) until they confirm via the in-app gate — never silently stamped.
- **Email:** all pre-existing accounts have `emailVerifiedAt = null` → they see the verification card and must verify before publishing. Legacy fixture/test accounts are stamped directly. There is **no grandfathering** — deliberate, since the PP describes verification as required for publishing.

## 5. Security considerations

- Declaration timestamp/version and `emailVerifiedAt` are server-stamped only; clients cannot supply them.
- Verification tokens: 256-bit, SHA-256 hashed at rest, single-use, 24 h expiry, rotated on resend, generic error responses (no account enumeration), throttled (60/min confirm anonymous per-IP, 5/min resend per-user).
- Google path trusts only `email_verified === true` after signature/audience verification.
- Gates live in `JwtAuthGuard` against freshly-loaded user state — bypassing the frontend is impossible; verifying email unlocks publishing on the next request.
- Deletion kills sessions via the per-request `deletedAt` check; verification tokens are purged during anonymisation.

## 6. Data retained or anonymised on deletion

Unchanged from §1.2, plus: pending `EmailVerificationToken` rows are deleted; verified-token audit rows are removed with them (they contain only hashes anyway). Archived listings/comments and deactivated store rows are retained pending founder+lawyer retention decisions — see `FYND-PRIVACY-RECONCILIATION.md` F12.

## 7. Tests executed and results

| Suite | Result |
|---|---|
| Backend `tsc --noEmit` | Clean |
| Backend `jest` (full) | **424 tests** — auth (49) + users (11) + email-verification service (12) + guard (8) + rest; final full run below |
| Frontend `tsc --noEmit` | Clean |
| Frontend `eslint` (changed files) | Clean |
| Frontend `vitest run` | **167/167 pass** |
| Playwright `email-verification.spec.ts` | **6/6 × desktop + tablet + mobile = 18/18 pass** |
| Playwright `p0-data-protection.spec.ts` | **9/9 × 3 projects = 27/27 pass** |
| Playwright `day4-batchA.spec.ts` (desktop regression) | 14/18 — 4 failures are a **pre-existing** strict-mode collision between the `Next` wizard button and the Next.js dev-tools button (dev server on :3000); all API-level listing tests passed |
| Live smoke | register → 201 + `devVerificationToken` + `emailVerifiedAt: null`; confirm → verified |
| `next build` | **NOT run** — `next dev` live on :3000; AGENTS.md forbids concurrent build |

New/updated test files: `email-verification.service.spec.ts`, `jwt-auth.guard.spec.ts` (verified-email cases), `auth.service.spec.ts` (Google verify stamping, register issuance, delivery-failure resilience), `auth-enforcement.spec.ts` (public-mutation whitelist), `users.service.spec.ts` (token cleanup), `e2e/email-verification.spec.ts`, `e2e/global-setup.ts` (fixtures now verify via devToken).

## 8. Known limitations

1. **Resend delivery unproven** — no `RESEND_API_KEY`, no verified sending domain. Dev/test path logs links; production throws 503 until configured. Do not claim email works until a real send is verified.
2. **`onboarding@resend.dev`** only delivers to the Resend account owner's address — not usable for real users.
3. **Cloudinary orphan risk** on best-effort delete failure (sweep job still P2).
4. **Archived listings/comments retained** — retention periods need founder+lawyer approval (F12).
5. **Google-only account deletion** verifies by email match only.
6. **No email-change flow** — if email editing is added later, `emailVerifiedAt` must reset and re-verify.
7. **Anonymised email domain** `anonymised.fynd.invalid` is a placeholder (F13).
8. **Production build not verified** (dev-server constraint).
9. Age gate covers all `JwtAuthGuard` routes; verified-email gate covers only the publishing routes listed — messaging/engagement intentionally stay open unverified.

## 9. Feature status

| Feature | Status |
|---|---|
| 18+ age declaration | **IMPLEMENTED AND TESTED** |
| Account deletion/anonymisation | **IMPLEMENTED AND TESTED** (retention questions deferred) |
| Email verification code + gates | **IMPLEMENTED AND TESTED** |
| Resend production delivery | **IMPLEMENTED BUT CONFIGURATION PENDING** — needs API key + verified sending domain + DNS |

## 10. Remaining launch blockers

- Resend: API key, verified domain, DNS records, `MAIL_FROM` sender, real delivery test.
- Founder confirmations F1–F15 in `FYND-PRIVACY-RECONCILIATION.md` (hosting/DB/backups/Cloudinary/contacts/retention).
- P1: email verification now exists for accounts — consider wiring the same for vendor **store contact** email UX coherence; security headers + `trust proxy`; production `next build`.
- P2: orphaned-media sweep, retention/purge jobs, message delete/edit decision.
