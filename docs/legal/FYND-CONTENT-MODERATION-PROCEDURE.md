# FYND — CONTENT MODERATION PROCEDURE

**Version:** 1.0
**Status:** INTERNAL — NOT FOR PUBLICATION
**Audience:** Founder / future moderators
**Legal notes:** ToS §11–§13, §16 define prohibited content and the copyright notice process; NDPA/child-safety obligations may apply — **[LAWYER REVIEW]**

---

## 1. Purpose

How FYND reviews reported content and accounts, what actions are available, and how decisions are recorded. Until FYND staffs a moderation rota, the **founder performs all moderation** — minimum cadence: check report queues **weekly** and immediately on any safety escalation (threats, CSAM indicators, impersonation of vulnerable persons).

## 2. What can be reported

In-app reporting exists for: messages, comments, reviews, stories/posts (per feature), plus vendor/listing issues. Reports land in moderation queues with `OPEN` status (verified in schema).

Reportable categories:

- Harassment, threats, abuse, stalking
- Fraud, scams, deceptive listings
- Prohibited goods/services (illegal, counterfeit, stolen)
- Intellectual-property infringement (copyright, trademark)
- Privacy violations (doxxing, non-consensual intimate imagery, sharing others' private data)
- Spam / bulk unsolicited contact
- Impersonation
- Child-safety concerns — **escalate immediately, do not attempt DIY handling**

## 3. Triage

For each `OPEN` report:

1. **Severity first.** Safety/legal threats (violence, CSAM, doxxing) → handle same day, consider suspending the reported account pending review. Routine issues → within the weekly cadence.
2. **Review the content** in context (listing, message thread, comment thread, review).
3. **Check the reporter's standing** where relevant (repeat bad-faith reporters).
4. **Decide:** dismiss / warn / remove content / restrict feature / suspend account / permanent ban / refer to authorities.

## 4. Actions available (verified capabilities)

- Remove/soft-delete comments, reviews, listings (ARCHIVED), creator posts.
- **Suspend / unsuspend user accounts** — `User.suspendedAt` + `suspensionReason`; suspended users' JWTs are rejected on every request (`jwt.strategy.ts`), same immediate effect as deletion but reversible.
- **Appeals** — suspended accounts can file a general appeal; moderators can unsuspend or reverse (incl. `Appeal reversal` auto-unsuspend on upheld appeal).
- **Content restore** — `CONTENT_RESTORED` moderation action returns archived/hidden content to its previous state (appeal reversal path).
- Deactivate stores; strip vendor contact fields.
- Block users (prevents messaging both directions).
- For copyright: follow TOS §12.5–12.7 notice-and-counter-notice under the Copyright Act 2022 — requires the published copyright contact **[MISSING — D-04/D-10 in decision register]**.

## 5. Decision rules

- **Presume good faith** for first-time, non-egregious issues → warning + content removal.
- **Repeat infringement** (IP or policy) → escalating sanctions up to termination (TOS §12.7, §17).
- **Imminent harm** (threats, exploitation) → suspend immediately, preserve evidence (screenshots/exports), seek counsel before permanent action or authority referral.
- **Counter-notices:** honour the statutory process; document restoration decisions.
- **No vendetta moderation:** decisions must be based on the content/policy, not the reporter's or target's identity.

## 6. Records

For every action taken, record: date, report id, category, evidence reviewed, action, rationale, appeal outcome. The moderation module already persists moderation actions (incl. `CONTENT_ARCHIVED`, `CONTENT_RESTORED`, `REVIEW_HIDDEN`/`REVIEW_RESTORED`/`REVIEW_REMOVED`, suspend/unsuspend events) — verify the moderation log surface covers report→action→appeal linkage **[VERIFY coverage before relying on it as the register]**.

## 7. User-facing expectations

- ToS §16 promises investigation of reports — the weekly cadence is the interim commitment; publish an SLA only after counsel approves wording.
- Notify affected users of actions where lawful and safe (e.g. content removal, account suspension reasons that don't compromise safety).

## 8. Open items

- [ ] Publish reporting/support contact (D-08/D-09).
- [ ] Copyright contact + postal address for TOS §12.5 (D-10).
- [ ] Decide whether moderation needs a dedicated register or can reuse report records.
- [ ] Child-safety escalation path: confirm counsel guidance on mandatory reporting duties in Nigeria.
- [ ] Define moderator code-of-conduct before any volunteer/community moderation is introduced.
