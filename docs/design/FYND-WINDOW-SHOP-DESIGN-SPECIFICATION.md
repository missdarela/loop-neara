# FYND Window Shop — Consolidated Design Specification

**Status:** Design specification — documentation only. Nothing in this document is implemented.
**Version:** 2.0 — revised per `FYND-WINDOW-SHOP-SPECIFICATION-REVIEW.md` (all Critical/High findings resolved; Medium UX/accessibility findings addressed).
**Sources:** `docs/audits/FYND-WINDOW-SHOP-DESIGN-AUDIT.md`, `docs/audits/FYND-WINDOW-SHOP-DESIGN-AUDIT-ADDENDUM-PROMO-ADS.md` (verified against the codebase).
**Legend:** ✅ confirmed existing · 📐 design recommendation (now specified) · 🟡 pending decision (owner approval required) · 🚫 out of scope · 🔧 engineering decision requiring technical review

---

## 1. Executive summary

FYND's Window Shop is already a working video-first discovery product: an anonymous-safe unified feed (listings + creator posts), real engagement (reactions, threaded comments, saves, share, follow), a genuine location+radius Nearby system, and a mobile snap-scroll video experience that already matches the target centre column.

This specification consolidates three bodies of work into one plan:

1. **Desktop three-column Window Shop** — persistent left nav rail (~240 px), centre 9:16 video stage (fluidly sized to viewport height, max ~480 px), right discovery panel (~340 px at xl). Mobile keeps the existing snap feed unchanged; browse tabs keep grid layouts inside the same shell.
2. **Promo Deals** — vendor-created, admin-reviewed offers attached to existing listings, managed under **My Listings**, with explicit rules for price edits, eligibility loss and expiry.
3. **Promote Video** — a separate paid-advertising feature managed under a dashboard **Promotions** area, with a fully specified server-controlled injection/pagination contract, mandatory "Sponsored" labelling, and reporting deferred until analytics infrastructure exists.

**Hard boundaries (confirmed):** no cart, checkout, purchase or customer-payment functionality anywhere; "recommended" feed ordering is a deterministic interleave — it must never be presented as personalisation; no trending/popular-search/promo-deal-discovery claims without real backing data.

---

## 2. Product principles

1. **Video-first, but not video-only.** Immersive theatre serves the Window Shop/Nearby/Following streams; Products, Services and Stores remain scannable grids.
2. **Real over decorative.** Every control, badge, count and label must map to working functionality. No fake popularity, static deals, or decorative buttons.
3. **Honest labelling.** Paid placements say "Sponsored"; offers say "Promo Deal"; sequential feed items are never labelled "related"; the deterministic feed never claims to be "For You" AI ranking.
4. **Mobile-first preservation.** The existing snap feed is already correct — desktop gains columns, mobile gains nothing it doesn't need.
5. **Vendor effort stays in My Listings; money stays in Promotions.** Deals are listing attachments; campaigns are a separate commercial workflow.
6. **Admin review is the trust gate.** Both new commercial surfaces reuse the AdminGuard + queue + audit pattern proven in Phase 4 moderation.

---

## 3. Existing-state audit summary (verified)

### 3.1 Confirmed existing functionality ✅

| Area | Evidence |
|---|---|
| Window Shop feed `/` | `WindowShopFeed.tsx` — tabs foryou/nearby/following/products/services/stores; SSR first page; cursor pagination |
| Mobile snap video feed | `FeedCard` / `CreatorFeedCard` — full-bleed media, mute, progress, tap-play, 60 % visibility autoplay via `PlaybackCoordinator` |
| Desktop poster grid | `FeedGridCard` / `CreatorGridCard` — aspect 3:4, hover-to-play (autoplay prefs respected), compact engagement row |
| Engagement | `EngagementBar` = reaction + comments (`CommentsSheet`: threads, replies, pin, report) + save (`/account/saved`) + share (navigator.share→clipboard) |
| Creator follow | `FollowButton`, Following feed tab (`GET /feed/following`) |
| Location & radius | `NearbyArea` (radius presets 5–300 km + multi-state), `LocationPickerDialog`, localStorage + `/users/me/nearby-preference` persistence, `distanceKm` badges, `nearest` sort |
| Search | `/search` — debounced autocomplete across listings/stores/creators/categories, `?q=` shareable, type/category/geo filters |
| Notifications | `NotificationBell` unread badge (30 s poll) + `/notifications` |
| Messages | `/messages` inbox with **per-conversation** unread counts — **no global unread endpoint/badge** (verified `messages.service.ts`) |
| Listing related items | `GET /listings/:slug/related` — "More from this store" (verified `listings.controller.ts:81`) |
| Seller/creator entry | `/sell` (SellPanel), `/dashboard`, `/creator`, `/creator/new`, listing management (`ListingsManager`, `ListingEditor`) |
| Admin surfaces | `/admin/categories`, `/admin/moderation` — `AdminGuard` (JWT + `ADMIN_EMAILS`, fail-closed), `ModerationAction` audit trail |
| Reporting | Phase 4 — all surfaces incl. `ReportDialog`, admin queue/appeals |
| Design tokens | Near-black `#0B0B0B` family, surfaces `#141417`/`#1c1c20`, coral `#FF5A36`/`#FF7355`, light theme via `ThemeToggle`, Geist, Phosphor icons |

