# FYND Window Shop — Design Audit Addendum: Promoted Videos & Promo Deals

**Type:** Read-only audit & design planning. No code, schema, migrations or data were modified.
**Parent document:** `docs/audits/FYND-WINDOW-SHOP-DESIGN-AUDIT.md`
**Scope:** (1) vendor-paid video promotion ("Promote Video"), (2) shopper-facing promotional deals ("Promo Deals"). These are deliberately kept as **two distinct features** — paid visibility vs. special offers.

---

## 1. Executive summary

**Neither feature exists today, and the backend has no foundation for either.** Verified by direct inspection:

- `backend/prisma/schema.prisma` contains **no** campaign, promotion, deal, discount, offer, sponsorship, boost, featured, billing, subscription or payment model or field. The only `price`-adjacent listing fields are `price`, `negotiable`, `listingMode`, `servicePricingType` — all organic listing data.
- `backend/src` has **no** promo/deal/campaign/sponsor/discount/billing code paths (the single grep hit is an unrelated category-topic map comment).
- There is **no payment gateway, billing account, wallet, invoice or payout system** anywhere in the codebase — FYND is a listings/social marketplace with contact-based commerce, not a transactional one.

What **does** exist and is genuinely reusable:

- **Listing lifecycle & management:** `Listing` model with status (`DRAFT/PUBLISHED/ARCHIVED`), `ListingEditor`/`ListingsManager` in the vendor dashboard, media (video/image) already attached to listings — a promoted video is always "an existing published listing's media", which fits the data model.
- **Feed insertion points:** unified feed (`GET /feed`), listing feed (`GET /listings/feed`), search (`GET /listings/search`) all return `FeedCard`s with cursor pagination — sponsored slots can be injected as labelled items without breaking pagination contracts (needs care, see §7).
- **Admin review precedent:** the Phase 4 moderation module (`AdminGuard` + queue + `ModerationAction` audit) is a working template for "submit → admin review → approve/reject → audit".
- **Vendor status gating:** `VendorStatus.SUSPENDED`/`PENDING_VERIFICATION` already gates commercial actions; campaigns/deals should inherit the same eligibility checks.
- **Engagement analytics primitives:** `reactionCount`, `commentCount`, save records and notification infrastructure provide partial metrics for campaign reporting — but **impressions and clicks are not tracked anywhere**.

**Bottom line:** both features are buildable, but each requires new schema (campaign/deal models), new backend modules, admin surfaces, and — for Promote Video — a **business decision on how vendors pay** since no billing exists. Nothing here should be faked in the UI.

---

## 2. Current functionality & evidence

### 2.1 What vendors can do today

| Surface | Evidence | Relevance |
|---|---|---|
| Vendor dashboard | `src/app/dashboard/*`, `DashboardShell`, `VendorDashboardContext`, `VendorStatusBanner` | Natural home for "Promote" and "Deals" sections |
| Listing list + editor | `ListingsManager.tsx`, `ListingEditor.tsx`, `GET/PATCH /listings/*` | Promote/deal actions attach per-listing |
| Store management | `StoresList.tsx`, `StoreEditor.tsx`, `/dashboard/stores/[storeId]` | Store-level campaign rollup possible later |
| Listing creation | `/listings/new/*` multi-step (category→details→images→location→price→video→preview) | Deal fields could slot into price step; promote is post-publish |
| Media | `ListingVideo`/images on listing; Cloudinary-backed | Promoted video = existing listing media, no new upload needed |
| Vendor eligibility | `assertVendorActive` (ACTIVE vendor + ACTIVE store gates publishing) | Reuse for campaign/deal creation eligibility |

### 2.2 What shoppers see today

- Window Shop feed cards already render price (`priceLabel`: currency + price, `negotiable`, `from` pricing, RENT badge) — a deal badge ("Promo Deal", strikethrough original price) slots into the same overlay without layout surgery.
- No "deals" or "offers" navigation exists anywhere.
- Search and category browsing are the only discovery filters; there is no promo/deal facet.

### 2.3 What admins can do today

- `/admin/categories` (taxonomy) and `/admin/moderation` (Phase 4 report queue/appeals/audit) — both `AdminGuard`-protected. **No commercial admin surface exists** (no campaigns, no deals, no billing review).

### 2.4 Analytics that exist vs. needed

| Metric | Exists? | Evidence |
|---|---|---|
| Impressions | **No** | nothing counts feed renders |
| Video views / watch time | Partial | `VideoPlayer` fires `onTimeUpdate` client-side only; no server aggregation |
| Clicks to listing | **No** | listing page views aren't tracked |
| Likes/comments/saves on item | Yes | `reactionCount`, `commentCount`, save records |
| Follows | Yes | creator follow records |
| Search queries | **No** | search is stateless |

