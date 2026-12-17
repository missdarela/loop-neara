# FYND Window Shop — Phase 0/1 Technical Implementation Blueprint

**Status:** Implementation plan — documentation only. No code changed.
**Spec:** `docs/design/FYND-WINDOW-SHOP-DESIGN-SPECIFICATION.md` v2.0 (READY)
**Review:** `docs/design/FYND-WINDOW-SHOP-SPECIFICATION-REVIEW.md` · **Revision summary:** `docs/design/FYND-WINDOW-SHOP-SPECIFICATION-REVISION-SUMMARY.md`
**Method:** every claim below was verified against the current codebase. Verified facts are marked ✅; proposals 📐; engineering decisions 🔧; owner decisions 🟡.

---

## 1. Executive summary

Phase 0/1 delivers the desktop three-column Window Shop (persistent rail, fluid 9:16 theatre, right discovery panel) plus a global messages-unread badge, while preserving the mobile snap feed and all browse-tab grids byte-for-byte in behaviour. The work is almost entirely frontend: **one genuinely missing backend capability exists** — a total messages-unread count — and it is a single read-only aggregate query with no schema change.

The existing architecture is well-suited: `WindowShopFeed` already owns tab state, cursor pagination, area/category/sort filters, engagement-state batching and the `PlaybackCoordinator`; `FeedCard`/`CreatorFeedCard` already implement the full overlay composition the theatre needs. The redesign is primarily a **layout and state-management refactor**, not a rewrite.

---

## 2. Verified existing architecture ✅

### 2.1 Page & feed ownership

| Component | Path | Responsibility (verified) |
|---|---|---|
| Route | `src/app/page.tsx` | `force-dynamic`; SSR-fetches `getUnifiedFeed({limit:10})` for the unfiltered Window Shop; parses legacy `?lat&lng&radiusKm`/`?states` seeds; **`?tab=` whitelist currently allows only `nearby`/`following`** ⚠️ |
| Feed orchestrator | `src/components/feed/WindowShopFeed.tsx` (884 lines) | Owns: `tab` state (6 tabs), `NearbyArea` state + hydration/persistence, `page` (`UnifiedFeedPage`), `viewerState` engagement batch, cursor `loadMore` via `inflight` ref, two `IntersectionObserver` sentinels (`rootMargin: 800px`), `useMediaQuery("(min-width: 768px)")` single-mount switch, tab strip + filter chip row, all loading/error/empty states, `PlaybackCoordinator` scope |
| Unified item model | `src/lib/unified-feed.ts`, `src/lib/creators-api.ts` | `UnifiedFeedItem = {kind:"listing", card} | {kind:"creator", post}`; `itemKey` = `kind:id`; `appendUnique` dedupe; `toUnifiedPage` wraps listing `FeedPage` |
| Listing API | `src/lib/discovery-api.ts` | `getFeed` → `GET /api/listings/feed` (cursor, limit, categoryId, type, listingMode, geo, states, sort); `FeedCard` carries `slug`, `store{name,slug,logoUrl}`, `category`, `video{url,thumbnailUrl,durationSeconds}`, `images[]`, `mediaMode`, `distanceKm?`, counters |
| Unified/creator API | `src/lib/creators-api.ts` | `getUnifiedFeed` → `GET /api/feed`; `getFollowingFeed` → authenticated `GET /api/feed/following`; `UnifiedFeedQuery` mirrors geo/category/sort |
| Related listings | backend `listings.controller.ts:81` | `GET /api/listings/:slug/related` — "More from this store"; accepts `FeedQueryDto` |

### 2.2 Media & playback

