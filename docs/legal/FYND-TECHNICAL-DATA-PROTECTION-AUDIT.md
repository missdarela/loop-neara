# FYND — Technical Data Protection Audit

**Status:** Read-only technical audit of the FYND codebase (`loop-neara`, branch `master`, uncommitted Phase 2 work present).
**Date basis:** current working tree.
**Scope:** what the application actually collects, processes, stores, shares and deletes. No code, schema or data was changed. No secrets are reproduced here — environment variable *names* only.
**Companion documents:** `FYND-TERMS-OF-SERVICE-REVISED.md`, `FYND-PRIVACY-POLICY-REVISED.md`, `FYND-INTERNAL-DATA-PROTECTION-POLICY-REVISED.md`, `FYND-LAWYER-REVIEW-CHECKLIST.md`.

> Note on sources: the existing drafts were located as `FYNDTOS.docx` and `FYNDPP.docx` (both Version 1.1). **No Internal Data Protection & Compliance Policy v1.0 draft was found on disk** — it was likely in a cloud document. The revised internal policy in this package is therefore a fresh v1.0 built from audit findings, structured to receive the founder's original if located.

---

## 1. Executive summary of verified facts

| Area | Verified finding |
|---|---|
| Accounts | Email + username + password (bcrypt cost 12) + first/last name + shopper/seller intent. Google sign-in implemented and configured. |
| Age confirmation | **Not implemented.** No checkbox, field or stored declaration exists in code. |
| Email verification | **Not implemented for user accounts.** Only vendor *store contact* email verification exists (Resend). |
| Session | Single JWT (HS256), 7-day expiry, stored in browser `localStorage`. No refresh token, no server-side revocation. |
| Account deletion | **Not implemented.** No endpoint or admin tool deletes a `User`. |
| Location | Manual "Shopping Location" + opt-in browser geolocation for "auto" suggestions; coordinates stored server-side for authed users; vendor/listing locations use lat/lng. Nominatim (OpenStreetMap) receives geocode/reverse-geocode requests including coordinates. |
| Messaging | 1:1 text-only (≤2000 chars), no attachments, participant-only access, bidirectional blocking, private reports. **No user-facing message deletion or edit.** |
| Media | Cloudinary **active** (credentials configured). Uploads go through the backend API; `public_id`s stored for deletion; public `secure_url`s; best-effort cleanup on replace/delete. |
| Payments | None — confirmed. No payment code or provider. |
| Third parties verified in code | Cloudinary, Resend (dormant without API key), Google (OAuth + GIS), OpenStreetMap Nominatim. |
| Third parties unverified | Production hosting, database host, backups, analytics, error monitoring — **no evidence in code; founder confirmation required.** |
| Security controls | bcrypt, JWT auth guards, admin email allowlist, global + endpoint rate limiting, strict CORS, DTO whitelist validation, upload type/size validation, env-based secrets (gitignored). **No helmet/security-headers middleware. `trust proxy` not enabled.** |
| Privacy rights | No self-service access/export/delete. Profile fields editable via `PATCH /users/me`. Everything else is a manual procedure that does not yet exist operationally. |

---

## 2. Part 2 audit detail

### A. Account and authentication

**Registration** (`POST /api/auth/register`, `RegisterDto`):
- `email` — required, validated, lowercased, unique.
- `username` — required, normalised, unique, pattern `USERNAME_PATTERN` (3–20 chars, lowercase letters/numbers/underscores per `src/lib/username` and `backend/src/common/username.ts`).
- `password` — required, 8–72 chars (72 = bcrypt truncation boundary, enforced in DTO).
- `firstName`, `lastName` — required, ≤100 chars.
- `primaryIntent` — optional enum `SHOPPER | SELLER`.
- **No date of birth, no age field, no consent flags are collected or stored.**

**Password storage:** `bcrypt.hash(pw, 12)` — `BCRYPT_SALT_ROUNDS = 12` in `auth.service.ts`. `passwordHash` is nullable (Google accounts) and never selected in API responses.

**Session:** JWT signed with `JWT_SECRET`, payload `{ sub, email }`, `expiresIn` = `JWT_EXPIRES_IN` env (default `7d`). `JwtStrategy` re-loads the user from DB on every request (so deleted users would fail — but no deletion exists). Token stored client-side in `localStorage["loop_neara.access_token"]` (`src/lib/token-storage.ts`) and sent as `Authorization: Bearer`. **Implications:** readable by any XSS payload; no expiry refresh flow; no server-side logout/revocation; survives until expiry.

