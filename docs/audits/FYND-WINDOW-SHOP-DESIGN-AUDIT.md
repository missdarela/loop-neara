# FYND Window Shop — Design & UX Audit (Reference-Based)

**Type:** Read-only design audit. No code, schema, or config was modified.
**Reference:** dark, desktop-first, three-column marketplace (left nav rail · centre video theatre · right discovery panel).
**Scope guard:** FYND has no payment gateway in scope — no cart, checkout, buy or transaction functionality is recommended anywhere in this report.

---

## 1. Executive summary

FYND's Window Shop is already a working, anonymous-safe discovery product with **real** engagement (reactions, comments with replies/pinning/reporting, saves, share, follow), a genuine location+radius Nearby system, cursor-paginated feeds, and a mobile snap-scroll video experience that is already close to the reference's centre column.

What the reference adds that FYND **does not have**:

- A persistent **left navigation rail** (FYND uses a top header + "More" popover only).
- A **single-video theatre** on desktop (FYND desktop is a poster grid with hover-to-play).
- A persistent **right discovery panel** (FYND has no equivalent; comments live in a sheet, "more from this store" lives on the listing detail page).
- Discovery chips backed by **curated/trending data** (FYND's "recommended" sort is a deterministic interleave of newest listings + newest creator posts — it is *not* a ranking system, and there is no search analytics, promotions engine, or Christmas Market experience).

The honest recommendation: the reference is directionally right for FYND's brand (dark, coral, video-first) and its **mobile centre column already exists**. The highest-value, lowest-risk evolution is a **desktop three-column Window Shop** built from existing components — not a rebuild. Curated discovery (FYND Picks, Trending, Popular Searches, Promo, Christmas) should be treated as **future product decisions**, not designed-in as decoration.

---

## 2. Existing design & component architecture

### 2.1 Shell

- `src/app/layout.tsx` — `SiteHeader` + page + `AnonBanner` + `AgeConfirmationGate`. **No sidebar, no left rail, no bottom nav.**
- `src/components/SiteHeader.tsx` — logo → `/`; icon links: search (`/search`), `ThemeToggle`, `NotificationBell` (unread badge, polls `/notifications/unread-count` every 30 s), `SiteMenu`; unauthenticated users also get Log in / Sign up buttons.
- `src/components/SiteMenu.tsx` — "More" popover. Auth-gated items: Messages, Saved, Vendor Dashboard (lazy `GET /vendors/me`), Creator Studio (lazy creator profile), Account, Log out. Shared items: Nearby (`/?tab=nearby`), Following (`/?tab=following`), Set location (`LocationPickerDialog`), Sell on FYND (`/sell`).

### 2.2 Window Shop (`/`)

- `src/app/page.tsx` — server-fetches first unified-feed page; parses legacy `?lat&lng&radiusKm`, `?states`, `?tab=nearby|following` deep links.
- `src/components/feed/WindowShopFeed.tsx` (~880 lines) — owns everything:
  - **Tabs:** `foryou` (Window Shop, cross-location), `nearby`, `following` (auth only), `products`, `services`, `stores`.
  - **Filter row:** category chips via `CategoryPicker` (DB-driven tree) + sort select.
  - **Location:** `LocationPickerDialog` sets a `NearbyArea` (`radius` mode: presets 5/10/25/50/150/300 km; `states` mode: multi-state). Persisted to localStorage always + `GET/PUT/DELETE /users/me/nearby-preference` when signed in. Applies to Nearby/Products/Services/Stores; Window Shop and Following are deliberately location-independent.
  - **Responsive split:** single `useMediaQuery("(min-width: 768px)")` — below md renders a **vertical snap-scroll feed** (`FeedCard` / `CreatorFeedCard`, one card per viewport height); ≥md renders a **poster grid** (`FeedGridCard` / `CreatorGridCard`, 3 cols → 4 at xl, `aspect-[3/4]`, hover-to-play muted).
  - Cursor pagination via IntersectionObserver sentinels; per-page batched `GET /engagement/state` for viewer reaction/save state.
- Card components:
  - `FeedCard.tsx` (mobile listing): full-bleed video or 4 s auto-advancing image slideshow, mute toggle, progress bar, distance badge, right action rail (`EngagementBar variant="rail"`), bottom gradient overlay → `/listings/[slug]` with category, title, price/negotiable/RENT, store name + city + km.
  - `CreatorFeedCard.tsx` (mobile creator post): single video or `MediaCarousel`, creator avatar/name/@handle + `FollowButton`, caption, topics, location label, same rail, "View creator profile".
  - `FeedGridCard.tsx` / `CreatorGridCard.tsx` (desktop): poster tile, hover-play (respects `usePlaybackPrefs` autoplay), compact `EngagementBar` row, follow on creator cards.
  - `FeedCtaCard.tsx` — signup CTA injected every 6th card for anonymous desktop users.
  - `StoresFeed.tsx` — stores tab (own fetching, geo-aware).
- Playback: `PlaybackCoordinator` + `use-visible-media` (60 % visibility threshold) guarantee one playing feed video; `VideoPlayer` is the shared player.

### 2.3 Engagement (all real, backend-backed)

- `EngagementBar` = `ReactionButton` + comments button + `SaveButton` + `ShareButton` + `CommentsSheet`.
- Reactions: `engagement-api.ts` reaction types; comments: full thread sheet (replies, pin, edit/delete, report — Phase 4 dialog); saves: `/engagement/saves` persisted, surfaced at `/account/saved`; share: `navigator.share` → clipboard fallback; follow: `FollowButton` → creator follow endpoints.
- Reporting (Phase 4): `ReportDialog` on listing/store/post/user/comment/review/conversation surfaces.

### 2.4 Discovery, search, location

- Feeds: `GET /feed` (unified listing+creator interleave), `GET /feed/following`, `GET /listings/feed`, `GET /listings/search`, `GET /stores`, `GET /creators/search`.
- Sorts: unified feed = `recommended` (balanced interleave of newest streams — **not** a ranking algorithm) or `newest`; listing feeds add `nearest` (requires radius geo), `price_asc`, `price_desc`.
- Search: dedicated `/search` page — debounced autocomplete across listings/stores/creators/categories (`search-suggest.ts`), `?q=` shareable, type/category/geo-radius filters, `CategoryBrowser` drill-down. **No popular-searches analytics exist.**
- "From this store" equivalent exists: `GET /listings/:slug/related` renders "More from this store" on the listing detail page.
- Notifications: `NotificationBell` + `/notifications` page. **Messages have per-conversation unread counts inside the inbox only — no global badge or total-unread endpoint.**

### 2.5 Seller/creator entry points

- `/sell` → `SellPanel` (vendor onboarding), `/dashboard` (vendor dashboard), `/creator` (Creator Studio home), `/creator/new` (PostComposer), `/creator/posts`, `/creator/profile`, `/creator/followers`.
- `/messages`, `/messages/[id]`, `/messages/new`; `/account`, `/account/profile`, `/account/reviews`, `/account/saved`.

### 2.6 Visual system

- `globals.css` tokens: dark default — surface `#141417`, surface-muted `#1c1c20`, accent coral `#FF5A36`, accent-hover `#FF7355`; near-black page `#0B0B0B` family; light theme via `ThemeToggle` (surface `#fff`, muted `#f3f0e9`, same coral). Phosphor icons throughout. Brand logo `FyndLogo` (dark/light artwork variants).

---

## 3. Existing functionality inventory (verified, not assumed)

| Capability | Status | Evidence |
|---|---|---|
| Video-first mobile feed | Works | `FeedCard`/`CreatorFeedCard` snap-scroll, coordinated playback |
| Desktop video discovery | Partial — grid hover-play only | `FeedGridCard`/`CreatorGridCard` |
| Like/react | Works | `ReactionButton` → engagement API |
| Comments (threaded, replies, pin) | Works | `CommentsSheet` → engagement API |
| Save | Works, persisted | `SaveButton` → `/engagement/saves`, `/account/saved` |
| Share | Works | `ShareButton` → navigator.share/clipboard |
| Follow creator | Works | `FollowButton` → creators API; Following feed tab |
| Location selector | Works | `LocationPickerDialog`, radius + states modes |
| Distance/radius filter | Works | `radiusKm` presets + `distanceKm` badges + `nearest` sort |
| Saved items | Works | `/account/saved` |
| Messages + unread | Partial — per-conversation counts only | `MessagesInbox`; **no global unread badge** |
| Notifications + unread | Works | `NotificationBell` 30 s poll |
| Search (products/services/stores/creators/categories) | Works | `/search` + autocomplete |
| Create Post / Creator Studio | Works | `/creator/new`, `/creator` |
| Sell on FYND | Works | `/sell`, `/dashboard` |
| Trending / popularity ranking | **Does not exist** | "recommended" = interleave only |
| Popular searches | **Does not exist** | no search analytics |
| FYND Picks / curation | **Does not exist** | no curation backend |
| Promo/deals engine | **Does not exist** | — |
| Christmas Market | **Does not exist** | — |
| Cart/checkout/payment | **Does not exist — out of scope** | — |

---

## 4. Reference-vs-existing comparison matrix

Classifications: KEEP · REDESIGN · REPOSITION · SIMPLIFY · REMOVE · DEFER · MISSING · INVESTIGATE.

### 4.A Left sidebar

| # | Reference element | Existing | Class | Treatment & reason |
|---|---|---|---|---|
| L1 | FYND logo | `FyndLogo` in header | KEEP/REPOSITION | Move into rail top on desktop ≥lg; keep header logo on smaller screens |
| L2 | Window Shop / Nearby / Following nav | Feed tabs inside `WindowShopFeed` | REDESIGN | Promote to rail items that deep-link `/?tab=*` (pattern already used by `SiteMenu`) or lift tab state — tabs already encode the same destinations |
| L3 | Products / Services | Feed tabs | KEEP | Same treatment as L2 |
| L4 | Stores | Stores feed tab | KEEP | Same |
| L5 | Saved | `/account/saved` (auth) | REPOSITION | Rail item, auth-gated; currently buried in More menu |
| L6 | Messages + unread count | `/messages`; unread only per-conversation | MISSING (badge) + REPOSITION | Rail item exists as route; **needs a total-unread endpoint** — small backend addition, do not fake a number |
| L7 | Notifications + unread count | `NotificationBell` header badge | REPOSITION | Move/duplicate into rail with the existing real count |
| L8 | Create Post / Sell on FYND / Creator Studio | `/creator/new`, `/sell`, `/creator` | REPOSITION | Rail "Creator & Seller" section, capability-gated exactly like `SiteMenu` does today |
| L9 | Business-growth promo card | None | DEFER | No real campaign/content system; a static promo card would be decorative — defer until there's a real destination |

### 4.B Top navigation

| # | Reference element | Existing | Class | Treatment & reason |
|---|---|---|---|---|
| T1 | Global search input | `/search` page + autocomplete | REDESIGN | An inline search field in the top bar is feasible — it can route to `/search?q=` reusing the existing page; avoid duplicating autocomplete logic in the header initially |
| T2 | Location selector | `LocationPickerDialog` + area chip in tab bar | KEEP/REPOSITION | Surface the active `NearbyArea` label + "change" affordance in the top bar on desktop; the picker dialog is already the right component |
| T3 | Distance/radius selector | Radius presets inside picker (5–300 km) | KEEP | Already exists; no separate top-bar control needed — the picker owns it |
| T4 | Create action | `/creator/new`, `/sell`, listings `/listings/new` | REPOSITION | Contextual create menu (Post / List item / Open store) — all routes exist; keep it capability-gated |
| T5 | Notifications | `NotificationBell` | KEEP | Already real with unread badge |
| T6 | User avatar menu | `SiteMenu` popover (email + links) | REDESIGN | Swap to avatar + dropdown containing the same real items; do not invent profile fields that don't exist (no avatar on User yet — initials fallback) |

### 4.C Centre video experience

| # | Reference element | Existing | Class | Treatment & reason |
|---|---|---|---|---|
| C1 | Large vertical video player | Mobile snap card (near-identical); desktop grid tile | REDESIGN (desktop only) | On ≥lg, a single centred video stage (~9:16, max ~480 px wide) for the Window Shop tab is achievable reusing `FeedCard`'s overlay/rail pattern at a constrained width. **Keep the grid for Products/Services/Stores/FYND-Picks-type browsing** — a theatre for every tab would hurt scanability |
| C2 | Window Shop identification | Tab pill "Window Shop" | KEEP | Retitle stage header; trivial |
| C3 | Video overflow menu | Report dialog exists; no per-video menu | MISSING (minor) | Optional "…" menu (Report, mute, copy link) — all backends exist except a dedicated menu component |
| C4 | Creator profile + follow | `CreatorFeedCard` identity + `FollowButton`; listing cards show store only | KEEP/REDESIGN | Works for creator posts; listing cards have no follow (stores aren't followable — correct, don't add) |
| C5 | Like / comment / save / share rail | `EngagementBar variant="rail"` | KEEP | Already implemented and backend-backed |
| C6 | Listing info + price | Bottom overlay: title, price, negotiable, RENT, store, city, km | KEEP | Matches reference almost exactly |
| C7 | Caption | Creator posts show caption; listings show title/price | KEEP | As-is |
| C8 | Progress + playback controls | Progress bar + mute + tap-play/pause | KEEP | Matches; consider adding visible play/pause + seek only if wanted — current is sufficient |

### 4.D Right discovery panel

| # | Reference element | Existing | Class | Treatment & reason |
|---|---|---|---|---|
| R1 | FYND Picks tab | No curation system; "recommended" = interleave | MISSING → DEFER | Do **not** label the interleaved feed "Picks" — that would fake curation. If desired later, it needs a real selection rule (e.g. editor picks, engagement-weighted) — product decision |
| R2 | Comments tab | `CommentsSheet` — full real thread UI | REPOSITION | The sheet's content can render inside a right-panel tab on desktop without backend changes; the sheet stays the mobile pattern |
| R3 | From This Store tab | `GET /listings/:slug/related` ("More from this store") | KEEP→REPOSITION | For listing cards, a contextual panel can call the related endpoint (needs a listing-id→slug resolution — `FeedCard` already carries `slug`); for creator posts, "more from this creator" has no endpoint — would be new backend work, defer |
| R4 | Discovery description text | None | SIMPLIFY/REMOVE | Marketing copy adds noise; skip or one-line contextual label |
| R5 | Chips: For You | `foryou` tab | KEEP | Map to existing tab semantics |
| R6 | Chips: Trending | No ranking data | DEFER | Only valid with genuine ranking (e.g. reactions+comments velocity) — needs new backend metric; do not fake |
| R7 | Chips: Popular Searches | No search analytics | DEFER | Needs a search-events pipeline; until then any list would be fabricated |
| R8 | Chips: Promo Deals | No promotions system | DEFER | Requires a real promo/deal model — future product decision |
| R9 | Chips: Christmas | No Christmas Market experience | DEFER | Treat as a separate seasonal surface (category collection + campaign), not a feed chip |
| R10 | Curated product cards | `FeedGridCard` | KEEP | Reuse as panel card variant (smaller density) |

### 4.E Scope exclusions (confirmed)

Add to Cart, Buy, Checkout, Payment — **REMOVE/excluded**: no commerce transaction model exists or should be introduced. Price + "View listing" + contact/store flows remain the conversion path, exactly as today.

---

## 5. Functional scope filtering — verdicts

| Reference functionality | Verdict |
|---|---|
| Search | **Retain** — keep `/search`; optionally add top-bar entry point |
| Shopping location | **Retain** — `NearbyArea` system already exceeds the reference (radius + states + account persistence) |
| Distance selector | **Retain** — radius presets exist inside the picker |
| Window Shop video | **Retain** — already the core experience; extend theatre treatment to desktop |
| Creator follow | **Retain** — `FollowButton` + Following feed work |
| Likes | **Retain** — real reaction system |
| Comments | **Retain** — real threaded comments; promote to panel tab on desktop |
| Saved items | **Retain** — persisted, `/account/saved` |
| Share | **Retain** — works |
| Add to Cart / Buy / Checkout / Payment | **Exclude** — out of scope, no backend |
| Trending | **Defer** — needs genuine ranking data first |
| Popular Searches | **Defer** — needs search analytics first |
| Promo Deals | **Defer** — needs promotions system |
| Christmas | **Defer** — separate seasonal experience decision |
| FYND Picks | **Defer/Investigate** — viable only as a real curated collection (editorial or rule-based); needs product decision + possibly a `featured` flag or collection model |
| Comments tab | **Recommend** — real implementation exists; reposition sheet → panel tab on desktop |
| From This Store | **Recommend (conditional)** — `related` endpoint exists for listings; creator-post equivalent does not |

---

## 6. Desktop layout assessment (≥1024 px proposal)

The reference's three columns map cleanly onto FYND's existing pieces. Recommended structure for the **Window Shop tab only**; other tabs keep today's grid.

```
┌──────────┬──────────────────────────────┬─────────────────────┐
│  NAV     │  TOP BAR (search · area ·    │                     │
│  RAIL    │  create · notif · avatar)    │                     │
│  ~240px  ├──────────────────────────────┤   DISCOVERY PANEL   │
│          │                              │   ~340px            │
│ Window   │      VIDEO STAGE             │  tabs: Picks* /     │
│ Shop ●   │      ~480px max width        │  Comments / Store   │
│ Nearby   │      9:16 letterboxed        │  chips: For You …   │
│ Following│      EngagementBar rail      │  (only real ones)   │
│ Products │      bottom info overlay     │  product cards      │
│ Services │                              │                     │
│ Stores   │   prev/next or scroll-snap   │                     │
│ Saved    │   between feed items         │                     │
│ Messages │                              │                     │
│ Notifs   │                              │                     │
│ ─────    │                              │                     │
│ Create ▾ │                              │                     │
│ (capab.) │                              │                     │
└──────────┴──────────────────────────────┴─────────────────────┘
  * "Picks" only if/when a real curated source exists — otherwise
    first tab is "Comments" or "From this store".
```

- **Left rail (~240 px, `lg:`+):** logo, primary nav (Window Shop/Nearby/Following/Products/Services/Stores), Saved, Messages+unread, Notifications+unread, divider, capability-gated Create Post / Sell on FYND / Creator Studio. Active state = accent pill (same visual language as today's tab pills). Scrolls independently; promo slot left empty until a real campaign exists.
- **Centre (~flex-1, capped ~520 px content):** for `foryou`/`nearby`/`following` tabs render the existing mobile card composition centred at desktop width (video `aspect-[9/16]`, `max-h` constrained) with prev/next or scroll-snap between items; `products`/`services`/`stores` keep the current responsive grid (a theatre would hurt price-scanability). Top bar inside the column: search field → `/search?q=`, area chip → `LocationPickerDialog`, sort select (existing), create menu.
- **Right panel (~340 px, `xl:`+ only):** tabbed — Comments (reuse `CommentsSheet` body), From This Store (listing cards only, via `related` endpoint), and a future Picks slot. Discovery chips limited to **real** filters: For You (tab), category (existing `CategoryPicker`), maybe "Near me" toggle mapping to the area. Product cards = compact `FeedGridCard`-style tiles. Independent scroll. Below `xl` the panel collapses — comments remain available via the existing sheet.
- **Top bar:** slim, sticky; search input (navigates to `/search`), area label, notification bell (existing), avatar menu (replaces `SiteMenu` contents). Keep `SiteHeader` for <lg.
- **Feasibility:** all pieces exist except (a) a messages total-unread endpoint, (b) a desktop theatre variant of the feed card, (c) the rail/panel layout shell, (d) inline header search. No new backend domain models required for the recommended scope.

## 7. Tablet & mobile assessment

- **Tablet (768–1023 px):** two columns — video stage (or keep grid for browse tabs) + slim right panel *or* comments sheet; nav rail collapses to icon rail (~64 px) or stays as `SiteMenu`. Do not three-column at md — too cramped.
- **Mobile (<768 px): keep the current snap feed almost exactly.** It already matches the reference centre column (full-bleed video, rail actions, overlay info, progress). Recommended deltas only:
  - Discovery panel → keep `CommentsSheet` as bottom sheet (already correct pattern); "From This Store" stays on the listing detail page (don't duplicate).
  - Left rail → keep `SiteMenu` popover; optionally promote Saved/Messages/Notifications into a bottom tab bar *only if* usage data justifies — not recommended now (adds chrome to a clean feed).
  - Location/radius → keep tab-bar area chip + picker dialog (already mobile-appropriate).
  - Create actions → keep in `SiteMenu`/sell flows; a persistent mobile create button is optional polish, not required.
- Preserve: snap scrolling, one-video-at-a-time coordination, anon banner, interests prompt, image slideshow cards.

## 8. Visual design audit

| Aspect | Existing | Reference | Recommendation |
|---|---|---|---|
| Background | Near-black `#0B0B0B` family, surfaces `#141417`/`#1c1c20` | Dark | **Match** — FYND default theme already aligns; keep light theme working |
| Accent | Coral `#FF5A36` / hover `#FF7355` | (warm accent) | **Keep** — brand-correct; no purple or foreign palette |
| Cards | `rounded-xl`, `border-border`, `bg-surface`, hover `border-strong` | Rounded cards | **Keep** — consistent |
| Typography | Geist sans, tight tracking, uppercase eyebrow labels on overlays | Clean sans | **Keep** |
| Icons | Phosphor, consistent weights | — | **Keep** |
| Buttons | Accent pill buttons, `rounded-md`/`rounded-full` mix | Pill CTAs | **Keep**, minor consolidation acceptable |
| Active states | Accent-filled pills in tab strip | Highlighted nav | **Reuse** same pill treatment in rail |
| Density | Feed overlays minimal; grid cards compact | Dense right rail | Panel cards should be denser than `FeedGridCard` (~1.5× rows) |
| Contrast | White-on-black overlays w/ gradients | Same | **Keep** — already handles video legibility |
| Radius/spacing | 8–12 px radii, 12–24 px gaps | Similar | **Keep** |

Net: FYND's token system already supports the reference look; the work is **layout**, not re-theming.

## 9. Risks & dependencies

1. **Duplicate video mounting** — the feed deliberately single-mounts per breakpoint; a desktop theatre must not also render grid videos for the same items (reuse the `isDesktop` split pattern; consider a third `isTheatre` branch ≥lg for the foryou tab only).
2. **Playback coordination** — theatre items must stay inside `PlaybackCoordinator`; prev/next navigation should reuse the sentinel/page logic, not fork it.
3. **Messages unread badge** — requires a small backend total (e.g. `GET /messages/unread-count` summing conversation counts); until it exists, show the rail item without a badge rather than faking one.
4. **"Recommended" naming** — the interleave is not personalisation; UI copy must not claim "For You"-style AI ranking. Interests exist but do not rank (documented Phase 2 limitation).
5. **Anon experience** — theatre + panel must remain anonymous-safe (feed APIs are public; comments/saves gate behind auth as today).
6. **Performance** — a persistent right panel adds requests per card (related listings); lazy-load panel content only when its tab is active.
7. **Theme parity** — theatre stage is dark-media-first; verify light theme surfaces around it.

## 10. Recommended next steps (if approved)

1. **Phase 4a (structural):** desktop shell — left rail + top bar + right panel container on `/` for ≥lg, reusing `SiteMenu` item definitions and `NotificationBell`.
2. **Phase 4b (centre):** Window Shop theatre variant for `foryou`/`nearby`/`following`; keep grids for browse tabs.
3. **Phase 4c (panel):** Comments tab (reuse sheet body) + From This Store for listing items; add messages unread-count endpoint for the rail badge.
4. **Deferred product decisions:** FYND Picks curation model, Trending metric, Popular Searches analytics, Promo engine, Christmas Market — each needs a real data/feature backend before UI.

---

*Audit performed against the working tree including uncommitted Phase 2–4 work. All file references verified by direct inspection.*