| Component | Path | Responsibility (verified) |
|---|---|---|
| `VideoPlayer` | `src/components/media/VideoPlayer.tsx` | `forwardRef` handle `{play, pause, isPaused, toggleMute, element}`; `coordinated` prop; emits `onPlayingChange`, `onMutedChange`, `onTimeUpdate` |
| `PlaybackCoordinator` | `src/components/media/PlaybackCoordinator.tsx` | Feed-scoped registry; `pickActiveId` = most-recently-visible registered player; pauses all others; unregister promotes next candidate |
| `useVisibleMedia` | `src/components/media/use-visible-media.ts` | IntersectionObserver hook (threshold option) driving image-slideshow autoplay |
| `useMediaQuery` | `src/components/media/use-media-query.ts` | SSR-safe `matchMedia` hook — the existing single-mount mechanism |
| `playback-prefs` | `src/components/media/playback-prefs.ts` | Autoplay/mute preference persistence |

### 2.3 Cards & engagement

| Component | Path | Responsibility (verified) |
|---|---|---|
| `FeedCard` | `src/components/feed/FeedCard.tsx` | Snap-feed listing card: full-bleed `VideoPlayer` (coordinated) or image slideshow w/ auto-advance, mute toggle, paused-overlay, progress bar, distance badge, `EngagementBar variant="rail"`, bottom gradient overlay → `/listings/[slug]`. **Mute/progress/paused state is local `useState` — resets on remount** ⚠️ |
| `CreatorFeedCard` | `src/components/feed/CreatorFeedCard.tsx` | Same composition for creator posts (media carousel, creator identity, `FollowButton`) |
| `FeedGridCard` / `CreatorGridCard` | same dir | Desktop poster grid `aspect-[3/4]`, hover-to-play, compact engagement row |
| `FeedCtaCard` | `src/components/feed/FeedCtaCard.tsx` | Anonymous join CTA injected every 6th grid item |
| `StoresFeed` | `src/components/feed/StoresFeed.tsx` | Self-fetching store directory (tab owns its data) |
| `EngagementBar` | `src/components/engagement/EngagementBar.tsx` | Reaction + comments + save + share; **owns `CommentsSheet` internally** via local `commentsOpen` state ⚠️ (see §3.3) |
| `CommentsSheet` | `src/components/engagement/CommentsSheet.tsx` | Bottom sheet; props `{targetType, targetId, open, onClose, onCountChange}`; fetches `getComments` on open; threads/replies/pin/report |

### 2.4 Navigation, location, misc

| Component | Path | Notes |
|---|---|---|
| `SiteHeader` / `SiteMenu` | `src/components/` | Header + "More" popover; SiteMenu already deep-links `?tab=` and gates vendor/creator items via lazy capability checks — **the rail's gating logic source** ✅ |
| `LocationPickerDialog` / `nearby-area` | `src/components/`, `src/lib/` | Radius presets + multi-state; localStorage + `/users/me/nearby-preference` persistence; `areaToFeedQuery`, `areaLabel`, `manualWins` |
| `CategoryPicker` | `src/components/search/` | Drill+search category dropdown used in chip row |
| `InterestsPrompt` / `AnonBanner` | `src/components/` | Anonymous onboarding surfaces — preserved |

### 2.5 Messages backend (verified)

`backend/src/modules/messages/messages.controller.ts`: `POST/GET conversations`, `GET/POST conversations/:id/messages`, `POST .../read`, `POST .../report`, `POST/GET blocks`. **No total-unread endpoint** — `messages.service.ts:147` computes per-conversation `unreadCount` via `message.count` against `lastReadAt`.

---

## 3. Component reuse & replacement map

### 3.1 Reuse as-is ✅

`VideoPlayer`, `PlaybackCoordinator`, `useVisibleMedia`, `useMediaQuery`, `playback-prefs`, `FeedGridCard`, `CreatorGridCard`, `FeedCtaCard`, `StoresFeed`, `CommentsSheet` (sheet usage), `EngagementBar`, `FollowButton`, `MediaCarousel`, `LocationPickerDialog`, `nearby-area` helpers, `CategoryPicker`, `SiteMenu` (capability-check logic), `InterestsPrompt`, `AnonBanner`, all API clients, `unified-feed.ts` helpers.

### 3.2 Extend