**Google OAuth:** `POST /api/auth/google` — server-side `OAuth2Client.verifyIdToken` (signature, issuer, expiry, audience = `GOOGLE_CLIENT_ID`), requires `email_verified === true`. Links to existing account by verified email without overwriting profile; new users get `passwordHash = null`, seeded display name + avatar picture URL. `GOOGLE_CLIENT_ID` is present in `backend/.env` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in `.env.local` → **integration is live**, not merely installed. `google-auth-library` is the only auth SDK.

**Email verification:** none for accounts. `MailService` (Resend) is used only for vendor store contact-email verification (`/verify-contact` flow, `ContactVerificationToken`).

**Age confirmation:** **absent.** Searched `src/` and `backend/src/` — no age checkbox in `RegisterForm.tsx`, no `ageConfirmed`/DOB column in `schema.prisma`, no DTO field. This is a **gap against the approved 18+ self-declaration decision and against both public drafts**, which state a mandatory checkbox is required at registration.

**Profile:** `GET/PATCH /users/me` exposes/edits `firstName, lastName, username, bio` (+ `displayName`, `avatarUrl` read). Avatar upload `POST /users/me/avatar` — multipart, ≤5 MB, `image/(jpeg|png|webp)` only → Cloudinary `profiles` folder; prior asset deleted after swap; `DELETE /users/me/avatar` removes asset + fields.

**Account deletion:** **none.** No `DELETE /users/me`, no admin deletion, no anonymisation job. `User` deletion would cascade most relations (`onDelete: Cascade` on Vendor, interests, conversations participation, messages sent, blocks, reports, reactions, comments, saves, notifications, reviews) — the schema is deletion-ready, the trigger is missing.

### B. Vendor and marketplace data

DB models and API surfaces verified:

- **Store** (`Store`, `Vendor`): name, unique slug + immutable `StoreSlugHistory`, description, primary/secondary categories, `BusinessType` set, location FK, logo/cover Cloudinary URLs + `publicId`s, `contactEmail`/`contactPhone` with `*Verified` flags and per-channel `*Visible` toggles (verified contact is never auto-public), `messagingEnabled`, `deliveryAvailable`/`pickupAvailable`, `locationVisibility` (GENERAL default — controls public address detail), `status` (ACTIVE/INACTIVE/SUSPENDED), `ServiceCoverage` (radiusKm/namedAreas).
- **OnboardingDraft**: persistent multi-step vendor onboarding incl. `locationData` JSON with lat/lng, contact details, terms acceptance timestamp — retained until completion or `DELETE /vendors/onboarding/draft`.
- **Listing**: store/category FKs, type (PRODUCT/SERVICE), condition, price `Decimal(12,2)` NGN default, negotiable, servicePricingType, `listingMode` SALE/RENT gated by `Category.allowsRent`, `discoveryRadiusKm`, `mediaMode`, status lifecycle DRAFT→PUBLISHED, soft-delete via `archive()` → ARCHIVED (row + media retained).
- **Media rows**: `Video`, `Image`, `CreatorPostMedia` store `url`, `publicId`, `thumbnailUrl`, `durationSeconds`, `altText`, `sortOrder`.
- **Reviews**: `StoreReview` (rating 1–5 CHECK, title/body, status PUBLISHED/HIDDEN/REMOVED, `@@unique(storeId, customerId)` = one review per customer), `StoreReviewRevision` (prior versions retained), `ReviewReply` (one per review), `ReviewReport`. Delete endpoints exist (`@Delete(':id')` on reviews controller).
- **Engagement**: `Reaction` (per-user per post/listing), `Comment` (≤2000 chars, one reply level, soft-delete `deletedAt`, `pinnedSlot`, likeCount/replyCount), `CommentLike`, `CommentReport`, `SavedItem` (private), `Notification` (persisted, `dedupeKey` unique, `readAt`), `CreatorFollow`.
- **ShopperInterest**: root categories only, replace-set `PUT /users/me/interests`; server rejects deprecated/child ids.
- **Creator**: `CreatorProfile` (displayName, bio ≤500, `locationLabel` free text ≤120 — explicitly "never a street address or coordinates", topics JSON), `CreatorPost` (caption ≤2200, optional `locationLabel` + optional `locationId` for Nearby matching; comment in schema notes coords "never emitted in public feed responses"), lifecycle DRAFT→PUBLISHED/ARCHIVED + hard `@Delete`.

