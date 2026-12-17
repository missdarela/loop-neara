# FYND — PHASE 3 VIDEO EXPERIENCE AUDIT (V0)

**Scope:** read-only audit of every video playback surface, duplication,
playback behaviour, and a concrete V1 plan for a unified video experience.
**Baseline docs:** `docs/fynd-video-playback-implementation-plan.md` (older
approved-decisions plan — this audit re-validates it against current code)
and the approved decisions it records: muted autoplay default,
user-enabled sound, one shared player for Creator + Vendor video.
**Method:** static code inspection only. No code, schema, DB or git changes.

---

## 1. Component inventory

### Feed surfaces (all inside `WindowShopFeed`)

`WindowShopFeed.tsx` renders **two complete layouts simultaneously**:

- **Mobile** — vertical snap-scroll (`md:hidden`, lines ~777–810):
  - `FeedCard.tsx` — listing cards. `<video muted loop playsInline
    preload="metadata">` + per-card `IntersectionObserver` (threshold
    0.6) → play on ≥60% visible, pause on exit; tap toggles play/pause;
    mute toggle button; thin progress bar; image-slideshow variant for
    IMAGE listings (auto-advance 4 s).
  - `CreatorFeedCard.tsx` — creator posts. Single video gets
    **`autoPlay` with NO IntersectionObserver, NO pause control, NO
    mute toggle**; multi-media posts render `MediaCarousel`.
- **Tablet/desktop** — poster grid (`hidden md:block`, lines ~813–855):
  - `FeedGridCard.tsx` — listing cards. `<video muted loop
    preload="metadata">`, `onMouseEnter → play()`, `onMouseLeave →
    pause()`. No visibility observer (fine — hover implies visible).
  - `CreatorGridCard.tsx` — creator posts. `<video muted loop
    preload="metadata">` — **never plays**, poster frame only.

Both trees mount every loaded item → **every card exists twice in the
DOM** (two `<video>` elements per item, two observers for FeedCard).
`preload="metadata"` fires for both copies; HTTP cache likely dedupes
bytes but DOM/observer cost doubles.

### Other playback surfaces

| Surface | File | Behaviour |
|---|---|---|
| Search results | `search/SearchPage.tsx:1095` → `FeedGridCard` | hover-play (same as feed grid) |
| Store page listings | `stores/StorePage.tsx:261` → `FeedGridCard` | hover-play |
| Creator profile grid | `creators/CreatorProfileView.tsx` `PostTile` | static `<video preload="metadata">` (never plays) + `MediaCarousel` for multi |
| Creator post permalink | `creators/PublicPostView.tsx:29` | single video **native `controls`**, loop, playsInline; multi → `MediaCarousel` |
| Listing detail | `listings/ListingMediaGallery.tsx:47` | active-item `<video controls playsInline preload="metadata">`, thumbnail switcher, `key=` remount per selection |
| Creator multi-media | `feed/MediaCarousel.tsx:60` | per-slide `<video muted loop playsInline preload="metadata">` — **no play logic at all** (frozen poster) |
| Listing wizard demo | `listings/ListingMediaStack.tsx` | static asset mp4, `autoPlay muted loop`, click play/pause — marketing demo, independent |
| Upload preview | `listings/ListingVideoStep.tsx`, `VideoRecorder.tsx`, `ListingPreviewStep.tsx`, `creators/PostComposer.tsx`, `CreatorPostsManager.tsx`, `CreatorStudioHome.tsx` | blob-URL previews + `getUserMedia`/`MediaRecorder` — **must stay independent** of any shared player |

**Stores tab** (`StoresFeed` → `StoreGridCard`) has no video — logo/image
cards only.

---

## 2. Confirmed issues

| # | Severity | Issue | Evidence |
|---|---|---|---|
| V-1 | **High** | `CreatorFeedCard` `autoPlay`s every mounted creator video with no visibility gate → **multiple feed videos play simultaneously** (all appended pages mount eagerly). No pause/unmute controls. | `CreatorFeedCard.tsx:40-49` |
| V-2 | **High** | No playback coordinator exists. `FeedCard` manages itself per-card; nothing prevents N simultaneous players across cards/surfaces. | per-card `IntersectionObserver` in `FeedCard.tsx:57-73` only |
| V-3 | **Medium** | Mobile + desktop layouts both mounted → duplicate `<video>` DOM, duplicate observers, double metadata preloads. | `WindowShopFeed.tsx:777-855` |
| V-4 | **Medium** | `MediaCarousel` videos never play — multi-media creator posts show frozen posters everywhere (feed, profile, permalink). Inconsistent with video-first product. | `MediaCarousel.tsx:59-68` |
| V-5 | **Medium** | No `prefers-reduced-motion` or `navigator.connection.saveData` handling anywhere — autoplaying video ignores both. | repo-wide grep: zero matches for video |
| V-6 | **Medium** | No loading/buffering/error UI on any custom player; failed Cloudinary URLs show a black box silently. | all `<video>` sites lack `onError`/`onWaiting` handling |
| V-7 | **Low** | Inconsistent mute UX: `FeedCard` has a mute toggle; creator feed cards have none; detail pages use native `controls` (unmute via browser UI). | `FeedCard.tsx:235-244` vs `CreatorFeedCard` (none) |
| V-8 | **Low** | `preload="metadata"` on every card means every appended page fetches video metadata for off-screen items; no `data-src` lazy pattern. | all feed `<video>` tags |
| V-9 | **Info** | Backend duration enforcement is **inconsistent**: listings enforce 30 s–180 s server-side via Cloudinary `duration`; creator posts store `durationSeconds` but apply **no window**. | `listings.service.ts:316-318,1042+` vs `creator-posts.service.ts:306-308` (records only) |
| V-10 | **Info** | Upload/recording previews (`VideoRecorder`, `ListingVideoStep` theater mode, `PostComposer`) are blob-URL/`srcObject` based and correctly independent — must not be migrated to the shared player. | `VideoRecorder.tsx:90-91,187-188` |