| Component | Change |
|---|---|
| `WindowShopFeed.tsx` | Extract tab bar + filter row into a `FeedToolbar`; add `theatreIndex` state, keyboard/wheel nav, desktop-shell branch; keep mobile path identical |
| `FeedCard` / `CreatorFeedCard` | Add optional props for theatre mode (`theatre?: boolean`) controlling container sizing; accept lifted `muted`/`onItemNav` or render inside a stage wrapper that owns those — **prefer wrapper** (§6) |
| `EngagementBar` | Add optional `commentsRenderer?: "sheet" | "panel"` or expose a controlled `commentsOpen`/`onCommentsOpen` so the desktop panel can host comments without the sheet |
| `page.tsx` | Extend `?tab=` whitelist to all six tabs |
| `useMediaQuery` consumers | Add `isLg`/`isXl` queries alongside existing `isDesktop` |

### 3.3 New components (📐)

| Component | Purpose |
|---|---|
| `WindowShopShell` | Desktop ≥lg three-column grid: rail slot + centre slot + panel slot; owns breakpoint composition |
| `NavRail` | Persistent left rail (~240 px): tab links + capability-gated vendor/creator group + badge slots |
| `FeedToolbar` | Extracted tab strip + area chip + category picker + sort (shared by shell top bar; mobile keeps inline version) |
| `VideoTheatre` | Centre stage: fluid 9:16 sizing (§4.3 formula), current-item renderer, prev/next chevrons, keyboard/wheel handlers, item counter |
| `DiscoveryPanel` | Right panel ≥xl: Comments / Up next / From This Store tabs, lazy fetch + per-store cache |
| `CommentsPanel` | Inline (non-sheet) extraction of `CommentsSheet` body — threads/replies/pin/report, reused by panel; sheet keeps working for <xl |
| `MessagesUnreadBadge` | Small component consuming new unread endpoint; renders nothing until data exists |

### 3.4 Replace

None. No existing component is discarded — the desktop grid path stays for browse tabs and <lg.

---

## 4. Phase 0 — Implementation foundation

| # | Task | Scope | Depends | Risk |
|---|---|---|---|---|
| P0-1 | **Breakpoint hooks**: add `useMediaQuery` calls for `(min-width:1024px)` and `(min-width:1280px)` alongside existing 768 px query in `WindowShopFeed` (or a new `useWindowShopLayout()` hook returning `{mobile, tablet, desktopShell, widePanel}`). | FE | — | Low |
| P0-2 | **`?tab=` whitelist extension** in `page.tsx` to all six `FeedTab` values (products/services/stores/following) so rail deep-links SSR correctly. Verify `stores` SSR path (StoresFeed self-fetches — initial page fetch still returns unified feed; acceptable, tab remount handles). | FE | — | Low |
| P0-3 | **`FeedToolbar` extraction**: move tab strip + chip row + sort into a presentational component with props `{tabs, tab, onSelectTab, area, onOpenLocation, categories, categoryId, onCategory, sort, onSort, showFilters}`; render it in both mobile (existing position) and future shell top bar. Pure refactor — zero behaviour change. | FE | — | Low |
| P0-4 | **`NavRail` scaffold**: static rail with all tab links (active-state via `?tab=`/route), Messages/Notifications badge slots (empty until P1), capability-gated group reusing SiteMenu's check pattern. Render only ≥lg; hidden otherwise. | FE | P0-1 | Low |
| P0-5 | **`VideoTheatre` sizing util (pure)**: `stageSize(viewportH, chromeH)` → `{width,height}` implementing spec formula `clamp(h×9/16, 280, 480)` with grid-collapse flag below floor. Unit-testable pure function. | FE | — | Low |
| P0-6 | **Design-token/a11y pass**: focus-visible ring utility check, badge class constants (`SponsoredBadge`, `PromoDealBadge` as styled spans — data wiring later), reduced-motion guard hook (`usePrefersReducedMotion`) if not already covered by `playback-prefs`. | FE | — | Low |