### 3.2 Confirmed gaps (do not assume they exist) 🚫

- No left nav rail, no bottom nav, no persistent side panel — navigation is header + "More" popover.
- No single-video theatre on desktop.
- No curation/ranking engine — feed "recommended" = interleaved newest streams.
- No trending, popular-search analytics, promotions engine, or Christmas Market.
- No Promo Deals or Promote Video infrastructure of any kind (schema, API, UI).
- No billing, payment gateway, wallet, invoicing, or payout system.
- No impression/click/view analytics pipeline.
- No global messages unread count.

---

## 4. Desktop layout specification (📐)

### 4.1 Structure — persistent Window Shop shell

**Resolved (review C2):** The Window Shop shell — left rail + top bar — persists across **all six feed tabs** at desktop widths. Only the centre region changes composition: theatre for immersive tabs (`foryou`, `nearby`, `following`), grid for browse tabs (`products`, `services`, `stores`). This is one page with tab state, so the rail never unmounts on tab switch — navigation context is preserved and rail items that point at browse tabs remain meaningful.

```
┌────────────┬──────────────────────────────────┬───────────────────┐
│ NAV RAIL   │  TOP BAR                          │ DISCOVERY PANEL   │
│ ~240 px    │  search · area · sort · create · │ ~340 px (xl)      │
│ persistent │  notifications · avatar          │ immersive tabs    │
│            │ ┌──────────────────────────────┐ │ only; overlay     │
│ Window Shop│ │  THEATRE (immersive tabs)   │ │ drawer <xl        │
│ Nearby     │ │  fluid 9:16 stage           │ │                   │
│ Following  │ │  EngagementBar rail         │ │ ┌───────────────┐ │
│ Products   │ │  bottom info overlay        │ │ │ Comments      │ │
│ Services   │ │  prev/next + keyboard nav   │ │ │ Up next       │ │
│ Stores     │ └──────────────────────────────┘ │ │ From This     │ │
│ Saved      │                                  │ │ Store         │ │
│ Messages   │ ┌──────────────────────────────┐ │ └───────────────┘ │
│ Notifs  n  │ │  GRID (browse tabs)         │ │ (hidden on grid  │
│ ─────────  │ │  existing responsive grid   │ │  tabs)           │
│ Create ▾   │ └──────────────────────────────┘ │                   │
└────────────┴──────────────────────────────────┴───────────────────┘
```

### 4.2 Left navigation rail (~240 px, `lg:`+)

Persistent across all feed tabs. Item table:

| Item | Destination | Badge / visibility |
|---|---|---|
| Window Shop | `/?tab=foryou` | — |
| Nearby | `/?tab=nearby` | — |
| Following | `/?tab=following` | — · auth only |
| Products | `/?tab=products` | — |
| Services | `/?tab=services` | — |
| Stores | `/?tab=stores` | — |
| Saved | `/account/saved` | — · auth only |
| Messages | `/messages` | unread badge **only once a total-unread endpoint exists** (Phase 1 scope, §12); until then render without badge |
| Notifications | `/notifications` | real unread count (existing `NotificationBell` data) · auth only |
| ─── divider ─── | | |
| Create Post | `/creator/new` | creator capability only |
| Sell on FYND | `/sell` | vendor capability only |
| Creator Studio | `/creator` | creator capability only |
| Promotions | `/dashboard/promotions` | vendor capability only · Phase 3; show pending-review count when it exists |

- **Active state:** accent pill (`bg-accent text-accent-foreground`) matching today's tab-pill language; reflects the current `?tab=` (or route for off-feed items).
- **Capability gating:** reuses `SiteMenu`'s lazy-check pattern (`getMyVendor`, creator profile) — dead links are never rendered.
- **Anonymous users (🟡 T4 → proposal, owner confirm):** rail shows public items only (Window Shop, Nearby, Products, Services, Stores) — identical rule to `SiteMenu` today; auth items hidden. *Recommendation: confirm this is intended since the rail is more prominent than the popover.*
- **Narrow viewport:** below `lg` the rail collapses to nothing — mobile/tablet keep `SiteHeader` + `SiteMenu`. No icon-only rail variant in v1 (adds a third nav grammar without proven need). At `lg`–`xl` the rail shows but the right panel does not (see §4.5).
- Independent scroll; bottom promo slot intentionally empty until a real campaign exists.

