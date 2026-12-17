# FYND — DATA RETENTION SCHEDULE

**Version:** 1.0
**Status:** INTERNAL — NOT FOR PUBLICATION
**Audience:** Founder / data controller
**Basis:** `FYND-INTERNAL-DATA-PROTECTION-POLICY-REVISED.md` §7, expanded into an operational schedule.
**Legal status:** Proposed periods — **founder + Nigerian counsel must approve before publication or enforcement.** Items marked `[DECISION]` are unresolved.

---

## 1. Purpose

This schedule defines how long each category of personal data is kept, the mechanism that enforces deletion, and the current implementation status. It is the operational counterpart to Privacy Policy §8 (Data Retention).

Retention rule of thumb: keep data only as long as needed for the purpose collected, unless law, security, dispute resolution or backup tails require longer.

## 2. Schedule

| # | Data category | Proposed retention | Deletion / anonymisation mechanism | Status |
|---|---|---|---|---|
| R1 | Account profile (email, username, name, password hash) | Life of account | `DELETE /api/users/me` anonymisation (email → `deleted-{id}@anonymised.fynd.invalid`, identifiers cleared, `deletedAt` stamped) | IMPLEMENTED |
| R2 | 18+ age declaration (`ageConfirmedAt`, `ageDeclarationVersion`) | Life of account record (audit trail) | Retained on anonymised row — declaration proves eligibility was given | IMPLEMENTED |
| R3 | Email verification tokens (`EmailVerificationToken`) | Until expiry + short tail | 24 h TTL index; deleted on issue-rotation, on confirm, and on account deletion | IMPLEMENTED |
| R4 | `emailVerifiedAt` timestamp | Life of account record | Retained on anonymised row (non-identifying) | IMPLEMENTED |
| R5 | Auth JWTs | 24 h–session lifetime; no server-side store | Stateless — die at `exp`; `deletedAt` check kills them on next request | IMPLEMENTED |
| R6 | Messages (1:1 text) | Life of conversation | Sender's messages hard-deleted on account deletion; other party's copies retained | IMPLEMENTED |
| R7 | Published listings | Life of listing; archived on account deletion | `ARCHIVED` status on deletion; media purge after **90 days** `[DECISION]` | PARTIAL — purge job needed |
| R8 | Listing media (Cloudinary) | Tied to listing lifecycle | Best-effort destroy on account deletion; orphan sweep job needed | PARTIAL |
| R9 | Creator profiles + posts + media | Life of creator account | Deleted on account deletion; Cloudinary best-effort cleanup | IMPLEMENTED (orphan risk on cleanup failure) |
| R10 | Comments | Soft-deleted on account deletion | Purge soft-deleted rows after **12 months** `[DECISION]` | PARTIAL — purge job needed |
| R11 | Reviews + edit revisions | Life of store + dispute tail | Hard-deleted on account deletion; revisions retained for moderation while store active | PARTIAL |
| R12 | Engagement data (reactions, likes, saves, follows, notifications) | Life of account; notifications **12 months** `[DECISION]` | Removed on account deletion; periodic purge needed | PARTIAL |
| R13 | Onboarding drafts (incl. contact details, coords) | **90 days** abandoned `[DECISION]` | Job needed | MISSING |
| R14 | Store contact details + verification tokens | Life of store; stripped on deletion | Contact fields stripped + store deactivated on account deletion; `ContactVerificationToken`s TTL-expire | IMPLEMENTED |
| R15 | Vendor contact-verification emails (Resend logs) | Per Resend retention `[CONFIRM provider terms]` | Provider-side; document in provider register | UNVERIFIED |
| R16 | Server/app logs (IPs, requests, errors) | **30–90 days** `[DECISION]` | Host-dependent — depends on F1/F2 hosting answer | UNVERIFIED |
| R17 | Database backups | Per backup policy `[DECISION — see Backup & Recovery Procedure]` | Backup rotation | UNVERIFIED |
| R18 | Privacy/breach/access registers (§9 of internal policy) | **At least 3 years** or per NDPC record-keeping guidance `[LAWYER REVIEW]` | Manual register files | PROCEDURE ONLY |
| R19 | Reports (message/comment/review abuse reports) | Life of report + dispute tail | Kept for safety/moderation; review on account deletion | PARTIAL |

## 3. Enforcement checklist

- [ ] Founder approves each `[DECISION]` period (with counsel).
- [ ] Engineering implements purge jobs for R7/R8 (archived media), R10 (comments), R12 (notifications), R13 (onboarding drafts).
- [ ] Confirm host log retention once F1/F2 hosting is decided.
- [ ] Arrange backup schedule + test restore (see `FYND-BACKUP-AND-RECOVERY-PROCEDURE.md`).
- [ ] Revisit this schedule annually or on material product change.

## 4. Notes for counsel

- Anonymised rows retain: `ageConfirmedAt`, `ageDeclarationVersion`, `emailVerifiedAt`, `deletedAt`, internal id — confirm this residual set is acceptable under NDPA erasure expectations.
- Archived (not deleted) listings retain media until the purge job ships — confirm interim posture is defensible.
- `anonymised.fynd.invalid` is a placeholder domain — see decision register D-11.