### C. Location information

Three distinct location concepts — correctly separated in code and drafts:

1. **Shopping Location / Nearby preference** (`User.nearbyPreference` JSON): mode `radius` (lat, lng, radiusKm, label, source) or `states` list. Sources: `'manual'` (user pick) or `'auto'` (browser geolocation suggestion). A saved `manual` pick can never be overwritten by `auto` (`users.service.ts` guard). `GET/PUT/DELETE /users/me/nearby-preference` — **authenticated only**.
2. **Browser device location**: `navigator.geolocation.getCurrentPosition` used in `src/components/LocationPickerDialog.tsx` and `src/components/search/SearchPage.tsx` — **only on explicit user action** inside the location picker; permission is browser-controlled. Coordinates feed Nominatim reverse-geocode and may seed the `auto` nearby preference.
3. **Vendor/listing/creator-post locations**: `Location` model stores `addressLine, city, neighbourhood, state, country, postalCode, latitude Decimal(10,7), longitude Decimal(10,7)`. Store `locationVisibility` gates public exposure; listing `discoveryRadiusKm` drives proximity search. `CreatorPost.locationId` is optional and its coordinates are used server-side for matching only (per schema comment).

**Third-party exposure:** `src/lib/geocoding.ts` calls `https://nominatim.openstreetmap.org` (search + reverse) directly from the browser — place-search text **and coordinates** are sent to OSM's public service. Identifying `User-Agent: LOOP-NEARA/1.0` is set.

**Not found:** IP-derived geolocation, any GPS tracking, background location, location history.

### D. Messaging

- `Conversation` = 1:1 between `User`s (`participantKey` = sorted id pair, DB-unique). `storeId`/`listingId` capture *initial* context (SetNull on removal).
- `Message`: `content` ≤2000 chars (`VarChar(2000)`), `messageType` default `TEXT` — **no attachment/media upload path exists**; optional per-message `storeId`/`listingId` context validated to participant ownership; `editedAt`/`deletedAt` columns exist but **no endpoint sets them** (no edit, no delete for users).
- Access: every route `JwtAuthGuard` + `requireParticipant` — non-participants get 404. `assertNotBlocked` either-direction on conversation start **and** on every send (blocked pairs are read-only for sending).
- Reports: `MessageReport` (reason enum + ≤1000-char description), private moderation queue, one OPEN report per reporter per conversation.
- Abuse control: `@Throttle 20/min` on send + global throttler.
- Retention on account deletion: `Message.sender` and participants cascade — but since account deletion doesn't exist, moot today. **No retention procedure exists.**

### E. Media uploads

- **Cloudinary is genuinely integrated**, not just installed: `backend/src/cloudinary/cloudinary.service.ts` wraps the SDK; `onModuleInit` pings the account; `ensureConfigured()` gates all calls on `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` — all three present in `backend/.env`.
- **Flow:** browser → backend multipart → backend uploads Buffer/stream to Cloudinary → backend stores `secure_url` + `public_id`. No direct browser→Cloudinary unsigned uploads; API key never reaches the client.
- **Folders:** `profiles` (avatars), `listings/{id}`-style listing media, creator post media (folder constants in `cloudinary.constants.ts`).
- **Delivery:** public Cloudinary URLs (`secure_url`) — no signed URLs or access control observed; uploaded content is publicly addressable.
- **Deletion:** `publicId` retained on every media row; `deleteMedia` called on avatar replace/remove, store logo/cover replace/deactivate, listing media delete, creator post media delete — **best-effort with warn-log on failure** (`deleteAssetQuietly`). Orphan sweep/reconciliation job: **none**.
- **Archived listings/posts keep their media** (soft delete preserves rows; Cloudinary assets not purged on archive).
- Upload validation: avatar ≤5 MB jpeg/png/webp; listing/creator uploads use similar `ParseFilePipe` validators (type + size caps in controllers).

### F. Third-party providers

