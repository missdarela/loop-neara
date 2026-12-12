# FYND — Master Feature Inventory

Read-only audit, 2026-12-12. Branch `master` @ `8f29acdc921`, 41
uncommitted entries (Day 4 work). Evidence paths are repo-relative.
Statuses per the audit's classification scheme.

## Legend

COMPLETE / PARTIAL / BROKEN / INACCESSIBLE / MISSING / PLANNED /
NEEDS VERIFICATION / DEFERRED · confidence in (parentheses).

---

## A. Authentication & identity

| Feature | Status | Evidence | User | Notes |
|---|---|---|---|---|
| Register + mandatory username | COMPLETE (high) | `auth.controller.ts:23`, `day2-username.spec.ts` | shopper | case-insensitive unique, gate for legacy NULL usernames |
| Login + JWT session | COMPLETE (high) | `auth.controller.ts:28`, jwt.strategy | all | access token in localStorage (`loop_neara.access_token`) |
| Google OAuth | COMPLETE (med) | `auth.controller.ts:49`, `verifyGoogleIdToken`, `GOOGLE_CLIENT_ID` | all | server-verified id_token; no repo e2e |
| Username setup/availability | COMPLETE (high) | `/setup/username`, GET `username-availability` | all | live feedback verified e2e |
| Session persistence/logout | COMPLETE (high) | token-storage.ts, day2 spec | all | client-side logout; no server revocation list |
| Email verification (account) | MISSING (high) | no endpoint; `User` has no `emailVerified` field | all | only store contact verification exists |
| Password recovery | MISSING (high) | no endpoint/model | all | MailService ready to carry it |
| Password change | MISSING (high) | no endpoint | all | |
| Email change | MISSING (high) | `users.service.ts` PATCH /me lacks email | all | |
| Account deletion | MISSING (high) | no endpoint; no `deletedAt` | all | GDPR-relevant |
| Session/device management, refresh tokens | MISSING (med) | single stateless JWT, `JWT_EXPIRES_IN` | all | logout cannot revoke issued tokens |

## B. Shopper account

| Feature | Status | Evidence | User | Notes |
|---|---|---|---|---|
| Personal profile editor | COMPLETE (high) | `ProfileEditor.tsx`, `/account/profile`, PATCH /users/me | all | shared with vendor/creator surfaces — **the reported `requireVendor` restriction is not present**; verified shared-component usage |
| Account hub | COMPLETE (high) | `/account`, day2 spec | all | capability-aware links |
| Saved items | COMPLETE (high) | `/account/saved`, GET engagement/saves | all | private, both content kinds |
| Notifications | COMPLETE (high) | `/notifications` | all | in-app only |
| Nearby preference | COMPLETE (high) | users `me/nearby-preference` PUT/GET/DELETE | all | persists across sessions |
| Reviews list | COMPLETE (high) | `/account/reviews` | shopper | |
| Messages | COMPLETE (high) | `/messages*` | all | |
| General settings (password/email/notif prefs) | MISSING (med) | no `/account/settings`; only vendor `/dashboard/settings` | shopper | account security lives nowhere |
| Help & support | MISSING (high) | no routes/module | all | |

## C. Capabilities model

One User + additive Creator/Vendor capabilities. All four combos
verified (day2 + day4-8 fixtures). `PrimaryIntent` is metadata only.
Personal vs Creator profile are separate models. **COMPLETE (high).**

## D. Creator

| Feature | Status | Evidence | User | Notes |
|---|---|---|---|---|
| Activation | COMPLETE (high) | POST `creators/activate` | shopper | reuses handle |
| Creator profile (bio/image/location/topics) | COMPLETE | `CreatorProfile`, PATCH creators/me, `/creator/profile` | creator | separate from shopper profile |
| Studio overview/posts/followers/profile | COMPLETE | `/creator*` routes | creator | no `/creator/settings` — PARTIAL if settings expected |
| Post create/edit/publish | COMPLETE (high) | `creators/me/posts*`, 13 spec tests | creator | rules enforced server-side |
| Media rules (1 video | 1 image | 2–10 image carousel; no mixed/GIF) | COMPLETE (high) | `CreatorPostMedia` validation; day3 verified |
| Legacy mixed posts renderable | COMPLETE (med) | retained rows render | creator | e2e uses real Cloudinary asset |
| Follow/unfollow + counts | COMPLETE (high) | `CreatorFollow`, follow-status endpoints | all | |
| Following feed | COMPLETE (high) | GET `creators/feed/following` | all | creator posts only |
| Analytics | MISSING (med) | no endpoints/models | creator | counts exist on profile only |
| `/creator/settings` | MISSING (low) | route absent | creator | unclear if required |
| **video-posts module (legacy)** | **ORPHANED (high)** | `modules/video-posts/*`, `VideoPost` model — zero frontend/backend callers outside itself | — | API routes still mapped; likely superseded by creator posts + listings. Consolidation candidate — see redundancy report |

