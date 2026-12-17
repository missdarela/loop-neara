# FYND — INTERNAL DATA PROTECTION & COMPLIANCE POLICY

**Version:** 1.0 (revised — rebuilt from technical audit; supersedes any prior draft if located)
**Status:** INTERNAL — NOT FOR PUBLICATION
**Audience:** Founder and anyone operating FYND infrastructure, moderation or support.
**Basis:** Nigeria Data Protection Act 2023 (NDPA), NDPC guidance, FYND technical audit (`FYND-TECHNICAL-DATA-PROTECTION-AUDIT.md`).

> **How to read this document.** Sections are deliberately separated into: **[IMPLEMENTED]** — verified in code today; **[REQUIRED PROCEDURE]** — FYND must adopt operationally; **[TECHNICAL GAP]** — needs engineering work; **[FOUNDER DECISION]** — business/ops choice; **[LAWYER REVIEW]** — needs Nigerian counsel.

---

## 1. Purpose and scope

This policy governs how FYND collects, uses, stores, shares, retains and deletes personal data across the platform, and defines the operational procedures for privacy requests, breaches, retention, vendor management and risk assessment.

It applies to all personal data processed through FYND, including account data, vendor/store data, listings and media, messages, reviews, engagement data, location preferences, logs and support communications.

## 2. Roles and responsibilities

- **Data controller:** FYND (currently the founder personally, as an unincorporated operator). [LAWYER REVIEW: confirm controller identity, NDPC registration obligations, and whether incorporation changes the role.]
- **Data processors:** Cloudinary (media), Resend (email, when enabled), Google (sign-in), OpenStreetMap Nominatim (geocoding), hosting and database providers [FOUNDER CONFIRMATION].
- **Founder** is accountable for: privacy requests, breach response, vendor/processor management, retention decisions, and escalation to the NDPC.
- **[REQUIRED PROCEDURE]** Until FYND incorporates or appoints staff, the founder performs all roles. If headcount or data volume grows, reassess DPO and role separation requirements. [LAWYER REVIEW]

## 3. Data inventory (verified)

| Category | Data | Where stored |
|---|---|---|
| Account | email, username, first/last name, password hash (bcrypt-12), intent, Google-linked profile fields, `ageConfirmedAt`/`ageDeclarationVersion`, `emailVerifiedAt`, `deletedAt` | MySQL `User` |
| Email verification | SHA-256 token hashes only, expiry/verified timestamps, user FK | MySQL `EmailVerificationToken` |
| Profile | displayName, bio, avatar (Cloudinary URL + publicId), nearbyPreference JSON (shopping location incl. optional coords), interests | MySQL `User`, Cloudinary |
| Vendor/Store | store identity, categories, business types, contact email/phone + verification flags, visibility toggles, location (incl. lat/lng), coverage, logo/cover | MySQL `Store`/`Vendor`/related |
| Listings | title, description, price, condition, mode, category, location, media URLs + publicIds | MySQL `Listing`/`Video`/`Image`, Cloudinary |
| Messaging | 1:1 text messages ≤2000 chars, conversation context refs, read state, reports | MySQL `Conversation`/`Message`/`MessageReport` |
| Engagement | reactions, comments (+soft delete), comment likes, saves, creator follows, notifications | MySQL engagement models |
| Reviews | ratings, bodies, revisions, vendor replies, reports | MySQL review models |
| Creators | profile (displayName, bio, locationLabel, topics), posts + media | MySQL creator models, Cloudinary |
| Technical | IP (rate limiting/logs), user-agent, tokens, timestamps | App layer / host logs [CONFIRM] |
| Onboarding | draft store data incl. location coords, contact details | MySQL `OnboardingDraft` |

## 4. Controls already implemented [IMPLEMENTED]

**Access control & authentication**
- bcrypt cost-12 password hashing; passwords never exposed via API.
- JWT bearer auth on all user routes; admin = JWT + `ADMIN_EMAILS` allowlist, fail-closed.
- Google sign-in verifies ID tokens server-side; links by verified email only.
- Uniform login errors (no account enumeration via login).

**Input & API security**
- Global ValidationPipe: whitelist + forbidNonWhitelisted + transform.
- Rate limiting: global per-user/per-IP throttler + 20 msg/min on message send.
- CORS restricted to `FRONTEND_URL` allowlist (+localhost in dev only).
- Upload validation: MIME type + size caps (e.g. avatar ≤5 MB jpeg/png/webp).

**Data minimisation observed in code**
- Creator post coordinates used server-side for matching, not emitted publicly.
- Store `locationVisibility` controls public address detail; verified contact details never auto-public.
- `passwordHash`, `avatarPublicId`, internals excluded from API selects.
- Message/report endpoints scope strictly to participants.