---

## 3. Current playback behaviour by surface

| Surface | Autoplay | Visibility gate | Sound | Controls | Notes |
|---|---|---|---|---|---|
| Mobile listing card | muted, on ≥60% visible | yes (per-card IO) | toggle btn | tap play/pause + progress bar | most complete impl |
| Mobile creator card | **always** (autoPlay attr) | **none** | none | none | V-1/V-2 |
| Mobile creator multi-media | none | n/a | muted | carousel swipe only | videos frozen (V-4) |
| Desktop listing card | on hover only | n/a (hover≈visible) | muted fixed | native none; hover only | no unmute path |
| Desktop creator card | none | n/a | muted | none | poster only |
| Search / Store grids | on hover | n/a | muted | hover only | same FeedGridCard |
| Creator profile tiles | none | n/a | muted | none | poster only |
| Creator permalink | none until user plays | n/a | native controls | full native | single video OK; carousel frozen |
| Listing detail | none until user plays | n/a | native controls | full native + thumbnails | OK |

---

## 4. Recommended architecture (validated against code)

The older plan's direction is **correct and still applicable**: one shared
`VideoPlayer` + a feed `PlaybackCoordinator`. Validation notes:

- **One-active-primary-video is achievable** because the mobile snap feed
  is single-card viewport (`h-[calc(100dvh-…)] snap-y`) — at most one card
  reaches the 0.6 threshold. Desktop grid hover-play is a separate,
  compatible mode (hover = explicit intent, coordinator only arbitrates
  autoplay candidates).
- **Coordinator must be opt-in per surface**, not global-singleton:
  listing detail + permalink players use native controls and should not
  fight feed autoplay. Scope the coordinator to feed surfaces via a
  React context provider mounted in `WindowShopFeed` (and optionally
  SearchPage/StorePage grids if hover-play is unified).
- **Dual-mount fix is a prerequisite**, not optional: rendering one
  responsive card component (CSS-driven layout switch inside the card)
  or a single scroll container with per-breakpoint card variants removes
  the 2× DOM/video/observer cost before adding a coordinator — otherwise
  the coordinator sees phantom duplicates.
- **MediaCarousel needs a play policy decision**: recommend "play the
  active slide's video muted when the carousel is ≥60% visible and it's
  the coordinator's active slot; pause on slide change" — reuses the same
  coordinator, fixes V-4 without new infra.
- **Reduced-motion/save-data**: `prefers-reduced-motion` → poster-only
  (no autoplay); `navigator.connection.saveData` → `preload="none"` +
  poster, upgrade on tap. Cheap to add inside the shared player.
- **Do NOT migrate**: `VideoRecorder` (srcObject), `ListingVideoStep`
  blob previews + theater mode, `ListingMediaStack` demo, upload steps.
  The shared player accepts remote URLs/posters only.

### Proposed pieces

1. `src/components/media/VideoPlayer.tsx` — thin native wrapper:
   `src`, `poster`, `muted` (default true), `loop`, `playsInline`,
   `preload` (`"none"|"metadata"|"auto"`), `controls` opt-in, callbacks
   (`onPlay/onPause/onError/onWaiting`), a `data-video-id` registration
   hook, imperative `play()/pause()/setMuted()` via ref.
2. `src/components/media/PlaybackCoordinator.tsx` — context provider:
   registry of feed videos, IntersectionObserver per card (shared root =
   the snap container), single "active" slot per coordinator scope,
   mute-state propagation (explicit unmute survives scroll), reduced-
   motion/save-data detection.