| Provider | Purpose | Data received | Active? | Region | Evidence |
|---|---|---|---|---|---|
| **Cloudinary** | Image/video storage + CDN | Uploaded media files (user content), public_ids | **YES** — creds in `backend/.env`, ping on boot | REQUIRES FOUNDER CONFIRMATION (account region) | `cloudinary.service.ts`, env names only |
| **Resend** | Transactional email (store contact verification) | Recipient email, store name, verification URL | **Code integrated; INACTIVE in current env** — `RESEND_API_KEY` absent from `backend/.env`; dev falls back to logging | Resend is US-based (verify contract) | `mail.service.ts`, `configuration.ts` |
| **Google** | OAuth sign-in (GIS ID token), profile seeding | Google account email, name, picture URL | **YES** — `GOOGLE_CLIENT_ID` set; `google-auth-library` verify | Google global infra | `auth.service.ts` |
| **OpenStreetMap Nominatim** | Geocoding / reverse geocoding / place search | Search text, lat/lng coordinates | **YES** — called from browser `src/lib/geocoding.ts` | OSMF public service, no SLA | `geocoding.ts` |
| **MySQL database** | Primary datastore | All platform data | YES (dev: localhost per `DATABASE_URL`) | REQUIRES FOUNDER CONFIRMATION (prod host) | `DATABASE_URL` env name only |
| **Frontend hosting** | Next.js app | — | REQUIRES FOUNDER CONFIRMATION — no `vercel.json`/Dockerfile/render config in repo | — | repo inspection |
| **Backend hosting** | NestJS API | — | REQUIRES FOUNDER CONFIRMATION | — | repo inspection |
| Analytics / error monitoring / maps SDK / payments / SMS | — | — | **NOT FOUND** in code or env | — | package.json + env audit |

International transfer note: Cloudinary, Resend, Google and Nominatim may all process data outside Nigeria — the Privacy Policy's §16 transfer language is therefore *necessary*, not boilerplate.

### G. Security controls