Campaign reporting therefore requires a **new lightweight events pipeline** (impression/view/click beacons) — this is the largest hidden cost of Promote Video and should be scoped explicitly.

---

## 3. Feature A — Promote Video (paid advertising)

### 3.1 Concept

A vendor pays FYND to give an **existing published listing's video** paid visibility in Window Shop (and optionally Nearby/Products feeds). The listing itself is unchanged — promotion is a *distribution layer*, not a content change.

### 3.2 Proposed user journeys

**Vendor — create campaign**
1. Vendor dashboard → Listings → listing row → **"Promote"** action (enabled only when listing is `PUBLISHED`, has video media, vendor+store `ACTIVE`).
2. Promote sheet: pick placement scope (Window Shop / +Nearby / +Products-Services), budget/package or duration, optional category/location emphasis (defaults to the listing's own), review summary → submit.
3. Status `PENDING_REVIEW` → admin approves → `ACTIVE` with `startsAt/endsAt` (or budget pacing) → `COMPLETED`/`PAUSED`/`REJECTED`.

**Shopper**
- Sponsored card appears in feed **labelled "Sponsored"** (visible badge, not just styling) at a controlled frequency cap (e.g. max 1 per N organic cards, never two adjacent).
- All organic engagement works identically; clicks go to the normal listing page (optionally with `?src=ad` attribution param — trivial, no tracking infra needed for v1).

**Admin**
- `/admin/promote` (new): pending queue → review listing content (reuse moderation detail patterns) → approve/reject with note → live campaign list with status/dates → pause/stop.

### 3.3 Data model (proposed, not built)

```
AdCampaign
  id, vendorId, storeId, listingId
  status: PENDING_REVIEW | ACTIVE | PAUSED | COMPLETED | REJECTED | CANCELLED
  placement: bitmask/enum (WINDOW_SHOP, NEARBY, PRODUCTS_SERVICES)
  budgetCents? / packageId? / durationDays
  geoScope? (reuse NearbyArea semantics) / categoryScope?
  startsAt, endsAt, reviewedById, reviewNote
  createdAt, updatedAt
AdEvent (analytics, v2): campaignId, type (IMPRESSION|VIDEO_START|CLICK|ENGAGEMENT), createdAt
```

Billing is the open design question — see §6.

### 3.4 Feed integration risks

- Cursor pagination merges two sources already (listings + creator posts); sponsored items must join **without breaking cursor stability** — safest v1: inject sponsored cards server-side into the listings source stream at deterministic positions (e.g. every K-th slot), marked `sponsored: true` on `FeedCard`.
- Frequency cap and "no adjacent ads" rule must live server-side.
- IMAGE-mode listings can be promoted too (carousel card), but video-first placements should prefer VIDEO listings.

---

## 4. Feature B — Promo Deals (shopper offers)

### 4.1 Concept

A vendor attaches a **time-boxed offer to an existing listing**: discounted price, bundle, or limited-time offer. No duplicate listing, no payment required — the deal is an offer layer on the listing.

### 4.2 Proposed data model (proposed, not built)

```
ListingDeal
  id, listingId (unique-while-active), vendorId
  type: PRICE_DISCOUNT | BUNDLE | LIMITED_TIME
  originalPrice? (snapshot), dealPrice? , bundleDescription?
  startsAt, endsAt (required for LIMITED_TIME; optional window otherwise)
  status: PENDING_REVIEW | ACTIVE | REJECTED | EXPIRED | CANCELLED
  reviewedById, reviewNote, createdAt, updatedAt
```

State machine mirrors moderation precedent: vendor submits → `PENDING_REVIEW` → admin approve → `ACTIVE` (visible only within `startsAt..endsAt`) → auto-`EXPIRED` after `endsAt` (computed at read time — no cron needed for v1: queries filter `status=ACTIVE AND now BETWEEN startsAt AND endsAt`).

### 4.3 User journeys

**Vendor**
- Listing editor → new "Offer / Deal" section (or dashboard listing row → "Create deal"): type, deal price (validated < original price for PRICE_DISCOUNT), optional bundle text, start/end → submit for review.
- Deal badge visible on own listing management ("Pending review", "Live until …", "Expired").

**Shopper**
- Deal listing cards show a **"Promo Deal"** chip + deal price (original struck through) in feed, search, store page and listing detail.
- Discovery: a **"Deals"** entry — recommended as a filter chip/tab on Window Shop (`?deal=active`) and/or a section on `/search`; **not** a new top-level nav item initially (avoids overcrowding, per scope guard).
- Expired deals disappear automatically (read-time expiry).

**Admin**
- `/admin/deals` (new, or a tab inside an "Offers" admin area): pending queue → approve/reject → active/expired list. Reuses `AdminGuard`; audit via `ModerationAction`-style log or a dedicated `DealReview` record.

### 4.4 Hard rules to encode

- Deal price must be **strictly less** than listing price for `PRICE_DISCOUNT`; `negotiable`/POA listings can't carry price deals.
- One active deal per listing (partial unique or app-enforced).
- `SERVICE` listings: allow `LIMITED_TIME`/`BUNDLE`, restrict `PRICE_DISCOUNT` semantics to `servicePricingType` compatibility — needs a small product decision.
- Vendor suspension cascades: suspended vendor's deals hide with their listings (existing visibility gates already handle the listing side).

---

## 5. Keeping the features distinct

| Area | Promote Video | Promo Deals |
|---|---|---|
| Purpose | Paid visibility | Special offer |
| Revenue | Vendor pays FYND | Not required |
| Content | Existing listing video | Existing listing + offer terms |
| Shopper label | **"Sponsored"** (ad-disclosure, legally expected) | **"Promo Deal"** |
| Admin approval | Yes | Yes |
| Requires discount | No | Yes for price deals |
| Feed treatment | Injected slots, frequency-capped | Organic listing with badge + optional deals filter |
| Data model | `AdCampaign` + events | `ListingDeal` |
| Admin surface | `/admin/promote` | `/admin/deals` |

They share only infrastructure: `AdminGuard`, review/audit patterns, vendor eligibility checks, feed card badge slot. **Do not merge them into one "promotion" model** — billing, labels and shopper trust differ.

---

## 6. Open questions & risks

1. **Payments/billing — the critical blocker for Promote Video.** FYND has no payment rail. Options: (a) manual invoicing/offline payment + admin marks campaign paid (fastest, honest); (b) payment gateway integration (large project, out of current scope); (c) defer Promote Video until billing exists. **Recommendation: design for (a) now, keep the model payment-agnostic (`budgetCents`/`packageId` nullable until billing lands).**
2. **Ad disclosure** — "Sponsored" labelling must be unmissable; regulators and shopper trust both require it. Never style-only.
3. **Frequency caps & adjacency** — define server-side rules before launch (e.g. ≤1 sponsored per 8 organic, never consecutive, never in Following feed unless explicitly opted).
4. **Deal price integrity** — strikethrough "was" price must reflect the real listing price at render time, not a stored snapshot that can drift; store both but display listing.price as original.
5. **Expired-deal cleanup** — read-time expiry is enough for v1; a sweep job can archive later.
6. **Vendor fraud** — fake discounts (inflate-then-"discount") need an admin review guideline; consider requiring the deal price ≤ X% of original or flagging large deviations.
7. **Analytics cost** — impression/click beacons are new infra; scope v1 reporting to what engagement tables already give (reactions/comments/saves on the listing) + optional `?src=ad` click attribution, and defer full ad-server analytics.
8. **Mobile parity** — sponsored badge and deal chips must appear on the snap feed cards, not only desktop grid.

## 7. Recommended implementation phases

| Phase | Content | Depends on |
|---|---|---|
| P0 | `ListingDeal` model + vendor deal CRUD + admin review queue + shopper badge/filter | Nothing new — pure additive |
| P1 | `AdCampaign` model + vendor promote flow + admin approval + labelled feed injection (fixed slots) | P0 patterns; manual-payment assumption OK |
| P2 | Campaign reporting v1 (listing engagement + `?src=ad` attribution) | P1 |
| P3 | Ad events pipeline (impressions/views/clicks) + budget pacing | Analytics infra decision |
| P4 | Billing integration (if/when a payment rail is chosen) | Business decision |

Promo Deals (P0) is the cheaper, payment-free win and can ship independently of Promote Video.

## 8. Placement recommendations (navigation)

- **Vendor dashboard:** new "Promotions" section (tabs or cards: *Deals* per listing, *Promote Video* per listing) — entry points on `ListingsManager` rows and inside `ListingEditor`.
- **Listing creation:** deal fields optional in the price step (draft until listing publishes); promote action only post-publish.
- **Window Shop:** deals = badge + optional "Deals" filter chip (fits existing chip row); sponsored = injected labelled cards only — **no new nav items, no dedicated ad tab** (avoids overcrowding per scope guard).
- **Shopper discovery:** `/search` gains a "Deals" type filter later; store pages show active deals on their listings naturally.
- **Admin:** `/admin/deals` and `/admin/promote` as sibling pages linked from the admin nav (same pattern as `/admin/moderation` link on `/admin/categories`).

---

*Addendum to `FYND-WINDOW-SHOP-DESIGN-AUDIT.md`. All absence claims verified by schema/code inspection on 2026-12-15; all proposals are design-only — nothing implemented.*
