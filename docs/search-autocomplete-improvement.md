# Search Autocomplete — Investigation & Improvement

Date: 2026-12-12 · Scope: existing FYND search autocomplete only (no new search system).

## 1. Root cause of the `clo` issue

Typing `clo` produced "No suggestions — press Enter to search anyway." because:

- **Autocomplete never searched categories.** Suggestions were assembled
  client-side from only three public endpoints — `GET /listings/search`,
  `GET /stores`, `GET /creators/search`. The category tree (already fetched
  for the filter dropdown) was not part of suggestions at all.
- **The database genuinely had no eligible entity matches.** Verified against
  the live `loop_neara` schema:
  - `Listing`: only 2 rows match `%clo%`, both `DRAFT` ("Media Upload Test
    Listing") — excluded by the PUBLISHED + active-store/vendor eligibility
    gate. 0 published matches.
  - `Store`: 0 name/description matches.
  - `CreatorProfile`/user: no matches.
  - `Category`: 4 matches — *Women's Clothing*, *Men's Clothing*,
    *Wall Clocks*, *Toilets & Water Closets* — but categories were invisible
    to autocomplete.
- Backend matching itself was already case-insensitive substring
  (`contains`) on title/description/store name — not the problem.

So the empty state was *technically correct* for entities, but the
suggestion surface was incomplete: the most relevant matches (categories)
were never queried.

## 2. Existing autocomplete architecture (before)

- `src/components/search/SearchPage.tsx` — combobox input, 350 ms debounce,
  2-char minimum, sequence-counter stale guard, ArrowUp/Down/Enter/Escape,
  loading/empty/error states, "Search for …" submit row.
- `src/lib/search-suggest.ts` — pure mappers from `FeedCard`/`StoreCard`/
  `CreatorSearchResult` to `SearchSuggestion` rows.
- Scope-aware fan-out: `stores`→`GET /stores`, `creators`→`GET
  /creators/search`, `PRODUCT`/`SERVICE`→`GET /listings/search`,
  `all`→all three in parallel.
- Backend `q` matching: listings → title/description/store name;
  stores → name/description; creators → display name/username. All
  case-insensitive substring, eligibility-filtered, cursor-paginated.

## 3. Searchable entity types now supported

| Type      | Source                                        | Selection behaviour            |
|-----------|-----------------------------------------------|--------------------------------|
| Category  | Local pruned trees (`fetchCategories`, cached)| Applies category filter in place |
| Product   | `GET /listings/search` (PUBLISHED only)       | → `/listings/:slug`            |
| Service   | same endpoint, `type=SERVICE` rows             | → `/listings/:slug`            |
| Store     | `GET /stores` (ACTIVE store + ACTIVE vendor)  | → `/stores/:slug`              |
| Creator   | `GET /creators/search`                        | → `/creators/:username`        |

No services entity exists separately from listings (`ListingType.SERVICE`).

## 4. Files changed

Frontend (`loop-neara` root):
- `src/lib/search-suggest.ts` — added `"category"` kind, `categoryId`,
  optional `href`; new `matchCategories`, `categoryToSuggestion`,
  `rankSuggestions` helpers.
- `src/components/search/SearchPage.tsx` — merges local category matches
  with remote rows, relevance-ranks and caps the list, renders the Category
  kind (Tag icon + "Category" label), routes category selection to the
  existing category filter instead of navigation.
- `src/lib/search-suggest.test.ts` — +7 tests (category matching, ranking).

Backend:
- `src/modules/listings/listings.service.ts` — `q` now also matches the
  listing's category name **and its ancestors** (tree ≤3 levels).
- `src/modules/stores/stores.service.ts` — `q` now also matches primary and
  secondary category names (with ancestors).
- DTO doc comments updated (`search-query.dto.ts`, `store-query.dto.ts`).
- `listings.service.spec.ts`, `stores.service.spec.ts` — new where-clause
  specs for the expanded matching.

## 5. Matching & ranking improvements

- **Categories in suggestions** — matched client-side on name,
  case-insensitive, whitespace-normalised, exact → prefix → contains;
  breadcrumb subtitle ("Fashion › Women's Clothing"). Scoped to the active
  type filter (none for stores/creators scopes).
- **Ancestor category matching (backend)** — a listing filed under
  "Women's Clothing › Dresses" now matches `clo` via its parent chain;
  stores match primary + secondary category names likewise.
- **Relevance ranking** — `rankSuggestions` stable-sorts the merged list:
  exact title → title prefix → title substring → subtitle-only. Remote rows
  keep their newest-first order within a rank.
- **Bounded output** — max 12 rows total, max 5 category rows.
- Unchanged guarantees: PUBLISHED listings only, ACTIVE store+vendor,
  creators visibility rules, deleted/suspended content excluded by the
  existing eligibility predicates.

## 6. Frontend interaction improvements

- Category suggestions select in place: they set the same `categoryId`
  state the filter dropdown uses and re-run search — consistent with the
  documented "filters are local UI state" design; no URL/schema change.
- All existing behaviour preserved: debounce 350 ms, min length 2, stale
  sequence guard, ArrowUp/Down cycling (submit row stays last), Enter
  selects highlighted or submits, Escape closes, outside-click blur closes,
  "Search for …" row always available, error state distinct from empty.
- FYND palette untouched (existing surface/border/accent tokens).

## 7. API changes

None — no new endpoints, no request/response shape changes. `q` semantics
widened (category names now match) on `GET /listings/search` and `GET
/stores`.

## 8. Tests added & executed

- `src/lib/search-suggest.test.ts`: 12/12 pass — category matching
  (`clo`→Clothing nodes, case/whitespace normalisation, rank order,
  breadcrumbs), suggestion ranking (exact/prefix/substring/subtitle,
  case-insensitivity, stability).
- `backend/.../listings.service.spec.ts` + `stores.service.spec.ts`:
  54/54 pass — assert the `q` OR-clause includes category/ancestor
  matching and is absent without `q`.
- Full frontend suite: **147/147 pass** (`npx vitest run`).
- `tsc --noEmit` clean (frontend + backend); `eslint` clean on changed files.
- E2E (`e2e/day3-batch2.spec.ts` autocomplete specs) not re-run — requires
  live stack; logic reviewed for compatibility (Creators scope emits no
  category rows; entity rows unchanged).

## 9. Performance considerations

- Category suggestions cost **zero** network requests (reuses the cached
  category trees already fetched on mount).
- Remote fan-out unchanged (≤3 parallel requests per debounced term,
  existing limits 3–6 rows each); merged output capped at 12.
- Backend `q` matching stays a single indexed `contains` query — the added
  category OR traverses the self-relation two levels deep; bounded by the
  ≤3-level taxonomy. No external search service introduced.

## 10. Remaining limitations

- With current seed data, `clo` now surfaces the 4 matching **categories**;
  no published listings/stores/creators contain "clo", so entity rows are
  legitimately absent — suggestions improve automatically as content grows.
- Category suggestions apply the filter in place (state-only, like the
  existing dropdown) — they are not URL-addressable.
- Backend category matching covers ancestors up to 2 parents (taxonomy
  depth ≤3); deeper trees would need extension.
- Creator posts are not searched (unchanged — profiles only).
- Store geo/radius params are not forwarded to suggestion calls (unchanged).

## 11. Final git status (loop-neara, branch `master`)

```
 M backend/src/modules/listings/dto/search-query.dto.ts
 M backend/src/modules/listings/listings.service.spec.ts
 M backend/src/modules/listings/listings.service.ts
 M backend/src/modules/stores/dto/store-query.dto.ts
 M backend/src/modules/stores/stores.service.spec.ts
 M backend/src/modules/stores/stores.service.ts
 M e2e/zz-reaction-repro.spec.ts            ← pre-existing, untouched
 M src/components/search/SearchPage.tsx
 M src/lib/search-suggest.test.ts
 M src/lib/search-suggest.ts
?? docs/search-autocomplete-improvement.md
```

Nothing committed, stashed, or reverted. The pre-existing modification to
`e2e/zz-reaction-repro.spec.ts` predates this work and was not touched.