### 4.3 Centre video stage — responsive theatre sizing (resolved C1)

**Sizing rule (specified, not deferred):**

```
chromeHeight   = top bar + page padding + progress/controls reserve  ≈ 96–120 px
stageHeight    = min(availableViewportHeight − chromeHeight, maxStageHeight)
stageWidth     = stageHeight × 9/16
stageWidth     = clamp(stageWidth, 280 px, 480 px)
```

- **9:16 is preserved** at every size — the stage scales as a unit, never crops the video.
- **No page-level vertical scroll in theatre mode:** the stage column is `height: 100dvh`-constrained (minus chrome); overflow content (caption, price) lives inside the overlay, not below the fold.
- **Max width 480 px** caps size on tall monitors; **min width 280 px** is the floor — below that the layout **collapses to the existing grid** rather than rendering an unusably narrow stage.
- Right panel collapse priority when width is tight: panel hides first (`<xl`), then stage shrinks via the height formula, rail never shrinks below ~200 px (below `lg` the whole shell switches to mobile/tablet layout).

**Worked examples** (assuming ~96 px chrome):

| Viewport | Usable height | Stage height | Stage width | Layout |
|---|---|---|---|---|
| 1366×768 laptop | ~672 px | ~560 px* | ~315 px | Rail + narrow stage, no panel |
| 1440×900 desktop | ~804 px | ~680 px | ~383 px | Rail + stage, no panel (`<xl`) |
| 1920×1080 desktop | ~984 px | ~780 px | ~439 px | Full three-column + panel (`xl`) |
| 2560×1440 | ~1344 px | capped ~853 px | 480 px (max) | Full three-column, centred stage |

\* On 1366×768 the stage is ~315 px wide — smaller than the original 480 px proposal but still clearly video-first; the alternative (fixed 480 px) would force ~200 px of vertical scroll or crop. If product prefers a larger minimum, the fallback is collapsing to grid below `lg` height — flagged as a tunable constant (`MIN_STAGE_WIDTH`), not a structural change.

**Card composition:** reuse the proven `FeedCard`/`CreatorFeedCard` overlay stack — media, mute toggle, progress bar, right action rail (`EngagementBar variant="rail"`), bottom gradient overlay (category eyebrow, title/caption, price + deal badge slot, store/creator identity, location/distance), creator `FollowButton` where applicable.

**Item navigation — decided (review U1):**
- **Desktop:** visible prev/next chevron buttons (left/right edges of stage, `bg-black/40` circular, hover-reveal + always-visible on focus) **plus** `ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight` keyboard navigation and mouse wheel/trackpad scroll within the stage. No scroll-snap on desktop — snap is a touch idiom.
- **Focus:** moving between items moves focus to the stage container; the item counter ("Item 3 of 24") is announced via `aria-live="polite"`.
- Feed pagination is unchanged — the stage consumes the same `page.items` stream; reaching the end triggers the existing cursor load-more.

**Item chrome:** distance badge (geo tabs), media-count badge, "Sponsored" badge slot (Phase 3, server-driven), "Promo Deal" badge slot (Phase 2) — all defined in §10.3.

### 4.4 Right discovery panel (~340 px, `xl:`+ only, immersive tabs)

Hidden below `xl`; below `xl` all panel content remains reachable via existing surfaces (comments sheet, listing detail). On grid tabs the panel is not rendered.

| Tab | Label | Content | Data source | Status |
|---|---|---|---|---|
| Comments | "Comments" | Thread list + composer for current stage item | Reuse `CommentsSheet` body — real | ✅ build |
| Up next | "Up next" | Sequential next feed items (honest label — **not** "Related") | Current `page.items` stream | ✅ build (renamed per review U6) |
| From This Store | "From This Store" | Other listings by same store | `GET /listings/:slug/related` (exists) | ✅ build, listings only — hidden for creator-post items (no endpoint; not faked) |

- **Genuine vs. sequential (U6 resolved):** only "From This Store" is semantically related (same-store listings via real endpoint). "Up next" is explicitly labelled as sequential feed order — no implied relevance algorithm exists.
- **Lazy loading:** panel tabs fetch on activation; "From This Store" results cached per store slug (session-level memoisation) to avoid refetch on every item scroll (T3).
- **Chips row:** only real filters — active-area chip (maps to `NearbyArea`), category via existing `CategoryPicker`. **No** Trending/Popular/Promo/Christmas chips (no data).
- **Product cards:** compact tile variant of `FeedGridCard`.
- Independent scroll (`overflow-y-auto`); `aria` tablist semantics.

