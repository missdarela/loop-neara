# FYND Phase 2 — Window 2: Frontend, Search & Guest UX

Status report for the Phase 2 frontend scope. The bulk of the
implementation was already present in the working tree (uncommitted,
shared with Window 1's backend work); this pass audited it against the
Window 2 spec, filled the test gaps, and verified everything end-to-end.

## What exists (audited, verified)

### B. Shared CategoryBrowser — `src/components/categories/CategoryBrowser.tsx`

Data-driven only (no hardcoded names): root card grid → drill one level
→ breadcrumb + Back → leaf select; branch "All" chip selects the whole
subtree; in-panel search flattens the tree with ancestor-path subtitles
(30-row cap); empty state ("No categories yet" / "Nothing under X yet");
`searchable`, `branchSelectable`, `selectedId`, `title` props. Keyboard:
all controls are native buttons/inputs. Used by the Search page today;
reusable by any future browse surface.

### C. Search page integration — `src/components/search/SearchPage.tsx`

- Idle state renders `CategoryBrowser` ("Browse categories") — picking a
  node applies `?category=` and runs the listing search.
- Existing `CategoryPicker` (drill-down popover/bottom-sheet) remains in
  the filters row for quick changes; autocomplete category suggestions
  unchanged.
- Type pills (All/Products/Services/Stores/Creators) scope the tree;
  category + mode reset on type change.
- **Sale/Rent:** `?mode=SALE|RENT` filter shown only when the scoped
  category subtree supports RENT (`modes` from the API — never
  hardcoded); hidden for services/stores/creators.
- All filters stay in the URL (`q`, `type`, `category`, `mode`, `lat`,
  `lng`, `radiusKm`) — shareable, back/forward safe.

**Route decision:** no `/categories` or `/categories/[slug]` routes were
added. The Search page idle state + filters already provide category
browsing and filtered results; Window Shop covers feed-level discovery.
A dedicated browse route would duplicate that navigation (spec C).

### D. Picker consolidation

- `CategoryPicker` (search + Window Shop chip row) — shared component,
  dynamic trees.
- `ListingCategoryStep` (create-listing wizard) — uses the same
  `Category`/`modes` data, drill-down UI, and now captures
  `categoryAllowsRent` + `listingMode` in the draft.
- `Step2Category` (vendor store onboarding) — intentionally untouched:
  it selects store primary/secondary categories from a different
  taxonomy (`flattenCategoryTree`), not listing categories.
- `CreateListingContext` carries `listingMode` (SALE default; RENT only
  while the category allows it) through the wizard to publish.

### E. Products & Services

- Product scope: `type=PRODUCT` tree, Sale/Rent segmented control when
  supported, price sorts exist in the feed API (`price_asc/desc`).
- Service scope: `type=SERVICE` tree; mode filter hidden.
- Condition/price-range filters: **not implemented** — the search/feed
  API exposes no `condition`/`priceMin`/`priceMax` params (Window 1
  contract). Documented as an integration dependency.

### F. Shopper interests

- `InterestPicker` — multi-select chip grid over `GET /categories?roots=true`.
- `InterestsPrompt` — one-time bottom sheet on Window Shop (authed users
  with empty interests only; localStorage dismissal per user; Skip
  allowed; never gates content).
- Editable anytime in Account → Profile (`PUT /users/me/interests`
  replace-set via `users-api.ts`).
- Interests are stored server-side; **no feed API consumes them yet** —
  personalization wiring is a Window 1 dependency.

### G. Guest auth experience

- `AuthPromptSheet` gained a `next` prop defaulting to the current URL
  (`pathname+search+hash`); login/register consume `?next=` with
  `safeRedirectPath` open-redirect protection and return the guest to
  the exact content they were viewing.
- Gated inline actions: like/react (`ReactionButton`), save
  (`SaveButton`), comments (`CommentsSheet`), follow (`FollowButton`),
  contact (`ContactActions`), store reviews (`StoreReviews`).
- Auth-required surfaces already use `ProtectedRoute` (account,
  dashboard, creator studio, messages, sell, listings/new, admin) with
  `?next=` preservation.
- Browsing, search, feeds and listing/store/creator pages remain fully
  anonymous-safe.
- **Limitation:** the interrupted action itself is not auto-resumed
  after login (e.g. the like isn't re-applied); position and context are
  preserved via `next`.

### H. Window Shop

- Category selection is the compact `CategoryPicker` in the chip row —
  filters the unified stream via the existing `categoryId` feed param.
- No Trends section or duplicate feed navigation added; video-first
  layout untouched.

## API contracts consumed (Window 1 — verified live on :4000)

- `GET /categories?type=PRODUCT|SERVICE` — pruned trees; nodes now carry
  `allowsRent`, `deprecated`, `modes` (`["SALE","RENT","SERVICE"]`…),
  `children`.
- `GET /categories?roots=true` — active root categories, children
  stripped (interests + chips).
- `GET /categories/:slug` — unchanged.
- `GET|PUT /users/me/interests` — `{ interests: [{id}] }` /
  `{ categoryIds: [] }` replace-set; empty clears.
- `GET /listings/search` + `GET /listings/feed` — `categoryId`, `type`,
  `listingMode=SALE|RENT`, geo, sort (`price_asc/desc` etc.), cursor.
- Feed cards expose `listingMode` (RENT badge on cards + detail page).

## Files changed this pass

- `src/components/categories/CategoryBrowser.test.tsx` — **new** SSR
  render tests (5).
- `e2e/phase2-categories.spec.ts` — **new** Playwright spec (4 tests).
- `docs/fynd-phase2-frontend.md` — this report.

(Pre-existing uncommitted Phase 2 implementation audited, not authored
here: `src/components/categories/*`, `src/components/search/*`,
`src/components/admin/*`, `src/app/admin/*`, `src/lib/categories*.ts`,
listing wizard/editor changes, engagement gating, `users-api` interests,
WindowShopFeed/SearchPage integration.)

## Tests executed (actual results)

- `npx tsc --noEmit` — clean.
- `npx eslint` on touched dirs — clean (0 errors).
- `npx vitest run` — **162/162 pass** (18 files; incl. 5 new
  CategoryBrowser tests + 4 categories lib tests).
- `npx playwright test phase2-categories` — **4/4 pass on desktop,
  tablet AND mobile projects (12 runs total)**:
  - idle browse → drill → breadcrumb → search → `?category=` + picker
    label update;
  - graceful empty search state;
  - anonymous React → auth sheet with `?next=` return path;
  - interests prompt for empty-interests shopper → Skip dismisses.
- Production build **not run** — `next dev` is live on :3000 and a
  build would clobber `.next` (per AGENTS.md); run it with the dev
  server stopped if a build check is required.

## Known limitations / integration dependencies

1. Interests are collected and stored but nothing personalizes the feed
   yet — needs a Window 1 feed-ranking contract.
2. No condition or price-range filters — not in the search API contract.
3. Post-login action resumption is positional only (return to same URL),
   not action replay.
4. `Step2Category` (store onboarding taxonomy) intentionally separate.
5. Backend specs/migrations are Window 1's; frontend assumes the live
   contracts verified above.

## Manual UAT

1. `/search` (no query) → "Browse categories" grid; drill, search,
   select → results filtered; `?category=` shareable.
2. `/search?q=x` filters row → category picker (popover desktop, sheet
   mobile) → Sale/Rent appears only under rent-capable categories.
3. Window Shop chip row → same picker filters the feed.
4. Incognito: tap React/Save/Comment/Follow/Contact → sign-up sheet →
   log in → lands back on same page via `?next=`.
5. Sign in as a shopper with no interests → bottom sheet on Window
   Shop → pick/Skip → re-editable at Account → Profile.
