# FYND — Day 5, Batch 1: Creator Studio Comprehensive Audit

- **Date:** audit pass on `master @ 8f29acd` (verified live this session)
- **Mode:** READ-ONLY — no code, schema, migration, DB or git changes
- **Baseline:** 41 uncommitted entries intact (verified via `git status --porcelain | wc -l`)
- **Scope:** `backend/src/modules/creators/` (controller 307 ln, creators.service 607, creator-posts.service 507, feed.service 502, dto 243, 3 spec files) + `src/app/creator/**`, `src/app/creators/**`, `src/components/creators/` (8 components), `src/lib/creator-*.ts`, engagement/notifications integration, e2e coverage

---

## 1. Executive summary

Creator Studio is **the most complete surface outside the core marketplace loop**. The confirmed product rules (standalone video, standalone image, 2–10 image carousel, no mixing, no video carousels, no GIF, JPEG/PNG/WebP only) are enforced **twice** — client-side (`src/lib/creator-media.ts`) and server-side at both `addMedia` and the `publish` gate (`creator-posts.service.ts`). Legacy mixed posts stay renderable via `MediaCarousel`; the rule only blocks *new* mixed compositions.

All four account combinations work: activation never consults vendor state, `/creator` is `ProtectedRoute`-only (non-creators get the activation form), and creator capability is keyed solely on `CreatorProfile` existence — vendor status grants nothing.

The genuine gaps are all in the **P2/P3 band**: follow does not honor `UserBlock` (blocked users can follow and trigger notifications to their blocker), there is no post-level report surface, follower/post lists lack pagination, the server image cap is 100 MB not 10 MB, and the studio has no Settings section or per-post engagement analytics. Zero broken features; zero missing critical paths.

**Verdict: FUNCTIONALLY COMPLETE with targeted P2/P3 hardening needed.**

## 2. Feature inventory and status

| # | Feature | Status | Evidence | Confidence |
|---|---------|--------|----------|-----------|
| 1 | Creator activation (any account, vendor-independent) | COMPLETE | `POST /creators/activate`, `creators.service.ts:78-118`; spec covers shopper-only + shopper+vendor activation | High |
| 2 | Own profile (GET/PATCH /creators/me) + counts | COMPLETE | `creators.service.ts:120-168`; username delegated to account profile editor | High |
| 3 | Public profile + post gallery | COMPLETE | `GET /creators/:username`, `/creators/:username/posts`; `CreatorProfileView.tsx` (anonymous-safe, cursor grid) | High |
| 4 | Public post permalink | COMPLETE | `GET /creators/:username/posts/:postId`; `PublicPostView.tsx`; e2e `engagement.spec.ts:556` | High |
| 5 | Studio Overview (stats + recent posts) | COMPLETE (aggregate counts only) | `CreatorStudioHome.tsx` — Posts/Published/Drafts/Followers + recent 6 | High |
| 6 | Studio Posts manager (filter, publish, archive, delete, edit-draft) | COMPLETE | `CreatorPostsManager.tsx`; all actions verified against service | High |
| 7 | Studio Followers manager (followers + following tabs) | COMPLETE (cap: first 100 followers) | `CreatorFollowersManager.tsx`; `listFollowers` `take:100` | High |
| 8 | Studio Profile editor (displayName/bio/locationLabel/topics) | COMPLETE | `CreatorProfileEditor.tsx`; username correctly excluded | High |
| 9 | Studio Settings section | MISSING | No nav item or page; `CreatorStudioShell.tsx` NAV_ITEMS has 5 entries | High |
| 10 | Post composer (draft → media → publish) | COMPLETE | `PostComposer.tsx` 719 ln; sequential upload, reorder, location search, topics | High |
| 11 | Media composition rules (video standalone / image carousel / no GIF / no mixing) | COMPLETE | `creator-posts.service.ts:178-225,414-449` + `creator-media.ts`; spec-covered | High |
| 12 | Draft/edit/archive/delete lifecycle | COMPLETE | `creator-posts.service.ts` (DRAFT-only media ops, PUBLISHED metadata edits, hard delete + Cloudinary cleanup) | High |
| 13 | Unified feed inclusion (Window Shop) | COMPLETE | `feed.service.ts:221-300` — listings + creator posts merged, geo/category aware | High |
| 14 | Following feed | COMPLETE | `GET /feed/following` (JWT), `feed.service.ts:355-400`; username invariant guard | High |
| 15 | Nearby/geo matching on post location | COMPLETE | `CreatorPostLocationDto` (lat/lng validated, city/state/country only); `locationData` strips address-level fields | High |
| 16 | Follow/unfollow + status | COMPLETE — see CS-01 | `follow()`/`unfollow()`/`getFollowStatus()`; idempotent upsert, self-follow rejected | High |
| 17 | Reactions/comments/saves on posts | COMPLETE | Unified engagement targets (`engagement-targets.ts` — PUBLISHED check + either-direction block) | High |
| 18 | Share (permalink) | COMPLETE | `shareUrl` on `CreatorFeedCard` + `PublicPostView` | High |
| 19 | Post-level reporting | MISSING — see CS-02 | No `creatorPostId` on any report model; reports exist for comments/reviews/conversations only | High |
| 20 | CREATOR_FOLLOW notification | COMPLETE | Deduped `creator_follow:{actor}:{creator}`; actor=recipient self-guard | High |
| 21 | Engagement notifications (reaction/comment) on posts | COMPLETE | `notifications.service.ts` carries `creatorPostId` for click-through | High |
| 22 | Creator search (SearchPage Creators scope + autocomplete) | COMPLETE | `GET /creators/search` (120/min throttle, blank-guard, cursor) + `SearchPage.tsx`; e2e `day3-batch1/2` | High |
| 23 | Per-post engagement analytics in Studio | PARTIAL — see CS-08 | `reactionCount`/`commentCount` stored; not rendered in studio cards | High |
| 24 | Upload progress UX | PARTIAL — see CS-07 | Filename-level `uploading` indicator only; no byte progress | High |
| 25 | Legacy mixed-media posts renderable | COMPLETE | `MediaCarousel` renders VIDEO+IMAGE sets; publish/addMedia only block *new* mixes | High |