3. `useVisibleMedia` hook — shared IO logic (also usable for the image
   slideshow auto-advance, deduping FeedCard's second observer).
4. Card refactors — `FeedCard`, `CreatorFeedCard`, `FeedGridCard`,
   `CreatorGridCard`, `MediaCarousel`, `PostTile`, `PublicPostView`
   single-video, all render `VideoPlayer` instead of raw `<video>`.

---

## 5. File-level implementation plan

**Batch A — shared player + coordinator (additive, no behaviour change)**
- NEW `src/components/media/VideoPlayer.tsx`, `PlaybackCoordinator.tsx`,
  `useVisibleMedia.ts`
- No consumer changes yet; unit tests for player props/callbacks and
  coordinator single-active arbitration (jsdom + fake IO).

**Batch B — mobile snap feed migration**
- `FeedCard.tsx`, `CreatorFeedCard.tsx` → `VideoPlayer` + coordinator;
  creator card gains pause/unmute consistent with listing card.
- `MediaCarousel` → plays active slide under coordinator rules.
- Fixes V-1, V-2, V-4 (mobile path), V-5, V-6 (error/waiting states).

**Batch C — dual-mount consolidation**
- `WindowShopFeed.tsx`: replace the two layout trees with one item list +
  per-breakpoint card chrome (or mount only the visible layout via a
  `useMediaQuery` gate — simpler, slightly slower first paint; choose
  CSS-driven variant to preserve SSR).
- Fixes V-3; halves video DOM/observer/preload cost.

**Batch D — remaining surfaces**
- `FeedGridCard`/`CreatorGridCard` → `VideoPlayer` (hover-play through
  coordinator's "interaction" mode; creator grid gains hover-play to
  match listings).
- `SearchPage`, `StorePage`, `CreatorProfileView PostTile` inherit via
  shared components automatically.
- `PublicPostView` + `ListingMediaGallery` → `VideoPlayer` with
  `controls` (consistency: error/waiting states, reduced-motion pause).
- Fixes V-7, V-8 (optional `preload="none"`+data-src upgrade path).

**Batch E — backend parity (optional, product decision)**
- Decide creator-post duration window (mirror 30 s–180 s or set its own)
  in `creator-posts.service.ts`; V-9.

**Dependency order:** A → B → C → D → (E independent).
B and C both touch `WindowShopFeed`/cards — sequence B before C to keep
diffs reviewable; C is the riskiest (layout regression) so land it after
playback is stable.

---

## 6. Test plan per batch

- **A:** vitest — player renders attrs/callbacks; coordinator grants one
  active slot, demotes on second intersection, respects reduced-motion.
- **B:** Playwright — mobile project: scroll feed → exactly one video
  `!paused`; creator card pauses off-screen; unmute persists across
  scroll; multi-media carousel advances and only active slide plays;
  save-data/reduced-motion emulation → no autoplay.
- **C:** Playwright desktop+mobile — same feed item count → one video
  element per item in DOM; scroll/hover behaviour unchanged; snapshot
  grid layout regression check.
- **D:** Playwright — search/store/profile/permalink playback + native
  controls still work; error state on bad URL shows fallback UI.
- **E:** jest — creator post media duration boundary tests (if adopted).
- Regression: re-run `phase2-categories`, `day4-batchA` (listing wizard
  untouched but shares feed components), engagement specs.

## 7. Regression risks

- **R-1 (high):** Batch C layout change could break the snap-scroll
  math (`h-[calc(100dvh-…)]`) and tab/filters — mitigate with the CSS-
  variant approach + viewport e2e.
- **R-2:** Unmute + autoplay browser policies — unmuted `play()` must be
  triggered by the user's tap (it is); coordinator must not auto-unmute.
- **R-3:** iOS Safari `playsInline` + muted autoplay quirks — keep
  `muted` attribute **and** property in sync (React pitfall).
- **R-4:** MediaCarousel slide-change during playback — pause previous
  slide's video explicitly on index change.
- **R-5:** FeedCard's image-slideshow observer and video observer can be
  merged via `useVisibleMedia` — don't regress the 4 s auto-advance.
- **R-6:** `preload="none"` upgrade path must not blank posters —
  thumbnailUrl poster must render before src assignment.

---

## 8. Recommended V1 scope

**In scope:** Batches A–D — shared `VideoPlayer`, feed `PlaybackCoordinator`,
mobile+desktop card migration, `MediaCarousel` active-slide playback,
dual-mount consolidation, reduced-motion/save-data support, error/waiting
states, consistent mute UX. This delivers the unified experience and
fixes every High/Medium playback defect (V-1…V-8).

**Out of scope (V2+):** playback speed, captions track wiring (no schema
field — product decision), fullscreen theatre mode for feed videos,
playback analytics, adaptive bitrate/HLS (Cloudinary URLs are progressive
MP4), creator-post duration policy (Batch E — needs product sign-off),
migrating upload/recording previews (permanently independent).

**Open product questions for V1 sign-off:**
1. Should desktop grid videos get sound toggle + hover-play, or stay
   muted-preview-only? (Recommend: hover-play muted, click → detail.)
2. Creator post duration limits — adopt listing's 30 s–180 s?
3. Should `preload="none"` lazy-src ship in V1 or follow-up?