### 4.5 Top bar

- Slim sticky bar spanning the shell above the centre column (full shell width for simplicity).
- Contents: inline search field → submits to `/search?q=` (existing page; no duplicated autocomplete in v1) · active area chip → `LocationPickerDialog` · sort select (existing per-tab options) · notification bell (existing) · avatar/menu replacing `SiteMenu` on desktop.
- `SiteHeader` remains for `<lg` and all non-feed pages.

### 4.6 Breakpoints

| Width | Layout |
|---|---|
| `<768 px` | Current mobile snap feed (unchanged) + `SiteHeader` + `SiteMenu` |
| `768–1023 px` | Existing tablet layout; icon-collapsed rail not in v1 |
| `1024–1279 px` (`lg`) | Rail + fluid stage (theatre or grid per tab); **no right panel** — comments via sheet |
| `≥1280 px` (`xl`) | Full three-column on immersive tabs; grid + rail on browse tabs; panel on immersive tabs only |

**Mount-state matrix (T1 resolved):** only the active breakpoint's tree renders (existing `useMediaQuery` single-mount rule). Within desktop, theatre↔grid swaps on tab change reuse the same card-data stream; per-item media elements remount on item change (inherent), but chrome, rail, panel and feed cursor state persist. Video mute/playback prefs are global (`usePlaybackPrefs`) and survive all swaps.

| Transition | Video element | Playback pos | Mute | Scroll pos | Feed cursor |
|---|---|---|---|---|---|
| Item→item (same tab/layout) | remount (new media) | reset | preserved | preserved | preserved |
| Immersive→browse tab (desktop) | unmount stage, mount grid cards | n/a | preserved | preserved | preserved |
| Browse→immersive tab | mount stage at current item | start | preserved | preserved | preserved |
| Breakpoint cross (resize) | full remount (existing behaviour) | reset | preserved | reset | preserved |

---

## 5. Mobile layout specification (preserve ✅ + resolved additions)

- **Keep the snap-scroll feed exactly as-is** — already implements the reference centre column.
- Comments stay in `CommentsSheet`.
- "From This Store" parity on mobile: the stage overlay already links to the listing detail page; listing detail shows related listings (existing). No new mobile panel.
- Location/radius stays in the tab-bar area chip + `LocationPickerDialog`.
- Navigation stays `SiteHeader` + `SiteMenu`; **no bottom tab bar**.
- New badges (Sponsored / Promo Deal) render on mobile cards in the same overlay slot as desktop.

**Safe-area & overlay rules (U3 resolved):**
- Action rail uses `env(safe-area-inset-right)` padding; bottom overlay content respects `env(safe-area-inset-bottom)` so it clears gesture-navigation bars.
- Badge minimum spec: pill height ≥20 px, `text-[10px] font-semibold uppercase tracking-wide`, contrast ≥4.5:1 against media scrim — legible at 390 px.
- `CommentsSheet` and `ReportDialog` already sheet-based; verify bottom-sheet respects safe-area on open (existing pattern, confirm in QA).

---

## 6. Navigation & dashboard structure (📐 + confirmed decisions)

### 6.1 Shopper-facing

- Feed tabs remain the discovery spine; rail items deep-link the same `?tab=` routes.
- **No new top-level Promo Deals navigation.** Optional "Deals" chip (`?deal=active`) permitted later once real deal data exists.
- `/appeal`, `/admin/*`, auth pages unchanged.

### 6.2 Vendor dashboard

```
/dashboard
├── Overview (existing)
├── My Listings          ← owns create/edit + Promo Deals
│     └── per listing: Edit · Promote Video · Promo Deal · status
├── Promotions           ← NEW (Phase 3): paid video campaigns
│     ├── New campaign   (select eligible published video listing)
│     ├── Campaigns list (status, dates, performance when supported)
│     └── Campaign detail (review status, report stub)
├── Stores / Reviews / Messages / Profile / Settings (existing)
```

- **My Listings owns deals; Promotions owns campaigns.** Confirmed product decision — separate navigation, status models and business logic (§7 vs §8).
- Entry points: `ListingsManager` row actions + sections inside `ListingEditor` + dedicated `/dashboard/promotions`.
- **Eligibility (U7 resolved):** deal/campaign actions render only on `PUBLISHED` listings under `ACTIVE` vendor + `ACTIVE` store (reuse `assertVendorActive` semantics). Promote Video additionally requires the listing to have promotable media (video for Window Shop placement; image-capable placements only if a placement type supports them — placement matrix is a Phase 3 engineering decision, §14).

---