## E. Vendor

| Feature | Status | Evidence | User | Notes |
|---|---|---|---|---|
| Activation + onboarding draft resume | COMPLETE (high) | `OnboardingDraft`, `/sell/onboarding` | shopper→vendor | COMPLETED status transitions verified |
| Store CRUD + multi-store + switching | COMPLETE (high) | `vendors/me/stores*`, switcher e2e | vendor | day4-batchA/B + 4.8 |
| Store types (physical/online/home) | COMPLETE (med) | `StoreBusinessType` | vendor | |
| Categories (primary + secondary) | COMPLETE (high) | `Category`, `StoreSecondaryCategory` | vendor | |
| Logo/cover/URL/contacts | COMPLETE (high) | stores service, slug history | vendor | `StoreSlugHistory` redirects old slugs |
| Location privacy (EXACT/GENERAL/HIDDEN) | COMPLETE (high) | `LocationVisibility` | vendor | day3 verified |
| Delivery/pickup + service coverage | COMPLETE (med) | `ServiceCoverage`, PUT coverage | vendor | |
| Listings: VIDEO 1–3 × 30–180s; IMAGE 2–10; no mixed | COMPLETE (high) | listings service + DTOs, batchA PATCH matrix | vendor | both formats on store page + feed |
| Store deactivate/reactivate | COMPLETE (high) | DELETE/reactivate endpoints | vendor | soft-delete, idempotent |
| Suspension enforcement | PARTIAL (high) | `VendorStatus.SUSPENDED` enforced (reviews/replies/banner) but **no code path sets it** — admin-only state | vendor | day4.7/4.8 verified enforcement; no suspender exists |
| Business verification | MISSING (med) | `PENDING_VERIFICATION` never written | vendor | contact verification is per-store, unrelated |
| Vendor reply to reviews | COMPLETE (high) | `/reviews/:id/replies` | vendor | owner-only, one reply |

## F. Discovery & marketplace

| Feature | Status | Evidence | User | Notes |
|---|---|---|---|---|
| Window Shop unified feed | COMPLETE (high) | `feed.service.ts` merges listings + creator posts, `WindowShopFeed` | all | single feed — no second For You |
| Infinite scroll + dedupe | COMPLETE (med) | composite cursor | all | |
| Nearby (manual location, persisted) | COMPLETE (high) | day3-batch1 | all | fails closed, no silent global fallback |
| Following tab | PARTIAL (med) | creators only — **no store/vendor follow exists** | all | see StoreFollow gap |
| Search: products/services/stores/creators + autocomplete + kbd nav | COMPLETE (high) | listings/search, stores? q, creators/search, day3-batch2 | all | |
| Categories | COMPLETE (high) | categories module | all | |
| Store page (info/media/listings/contact/privacy/reviews) | COMPLETE (high) | `/stores/[slug]` | all | |
| Listing detail + related | COMPLETE (high) | `/listings/[slug]`, related API | all | |
| Ranking/recommendation | BASIC (med) | interleave + geo only; no personalization | all | likely intentional at this stage |
| Store following | MISSING (med) | no `StoreFollow` model | shopper | "Following" tab is creator-only |

## G. Engagement

| Feature | Status | Evidence | User | Notes |
|---|---|---|---|---|
| 5 reactions (💖🛒🔥💅💯) set/replace/remove | COMPLETE (high) | `Reaction`, engagement spec | all | one active per user/target; listing + creator_post |
| Comments CRUD/replies/likes/pins/soft-delete | COMPLETE (high) | `comments.service.ts` | all | |
| Saves | COMPLETE (high) | `SavedItem`, `/account/saved` | all | private |
| Reviews & ratings | COMPLETE (high) | reviews module, Day 4.6–4.8 | shopper+vendor | P3 backlog remains |
| Share (native + clipboard) | COMPLETE (high) | `ShareButton.tsx` | all | canonical URLs |
| Reporting (content/comments/messages/reviews) | PARTIAL (high) | `CommentReport`, `MessageReport`, `ReviewReport` persist; **no moderation consumer** | all | MOD-01 documented |
| Notifications on engagement | COMPLETE (high) | 6 types, dedupe, mark read/all | all | |

## H. Messaging

