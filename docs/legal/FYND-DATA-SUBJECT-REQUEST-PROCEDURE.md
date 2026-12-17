# FYND — DATA SUBJECT REQUEST (DSR / PRIVACY REQUEST) PROCEDURE

**Version:** 1.0
**Status:** INTERNAL — NOT FOR PUBLICATION
**Audience:** Founder (sole operator until incorporation/staffing)
**Legal basis:** NDPA 2023 data-subject rights — exact timelines/mechanics **[LAWYER REVIEW]**

---

## 1. Purpose

How FYND receives, verifies, fulfils and records data-subject requests: access, rectification, erasure, restriction, objection, consent withdrawal, portability, and complaints.

## 2. Intake

- **Channel:** designated privacy contact — **[MISSING: publish before launch, see decision register D-08]**. Until published, requests may arrive via support contact or in-app reporting.
- **Log every request immediately** in the **Privacy Request Register** (`FYND-INTERNAL-DATA-PROTECTION-POLICY-REVISED.md` §9.1): date, requester, type, channel, verification status.
- Acknowledge receipt to the requester promptly (proposed: within 2 business days — confirm statutory requirement with counsel).

## 3. Request types and fulfilment paths

| Right | How FYND fulfils it | Implementation status |
|---|---|---|
| Access | Export the user's data (manual DB extract until a self-service export exists) | MANUAL — no export endpoint yet |
| Rectification | User edits profile in-app; admin can correct store/vendor fields | IMPLEMENTED (self-service + admin) |
| Erasure | **Self-service:** `DELETE /api/users/me` (email + password confirm). **Manual:** same service path after identity verification for users who cannot self-serve | IMPLEMENTED |
| Restriction | Suspend processing of specific data where lawful (manual, case-by-case) | MANUAL PROCEDURE |
| Objection | Stop processing for the objected purpose (e.g. marketing — none currently sent) | MANUAL PROCEDURE |
| Consent withdrawal | Remove saved location preference, disable device-location permission (browser-side), withdraw marketing consent if introduced | IMPLEMENTED (location prefs editable in-app) |
| Portability | Provide data in structured, commonly used, machine-readable format (JSON export acceptable — confirm format with counsel) | MANUAL — no export endpoint yet |
| Complaint | Log, investigate, respond; inform NDPC escalation right | MANUAL PROCEDURE |

## 4. Identity verification

Before disclosing or acting on any request:

1. Confirm the requester controls the account email (send verification link or challenge via account email).
2. For erasure without self-service: require the same evidence the in-app flow requires (account email + password where set; Google-only accounts verify by email match).
3. For requests about *other* people's data (e.g. "delete messages someone sent me"): verify requester identity, then assess which data is theirs to control — messages are shared records; apply the retention schedule and explain limits.
4. Record what verification was performed in the register.

**Do not** disclose whether an email/account exists to unverified requesters (no account enumeration).

## 5. Fulfilment workflow

1. Log request → assign type → set statutory deadline (confirm with counsel).
2. Verify identity (§4).
3. Execute:
   - Self-service-capable requests → guide user to the in-app path, or perform the same backend operation manually.
   - Manual requests → use admin tooling / direct DB operation; **record exactly what was changed**.
4. Confirm completion to the requester in writing; record action + date in the register.
5. If refused or partially fulfilled: explain lawful basis and appeal/NDPC route.

## 6. Special cases

- **Erasure vs. retained data:** account deletion anonymises the profile but retains declaration timestamps, archived listings (until purge job ships), dispute/security records per the retention schedule. Explain this to requesters honestly.
- **Messages:** a user's *sent* messages are deleted on account deletion; messages *received from others* remain with the other party — this is inherent to shared conversation records; document the explanation.
- **Public content:** content already widely distributed may persist in copies outside FYND's control — say so.
- **Google-only accounts:** deletion verifies by email match only (known limitation — see decision register D-12).

## 7. Timelines

- Acknowledge: proposed 2 business days.
- Fulfil: **confirm NDPA statutory deadline with counsel** before publishing any commitment in the Privacy Policy.

## 8. Register

Privacy Request Register template: internal policy §9.1. Retain per retention schedule (proposed ≥3 years — [LAWYER REVIEW]).

## 9. Open items

- [ ] Publish privacy contact (D-08).
- [ ] Counsel confirms response timelines + any NDPC-specific request handling.
- [ ] Decide whether a self-service data-export endpoint is needed pre-launch or manual export suffices (affects portability promise in PP §11.8/§13).