**Phase 0 exit criteria:** toolbar extraction is behaviour-neutral (existing tests pass unchanged); rail renders ≥lg with correct active states; sizing util unit-tested; no visual change shipped yet (shell behind feature flag or unmounted).

---

## 5. Phase 1 task breakdown

Ordering: sequential where state is shared; parallel-safe marked ⚡.

### A. Desktop shell

| ID | Task | Files (likely) | Depends | Acceptance | Tests | Risk |
|---|---|---|---|---|---|---|
| 1A-1 | `WindowShopShell` layout: CSS grid `240px 1fr [340px]`; rail + centre + panel slots; centre region hosts either `VideoTheatre` (immersive tabs) or existing grid (browse tabs). Persistent across all tabs. | new `WindowShopShell.tsx`; `WindowShopFeed.tsx` branch | P0-1, P0-4 | At 1024–1279: rail+centre only; ≥1280 immersive: +panel; browse tabs: rail+grid, no panel | Vitest render + Playwright desktop | Med |
| 1A-2 | Mount `NavRail` inside shell; replace/augment tab-strip on desktop (rail becomes primary nav; keep `FeedToolbar` for area/category/sort only on desktop — decide: tab pills move to rail, toolbar keeps filters). ⚠️ Product-visible change — matches spec §4.2. | `NavRail.tsx`, `FeedToolbar.tsx` | 1A-1 | Rail active states track `?tab=`; auth items hidden for anon; capability items gated | Playwright: anon vs authed rail contents | Med |
| 1A-3 | Short-viewport behaviour: stage formula from P0-5 drives theatre; verify 1366×768 shows ~315 px stage without page scroll; grid fallback below `MIN_STAGE_WIDTH`. | `VideoTheatre.tsx` | P0-5, 1A-1 | No vertical page scroll in theatre at 768 px height; stage never <280 px wide | Playwright 1366×768 | Med |
| 1A-4 | ⚡ Top-bar search entry: inline field in shell header → `router.push('/search?q=…')`. Reuses existing search page only. | new `ShellTopBar.tsx` or extend header | 1A-1 | Submits to `/search`; no duplicate autocomplete | Vitest + manual | Low |

### B. Video theatre

| ID | Task | Files | Depends | Acceptance | Tests | Risk |
|---|---|---|---|---|---|---|
| 1B-1 | `VideoTheatre` component: renders current `UnifiedFeedItem` via existing `FeedCard`/`CreatorFeedCard` in a sized stage container (`aspect-[9/16]` driven by P0-5 formula, `max-h` constraint). Reuse `PlaybackCoordinator` — single mounted card ⇒ coordinator trivially plays it. | new `VideoTheatre.tsx`; card `theatre` prop | 1A-1 | 9:16 preserved at all sizes; one player; mute/progress work | Playwright + Vitest | **High** (media lifecycle) |
| 1B-2 | `theatreIndex` state + prev/next: chevron buttons (edges, hover+focus visible), `ArrowLeft/Right/Up/Down` key handler on stage container, wheel/trackpad scroll (debounced, no snap). Index clamps; advancing past loaded items triggers existing sentinel `loadMore`. Item counter "Item N of M" (`aria-live`). | `VideoTheatre.tsx`, `WindowShopFeed.tsx` | 1B-1 | Nav works by click/keys/wheel; counter announces; end-of-items shows "end" state + load-more | Playwright keyboard + wheel | Med |
| 1B-3 | Mute-state persistence across item change: current mute is per-card `useState` → resets each item. Lift mute to theatre/feed scope (single `muted` state passed down, or extend `playback-prefs` to persist per-session mute). Spec §4.6 matrix: mute preserved across item/tab/layout changes. | `FeedCard.tsx`, `CreatorFeedCard.tsx`, `playback-prefs.ts` | 1B-1 | Mute survives item nav, tab switch, breakpoint cross | Vitest prefs + Playwright | Med |
| 1B-4 | Engagement parity in theatre: `EngagementBar variant="rail"` already inside cards — verify positioning at narrow stage widths (~315 px); comment button opens sheet (<xl) or panel (≥xl, task 1C-1). | cards, `EngagementBar.tsx` | 1B-1, 1C-1 | All four actions work; comment opens correct surface per breakpoint | Playwright | Med |
| 1B-5 | Skeleton/error/empty states for theatre: reuse existing states; theatre skeleton = stage-shaped pulse; empty = existing copy centred in stage column. | `VideoTheatre.tsx` | 1B-1 | All three states render correctly ≥lg | Playwright | Low |

