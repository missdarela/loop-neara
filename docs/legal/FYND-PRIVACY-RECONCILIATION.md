# FYND — PRIVACY POLICY RECONCILIATION & FOUNDER CONFIRMATION LIST

**Purpose:** reconcile `FYND-PRIVACY-POLICY-REVISED.md` (v1.2) against the post-P0 codebase, and list every fact only the founder can supply. **Nothing below is invented** — unanswered items remain `[CONFIRM BEFORE PUBLICATION]` placeholders.

---

## 1. Reconciliation notes (post-P0)

| Policy statement | Post-P0 technical reality | Status |
|---|---|---|
| §3.1 account data (email, username, names, hashed password, intent, Google fields) | Matches `User` model + register/Google flows | Accurate |
| §3.1 "We do not currently verify account email addresses or phone numbers" | Still true — only vendor store-contact email verification exists | Accurate |
| §3.2 mandatory 18+ checkbox, no DOB, declaration record retained | **Now true** — checkbox live, `ageConfirmedAt` + `ageDeclarationVersion` server-stamped, retained on anonymised rows | Accurate (was aspirational in v1.1) |
| §3.7 Shopping Location vs device location, opt-in geolocation | Unchanged — `nearbyPreference` + picker-only `getCurrentPosition` | Accurate |
| §3.8 messaging text-only, participants-only, blocking, reports | Unchanged | Accurate |
| §11 rights incl. erasure | **Erasure now self-service** (`DELETE /users/me`); other rights remain manual via privacy contact | Accurate — PP v1.3 §12 now documents in-app deletion explicitly |
| §6.2/§7 named providers (Cloudinary, Resend, Google, OSM) + placeholders | Unchanged — still correct | Accurate |
| §8 retention → internal policy | Internal policy §7 updated with shipped deletion paths | Accurate |
| §9 security measures | Unchanged (general wording retained by design) | Accurate |

**Resolved in PP v1.3:** new §12 documents in-app account deletion; §11.4 cross-references it.

## 2. Founder confirmations required (blocking publication)

| # | Item | Needed for | Status |
|---|---|---|---|
| F1 | Frontend hosting provider + region | PP §6.2 placeholder, Processor Register | **REQUIRED** |
| F2 | Backend hosting provider + region | PP §6.2 placeholder, Processor Register | **REQUIRED** |
| F3 | MySQL hosting provider + database region | PP §6.2 placeholder, transfer assessment | **REQUIRED** |
| F4 | Backup provider, region, retention schedule | PP §8, internal §7, breach recovery | **REQUIRED** |
| F5 | Cloudinary account region + whether a DPA is available on the plan | Processor Register, §16 transfers | **REQUIRED** |
| F6 | Resend sending domain + sender address (`MAIL_FROM`) — code is implemented; needs `RESEND_API_KEY`, verified domain, DNS (SPF/DKIM), and a real delivery test | PP §6.2 accuracy, email verification launch | **REQUIRED** |
| F7 | Actual analytics / error-monitoring / advertising services in use (none found in code — confirm none planned) | PP §3.10–3.11 accuracy | **REQUIRED** |
| F8 | Privacy contact email | PP §20, TOS §28, internal §6.1 | **REQUIRED** |
| F9 | General support contact + legal notices contact | TOS §28 | **REQUIRED** |
| F10 | Copyright infringement contact + postal address | TOS §12.5, Copyright Act 2022 posture | **REQUIRED** |
| F11 | Business/operating address | PP §20, TOS §28 | **REQUIRED** |
| F12 | Retention periods in internal policy §7 (proposed values need founder + lawyer approval) | Internal policy, PP §8 | **REQUIRED** |
| F13 | Anonymised-email domain acceptability (`anonymised.fynd.invalid`) | Implementation detail | **RECOMMENDED** |
| F14 | Whether Google-only account deletion (email-match only, no password) is acceptable or needs re-auth | Security posture | **RECOMMENDED** |
| F15 | Whether the age gate should also cover guest browsing of restricted content | Product/legal decision | **LAWYER** |

## 3. Items already resolved by P0 work

- ~~18+ self-declaration mechanism~~ → implemented + enforced.
- ~~Account erasure capability~~ → implemented (`DELETE /users/me`).
- ~~PP statements describing a missing checkbox~~ → now accurate.
- ~~Account email verification~~ → implemented (hashed single-use tokens, 24 h expiry, Resend delivery, verified-email publishing gate). Delivery still needs F6 configuration.
- ~~PP §3.1 "we do not verify account email"~~ → **resolved in PP v1.3** — new §3.1a documents account email verification (hashed single-use tokens, 24 h expiry, Resend delivery, verified-email publishing gate; Google inherits verified claim). Resend scope in §4.5/§6.2 widened; new §12 documents self-service deletion. Lawyer should confirm wording.

## 4. Still open from the audit (non-blocking for this doc, blocking for launch)

- Email verification for accounts (P1), security headers + `trust proxy` (P1), message delete/edit decision (P2), orphaned-media sweep + retention jobs (P2), NDPC/lawyer items in `FYND-LAWYER-REVIEW-CHECKLIST.md`.