## 7. Promo Deals UX (confirmed product decision)

### 7.1 Concept

A Promo Deal is an **optional time-boxed offer attached to an existing product or service listing** — never a duplicate listing, never paid advertising.

### 7.2 Vendor flow (My Listings)

Per-listing action menu (state-aware):

| Listing/deal state | Actions |
|---|---|
| PUBLISHED, eligible, no deal | **Add Promo Deal** |
| Deal `PENDING_REVIEW` | View status, withdraw optional |
| Deal `ACTIVE` | **Manage Promo Deal**, **End Promo Deal** |
| Deal `REJECTED` | View reason, **Edit & resubmit** or dismiss |
| Deal `EXPIRED` | Read-only history; **Create new deal** allowed |
| DRAFT / ARCHIVED / ineligible | Hidden with tooltip reason |

**Deal form (U4 resolved):** promotional price, original price (auto = listing price, display-only), start date+time, end date+time, deal type (`PRICE_DISCOUNT` | `BUNDLE` | `LIMITED_TIME`), optional terms text. Validation: promo price > 0 and **< current listing price**; `endsAt > startsAt`; max duration cap (proposed 90 days 🟡); live preview row showing badge + struck price as shoppers will see it. **One active-or-pending deal per listing** enforced server-side. Submit → `PENDING_REVIEW`.

**States:** `PENDING_REVIEW` → `ACTIVE` (admin-approved, within window) → `EXPIRED` (auto at `endsAt`) · `REJECTED` (admin, with note) · `CANCELLED` (vendor ends early) · `NEEDS_REVIEW` (price-edit conflict, §7.4).

### 7.3 Shopper presentation

- Active deal → **"Promo Deal" badge** (`bg-accent-soft text-accent` pill), promo price prominent in accent, original price struck through — on feed stage, grid cards, search, store page, listing detail.
- Expired/rejected/pending/needs-review deals **never render** as offers — read-time filtering via a single server-side `effectiveStatus(now)` derivation (T2) used identically by shopper, vendor and admin surfaces.
- Optional "Deals" chip (`?deal=active`) once data exists; no new nav.

### 7.4 Price-edit & lifecycle rules (C4 resolved)

| Event | Rule | Status |
|---|---|---|
| Vendor edits listing price while deal `PENDING_REVIEW` | Deal terms re-validated at approval time against the *current* listing price; if promo price ≥ listing price at approval → auto-`REJECTED` with note "price changed" | 📐 specified |
| Vendor edits listing price while deal `ACTIVE` | If new listing price ≤ deal price → deal transitions to `NEEDS_REVIEW`, stops rendering as an offer, vendor notified to edit/end. If new price still > deal price → deal continues; original-price display always reads live `listing.price` | 📐 specified |
| Deal price ≥ listing price (any path) | Never displayed as an offer — enforced by `effectiveStatus` | 📐 specified |
| Listing unpublished / archived / vendor or store suspended | Deal hidden everywhere via existing visibility gates; cannot activate while ineligible | 📐 specified (reuses existing gates) |
| `endsAt` reached | `EXPIRED` at read time; no cron dependency for correctness | 📐 specified |
| Vendor ends early | `CANCELLED`; history retained | 📐 specified |

🟡 **Owner approval needed:** the `NEEDS_REVIEW` auto-transition on price edits is a *proposed* policy (alternative: auto-cancel, or allow with warning). Discount-display integrity is the priority; the mechanism is the open choice.

### 7.5 Data & backend (future, not built)

`ListingDeal` model (per addendum §4.2): listingId, vendorId, type, dealPrice, startsAt/endsAt, status machine incl. `NEEDS_REVIEW`, review fields. Vendor CRUD under listings; `/admin/deals` (AdminGuard); audit row per decision.

---

## 8. Promote Video UX (paid advertising — separate feature)

### 8.1 Concept

A vendor pays FYND for **paid visibility of an existing published listing's video** in Window Shop and eligible discovery surfaces. No discount required. **Payment approach remains a pending business decision (§14.1) — this spec assumes no billing exists.**

### 8.2 Vendor flow (Promotions area)

1. `/dashboard/promotions` → **New promotion** → select eligible listing (PUBLISHED + promotable media + ACTIVE vendor/store).
2. **Campaign form v1 scope (U5 resolved):** listing picker + placement scope (Window Shop / +Nearby / +Products-Services — defaults pending §14) + schedule (start/end). Budget/package/targeting fields are **hidden until pricing is decided** — not shown disabled.
3. Submit → `PENDING_REVIEW` → admin decision → `ACTIVE` within window → `PAUSED`/`COMPLETED`/`REJECTED`/`CANCELLED`.
4. Campaign detail: status, schedule, review note; performance section renders **only when analytics exist** — no fabricated metrics.