### C. Discovery panel

| ID | Task | Files | Depends | Acceptance | Tests | Risk |
|---|---|---|---|---|---|---|
| 1C-1 | `CommentsPanel`: extract `CommentsSheet` inner body (list, composer, threads, replies, pin, report, sort) into a shared component usable inline; sheet becomes a thin wrapper. Panel tab renders it for current item (`targetType`/`targetId` from `UnifiedFeedItem`). | `CommentsSheet.tsx` → extract `CommentsBody.tsx`; new `CommentsPanel.tsx` | — (⚡ parallel with A/B) | Identical functionality sheet vs panel; count syncs via existing `onCountChange` | Vitest + Playwright | Med |
| 1C-2 | `DiscoveryPanel` shell: tablist (Comments / Up next / From This Store), lazy-mount tab bodies, independent scroll, hidden <xl and on browse tabs. | new `DiscoveryPanel.tsx` | 1A-1 | Tabs keyboard-navigable (`role=tablist`); only active tab mounted/fetching | Playwright | Low |
| 1C-3 | "Up next" tab: next N items from `page.items` after `theatreIndex` (sequential, honest label); click sets `theatreIndex`. Empty state when at end. | `DiscoveryPanel.tsx` | 1B-2, 1C-2 | Selecting item jumps theatre; no fake "related" claims | Vitest | Low |
| 1C-4 | "From This Store" tab: for `kind:"listing"` items only — fetch `GET /listings/:slug/related?limit=6` lazily on tab activation; cache per `store.slug` in a `Map` ref (session); compact tile cards linking to `/listings/[slug]`; hidden entirely for `kind:"creator"` items. Loading/error/empty states. | `DiscoveryPanel.tsx`, small api wrapper in `discovery-api.ts` (`getRelatedListings`) | 1C-2 | Real data only; cache prevents refetch per item; creator items show tab disabled/hidden | Vitest (mock api) + Playwright | Low |

### D. Grid browsing

| ID | Task | Files | Depends | Acceptance | Tests | Risk |
|---|---|---|---|---|---|---|
| 1D-1 | Browse tabs (`products`/`services`/`stores`) inside shell: render existing grid/`StoresFeed` in centre region with rail + toolbar visible; sentinels unchanged. | `WindowShopFeed.tsx`, `WindowShopShell.tsx` | 1A-1 | Identical grid UX; pagination works; rail persists | Playwright all three tabs | Med |
| 1D-2 | ⚡ Verify `FeedCtaCard` anon injection still lands correctly in grid (every 6th) and decide theatre anon treatment (spec: preserve `FeedCtaCard`/`AnonBanner`/`InterestsPrompt` — theatre shows banner, not inline CTA cards; confirm product intent 🟡 minor). | `WindowShopFeed.tsx` | 1D-1 | Anon experience unchanged in grids; theatre shows `AnonBanner` | Playwright anon | Low |

### E. Mobile preservation

