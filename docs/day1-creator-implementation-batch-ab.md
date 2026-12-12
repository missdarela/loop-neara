# FYND — Day 1 Implementation: Creator Studio Batches A + B

- **Date:** implementation pass on `master @ 8f29acd`
- **Scope:** `docs/day5-creator-studio-audit.md` — CS-01 (Batch A), CS-03/04/05/06 (Batch B)
- **Also landed (user request mid-session):** back arrow on the public listing detail page

## 1. Summary of changes

All five targeted findings implemented and verified live. The block rule now applies to Creator follows through the same `EngagementTargets.assertNotBlocked` either-direction check comments/reactions use (no second blocking system). Both unbounded list endpoints are cursor-paginated on the established `(createdAt, id)` composite cursor. The 10 MB image cap is now enforced server-side after MIME-derived typing. The public profile endpoint is `OptionalJwtAuthGuard`-protected so `isFollowing`/`isOwner` are accurate for authenticated viewers and safe defaults for anonymous ones.

## 2. CS-01 — Block-aware Creator following — COMPLETE

- `CreatorsService.follow()` now calls `targets.assertNotBlocked(userId, profile.userId)` after the self-follow check and **before** the `creatorFollow.upsert` — a rejection writes no follow row, and because `notify()` only runs on success, no `CREATOR_FOLLOW` notification is emitted.
- `EngagementTargets` exported from `EngagementModule` (alongside `NotificationsService`) and injected into `CreatorsService` — reuses the exact either-direction `UserBlock` rule (`blocker→blocked` and `blocked→blocker` both reject with `403 Forbidden "This action is unavailable for this user"`).
- Unfollow, self-follow rejection, response contract (`{following, followersCount}`) unchanged. Existing follow rows untouched.
- **Live-verified:** created a `UserBlock` (creator→shopper2), `POST /creators/:username/follow` → `403`, `creatorFollow` row count 0, `Notification` count 0. Post-unblock follow → `200`, then unfollowed to restore state; test notification deleted. Zero residue.

## 3. CS-03 — Followers pagination — COMPLETE

- `listFollowers(username, cursor?, limit)` — composite `(createdAt, id)` cursor via the shared `decodeCursor`/`encodeCursor` helpers, `orderBy createdAt desc, id desc`, `take: limit+1`, malformed cursor → `400`.
- Controller: `?cursor` + `?limit` (clamped 1–100, default 50). Response `{followers, nextCursor}` — additive; `followers` key preserved.
- Frontend: `getCreatorFollowers(username, {cursor, limit})`; `CreatorFollowersManager` gains a "Load more" button on the followers tab with id/username dedupe on append.

## 4. CS-04 — Creator post pagination — COMPLETE

- `listMine(userId, {cursor?, limit?, status?})` — same cursor convention; optional `status: DRAFT|PUBLISHED|ARCHIVED` filter (invalid → `400`); returns `{posts, nextCursor, counts}` where `counts = {drafts, published, archived}` comes from a `groupBy` on the full owned set — stat cards stay accurate without loading every post.
- Controller: `?cursor`, `?limit` (clamped 1–50, default 24), `?status` (enum-validated).
- Frontend: `getMyCreatorPosts({cursor, limit, status})` → `MyCreatorPostsPage`; `CreatorPostsManager` filter pills now map to the server `status` param with a "Load more" append (id-deduped); `CreatorStudioHome` stat cards read `counts` (the "Posts" card now shows the true total across statuses instead of duplicating "Published").

## 5. CS-05 — Server-side image upload limit — COMPLETE

- `addMedia` rejects `IMAGE` uploads over `MAX_IMAGE_BYTES = 10 MB` with `400 "Images must be 10 MB or smaller"`, after `mediaTypeFromMime` typing and before the Cloudinary upload — no asset is created on rejection.
- Scoped to `CreatorPostsService` only; vendor listing uploads untouched (separate service/controller). GIF rejection and the ≤1-video/≤10-item composition rules unchanged.

## 6. CS-06 — Public profile viewer state — COMPLETE

- `GET /creators/:username` is now `@UseGuards(OptionalJwtAuthGuard)`; `user?.id` is passed to `getPublicProfile`'s existing `viewerId` path.
- Anonymous → `isFollowing: false, isOwner: false`, no viewer lookup. Authenticated owner → `isOwner: true`. Follower → `isFollowing: true`. Verified live on the dev backend (anon vs creator-token calls).
- Frontend: `FollowButton` accepts `initialFollowing`/`isOwner` (seed only — the lazy `follow-status` fetch still reconciles); `CreatorProfileView` passes `profile.isFollowing` and the previously-dead `profile.isOwner` branch now actually renders the "Creator Studio" link for owners.
- **Side effect of the fix:** the profile owner's "Creator Studio" CTA — present in the UI since the page shipped but unreachable because `isOwner` was always `false` — now works.