**Integrity**
- DB-level uniqueness for conversations, reviews-per-customer, interests, blocks, notification dedupe.
- Soft-delete patterns for listings (ARCHIVED), comments, reviews; cascade rules ready for account deletion.

**Secrets**
- All credentials in gitignored `.env` files; no secrets in source.

## 5. Technical gaps to fix [TECHNICAL GAP]

| # | Gap | Risk | Suggested fix | Status |
|---|---|---|---|---|
| T1 | ~~No account deletion~~ | ~~Erasure unmeetable~~ | `DELETE /users/me` anonymisation shipped (see P0 report) | **RESOLVED** |
| T2 | ~~18+ checkbox not implemented~~ | ~~TOS/PP describe missing control~~ | Checkbox + server-stamped declaration + JWT gate shipped | **RESOLVED** |
| T3 | ~~No email verification for accounts~~ | ~~Throwaway/abused accounts~~ | Implemented: hashed single-use tokens, 24 h expiry, Resend delivery, verified-email publishing gate; **delivery still pending RESEND_API_KEY + verified domain (F6)** | **CODE COMPLETE — CONFIG PENDING** |
| T4 | JWT in `localStorage`, no revocation | XSS token theft; no logout invalidation | httpOnly cookie session or documented acceptance |
| T5 | No helmet/security headers; `trust proxy` unset | Missing hardening; wrong IP buckets behind proxy | Add helmet; set trust proxy per deployment |
| T6 | Message `deletedAt`/`editedAt` columns unused; no user delete | Users can't delete messages | Endpoint or remove implication from policy |
| T7 | Archived listings keep media; no orphan sweep | Storage cost; stale personal media | Retention job + Cloudinary reconciliation |
| T8 | No retention schedule or purge jobs | Indefinite retention | Implement §7 schedule |
| T9 | No backup/DR evidence | Data loss risk | Founder to arrange + document |
| T10 | Nominatim dependency for geocoding | Public service, no SLA, sends queries+coords to OSM | Acceptable now; plan fallback/self-host at scale |

## 6. Procedures requiring operational adoption [REQUIRED PROCEDURE]

These are **not yet implemented** — they are the operating manual FYND must follow:

### 6.1 Privacy request procedure
1. Intake: dedicated privacy email/contact (TBD — publish before launch). Log every request in the Privacy Request Register (§9.1) with date, requester, type, verification done.
2. Verify identity: confirm control of account email or provide reasonable proof.
3. Respond within statutory timelines (confirm exact NDPA timelines with lawyer).
4. Fulfil via admin tooling or manual DB operation; record action taken.
5. **Erasure:** users can now self-serve via Account → Delete account (`DELETE /users/me`, email + password verification, immediate JWT kill). For users who cannot self-serve, the same service path can be invoked manually after identity verification — document each manual deletion in the register. Backup copies expire per the backup retention policy [FOUNDER DECISION].

### 6.2 Data breach procedure
1. Detect → contain (revoke tokens, disable feature, isolate).
2. Assess: what data, whose, likelihood of harm.
3. Notify: NDPC + affected users where required — **confirm exact NDPA notification duty/timeline with lawyer**.
4. Record in Breach Register (§9.2); post-incident review.

### 6.3 Vendor/store moderation & safety
- Review queues exist for reports (messages, comments, reviews) with `OPEN` status — **no staffed moderation rota yet** [REQUIRED PROCEDURE]: founder checks report queues at least weekly and on any safety escalation.
- Copyright notices: manual process per TOS §12.5–12.7 once copyright contact is published.

### 6.4 Access control
- `ADMIN_EMAILS` must be set to named founder email(s) before any admin use; keep the list minimal.
- No shared accounts; JWT secret rotated on suspected compromise.
- Principle: production DB credentials never in frontend env or repo.

### 6.5 Processor/vendor management
- Maintain Processor Register (§9.3): provider, purpose, data categories, region, contract/DPA status.
- Before enabling a new provider: record it, review its privacy terms, assess transfer mechanism.
- Review register quarterly.

## 7. Retention & deletion schedule [REQUIRED PROCEDURE — adopt]