| ID | Task | Files | Depends | Acceptance | Tests | Risk |
|---|---|---|---|---|---|---|
| 1E-1 | Regression guard: mobile (<768) path byte-identical — same snap container, heights (`100dvh` calc), sentinels, cards. Shared-component changes (toolbar extraction, card props) must be no-ops on mobile. | all touched files | 1A-1..1D-1 | Playwright mobile suite passes unchanged; no double-mounted videos | Playwright 390×844 | **High** (regression surface) |
| 1E-2 | Safe-area: action rail + bottom overlay respect `env(safe-area-inset-right/bottom)`; comments sheet bottom inset; verify on notched viewport (Playwright device emulation). | `FeedCard.tsx`, `CreatorFeedCard.tsx`, `CommentsSheet.tsx` | 1E-1 | No overlap with gesture bar; rail clears notch | Playwright iPhone emulation | Low |
| 1E-3 | Badge-slot groundwork: `SponsoredBadge`/`PromoDealBadge` styled components exist but render nothing until Phase 2/3 data — ensure overlay slots don't shift layout when absent. | new badge components | P0-6 | Zero visual diff when no badges | Vitest snapshot | Low |

**Parallelisation:** ⚡ tasks (1C-1, 1A-4, 1D-2, P0-*) can run concurrently; 1B chain and 1A-1→1A-2/1A-3 are sequential; 1E-1 gates merge.

---

## 6. Feed & state architecture

### 6.1 Current state ownership (verified)

- `page: UnifiedFeedPage` — single source; `pageRef` mirrors for async `loadMore`.
- Cursor: `nextCursor` passed to `fetchPage`; `appendUnique` dedupes by `kind:id`; `inflight` ref prevents concurrent fetches; two sentinels (mobile/desktop) share one `loadMore` — only mounted one intersects.
- Tab/filter change → `loadFirstPage()` resets `page` to `null` (skeleton) then first page. `filterKey` effect guards against redundant refetches; SSR initial page consumed once via `filterRef` seed.
- `viewerState` — batched `GET /engagement/state` per page change, merges into record.
- `area` — localStorage + account preference hydration with `manualWins` precedence; `areaHydrated` gates Nearby picker.

### 6.2 Theatre state additions (📐)

- `theatreIndex: number` — index into `page.items`; **theatre renders exactly one item** (current index), not a scroll list. Prev/next mutate index; index ≥ items.length triggers sentinel-equivalent `loadMore` then clamps.
- Item→item: card remounts (new media) — expected; mute lifted to theatre scope (1B-3); progress resets (spec: reset on item change ✅).
- Tab switch theatre↔grid: `page.items` stream is shared — **no refetch, no cursor reset**; only the renderer swaps. This satisfies the §4.6 matrix (cursor/mute preserved; video element remounts only because the card type changes grid↔feed — acceptable and unavoidable since grid cards are different components).
- Breakpoint cross: existing `useMediaQuery` remount behaviour preserved; playback prefs survive via `playback-prefs`.
- Duplicate-request prevention: `inflight` ref already guards; theatre "next" beyond loaded items calls the same `loadMore` — no new fetch path.

### 6.3 What must NOT change

`fetchPage` logic, `appendUnique`/`itemKey`, sentinel mechanism (theatre adds its own "near-end" trigger reusing `loadMore`, not a second cursor), SSR initial-page contract, anon `FeedCtaCard` cadence in grids.

---

## 7. Backend & API assessment

### 7.1 Reused endpoints (no changes) ✅

| Endpoint | Used by |
|---|---|
| `GET /api/feed` (`getUnifiedFeed`) | foryou/nearby/products/services/following-equivalent streams |
| `GET /api/feed/following` | Following tab (auth) |
| `GET /api/listings/feed` (`getFeed`) | products/services tabs |
| `GET /api/listings/:slug/related` | From This Store panel (exists, verified `listings.controller.ts:81`) |
| `GET /api/engagement/state` | viewer reaction/save batch |
| comments endpoints via `getComments` | Comments panel/sheet |
| `GET/PUT/DELETE /users/me/nearby-preference` | area persistence |
| `GET /api/categories` | category picker |

### 7.2 Genuinely missing capability — one item

**Global messages unread count** (spec §4.2 badge; review assigned to Phase 1):