**Implemented (verified):**
- bcrypt cost 12 password hashing; passwords never returned by API.
- JWT bearer auth; `JwtAuthGuard` on all user routes; `OptionalJwtAuthGuard` for public-with-optional-identity; `AdminGuard` = JWT + `ADMIN_EMAILS` allowlist, **fail-closed** when unset.
- Uniform "Invalid email or password" (no user enumeration); unique-collision 409s reveal username/email existence at registration (inherent, acceptable).
- Global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })` — unknown body fields rejected.
- `UserThrottlerGuard` global rate limit keyed on verified-JWT user id, else IP; extra `@Throttle 20/min` on message send.
- CORS allowlist from `FRONTEND_URL` (+ localhost regex in dev only).
- Upload validation: MIME + size caps; Cloudinary `publicId` cleanup on replace.
- Secrets in `.env` files, gitignored (`.env*` in both `.gitignore`s); no secrets in code.
- DB-level uniqueness/integrity: participant keys, review-per-customer, interest pairs, pinned slots, dedupe keys.

**Gaps / unverified:**
- **No helmet or security-headers middleware** in `main.ts` — no CSP/HSTS/X-Frame-Options set by the app (may exist at hosting layer — unverified).
- **`trust proxy` not enabled** — the throttler's own comment warns per-IP buckets see the proxy IP if deployed behind one.
- JWT in `localStorage` → XSS-exfiltration risk; no CSP mitigates this today.
- No email verification → unverified-email accounts; enables throwaway signup (mitigated partially by rate limits).
- No account lockout/MFA/password-reset flow.
- Logging: Nest `Logger` only; no PII found in log statements except **dev-mode** verification-token logging (guarded by `isDev`).
- Backups/DR: **no evidence in code** — founder confirmation required.
- HTTPS: assumed at deployment layer — unverified.

### H. Data retention and deletion matrix

| Data | Delete path | Status |
|---|---|---|
| User account | — | **MISSING** (schema cascades ready) |
| Store | `DELETE /vendors/me/stores/:id` → INACTIVE; logo/cover assets deleted | Partial (soft; listings/reviews/messages persist) |
| Listing | `DELETE /listings/:id` → ARCHIVED; **media retained** | Partial (soft; no media purge) |
| Creator post | `DELETE /creators/me/posts/:id` (hard) + archive | Implemented (verify Cloudinary cleanup on hard delete) |
| Comment | `DELETE /comments/:id` → soft `deletedAt` | Implemented (content hidden; row kept) |
| Review | `DELETE` → status change | Implemented |
| Message | — | **MISSING** (`deletedAt` column unused) |
| Avatar | `DELETE /users/me/avatar` → Cloudinary destroy | Implemented |
| Interests / nearby pref / onboarding draft | `DELETE` endpoints | Implemented |
| Notifications | cascade on user delete only | No user-facing clear/purge found |
| Auth tokens | JWT expires (7d); no revocation list | Partial |
| DB backups | — | **REQUIRES FOUNDER CONFIRMATION** |
| Retention schedule | — | **MISSING** (no policy/job) |

### I. Privacy rights support

| Right | In-app feature? | Reality |
|---|---|---|
| Access | No export endpoint | Manual request only; procedure undefined |
| Rectification | `PATCH /users/me` (name/username/bio); store/listing editors | Partial self-service |
| Erasure | **None** — no account deletion | Manual only; currently **cannot be fulfilled in-app** |
| Restriction/objection | Block feature (messaging only) | Manual for everything else |
| Consent withdrawal | Interests/nearby-pref DELETE; avatar DELETE | Partial; no cookie/marketing consent exists to withdraw |
| Portability | None | Manual |
| Complaints | — | Manual via NDPC contact (no privacy contact published yet) |

---

## 3. Third-party & data-processing register (Part 3)

| Provider | Purpose | Data received | Active status | Region | Follow-up |
|---|---|---|---|---|---|
| Cloudinary | Media storage/CDN | User-uploaded images/videos, public_ids | Active (creds configured) | REQUIRES FOUNDER CONFIRMATION | Confirm account region; sign DPA; review public-URL exposure |
| Resend | Transactional email | Recipient email, store name, verify URL | Integrated, dormant (no API key) | US (verify) | Confirm before enabling; DPA |
| Google | OAuth sign-in | Email, name, picture | Active | Global | Standard Google terms; note data shared |
| OpenStreetMap Nominatim | Geocoding | Place-search text, coordinates | Active | OSMF (international) | Usage-policy compliance at scale; consider self-host/paid provider later |
| MySQL host | Database | All platform data | Active (host unverified) | REQUIRES FOUNDER CONFIRMATION | Confirm host/region/backups |
| Frontend host | Next.js hosting | Visitor IPs/logs (platform-level) | REQUIRES FOUNDER CONFIRMATION | — | Identify provider; check logs/analytics |
| Backend host | API hosting | Request logs, IPs | REQUIRES FOUNDER CONFIRMATION | — | Same |

**DPA review needed:** Cloudinary, Resend (when enabled), Google (standard), OSM (public service — no contract; document the risk), hosting provider, DB host.

---

## 4. Legal-draft consistency findings (Part 4)

| # | Document/section | Draft statement | Verified finding | Verdict | Recommended correction |
|---|---|---|---|---|---|
| 1 | TOS §3.1 / PP §3.2, §13 | Mandatory 18+ self-declaration checkbox at registration; no DOB | **No checkbox or stored declaration exists in code** | **Inaccurate (aspirational)** | Keep approved decision; flag as **pre-launch implementation requirement**. Until shipped, soften to reflect actual state or implement first. Founder + dev action. |
| 2 | PP §3.1 | "Account registration and verification information" | No email/phone verification of accounts exists | Incomplete | Change to "account registration information"; verification applies only to vendor store contact details (§3.4 covers it). |
| 3 | PP §3.7 | Device location "where the user permits" | Accurate — opt-in geolocation only, two call sites | Accurate | None needed; optionally name the feature (Nearby search). |
| 4 | PP §3.8 | Messaging data list | Accurate; text-only, no attachments — draft doesn't claim attachments | Accurate | Could add "text-only; attachments not supported" for precision. |
| 5 | PP §6.2/§7 | Providers "may include… Cloudinary or other" | Cloudinary verified active; Resend integrated (inactive); Google + Nominatim verified | Incomplete | Name verified providers; mark hosting/DB as placeholders pending founder confirmation. |
| 6 | PP §9 | General security wording | Controls exist (see §G) but no helmet, localStorage JWT, no email verify | Accurate but thin | Keep general wording per approved decision; internal policy carries the detail. |
| 7 | PP §8 retention | "Specific retention periods in internal policy" | No retention schedule exists anywhere | Accurate pointer, **unbacked** | Internal policy must now define the schedule; several deletions are manual-only. |
| 8 | PP §11 rights | Rights "may" be exercised via privacy contact | No self-service erasure/export; account deletion impossible in-app | Accurate but operationally weak | Keep rights text; internal policy must create the manual procedure **and** account-deletion capability is a launch blocker for erasure requests. |
| 9 | TOS §15 / PP (payments) | No payment processing | Confirmed — zero payment code | Accurate | None. |
| 10 | TOS header/PP header | Founder-operated, unincorporated | Matches reality | Accurate | None; lawyer to advise on incorporation timing vs NDPC registration. |
| 11 | PP §16 | International transfers safeguards | Cloudinary/Resend/Google/OSM all cross-border | Accurate, necessary | Name categories; require DPAs. |
| 12 | TOS §12.5 | Copyright contact "to be provided" | No copyright agent/contact exists | Accurate placeholder | Provide before launch (also needed for NDPA/2022 Act compliance posture). |

**Items needing founder confirmation before publication:** production hosting providers, DB host/region, backup arrangements, privacy/legal contact details, business address, whether `RESEND_API_KEY`/`ADMIN_EMAILS` will be set for launch, Cloudinary account region.

---

## 5. Nigerian legal review points (Part 5) — questions for counsel

Statutory framing to verify with a Nigerian lawyer (not legal conclusions):

1. **NDPA 2023 classification** — does FYND's processing make it a *data controller* only, or also a *data processor* for vendors/creators? Does scale trigger "Data Controller/Processor of Major Importance" registration with the NDPC?
2. **DPO requirement** — is a Data Protection Officer mandatory at FYND's current stage, or only above thresholds?
3. **DPIA** — is a Data Protection Impact Assessment required before launch given messaging + location + UGC at scale?
4. **Cross-border transfers** — do NDPC cross-border transfer rules (adequacy/contractual safeguards) require specific contractual terms with Cloudinary, Resend, Google, OSM?
5. **Breach notification** — confirm NDPC breach-notification timeline and whether the internal 72-hour-style procedure should mirror GDPR practice.
6. **Data subject rights** — NDPA right-of-access/correction/erasure/deletion timelines; whether the manual-request procedure satisfies them; **can erasure be fulfilled without an account-deletion feature?**
7. **Age assurance** — is an unchecked self-declaration checkbox sufficient for an 18+ service under NDPA/child-data rules, or is additional friction required?
8. **UGC & copyright** — does the licence clause in TOS §12.3 align with the Copyright Act 2022 (esp. takedown/counter-notice procedure)? Is the founder personally exposed as the operator?
9. **Consumer protection** — distance-selling/marketplace duties under FCCPA and state consumer laws given vendors are independent.
10. **Founder liability** — unincorporated operation: personal liability for data breaches, consumer claims, vendor disputes; recommended incorporation timing.
11. **NDPC registration** — whether FYND must register as a data controller of major importance *before* launch or can register post-launch.
12. **Location data** — whether storing precise lat/lng for vendors/listings plus opt-in device location triggers heightened obligations.

---

## 6. Pre-launch action register (technical)

| Priority | Action | Type |
|---|---|---|
| P0 | Implement the approved 18+ self-declaration checkbox + stored declaration timestamp | Code gap vs approved decision |
| P0 | Implement account deletion (or documented anonymisation) — required to honour erasure rights | Missing feature |
| P0 | Publish privacy contact + legal contact details | Legal placeholder |
| P1 | Enable email verification for accounts (Resend once keyed) | Missing feature |
| P1 | Add helmet/security headers; evaluate `trust proxy` for deployment | Security hardening |
| P1 | Move JWT out of `localStorage` (httpOnly cookie) or accept+document XSS risk | Security hardening |
| P2 | Message delete/edit endpoints or remove dead `deletedAt`/`editedAt` columns' implication | Feature gap |
| P2 | Retention job/schedule + orphaned-media sweep | Ops |
| P2 | Backup/DR arrangement documented | Ops |
| P2 | Review listing-archive media retention vs storage cost | Policy decision |
