# FYND — PHASE 3 VIDEO EXPERIENCE — V1 IMPLEMENTATION REPORT

Implements Batches A–D of `docs/audits/FYND-PHASE3-VIDEO-AUDIT.md` per the
approved decisions in `docs/fynd-video-playback-implementation-plan.md`
(muted autoplay default, user-enabled sound, one shared player).

---

## 1. Architecture implemented

```
src/components/media/
  VideoPlayer.tsx            shared <video> wrapper (all surfaces)
  PlaybackCoordinator.tsx    feed-scoped context: one active player
  playback-utils.ts          pure helpers (active-pick, preload policy)
  playback-prefs.ts          prefers-reduced-motion + Save-Data hooks
  use-visible-media.ts       shared IntersectionObserver hook
  use-media-query.ts         matchMedia hook (responsive mounting)
  playback-utils.test.ts     9 unit tests (node env)
```

**PlaybackCoordinator** is opt-in: it only exists inside
`WindowShopFeed`'s feed area. Players register an imperative
`{play, pause, element}` handle plus a visibility flag driven by their
own IntersectionObserver (threshold 0.6). The coordinator keeps exactly
one active player — the visible candidate with the highest sequence
number (most recently intersected) — pauses all others, and promotes
the next candidate on unmount/scroll-out. No global singleton: detail
pages and permalinks render `VideoPlayer` without `coordinated`, so
they stay independently playable (native `controls` or
`autoplayWhenVisible`).

**VideoPlayer** modes:
- `coordinated` + `playbackId` — feed autoplay via coordinator.
- `autoplayWhenVisible` — standalone muted autoplay ≥60% visible
  (creator post permalink carousel).
- neither — manual (hover-play grids, native controls).

Always: muted-by-default with user override (React `muted` prop quirk
handled via effect), `playsInline`, `loop`, poster-first lazy preload
(`"none"` until ~400 px from viewport; `"none"` forever under Save-Data),
buffering spinner, error overlay with Retry, and suppression of all
autoplay under `prefers-reduced-motion` or Save-Data/2g.

## 2. Batch status

| Batch | Status | Evidence |
|---|---|---|
| A — shared foundation | **DONE** | 5 new files; 9/9 vitest; tsc+eslint clean |
| B — mobile feed migration | **DONE** | FeedCard + CreatorFeedCard on VideoPlayer; MediaCarousel plays active slide; pause/mute/progress added to creator cards; e2e mobile 10/10 |
| C — dual-mount consolidation | **DONE** | `useMediaQuery("(min-width: 768px)")` single-mount; sentinel observer re-subscribes on breakpoint change; e2e layout test ×3 viewports |
| D — remaining surfaces | **DONE** | FeedGridCard, CreatorGridCard (+hover-play parity), CreatorProfileView PostTile, PublicPostView, ListingMediaGallery, CreatorPostsManager, CreatorStudioHome tiles |

## 3. Files changed

**Created:**
- `src/components/media/{VideoPlayer,PlaybackCoordinator,playback-utils,playback-prefs,use-visible-media,use-media-query}.ts(x)` + `playback-utils.test.ts`
- `e2e/phase3-video.spec.ts`

**Modified:**
- `src/components/feed/WindowShopFeed.tsx` — single-mount layouts + `PlaybackCoordinator` scope + sentinel dep fix
- `src/components/feed/FeedCard.tsx` — VideoPlayer + coordinator, `useVisibleMedia` for image slideshow
- `src/components/feed/CreatorFeedCard.tsx` — VideoPlayer/carousel coordinated, pause overlay, mute, progress
- `src/components/feed/MediaCarousel.tsx` — coordinated/autoPlayActive/hoverPlay modes, active-slide playback, shared mute, paused overlay, tap-toggle
- `src/components/feed/FeedGridCard.tsx`, `CreatorGridCard.tsx` — VideoPlayer hover-play
- `src/components/creators/{CreatorProfileView,PublicPostView,CreatorPostsManager,CreatorStudioHome}.tsx`
- `src/components/listings/ListingMediaGallery.tsx`

**Intentionally untouched:** `VideoRecorder`, `ListingVideoStep`,
`ListingPreviewStep`, `PostComposer`, `ListingMediaStack` (upload/recording
previews — blob URLs/`srcObject`, permanently independent). No backend,
schema, or migration changes. Creator-post duration parity deferred per scope.

