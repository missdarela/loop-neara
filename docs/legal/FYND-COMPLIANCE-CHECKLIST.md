# FYND — OUTSTANDING COMPLIANCE CHECKLIST

**Version:** 1.0 — Phase 6
**Status:** INTERNAL — NOT FOR PUBLICATION
**Purpose:** everything still standing between the current drafts and a lawful public launch. Grouped by owner. Cross-references: `FYND-FOUNDER-DECISION-REGISTER.md` (D-xx), `FYND-LAWYER-REVIEW-CHECKLIST.md`, `FYND-P0-IMPLEMENTATION-REPORT.md`.

---

## 1. Legal review (BLOCKING)

- [ ] Engage Nigerian-qualified data-protection/tech lawyer; hand over full legal pack + checklist.
- [ ] Obtain written review of ToS v1.3 and PP v1.3.
- [ ] Resolve all `[STATUTE?]` items: NDPC registration, DPO, DPIA, breach duties, DSR timelines, transfer mechanisms.
- [ ] Get ruling on founder personal liability / incorporation timing (D-14).
- [ ] Get ruling on age-assurance sufficiency for adult-only service (D-17).
- [ ] Record review outcomes in `FYND-LEGAL-REVIEW-RECORD.md` §4.

## 2. Founder information (BLOCKING — D-01…D-14)

- [ ] Entity name, privacy contact, support contact, legal-notices contact, copyright contact + postal address, business address.
- [ ] Confirm hosting (frontend/backend/DB) providers + regions; add to provider register.
- [ ] Arrange + document backups (frequency, retention, region, restore test).
- [ ] Cloudinary region + DPA status.
- [ ] Confirm no analytics/ads/error-monitoring in use.
- [ ] Approve retention periods in the retention schedule.

## 3. Technical configuration (BLOCKING for email)

- [ ] Resend: API key, verified sending domain, SPF/DKIM DNS, `MAIL_FROM`, real delivery test (D-10).
- [ ] Set env vars on production; verify prod 503 behaviour is acceptable until then.
- [ ] Run production `next build` once dev server is stopped (P0 report §10).

## 4. Engineering backlog (pre-launch recommended)

- [ ] Security headers (helmet) + `trust proxy` (P1).
- [ ] JWT storage decision — localStorage vs httpOnly cookie (P1).
- [ ] Orphaned-media sweep + retention purge jobs for archived listings, comments, notifications, onboarding drafts (P2 — retention schedule §3).
- [ ] Message delete/edit decision (P2).
- [ ] Optional: self-service data export for portability (D-18).
- [ ] Optional: admin action audit log (D-19).

## 5. Operational adoption (founder must actually do these)

- [ ] Adopt privacy-request procedure; create the Privacy Request Register.
- [ ] Adopt breach procedure; create the Breach Register; save NDPC contact details once confirmed.
- [ ] Adopt moderation rota (weekly report-queue check minimum).
- [ ] Complete provider register rows as providers are confirmed; review DPAs.
- [ ] Schedule first backup restore drill before launch.
- [ ] Enable 2FA on all provider dashboards.
- [ ] Keep `ADMIN_EMAILS` minimal; quarterly access review.

## 6. Publication steps (only after §1–§3 clear)

- [ ] Replace every `[CONFIRM BEFORE PUBLICATION]` and "To be provided" placeholder in ToS/PP.
- [ ] Bump document versions post-counsel-edits; set Effective Date.
- [ ] Publish ToS + PP at stable URLs; wire footer/in-app links (ToS §21 placeholder URL).
- [ ] Keep internal docs out of the app and any public repo pages.
- [ ] Founder sign-off recorded in `FYND-LEGAL-REVIEW-RECORD.md`.

## 7. Explicitly NOT yet done (do not claim)

- No legal approval exists for any document.
- No NDPC registration, DPO appointment, DPIA, or breach-notification compliance has been established.
- Resend delivery is unproven (no domain/keys).
- Backups are unverified — no restore has ever been tested.
- No hosting provider is confirmed.