My Listings row action "Promote Video" deep-links into the same flow with listing preselected.

### 8.3 Sponsored feed placement & pagination contract (C3 resolved)

**Product/architecture contract (engineering implementation is a 🔧 technical decision requiring review — the contract below is what the UI and feed behaviour require):**

- **Server-controlled:** sponsored items are selected and positioned by the backend; the client never decides placement.
- **Injection point:** sponsored items are spliced into each feed **page response** at deterministic slot positions (e.g. after organic positions 4 and 12), computed server-side per page — they are **never persisted in cursor state** and never advance the organic cursor.
- **Stable pagination guarantees:**
  - No organic item is skipped or duplicated by insertion (insertion is additive within the page slice).
  - The cursor continues to track **organic items only** — sponsored items carry synthetic IDs (`sponsored:<campaignId>:<slot>`) that cannot collide with organic IDs in client dedupe.
  - Same campaign cannot appear twice in one page; session-level dedupe prevents immediate repeats across consecutive pages.
- **Frequency caps (server-enforced):** ≤1 sponsored item per 8 organic items; **never two sponsored items adjacent**; cap per campaign per session (exact N is a 🔧 tuning decision).
- **Label:** "Sponsored" badge (§10.3) always visible — placement is labelled, not disguised.
- **Exclusions:** Following feed inclusion is 🟡 pending (§14); sponsored items never appear inside comments/panel as fake recommendations.
- 🔧 **Engineering decisions deferred to technical review:** exact slot algorithm, session-dedupe storage, whether injection happens pre- or post-pagination in the service layer, sponsored-item DTO shape.

### 8.4 Admin review (`/admin/promote` — new)

- Pending queue → review listing content + campaign terms (reuse moderation detail patterns) → approve/reject with note → live list (status, dates) → pause/stop.
- Every decision writes an audit record — same guarantee as `ModerationAction`.
- Payment marking (manual/offline) is 🟡 pending business decision — model tolerates `paymentStatus: UNPAID|CONFIRMED|REFUNDED` without assuming a gateway.

### 8.5 Data & backend (future, not built)

`AdCampaign` (per addendum §3.3): vendorId, listingId, placements, schedule/budget fields, status machine, review fields, `paymentStatus`. Feed services return sponsored items per §8.3 contract. `FeedCard` gains optional `sponsored` flag driving the badge. `AdEvent` analytics deferred to Phase 4.

---

## 9. Admin experience (📐)

| Surface | Status | Contents |
|---|---|---|
| `/admin/categories` | ✅ exists | Taxonomy management |
| `/admin/moderation` | ✅ exists (Phase 4) | Report queue, appeals, audit log |
| `/admin/deals` | 🟡 proposed (Phase 2) | Pending deal queue → approve/reject w/ note; `NEEDS_REVIEW` queue; active/expired list; per-decision audit |
| `/admin/promote` | 🟡 proposed (Phase 3) | Pending campaign queue → approve/reject; live campaigns; pause/stop; payment-status field (manual marking pending decision) |

- All new surfaces: `AdminGuard`, same table/detail/decision patterns as `ModerationQueue`, linked from admin nav.
- Suspended admins blocked automatically (Phase 4 guard behaviour).

---

## 10. Design system & component guidance (📐)

### 10.1 Tokens (existing — reuse, don't fork)

| Token | Dark (default) | Light | Use |
|---|---|---|---|
| Page bg | `#0B0B0B` family | Off White `#FAFAF7` family | App background |
| Surface | `#141417` | `#ffffff` | Cards, panels, rails |
| Surface muted | `#1c1c20` | `#f3f0e9` | Inactive pills, inputs, skeletons |
| Accent | `#FF5A36` | `#FF5A36` | CTAs, active states, price emphasis |
| Accent hover | `#FF7355` | `#E84E2C` | Hover |
| Border | `border-border` / `border-strong` | same | Card/panel edges |

No purple or foreign palette. Radius 8–12 px, pill chips `rounded-full`, spacing 12–24 px grid gaps, Geist type, Phosphor icons.

### 10.2 Typography hierarchy

- Display/video title: `text-xl md:text-2xl font-semibold` (overlay)
- Card title: `text-sm font-semibold` (+ `line-clamp-2`)
- Price: `text-base md:text-lg font-semibold text-accent`
- Deal price: accent, same weight; original price `line-through text-white/50` (overlay) / `text-muted` (cards)
- Eyebrow/meta: `text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60` (overlay) / `text-xs text-muted` (surfaces)
- Body/secondary: `text-sm text-muted`

### 10.3 Components & badges