- **Purpose:** single total-unread number for the rail Messages badge.
- **Existing:** `GET /messages/conversations` returns per-conversation `unreadCount` — client could sum, but that's an extra payload + auth call on every feed load for a badge.
- **Proposed (smallest appropriate):** `GET /api/messages/unread-count` → `{ total: number }`.
- **Implementation:** `message.count({ where: { conversation: { userId }, authorId: { not: userId }, readAt: null } })`-equivalent — mirrors the existing per-conversation count logic in `messages.service.ts:147`; **no schema change** (all fields exist).
- **Auth:** `JwtAuthGuard`; anonymous → endpoint not called (badge hidden anyway).
- **Client:** `getMessagesUnreadCount()` in `messages-api.ts`; `MessagesUnreadBadge` polls on mount + interval (reuse `use-polling.ts`) or refreshes on route change — 🔧 minor decision.
- **Alternative considered:** summing `GET /messages/conversations` client-side — rejected: heavier payload, semantically wrong layer.

### 7.3 Explicitly NOT needed for Phase 0/1

No new feed endpoint, no sponsored injection, no deal/campaign APIs, no analytics. The `?tab=` whitelist change is the only route-level edit.

---

## 8. Responsive implementation strategy

| Width | Shell | Centre | Panel | Nav |
|---|---|---|---|---|
| <768 px | none (existing) | snap feed (`h-[calc(100dvh-…)]`) | — | SiteHeader + SiteMenu |
| 768–1023 px | none | existing poster grid (all tabs) | — | SiteHeader + SiteMenu |
| 1024–1279 px (`lg`) | rail + centre | theatre (immersive) / grid (browse) | hidden — comments via sheet | Rail replaces tab pills for nav; toolbar keeps filters |
| ≥1280 px (`xl`) | rail + centre + panel | theatre / grid | Comments/Up next/From This Store (immersive only) | Rail + badges |

- Three `useMediaQuery` breakpoints → four layout modes; only active mode mounts (extends existing single-mount rule — prevents double video mounting).
- Theatre sizing: `stageWidth = clamp((100dvh − chromeH) × 9/16, 280, 480)`; `chromeH` measured/constant ~96–120 px (top bar + padding); below 280 px → grid fallback.
- Mobile heights, snap behaviour, `no-scrollbar`, anon banner height adjustments: **untouched**.

---

## 9. Accessibility requirements (spec §10.4 → tasks)

Covered by: 1B-2 (arrow-key nav, `aria-live` counter), 1C-2 (`tablist` semantics), 1E-2 (safe-area), P0-6 (focus rings, badge classes). Additional acceptance checks: every icon button has `aria-label`; `prefers-reduced-motion` disables theatre autoplay transitions (extend `playback-prefs`); mute state announced; panel non-modal (no focus trap); skeletons `aria-busy`; error/empty states keyboard-reachable.

---

## 10. Testing matrix

| Viewport | Theatre sizing | Rail persistence | Grid tabs | Video state | Cursor | Comments | Safe area | Keyboard | SR/live | Reduced motion | States |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1366×768 | ~315 px stage, no page scroll | persists tab↔tab | works | mute persists | no dup/skip | sheet (<xl) | n/a | arrows+chevrons | counter announces | autoplay off | skeleton/error/empty |
| 1440×900 | ~383 px stage | persists | works | persists | ok | sheet | n/a | ok | ok | ok | ok |
| 1920×1080 | ~439 px stage | persists | works | persists | ok | sheet | n/a | ok | ok | ok | ok |
| 2560×1440 | 480 px cap, centred | persists | works | persists | ok | **panel** | n/a | ok | ok | ok | ok |
| 390×844 mobile | n/a (snap feed) | n/a (SiteMenu) | n/a | unchanged | unchanged | sheet | **safe-area insets** | unchanged | unchanged | unchanged | unchanged |
| 768×1024 tablet | grid (existing) | n/a | works | unchanged | unchanged | sheet | partial | unchanged | unchanged | unchanged | unchanged |

**Existing suites to extend:** `unified-feed.test.ts` (helpers), feed component tests if present, `messages-api` tests (new endpoint), `playback-prefs` tests (mute persistence). **New:** `stageSize` util unit tests; `NavRail` render/gating tests; `DiscoveryPanel` tab/lazy-fetch tests (mock api); Playwright desktop-viewport spec for shell+theatre+panel; mobile regression spec (reuse existing UAT mobile patterns).