| Data | Proposed retention | Deletion mechanism | Status |
|---|---|---|---|
| Account profile | Life of account + legal tail | `DELETE /users/me` anonymisation (shipped) | IMPLEMENTED |
| 18+ declaration | Life of account record (audit) | Retained on anonymised row | IMPLEMENTED |
| Messages | Life of conversation; sender's messages removed on account deletion | Hard-delete on deletion; other party's messages kept | IMPLEMENTED |
| Listings | Archived on account deletion; archived media purge after 90 days | Archive shipped; media purge job still needed | PARTIAL |
| Comments | Soft-deleted rows purged after 12 months | Soft-delete on deletion; purge job needed | PARTIAL |
| Notifications | 12 months or account deletion | Removed on deletion; periodic purge needed | PARTIAL |
| Reviews + revisions | Life of store + dispute tail; revisions kept for moderation | Status-based | PARTIAL |
| Onboarding drafts | 90 days abandoned | Job needed | MISSING |
| ContactVerificationTokens | Until expiry + short tail | TTL exists | OK |
| Server/app logs | 30–90 days | Host-dependent [CONFIRM] | UNVERIFIED |
| DB backups | Per backup policy [FOUNDER DECISION] | — | UNVERIFIED |

## 8. Risk assessments [REQUIRED PROCEDURE]

- **DPIA:** assess whether NDPA requires a Data Protection Impact Assessment pre-launch given messaging, location and UGC. [LAWYER REVIEW + FOUNDER]
- **Transfer assessment:** document the cross-border transfer mechanism for each processor (Cloudinary, Resend, Google, OSM, hosts). [LAWYER REVIEW]
- **Annual review:** revisit this policy, registers and risk items at least yearly or on material change.

## 9. Registers (templates — start now)

### 9.1 Privacy Request Register
| Date | Requester | Type (access/rectify/erase/restrict/object/port/complaint) | Verified? | Action | Completed | Statutory deadline |
|---|---|---|---|---|---|---|

### 9.2 Breach Register
| Date detected | Date contained | Data/subjects affected | Severity | NDPC notified? (date) | Users notified? | Root cause | Fix |
|---|---|---|---|---|---|---|---|

### 9.3 Processor Register
| Provider | Purpose | Data categories | Region | DPA/terms reviewed | International transfer mechanism | Review date |
|---|---|---|---|---|---|---|
| Cloudinary | Media storage/CDN | User media files | [CONFIRM] | [ ] | [ ] | |
| Resend | Transactional email | Email, name, verify URL | US (verify) | [ ] | [ ] | |
| Google | OAuth sign-in | Email, name, picture | Global | [x] standard | Google's terms | |
| OSM Nominatim | Geocoding | Search text, coordinates | International | Public service — no contract | Documented exception | |
| Hosting | [CONFIRM] | Request logs/IPs | [CONFIRM] | [ ] | [ ] | |
| DB host | [CONFIRM] | All platform data | [CONFIRM] | [ ] | [ ] | |

### 9.4 Access & secrets register
| System | Credential location | Who has access | Rotation policy |
|---|---|---|---|
| Production DB | env only | Founder | [DECIDE] |
| Cloudinary | backend env | Founder | [DECIDE] |
| Resend | backend env | Founder | [DECIDE] |
| JWT_SECRET | backend env | Founder | On compromise |
| ADMIN_EMAILS | backend env | Founder | On staff change |

## 10. Founder decisions pending [FOUNDER DECISION]

The authoritative consolidated register is `FYND-FOUNDER-DECISION-REGISTER.md` (D-01 … D-15). Summary:

1. Confirm production hosting provider(s), regions, and what logs they retain.
2. Confirm database host/region and arrange backups (frequency, retention, restore test).
3. Decide Cloudinary account region/plan; sign DPA if available.
4. Complete Resend configuration before launch (API key, verified sending domain, DNS, `MAIL_FROM`) — code is ready; delivery is unproven until a real send succeeds.
5. Publish privacy/legal/support/copyright contact details + business address.
6. Decide retention periods in §7 and `FYND-DATA-RETENTION-SCHEDULE.md` (confirm with lawyer).
7. Decide incorporation timing — affects controller identity and liability.
8. Decide whether age-check should also gate guest browsing of restricted content.
9. New in Phase 6: approve final wording of ToS v1.3 / PP v1.3 after counsel review; decide anonymised-email domain (`anonymised.fynd.invalid`); decide Google-only deletion re-auth requirement.

## 11. Lawyer review items [LAWYER REVIEW]

See `FYND-LAWYER-REVIEW-CHECKLIST.md` for the full list. Key items: NDPA controller/processor classification, major-importance registration, DPO requirement, DPIA necessity, breach-notification duties, cross-border transfer mechanisms, erasure-feasibility given T1, age-assurance sufficiency, UGC licence under Copyright Act 2022, founder personal liability.

---

**END OF INTERNAL POLICY — handle per internal-info procedures; do not publish.**