## 3. Creator activation findings

Verified end-to-end:

- **Entry point:** `GET /creator` → `CreatorStudioHome` fetches `getMyCreatorProfile`; a 404 renders the activation form in place (no redirect, no dead end). Account menu (`AccountPanel.tsx:184-191`, `SiteMenu.tsx:191`) shows "Creator Studio" vs "Become a creator" based on lazy capability detection.
- **Requirements:** authenticated + global `User.username`. Accounts without a username get `400 Set a username…` — they pass through username setup at login, so this is a data-invariant guard, not a UX path.
- **Handle:** creator handle IS the account username — no second username system (correct per architecture).
- **Combos:** spec proves shopper-only and shopper+vendor activation; vendor state is never read. Shopper+Creator and all-three work by construction (capability = `CreatorProfile` row exists).
- **Failure/recovery:** second activation → `409 Conflict`; every `/creator` subpage handles the 404-not-creator state with an activation CTA rather than an error.
- **No findings.** Activation is clean.

## 4. Creator profile findings

- Profile fields (displayName ≤80, bio ≤500, locationLabel ≤120, topics ≤10×50) all DTO-validated; `PATCH` rejects empty payloads.
- Avatar is the **single account avatar** (`user.avatarUrl` surfaced through `toPublicProfile`) — no duplicate creator avatar system; the handle/name edits live in the universal profile editor, not here. Decision preserved.
- Public shape is safe: `PUBLIC_PROFILE_SELECT` never exposes `userId`/email; `toPublicProfile` strips internals and adds `fallbackName`.
- `listPublicPosts`/`getPublicPost` return PUBLISHED only — drafts and archives answer 404 indistinguishably (correct).
- Public location exposure is city/state only; lat/lng stay server-side for Nearby matching.
- **CS-06 (P3):** `getPublicProfile(username, viewerId?)` accepts a `viewerId` the controller never passes, so `isFollowing`/`isOwner` are always `false` in the payload. Harmless today (FollowButton uses `follow-status`) but the fields are misleading dead output.

## 5. Creator Studio dashboard findings

