# FYND — ADMINISTRATOR AND SUPPORT OPERATIONS PROCEDURE

**Version:** 1.0
**Status:** INTERNAL — NOT FOR PUBLICATION
**Audience:** Founder / future support staff
**Covers:** admin access, user-support workflows, impersonation rules, and operational records.

---

## 1. Purpose

Define how FYND administrators access the platform, handle user support requests, and the rules that keep admin power accountable.

## 2. Administrator access

- Admin routes are gated by JWT + `ADMIN_EMAILS` env allowlist — **fail-closed**: if unset, admin access is denied.
- Only named founder email(s) belong in `ADMIN_EMAILS`; keep the list minimal (see `FYND-ACCESS-CONTROL-AND-SECURITY-POLICY.md`).
- No shared admin accounts; each admin uses their own identity.
- Admin JWT secret rotation follows the secrets procedure.

## 3. What administrators can do (verified capability areas)

- View platform stats, users, revenue/transaction records.
- Manage stores/vendors (deactivate, strip contact fields).
- **Moderate via the moderation module**: suspend/unsuspend users (`suspendedAt`/`suspensionReason`), hide/restore reviews, archive/restore listings and creator posts, resolve reports and appeals — see `FYND-CONTENT-MODERATION-PROCEDURE.md`.
- Process privacy/erasure requests — see `FYND-DATA-SUBJECT-REQUEST-PROCEDURE.md`.

## 4. Support workflows

### 4.1 Account help
- Password/login issues → guide self-service reset; never ask for or store passwords.
- Account deletion → point to in-app Account settings deletion; assist only if user cannot self-serve (then follow DSR procedure with identity verification).
- Email verification problems → resend from account page; check Resend delivery once configured.

### 4.2 Listing/vendor issues
- Incorrect listings → request correction; remove if misleading (ToS §6/§8).
- Store verification questions → follow vendor verification flow; never mark verified without completing checks.

### 4.3 Safety reports
- Route to moderation procedure immediately; safety escalations same-day.

## 5. Hard rules for administrators

1. **No impersonation.** Admins must not log in as, message, or act on behalf of a user account. Support actions go through admin tooling, not user sessions.
2. **No browsing user private data** beyond what a support task requires; never export user data to personal devices or third parties.
3. **No sharing credentials** — env secrets, DB access, provider dashboards are founder-only.
4. **Log privileged actions** — every admin mutation (deactivation, deletion, moderation) recorded with admin identity, timestamp, reason.
5. **Privacy requests are not support tickets** — they follow the DSR procedure with identity verification and register logging.
6. **Conflicts:** if a support request involves the admin's own account/data, escalate to counsel rather than self-handle.

## 6. Records

- Privacy Request Register, Breach Register — per internal policy §9.
- Moderation actions are persisted by the moderation module (action types incl. suspend/unsuspend, review hide/restore/remove, content archive/restore, appeal outcomes) — confirm export/retention covers the Moderation Register requirement **[VERIFY]**.
- Admin action log: date, admin, action, target, reason — covered where the moderation module records actor identity **[VERIFY actor attribution before relying on it]**.

## 7. Service expectations (interim, founder-only)

- Safety escalations: same day.
- Privacy requests: acknowledge ≤2 business days (confirm statutory deadline — DSR procedure).
- General support: best effort; publish SLA only after counsel approves wording.

## 8. Open items

- [ ] Publish support contact (D-09).
- [ ] Decide whether admin actions need a dedicated audit-log table in the DB.
- [ ] Define support hours/coverage once any staff are added.
- [ ] Template responses for common requests (verification, deletion, reporting) — draft after contacts are published.