## 7. Files changed

Backend:
- `backend/src/modules/engagement/engagement.module.ts` — export `EngagementTargets`
- `backend/src/modules/creators/creators.service.ts` — inject targets; block check in `follow()`; paginated `listFollowers`
- `backend/src/modules/creators/creator-posts.service.ts` — paginated `listMine` (+status/counts); `MAX_IMAGE_BYTES` enforcement in `addMedia`
- `backend/src/modules/creators/creators.controller.ts` — `OptionalJwtAuthGuard` on public profile; cursor/limit/status params on followers + me/posts; `CreatorPostStatus` import

Frontend:
- `src/lib/creators-api.ts` — `getCreatorFollowers`/`getMyCreatorPosts` options + `nextCursor`/`counts`/`MyCreatorPostsPage` types
- `src/components/creators/CreatorPostsManager.tsx` — server-side status filter, load-more
- `src/components/creators/CreatorFollowersManager.tsx` — followers load-more
- `src/components/creators/CreatorStudioHome.tsx` — counts-driven stat cards
- `src/components/creators/CreatorProfileView.tsx` — passes `isFollowing`; owner CTA now live
- `src/components/feed/FollowButton.tsx` — `initialFollowing`/`isOwner` props

Incidental (user request): `src/components/listings/ListingBackButton.tsx` (new) + `src/app/listings/[slug]/page.tsx`

Lint-hygiene while touching: three `set-state-in-effect` deferrals aligned to the existing `setTimeout(0)` convention; one unused import removed.

## 8. API contract changes

| Endpoint | Change |
|---|---|
| `GET /creators/:username/followers` | `+nextCursor`; `?cursor`, `?limit` (1–100, default 50) |
| `GET /creators/me/posts` | `+nextCursor`, `+counts`; `?cursor`, `?limit` (1–50, default 24), `?status` |
| `GET /creators/:username` | optional auth → accurate `isFollowing`/`isOwner` |
| `POST /creators/me/posts/:id/media` | images >10 MB → `400` |

All changes are additive or bug-corrective; no response keys removed.

## 9. Tests added

- `creators.service.spec.ts` — +5 follow/unfollow (incl. blocked → no row + no notify), +4 listFollowers pagination, +5 getPublicProfile viewer state
- `creator-posts.service.spec.ts` — +2 image size cap, +6 listMine pagination (pages, empty, bad cursor, status filter, ownership 404)
- `engagement.service.spec.ts` — +1 comment-create blocked-pair regression (reactions path already covered at line 162)

## 10. Tests executed and results

| Suite | Result |
|---|---|
| Backend jest (full) | **365/365 pass** (was 342 — +23 new) |
| Frontend vitest | **140/140 pass** |
| Backend `tsc --noEmit` | clean |
| Frontend `tsc --noEmit` | clean |
| ESLint (all touched files) | clean |
| Playwright — engagement + day3-batch1/2 + day4-8-uat (105 tests × desktop/tablet/mobile) | **105/105 pass** |
| Live API smoke (dev backend :4000) | block→403/no-row/no-notify; me/posts pagination+counts+filter+400s; followers cursor; anon vs owner profile state |

## 11. Regression findings

None. The `react-hooks/set-state-in-effect` lint errors found during verification were **pre-existing** on the same patterns (verified — `CreatorProfileView:61` was untouched original code); fixed in the three touched components per the established `setTimeout` convention.

## 12. Deferred findings

Per scope: CS-02 (post reporting → Day 2 moderation consumer), CS-07/08/09/10/11, TG-01–05, video-posts retirement, account lifecycle, general settings, new notification types.

## 13. Remaining risks

- `EngagementTargets` is now consumed by two modules; a future change to `assertNotBlocked` semantics affects follows too (intended — one rule).
- `listMine` `groupBy` runs on every page fetch — cheap at expected scale; index on `creatorId` covers it.
- Posts manager loses appended pages on post-action reload (same as prior full-reload behavior).
- `initialFollowing` seeds but doesn't resync on prop change — reconciled by the button's own fetch; acceptable.

## 14. Final git status

`master @ 8f29acd` — **56 uncommitted entries** (41 baseline + 14 modified + `ListingBackButton.tsx`; report + audit docs live inside the already-untracked `docs/`). No commits, no pushes, no migrations, no schema changes, no DB residue (test block/follow/notification all removed).