- **Nav:** Overview / New post / Posts / Followers / Profile — no Settings entry (**CS-09**).
- **Overview:** 4 stat cards (Posts, Published, Drafts, Followers) — `postsCount` counts PUBLISHED only while the "Posts" label implies all statuses; `Published` duplicates it. Minor labeling overlap, not a defect.
- **Posts:** status filter pills (ALL/PUBLISHED/DRAFT/ARCHIVED), edit-draft → `/creator/new?post=id`, publish/archive/delete with `window.confirm` on delete; busy-state per card; error surface. **No per-post reaction/comment counts rendered** despite the data being on the post object (**CS-08**).
- **Followers:** two tabs, unfollow action on following rows, links to creator profiles where `isCreator`. Follower list truncated at 100 (**CS-03**).
- **Loading/error/empty:** skeleton grids on Overview and Posts; explicit error and not-creator states on every subpage. All good.

## 6. Publishing and media findings

Verified against the confirmed rules — all enforced server-side, mirrored client-side:

- **Composition:** `addMedia` rejects video+image mixing either direction, a second video, >10 items; `publish` re-validates the full set (empty → 400, >1 video → 400, video+images → 400). GIF rejected at the MIME boundary (`mediaTypeFromMime` returns null for `image/gif`) and gets a dedicated client message.
- **Size:** transport cap is a single `MAX_VIDEO_BYTES = 100 MB` for ALL media — a 50 MB JPEG passes server validation; the 10 MB image cap exists only in `creator-media.ts` (**CS-05**).
- **MIME:** accepted set = jpeg/png/webp + broad video list + `application/octet-stream` (which `mediaTypeFromMime` then rejects → 400; octet-stream in the validator is dead weight but harmless).
- **Draft behaviour:** post is created DRAFT-first, media attaches per-file, publish is a separate explicit step; `update` allowed on DRAFT+PUBLISHED (caption/location/topics), media ops DRAFT-only — all enforced.
- **Editing flow:** `/creator/new?post=<id>` loads the draft into the composer; non-draft → "Only draft posts can be edited here."
- **Ordering:** left/right moves on the composer persist via `reorderMedia` (exact-set validation server-side).
- **Failure recovery:** uploads run sequentially with a filename indicator; a mid-batch failure leaves the earlier files attached to the draft and surfaces the API error — the user can re-add and republish. No silent loss. No byte-level progress (**CS-07**).
- **Delete:** hard delete + best-effort Cloudinary cleanup (`deleteAssetQuietly` logs and continues).
- **Location:** optional structured place via `searchLocations` → lat/lng + city/state/country only; disconnecting a location deletes the orphan row best-effort.
- **Legacy:** `MediaCarousel` renders mixed VIDEO+IMAGE sets — pre-rule posts stay renderable.
- **Video duration:** no min/max for creator videos (listings enforce 30–180 s; creator rules don't specify one) — **needs a product decision**, not a defect.

## 7. Engagement findings

- Reactions (5 types), comments (with replies/likes/pins/report), saves — all unified across `listingId`/`creatorPostId` targets with a PUBLISHED-status check and an either-direction `UserBlock` check at `engagement-targets.ts:86-100`.
- **CS-01 (P2): `follow()` does not honor `UserBlock`.** A user blocked by the creator can still follow them and fires a `CREATOR_FOLLOW` notification *to the blocker*. Comments and reactions check blocks; follows don't — inconsistent trust boundary.
- **CS-02 (P2): no report surface for posts.** `POST /engagement/comments/:id/report` covers comments; `ReviewReport` covers reviews/replies; `Report` covers conversations. A creator post (or a listing) itself cannot be reported.
- Notifications: `CREATOR_FOLLOW` deduped per (follower, creator) — re-follows never re-notify; reaction/comment notifications carry `creatorPostId` → click-through to the permalink works (e2e-verified).
- Saved items: mixed creator posts + listings render in `SavedView` with correct kind labels.
- No follower-count privacy controls, no private accounts (not in requirements).

## 8. Backend/database findings

- **Guards:** every write is `JwtAuthGuard`; public reads (profile, posts, followers, unified feed, search) are anonymous-safe; `/feed/following`, `follow-status`, `me/*` guarded. Search throttled 120/min. Correct throughout.
- **Ownership:** `findOwnedPost` resolves the caller's profile then matches `creatorId` — foreign access is a 404 indistinguishable from missing (correct).
- **Pagination:** public posts/search/feed all cursor-paginated on (createdAt,id). **CS-03:** `listFollowers` `take:100` no cursor. **CS-04:** `listMine` returns every post+media with no page bound — fine at current scale, a hotspot for prolific creators.
- **Transactions:** follow+notify is post-commit by design (notification failures never 500 the request — deliberate `notify()` error swallow). Consistent with codebase convention; not flagged.
- **Feed:** unified merge fetches `limit+1` from both sources, interleaves by `publishedAt`, compound cursor; creator rows excluded when `type` filter set (`creatorEligible`); category matching via topic terms.
- **CS-06:** dead `viewerId` path noted in §4.
- **Orphan check:** the `video-posts` module remains the known INACCESSIBLE orphan from the master audit — `CreatorPost`/`CreatorPostMedia` are the live models; no duplication inside the creators module itself.

## 9. Security and permission findings

| ID | Priority | Finding |
|----|----------|---------|
| CS-01 | P2 | `follow()` skips the `UserBlock` check that comments/reactions enforce → blocked actors can follow + notify their blocker. Fix: reuse the block-check in `engagement-targets.ts` (or extract a shared `assertNotBlocked`) inside `CreatorsService.follow`. Test: block → follow returns 403, no notification row. |
| CS-02 | P2 | No report endpoint for creator posts (or listings). Depends on the moderation-consumer decision from the master audit. Fix: post-level `Report` target or `CreatorPostReport` model + report UI on `CreatorFeedCard`/`PublicPostView`. Test: report persists once per (post, reporter); moderation queue receives it. |
| CS-05 | P3 | `MaxFileSizeValidator(100 MB)` covers images too — server never enforces the documented 10 MB image cap. Fix: kind-aware size check in `addMedia` after `mediaTypeFromMime`. Test: >10 MB JPEG → 400. |

No other permission gaps: write endpoints are all JWT+ownership-scoped, public endpoints leak nothing account-internal, location precision is correctly reduced on public surfaces, and vendor capability never intersects creator checks (verified — `creators.service.ts` reads only `CreatorProfile`).

## 10. Responsive and accessibility findings

- Studio shell nav is `overflow-x-auto` pills — collapses cleanly to mobile widths; "Switch to Shopping" collapses to "Shopping".
- Overview/post grids use `grid-cols-2 sm:grid-cols-3/4`; composer is single-column throughout.
- `aria-label`s on all icon-only post actions (Edit draft/Publish/Archive/Delete); `aria-current` on nav; FollowButton handles the anonymous auth-prompt sheet.
- `<img>` over `next/image` for Cloudinary URLs is deliberate (eslint-disabled consistently with listing cards).
- e2e runs all three viewports; no creator-specific overflow issues were reported in the Day 4.8 sweep (which covers `/creator` routes via the shared shell).
- No dedicated creator responsive spec exists — covered indirectly (see §14).

## 11. Existing functionality that must NOT be rebuilt

- Unified feed composition (`feed.service.ts`) — listings + creators in one stream is the decided architecture; do not fork a creator-only discover feed.
- Single-avatar system (account `avatarUrl` feeds creator cards) — do not add a creator avatar field.
- Username = global handle — do not add a creator handle.
- `MediaCarousel`, `EngagementBar`, `FollowButton`, `MediaCarousel` mixed-media rendering — already correct and shared.
- Draft→media→publish pipeline + `mediaTypeFromMime` + Cloudinary per-post folders — correct; extend, don't replace.
- Activation-in-place pattern (404 → form) — keep it.

## 12. Missing and incomplete functionality

| ID | Priority | Actual | Expected | Fix | Deps |
|----|----------|--------|----------|-----|------|
| CS-01 | P2 | Follow ignores blocks | Blocked users can't follow or notify | Block check in `follow()` | none |
| CS-02 | P2 | No post report | Report action on posts → moderation | New report target + UI + queue | admin/moderation surface |
| CS-03 | P3 | Followers capped at 100 | Paginated follower list | Cursor on (createdAt,id) | none |
| CS-04 | P3 | `listMine` unbounded | Paginated studio posts | Cursor or take/skip | none |
| CS-05 | P3 | Images accepted to 100 MB | 10 MB image cap server-side | Per-kind size check | none |
| CS-06 | P3 | `isFollowing`/`isOwner` always false | Remove dead fields or pass viewerId | Pick one | none |
| CS-07 | P3 | No upload progress | Per-file progress indication | XHR progress events in `uploadCreatorPostMedia` | none |
| CS-08 | P3 | No per-post metrics in studio | reaction/comment counts on manager cards | Render existing fields | none |
| CS-09 | P3 | No Settings section | Studio settings (notification prefs, account links) | Depends on platform notification prefs | CS-02 of master audit |
| CS-10 | P3 | No notification preferences | Per-type opt-out | `NotificationPreference` model + `notify()` gate | platform-level |
| CS-11 | P3 (decision) | No creator video duration rule | Confirm limit (listings: 30–180 s) | Product decision, then enforce | product |

## 13. Redundancy and consolidation opportunities

- **None inside the creators module.** The only adjacent redundancy remains the master-audit's orphaned `video-posts` module (live API, zero callers) — its fate is a separate decision (audit rows → retire), not a Creator Studio change.
- `getPublicProfile`'s unused `viewerId` path (CS-06) is the only internal dead branch.
- `application/octet-stream` in `CREATOR_MEDIA_MIME` is unreachable (always rejected by `mediaTypeFromMime`) — remove or wire to a real type.

## 14. Testing gaps

**Covered:** backend specs — media rules + publish gate (13 its), activation/coexistence/search (10 its), feed merge/geo/cursor/pagination/following (5 describes); e2e — creator search + autocomplete (`day3-batch1/2`), engagement on creator posts + permalink + notification click-through (`engagement.spec.ts` 37 mentions), creator fixture across UAT.

**Gaps:**
- **TG-01 (P2):** no e2e for the **composer** (draft → upload → publish) — blocked on a real Cloudinary upload path (same limitation as listings, documented in Day 4.8).
- **TG-02 (P3):** no e2e for studio surfaces — Posts manager actions, Followers tabs, Profile editor save, public profile page.
- **TG-03 (P3):** no e2e for activation form UI (service-level only).
- **TG-04 (P3):** no spec asserting `follow()` + block interaction (doesn't exist yet — CS-01 fix must add one).
- **TG-05 (P3):** no vitest render tests for creator components (pattern established by `ReviewForm.test.tsx`).

**Not run this pass:** all suites (read-only audit; numbers cited are from previously executed runs this session — backend jest 342/342, e2e 257/4-skip).

## 15. Recommended implementation batches

**Batch A — trust boundary (unblocks CS-01):** `UserBlock` check in `CreatorsService.follow` + regression spec asserting follow-after-block → 403 and no notification. Zero deps, smallest diff, highest value.

**Batch B — server-side hardening:** CS-05 (per-kind size), CS-03 (followers cursor), CS-04 (`listMine` pagination), CS-06 (dead fields). All independent, all backend-only, all spec-coverable.

**Batch C — studio depth:** CS-08 (metrics on manager cards), CS-07 (upload progress), then CS-09/CS-10 once platform notification preferences are decided. Frontend-forward.

**Batch D — content reporting (CS-02):** post-level report model + UI + admin consumer — schedule with the Wave-2 moderation work from the master roadmap; do not build the report surface before a consumer exists.

**Batch E — coverage:** TG-02/03/05 e2e + render tests; TG-01 with the shared media-upload path (joint with listings).

**Decision needed (CS-11):** creator video duration limits — product call, then Batch B.

**Dependency order:** A and B are fully independent → C independent → D waits on moderation consumer → E continuous.

---

*Verified state: `master @ 8f29acd`, 41 uncommitted entries preserved, backend :4000 healthy, frontend dev :3000 running, MySQL container healthy. All file:line evidence captured this session. Findings marked "verified" were traced end-to-end in source; nothing in this report is assumed.*