- **"Sponsored"** — `bg-black/60 text-white` uppercase pill, top-corner of media, **always visible** (not hover-revealed), min 20 px height, ≥4.5:1 contrast. Mandatory on every paid placement.
- **"Promo Deal"** — `bg-accent-soft text-accent` pill near price; same visibility rules.
- **Status pills (vendor/admin):** `Pending review` muted · `Active` accent · `Rejected`/`Expired`/`Needs review` muted.
- **Buttons:** primary `bg-accent text-accent-foreground rounded-md hover:bg-accent-hover`; secondary `bg-surface-muted`; icon buttons `h-9 w-9 rounded-full`.
- **Cards:** `rounded-xl border border-border bg-surface hover:border-border-strong`; grid tiles `aspect-[3/4]`; stage cards full-bleed media + gradient overlay.
- **Overlays:** `bg-gradient-to-t from-black/85 via-black/40 to-transparent` bottom scrim; top badges on `bg-black/50 backdrop-blur` pills.
- **States:** skeleton `animate-pulse bg-surface-muted aspect-[3/4]`; error = WifiSlash + retry; empty = icon + copy + contextual CTA; loading badges = "Pending review" muted pill.

### 10.4 Accessibility requirements (U2 resolved)

- **Keyboard:** full feed operable — `Tab` reaches stage controls, rail, panel; `ArrowUp/Down/Left/Right` navigate items (specified §4.3); `Enter`/`Space` activate buttons; `Esc` closes sheets/dialogs (existing pattern).
- **Focus indicators:** visible `focus-visible` ring (`ring-2 ring-accent`) on all interactive elements; focus returns to trigger after sheet/dialog close.
- **Screen readers:** stage announces "Item N of M — {title}, {creator/store}" via `aria-live="polite"`; every icon button has `aria-label` (Like, Comment, Save, Share, Mute, Previous, Next); video element labelled; panel tabs use `role="tablist"`/`aria-selected`.
- **Contrast:** all text ≥4.5:1 (WCAG AA); overlay text sits on scrim to guarantee this over arbitrary media.
- **Reduced motion:** `prefers-reduced-motion` disables autoplay and hover-play transitions; extends existing `usePlaybackPrefs`.
- **Playback controls:** mute toggle keyboard-accessible with state announced ("Muted"/"Unmuted"); progress bar exposes position via `aria-valuenow` or is decorative with time readout.
- **Panel:** comments composer and tabs fully keyboard-navigable; focus not trapped (non-modal panel).

### 10.5 Interaction rules

- One playing video per feed surface (`PlaybackCoordinator`); stage prev/next participates.
- Autoplay only inside feed scope with `usePlaybackPrefs` respected; hover-play on grid cards only.
- All new actions auth-gated server-side; anonymous sees read-only feed + existing auth CTAs.

---

## 11. Feature classification table

| Feature / element | Classification | Notes |
|---|---|---|
| Mobile snap video feed | **KEEP** | Already matches reference centre column |
| Desktop poster grid (browse tabs) | **KEEP** | Right tool for Products/Services/Stores |
| Desktop video theatre (immersive tabs) | **REDESIGN** | Fluid-sized stage, specified §4.3 |
| Left nav rail (persistent shell) | **MISSING → build** | All feed tabs; real badges only |
| Right discovery panel | **MISSING → build** | Comments + Up next + From This Store (listings) |
| Global header search input | **REDESIGN** | Route to existing `/search` |
| Location + radius selector | **KEEP** | Exceeds reference |
| Avatar/profile menu | **REDESIGN** | SiteMenu contents, avatar trigger |
| Comments (sheet → panel tab) | **REPOSITION** | Same component, desktop panel host |
| From This Store | **REPOSITION** | `related` endpoint exists for listings |
| "Up next" panel tab | **NEW (honest)** | Sequential items, explicitly labelled |
| Messages unread badge | **MISSING (backend)** | Phase 1: total-unread endpoint needed |
| Saved / Following / Notifications | **KEEP/REPOSITION** | Real; surface in rail |
| "Recommended" sort label | **SIMPLIFY** | Interleave, not personalisation |
| Trending / Popular Searches chips | **DEFER** | No ranking/analytics foundation |
| FYND Picks | **DEFER** | Needs real curation decision |
| Christmas Market | **DEFER** | Separate seasonal product |
| Business-growth promo card | **DEFER** | No real campaign destination |
| Promo Deals | **MISSING → Phase 2** | Confirmed decision; My Listings + admin review + price-edit rules |
| Promote Video / Sponsored | **MISSING → Phase 3** | Confirmed direction; **payment pending — not launch-approved** |
| Cart / Buy / Checkout / Payment | **REMOVE/excluded** | No commerce scope |
| Decorative chips/badges without data | **REMOVE** | Explicitly prohibited |