---

## 11. Dependencies & risks

| Risk | Level | Mitigation |
|---|---|---|
| Video remount/double-mount across breakpoints & tab swaps | **High** | Single-mount rule extended to 4 modes; mount-state matrix (§4.6 spec) is the acceptance checklist; Playwright asserts one `<video>` playing |
| Theatre at 1366×768 too small (~315 px) | Med | Spec-sanctioned floor + grid fallback; `MIN_STAGE_WIDTH` tunable; 🟡 product may adjust |
| CommentsSheet extraction regression | Med | Extract body component, keep sheet API identical; existing comments tests must pass untouched |
| Cursor/pagination edge cases when theatre index outruns loaded items | Med | Reuse `loadMore`+`inflight`; clamp index; test rapid next-spam |
| `?tab=` SSR whitelist gap (found in inspection) | Low | P0-2 fixes before rail ships |
| Anonymous rail contents unconfirmed | Low | 🟡 owner confirm; default = public items only (matches SiteMenu) |
| Messages endpoint adds auth surface | Low | Read-only aggregate behind existing JwtAuthGuard; no schema change |

**Blockers:** none technical. 🟡 owner confirmations needed only for anon-rail contents and (minor) theatre anon-CTA treatment — both have safe defaults.

---

## 12. Recommended implementation order

```
Phase 0 (foundation, ~parallel):
  P0-5 stageSize util → P0-2 ?tab whitelist → P0-3 FeedToolbar extract
  → P0-1 breakpoint hooks → P0-4 NavRail scaffold → P0-6 tokens/a11y
        │
Phase 1 (sequential spine):
  1A-1 WindowShopShell → 1A-2 NavRail mount → 1A-3 short-viewport
  → 1B-1 VideoTheatre → 1B-2 nav → 1B-3 mute lift → 1B-4 engagement
  → 1B-5 states → 1C-2 panel shell → 1C-3 Up next → 1C-4 From This Store
  → 1D-1 browse tabs in shell → 1E-1 mobile regression → 1E-2 safe-area
  → 1E-3 badge slots
Parallel anytime: 1C-1 CommentsPanel extraction, 1A-4 search entry,
  backend unread-count endpoint + badge (1A-2 dependent)
```

---

## 13. Definition of done

- [ ] ≥lg: persistent rail across all six tabs; active states correct; anon sees public items only; vendor/creator items capability-gated.
- [ ] Immersive tabs: single 9:16 theatre, fluid sizing per formula, no page scroll, prev/next + keyboard + wheel nav, item counter, all engagement actions functional.
- [ ] ≥xl immersive: Comments / Up next / From This Store panel with real data only; <xl comments via sheet.
- [ ] Browse tabs: existing grids + StoresFeed unchanged inside shell; `FeedCtaCard` cadence preserved.
- [ ] Mobile/tablet: zero behavioural regression (snap feed, heights, sentinels, cards).
- [ ] Mute/playback prefs survive item nav, tab switch, breakpoint cross; one playing video at all times.
- [ ] Cursor pagination: no skipped/duplicated organic items; `loadMore` triggered correctly from theatre end.
- [ ] `GET /api/messages/unread-count` implemented (no schema change); badge renders only with real data.
- [ ] Accessibility: keyboard map complete, focus visible, SR labels/counter, reduced-motion respected, safe-area insets.
- [ ] Tests: unit (stageSize, rail, panel, api client) + Playwright matrix (§10) green; existing suites untouched-passing.
- [ ] No Promo Deals / Promote Video / sponsored / analytics code or schema — explicitly out of scope.

---

*Blueprint produced from verified code inspection. Verified ✅ vs proposed 📐 vs engineering 🔧 vs owner 🟡 distinctions maintained throughout. No code, schema, migrations, data or configuration changed; no commits/pushes/deploys.*
