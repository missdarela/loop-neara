# FYND — ACCESS CONTROL AND SECURITY POLICY

**Version:** 1.0
**Status:** INTERNAL — NOT FOR PUBLICATION
**Audience:** Founder / anyone granted system access
**Basis:** Verified implementation in `FYND-TECHNICAL-DATA-PROTECTION-AUDIT.md` + P0 report.

---

## 1. Purpose

Define who can access FYND systems and data, how access is authenticated and authorised, and the rules for credentials, secrets and privilege changes.

## 2. Roles and access model

| Role | Who | Access |
|---|---|---|
| Data controller / operator | Founder (unincorporated) | Full — env secrets, hosting, DB, provider dashboards |
| Administrators | `ADMIN_EMAILS` env allowlist (named founder emails only) | Admin API/UI routes — JWT + allowlist, fail-closed |
| Users | Registered accounts | Own data only, via JWT-scoped endpoints |
| Processors | Cloudinary, Resend, Google, OSM, host, DB | Receive only the data their service needs |

**Rule:** no shared accounts; `ADMIN_EMAILS` stays minimal (founder-only until staffing); revisit separation-of-duties if the team grows [LAWYER REVIEW re: DPO].

## 3. Authentication controls [IMPLEMENTED]

- Passwords: bcrypt cost-12; never stored readable, never returned by API.
- Sessions: JWT bearer tokens; user JWTs expire; `deletedAt` users rejected on every request.
- Google sign-in: ID token verified server-side; account linking only on verified email.
- Admin: JWT + `ADMIN_EMAILS` allowlist; fails closed when unset.
- Age gate: undeclared accounts get 403 on all guarded routes until confirmed.
- Verified-email gate: unverified accounts cannot publish (403 `EMAIL_VERIFICATION_REQUIRED`).
- Rate limiting: global throttler + stricter limits on auth/messaging endpoints.
- CORS: restricted to `FRONTEND_URL` allowlist (+localhost in dev only).
- Input: global ValidationPipe whitelist + forbidNonWhitelisted.
- Uploads: MIME + size validation; Cloudinary publicId-based cleanup.

## 4. Secrets management [IMPLEMENTED]

- All secrets in gitignored `.env` files; **zero secrets in tracked files** (verified by scan).
- Required secrets fail fast when missing in production (`requiredSecret` pattern).
- Email verification tokens stored as SHA-256 hashes only; raw token exists only in the email link.

**Secret inventory & rotation:**

| Secret | Location | Rotation trigger |
|---|---|---|
| `JWT_SECRET` | backend env | Suspected compromise; staff change |
| `DATABASE_URL` (incl. credentials) | backend env | Suspected compromise; provider change |
| `RESEND_API_KEY` | backend env | Suspected compromise; before launch enablement |
| `MAIL_FROM` / sending domain | env + Resend dashboard | Domain change |
| Cloudinary API key/secret | backend env | Suspected compromise |
| Google OAuth client secret | backend env | Suspected compromise |
| `ADMIN_EMAILS` | backend env | On any staff/role change |

Rotation procedure: generate new value → update env → redeploy → verify → revoke old. Rotating `JWT_SECRET` invalidates all sessions (communicate if needed).

## 5. Access review

- [ ] Quarterly: confirm `ADMIN_EMAILS` still minimal; confirm env access limited to founder.
- [ ] On any suspected compromise: rotate affected secrets immediately, then complete a breach-procedure review if personal data was exposed (`FYND-DATA-BREACH-RESPONSE-PROCEDURE.md`).
- [ ] Provider dashboard access (Cloudinary, Resend, Google Cloud, host, DB): keep under founder's own accounts; enable 2FA wherever offered [FOUNDER ACTION].

## 6. Known technical gaps (from audit — track in internal policy §5)

- JWT in `localStorage` (XSS-exfiltratable; httpOnly cookie is a P1 decision).
- No helmet/security headers; `trust proxy` unset (P1).
- No session revocation list beyond `deletedAt`/JWT expiry.

## 7. Prohibited

- Never commit secrets, paste them into tickets/chat, or put them in frontend env vars.
- Never grant admin access to shared or personal-non-founder accounts without updating this policy.
- Never use production DB credentials in dev/test environments.