---

## 12. Implementation roadmap (revised)

| Phase | Scope | Depends on | Decisions needed first |
|---|---|---|---|
| **0 — Design foundation** | This spec v2.0 — stage sizing, persistent rail, pagination contract, deal lifecycle, a11y | Review revisions applied | Owner sign-off on 🟡 items that touch Phase 1 (anonymous rail contents) |
| **1 — Window Shop redesign** | Desktop shell (persistent rail + fluid stage + panel), theatre↔grid swap, header search entry, avatar menu, comments-in-panel, Up next, From This Store, **messages total-unread endpoint + badge**, accessibility pass | Phase 0 | 🔧 mount-state verification; 🟡 anonymous rail confirm |
| **2 — Promo Deals** | `ListingDeal` model incl. `NEEDS_REVIEW`, vendor CRUD under My Listings (form + preview + validation), `/admin/deals` review, shopper badge/price/expiry via `effectiveStatus`, price-edit rules | Independent of Phase 1 | 🟡 `NEEDS_REVIEW` policy approval; 🟡 service-listing deal types; 🟡 max duration |
| **3 — Promote Video** | `AdCampaign` model, `/dashboard/promotions` + My Listings entry, `/admin/promote` review, §8.3 injection contract, frequency caps, Sponsored badge | Phase 2 patterns; **payment approach decision** | 🟡 **payment approach (blocking)**; 🟡 pricing/packages; 🟡 placement defaults; 🟡 Following-feed ads; 🔧 injection algorithm |
| **4 — Analytics & billing** | Ad events, campaign reporting UI, billing integration | Phase 3 + separate billing decision | 🟡 all deferred discovery features stay deferred |

**Explicitly deferred (not in any phase without separate approval):** FYND Picks, Trending, Popular Searches, Christmas Market, business-growth promo slot.

---

## 13. Risks & dependencies

1. **Duplicate video mounting** — mitigated by §4.6 mount-state matrix + existing single-mount breakpoint rule.
2. **Cursor stability with ads** — resolved at contract level (§8.3); exact algorithm is 🔧 engineering review.
3. **Frequency caps server-side** — ≤1 per 8 organic, never adjacent; enforced in feed service.
4. **Messages badge honesty** — Phase 1 ships the endpoint; rail renders badge only when data exists.
5. **Deal price integrity** — live `listing.price` as "was" price; `NEEDS_REVIEW` transition prevents invalid offers (🟡 policy).
6. **Ad disclosure** — "Sponsored" always visible; styling-only disclosure is non-compliant.
7. **Vendor fraud on deals** — admin guideline for inflated "was" prices; consider deviation thresholds (🟡 Phase 2 detail).
8. **Analytics cost** — Phase 4 infra is the expensive part; Phase 3 shows status/schedule only.
9. **Anon parity** — all new surfaces anonymous-safe; rail shows public items only (🟡 confirm).
10. **Light theme** — verify theatre/panel surfaces in both themes.
11. **Short-viewport theatre** — 1366×768 yields ~315 px stage; acceptable but tight — `MIN_STAGE_WIDTH` is a tunable constant; product may prefer grid fallback below a height threshold (🟡 minor).

---

## 14. Open business/product decisions (🟡 — all require owner approval)

1. **Payment approach for Promote Video** — manual/offline vs. gateway vs. defer. *Blocks Phase 3 campaign-status semantics.*
2. **`NEEDS_REVIEW` policy on price edits** — auto-transition (recommended) vs. auto-cancel vs. warn-and-continue.
3. **Campaign pricing/packages** — none defined; UI fields stay generic.
4. **Ad placement defaults** — which surfaces beyond Window Shop; **whether Following feed carries ads**.
5. **Service-listing deal rules** — which deal types apply to `servicePricingType` variants.
6. **Deal max duration** — proposed 90-day cap.
7. **Anonymous rail contents** — confirm public-items-only.
8. **Short-laptop stage floor** — accept ~315 px min stage vs. grid fallback threshold.
9. **FYND Picks** — curated collection wanted? Needs editorial/rule-based source.
10. **Trending metric / Popular Searches analytics / Christmas Market** — all need data/curation decisions first.
11. **Messages unread endpoint shape** — total vs. per-conversation aggregation (engineering detail).

**🔧 Engineering decisions deferred to technical review:** sponsored slot algorithm, session-dedupe storage, sponsored DTO shape, deal `effectiveStatus` implementation, placement×listing-mode eligibility matrix.

---

*Specification v2.0 — revised per the completed specification review. Records confirmed functionality, confirmed product decisions, design recommendations and pending decisions distinctly. No application code, schema, migrations, data or configuration were changed.*