## 4. Playback behaviour by surface (after V1)

| Surface | Autoplay | Coordination | Sound | Controls |
|---|---|---|---|---|
| Mobile listing card | muted, ≥60% visible, one-at-a-time | feed coordinator | mute toggle | tap play/pause + progress |
| Mobile creator card (video) | same | coordinator | mute toggle | tap + progress + pause overlay |
| Mobile creator carousel | active slide only | coordinator per-slide | carousel mute toggle | tap + dots + pause overlay |
| Desktop grid (listing + creator) | hover only, prefs-gated | none (explicit intent) | muted | hover play/pause + play badge |
| Search / Store grids | inherits FeedGridCard | none | muted | hover |
| Creator profile tiles | none (poster) | none | muted | lazy preload + error state |
| Post permalink | active slide / n/a | `autoplayWhenVisible` | mute toggle (carousel) / native | carousel tap or native controls |
| Listing detail gallery | none until play | none | native controls | full native + thumbnails |
| Studio/manager tiles | none (poster) | none | muted | lazy preload + error state |

## 5. Tests executed (actually run)

- `npx tsc --noEmit` — clean
- `npx eslint` on all changed dirs — clean
- `npx vitest run` — **176/176 pass** (19 files; incl. 9 new playback-utils tests)
- `npx playwright test e2e/phase3-video.spec.ts` — **30/30**
  (18 executed + 12 viewport-appropriate skips): single-mount layouts,
  ≤1 playing video, scroll pause/resume, mute toggle, reduced-motion,
  Save-Data preload=none, error/retry overlay, detail + permalink
  independence, carousel active-slide playback — across mobile/tablet/desktop
- Regression run (`guest-shopper`, `engagement`, `reaction-toggle`,
  `creator-journey`, `listing-sale-rent`): **all pass EXCEPT two
  pre-existing failures unrelated to this change** (see §7).
- `next build` — NOT run (`next dev` live on :3000; AGENTS.md rule).

## 6. Notable implementation details / bugs fixed during verification

- `containerClassName` initially *replaced* the wrapper's base classes,
  dropping `relative h-full w-full` on gallery/permalink players — caught
  by regression run, fixed (base classes now always applied).
- Feed sentinel `IntersectionObserver` now re-subscribes on breakpoint
  switches (`isDesktop` dep) so infinite scroll survives responsive
  layout swaps.
- SSR renders the mobile layout (`ssrValue=false`); desktop/tablet swap
  to the grid immediately after hydration — one frame of mobile layout
  on desktop first paint (accepted trade-off, documented).

## 7. Known limitations & remaining risks

- **Pre-existing e2e failures (NOT from this change):**
  - `reaction-toggle.spec.ts` "feed card" ×3 viewports — the untracked
    `InterestsPrompt` dialog intercepts pointer events for authenticated
    fixture users with no saved interests (needs spec-side suppression
    or prompt fix — separate task).
  - `engagement.spec.ts` "listing detail — reaction picker" ×3 — spec
    expects menuitem `/Love — selected/` but `ReactionButton` emits
    `Love, selected. Tap to remove` (stale spec vs committed component).
- Scroll position resets to top on breakpoint crossing (layout remount) —
  inherent to single-mount; previously the hidden tree kept scrollTop
  inconsistently anyway.
- Unmuted autoplay after scroll-back may be rejected without recent user
  activation — video stays paused until tap (browser policy, by design).
- `preload="none"` + `play()` relies on browser fetch-on-play; verified
  working in Chromium; iOS Safari spot-check still recommended (V2 UAT).
- Coordinator scope is per-`WindowShopFeed` mount; SearchPage/StorePage
  grids intentionally uncoordinated (hover = explicit intent).
- MediaCarousel slides each mount a `<video>` (lazy preload gated by IO);
  only the active slide registers/plays.

## 8. Product decisions still required

1. Desktop grid sound toggle / click-to-detail vs hover-play-only
   (currently hover-play muted, click navigates).
2. Creator-post video duration limits (backend parity — explicitly out
   of scope).
3. Whether `autoplayWhenVisible` on permalinks should offer unmute
   (carousel mute toggle covers multi-media; single video uses native
   controls).
4. InterestsPrompt e2e suppression strategy (blocks authenticated feed
   specs — separate defect).
