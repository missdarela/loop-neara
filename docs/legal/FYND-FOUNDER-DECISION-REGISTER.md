# FYND — FOUNDER DECISION REGISTER

**Version:** 1.0 — Phase 6 (Legal & Data Protection Readiness)
**Status:** INTERNAL — NOT FOR PUBLICATION
**Purpose:** single authoritative list of every decision only the founder can make. Nothing here is decided by this document — each item needs an explicit founder answer before launch. Consolidates `FYND-PRIVACY-RECONCILIATION.md` F1–F15 and adds Phase 6 items.

**How to use:** answer each item, record the decision + date in the "Decision" column, then propagate to the affected documents (PP placeholders, provider register, retention schedule, env config).

---

## A. Blocking public launch

| ID | Decision needed | Affects | Status |
|---|---|---|---|
| D-01 | Legal/trading name of the operating entity (currently "founder-operated, unincorporated") | ToS header, PP §2, all contacts | **OPEN** |
| D-02 | Privacy contact email | PP §20, ToS §28, DSR procedure | **OPEN** |
| D-03 | General support contact + legal notices contact | ToS §28, admin/support procedure | **OPEN** |
| D-04 | Copyright infringement contact + postal address | ToS §12.5 (Copyright Act 2022) | **OPEN** |
| D-05 | Business/operating address | PP §20, ToS §28 | **OPEN** |
| D-06 | Frontend hosting provider + region | PP §6.2/§7 placeholder, provider register, transfer assessment | **OPEN** |
| D-07 | Backend hosting provider + region | Same | **OPEN** |
| D-08 | MySQL hosting provider + database region | Same + retention/backup | **OPEN** |
| D-09 | Backup provider/arrangement: frequency, retention, region, restore-test evidence | PP §8, backup procedure, provider register | **OPEN** |
| D-10 | Resend go-live: `RESEND_API_KEY`, verified sending domain, SPF/DKIM DNS, `MAIL_FROM` sender, real delivery test | PP §6.2 accuracy; email verification cannot deliver without it | **OPEN — code ready** |
| D-11 | Cloudinary account region + whether a DPA is available on the plan | Provider register, PP §17 transfers | **OPEN** |
| D-12 | Confirm no analytics/ad/error-monitoring services are in use or planned (none found in code) | PP §3.10–3.11 accuracy | **OPEN** |
| D-13 | Retention periods: approve the proposed values in `FYND-DATA-RETENTION-SCHEDULE.md` (with counsel) | PP §8, internal §7, purge jobs | **OPEN** |
| D-14 | Incorporation timing — affects data-controller identity and personal liability | ToS/PP "operating entity", lawyer review | **OPEN** |

## B. Recommended before launch

| ID | Decision needed | Affects | Status |
|---|---|---|---|
| D-15 | Anonymised-email domain `anonymised.fynd.invalid` — accept placeholder or choose real reserved domain | Implementation detail, PP accuracy | **OPEN** |
| D-16 | Google-only account deletion (email-match only, no password) — accept or require re-auth | Security posture | **OPEN** |
| D-17 | Whether age gate should also cover guest browsing of restricted content | Product/legal (counsel input) | **OPEN — LAWYER** |
| D-18 | Self-service data-export endpoint for portability — build pre-launch or rely on manual export | PP §11.8 promise, DSR procedure | **OPEN** |
| D-19 | Admin action audit-log table in DB | Admin/support procedure §6 | **OPEN** |
| D-20 | Moderation register — dedicated log or reuse report records | Moderation procedure §6 | **OPEN** |

## C. Engineering follow-ups (not founder decisions, tracked for completeness)

- Security headers + `trust proxy` (P1); JWT-in-localStorage decision (P1); message delete/edit (P2); orphaned-media sweep + retention purge jobs (P2); production `next build` verification.

---

**Rule:** a decision is only "made" when recorded here with date + outcome; dependent placeholders stay `[CONFIRM BEFORE PUBLICATION]` until then.