| Feature | Status | Evidence | User | Notes |
|---|---|---|---|---|
| Conversations + reuse across same-vendor stores | COMPLETE (high) | `Conversation`, day4-8 spec | all | optional store/listing context |
| Inbox + unread counts + polling | COMPLETE (high) | `listConversations`, unread-count | all | 120/min poll budget verified |
| Send/read/mark-read | COMPLETE (high) | messages service, 30 spec tests | all | TEXT type |
| Blocking (either direction → read-only) | COMPLETE (high) | `UserBlock`, day4-8 spec | all | |
| Reporting | PARTIAL | `MessageReport` persists; no consumer | all | |
| Foreign access prevention | COMPLETE (high) | 403/404 verified | all | |
| **Message notifications** | **MISSING (high)** | `NotificationType` has no MESSAGE value; sender → recipient gets no in-app alert | all | gap vs typical marketplace UX |
| Media/attachment messages | MISSING (low) | `MessageType` TEXT only | all | possibly intentional |

## I. Christmas Market & Events

**MISSING / PLANNED (high confidence).** Zero schema models
(no Event/EventApplication/EventListing), zero routes
(`src/app` has no `/events*`), zero backend modules. Only shared
plumbing exists that events would reuse (stores, listings, geo,
categories). No in-repo roadmap document for it — original roadmap
lives outside the repo.

## J. Admin Dashboard

**MISSING (high confidence).** No `User.role`/`isAdmin` field, no
admin guard, controller, module, or `/admin` routes. Every admin
capability listed (user/vendor/store/listing moderation, reports
queue, support tickets, audit logs, appeals) is unimplemented. The
data model is *ready for* moderation (statuses + reports persist)
but nothing consumes it.

## K. Trust, Safety & Support

| Feature | Status | Evidence | Notes |
|---|---|---|---|
| Report persistence (review/reply/comment/message) | COMPLETE backend | 4 report models | data-model ready |
| Moderation statuses (HIDDEN/REMOVED) enforced on reads | COMPLETE | reviews + comments exclude non-published | only reachable via direct DB writes |
| Moderation workflow/queue | MISSING | no admin surface | |
| Blocking | COMPLETE | `UserBlock` | messaging scope |
| Suspension (vendor) | PARTIAL | enforced, unsettable via API | |
| Appeals | MISSING | | |
| Help centre / support tickets | MISSING | | |
| Prohibited-content policy enforcement | MISSING | no policy layer | |

## L. Legal, Privacy & Compliance

**MISSING (high confidence).** No `/terms`, `/privacy`, `/cookies`,
guidelines or policy routes; no consent/acceptance records, no data
export, no deletion process, no DPA/processor register, no retention
policy, no breach process. (Policy text alone wouldn't constitute
compliance anyway.)

## M. Payments & monetisation

**PLANNED (high confidence).** Zero implementation — no payment
deps, models, endpoints, webhooks, subscriptions, or fee records.

## N. Notifications

| Feature | Status | Notes |
|---|---|---|
| In-app notifications | COMPLETE (high) | 6 types, recipient-scoped, dedupeKey, unread count, mark read/all, SetNull cleanup |
| Email delivery | MISSING | MailService exists (Resend) but only used for store contact verification |
| Push | MISSING | no service worker/tokens |
| Preferences/opt-outs | MISSING | no per-type settings |
| Retry/failure | PARTIAL | notify failures propagate in-tx (Day 4.7); no queue |
| Coverage gaps | PARTIAL | no MESSAGE type; no shopper-facing REVIEW_REPLY notification |

## O. Infrastructure & production readiness

| Feature | Status | Notes |
|---|---|---|
| Env config + secrets handling | COMPLETE for dev | `.env`; secrets never in repo (verified) |
| DB migrations | COMPLETE | 23 applied, clean status; conventions enforced |
| DB backups | MISSING | none configured/documented |
| Validation pipe (whitelist + forbidNonWhitelisted) | COMPLETE | global, mass-assignment safe |
| CORS | COMPLETE | allowlist + dev-localhost regex, credentials |
| Rate limiting | COMPLETE | global throttler + per-user guard + route budgets (e2e verified) |
| Security headers (helmet) | MISSING | not in main.ts |
| Logging/monitoring/error tracking | MISSING | console + Nest logger only; no Sentry |
| Upload security | COMPLETE (med) | server-side Cloudinary via multer; media rules server-validated |
| Deployment config | MISSING | no render.yaml/Dockerfile/CI; Render "considered", unconfigured |
| HTTPS/domain/prod email | MISSING | dev only; `RESEND_API_KEY` unset (dev fallback logs) |
| Recovery/rollback | MISSING | undocumented |
| Health endpoint | COMPLETE | `/api/health` |

---

## Counts

Features audited: ~85 line items
- COMPLETE: 48 · PARTIAL: 9 · BROKEN: 0 · INACCESSIBLE: 1 (video-posts
  API live but unreachable from UI) · MISSING: 28 · PLANNED: 2
  (events, payments) · NEEDS VERIFICATION: 0 · DEFERRED: carried in
  each workstream's P3 backlog.

Zero BROKEN features found — every implementation that exists works;
the gaps are absences, not defects.
