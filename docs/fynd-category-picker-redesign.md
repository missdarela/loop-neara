# FYND — Category Selector Redesign

Replaced the native `<select>` category dropdown on the Search page with
a custom hierarchical picker. The old control rendered the entire
category tree as one long list with repeated `— ` indent prefixes.

## Components changed

| File | Change |
|---|---|
| `src/components/search/CategoryPicker.tsx` | **New** — drill-down picker with search, breadcrumbs, popover/bottom-sheet |
| `src/components/search/SearchPage.tsx` | `<select>` replaced by `<CategoryPicker>`; `visibleCategories` flatten memo replaced by `categoryTree`; `flattenCategories` import removed |

No category data, IDs, parent-child relationships or filtering logic
changed. The picker receives the same pruned, type-scoped trees
(`fetchCategories("PRODUCT" | "SERVICE")`, merged for the "all" scope)
and reports selections through the same `?category=` URL param via the
existing `navigateParams` — autocomplete category suggestions, deep
links, back/forward and filter resets all keep working unchanged.

## Interaction behaviour

### Browse mode

- Roots level lists top-level categories; the first row is
  **All categories** (clears the filter).
- Rows with children drill into that level (chevron indicator +
  `aria-label` announcing the subcategory count). Leaf rows select
  immediately and close.
- Inside a branch, the first row **Everything in {Parent}** selects the
  branch itself — the backend expands a branch id to its descendant set,
  so every node remains selectable at any depth.
- Breadcrumb bar appears while drilled in: back chevron plus clickable
  ancestor chips and the current level name.

### Search mode

- The search field (always visible, autofocused on open) matches
  category names across the **entire** tree via the existing
  `matchCategories` helper — exact → prefix → contains ranking, tree
  order preserved, capped at 30 rows.
- Each result shows its ancestor path as a subtitle
  (e.g. `Fashion › Clothing`) so deep matches are identifiable.
- Selecting a result applies that exact category id and closes.
- Empty result shows `No categories match "…"`; a clear (×) button
  resets the field.

### Selection state

- Selected category gets `bg-accent-soft` + semibold name + coral Check
  icon, in both browse and search rows.
- The trigger button shows the resolved path
  (`Parent › Child › Leaf`, truncated) or `All categories`.

## Desktop vs mobile

One markup tree, responsive classes only:

- **≥ md:** anchored popover under the trigger (`absolute`, `w-80`,
  `max-h-96`, scrollable list). No backdrop — outside pointer-down or
  Escape closes.
- **< md:** bottom sheet (`fixed inset-x-3 bottom-3`, `max-h-[75dvh]`)
  over a `bg-black/40` backdrop; backdrop tap closes. Content padding
  respects `env(safe-area-inset-bottom)`. Body scroll is locked while
  open.

## Accessibility

- Trigger: `aria-haspopup="dialog"`, `aria-expanded`, descriptive
  `aria-label` with the current selection.
- Panel: `role="dialog"` + `aria-label="Choose a category"`.
- Escape closes and returns focus to the trigger; focus moves to the
  search field on open.
- Arrow Up/Down/Home/End move focus across rows (`data-cat-item`).
- Visible `focus-visible` accent outlines on all controls; rows are
  ≥44px-tall touch targets on mobile (`py-2.5`).
- Breadcrumb back button and ancestor chips are labelled buttons.
- Theme-aware tokens only (`bg-surface`, `border-border`,
  `bg-accent-soft`, `text-accent`) — light/dark both covered.

## Tests performed

Playwright against the live dev server (temporary specs, removed after):

- **Desktop 1280px:** open → 26 root rows; drill into parent →
  breadcrumb + children; `Everything in {Parent}` → URL gains
  `?category=<id>` and panel closes; reopen → search "hair" → 14
  flattened rows with paths → select → `?category=` updated; Escape
  closes.
- **Deep link:** `/search?category=<id>` → trigger shows resolved
  `Automotive` label (not "All categories").
- **Breadcrumb:** drill → Back button returns to roots.
- **Clear:** "All categories" → `category` param removed from URL.
- **Mobile 390px:** panel renders as bottom sheet
  (`{x:12, y:199, w:366, h:633}` on an 844px viewport — bottom-anchored,
  ~75dvh); backdrop tap closes.
- `npx tsc --noEmit` — clean.
- `npx eslint src/components/search/` — clean.
- `npx vitest run` — 153/153 pass.

## Known limitations / notes

- Selecting a branch requires drilling into it first, then choosing
  "Everything in {Parent}" — deliberate, keeps browse vs select
  unambiguous.
- The picker hides entirely for `stores`/`creators` type filters and
  while trees are empty, same as the old select.
- If a `?category=` id is absent from the currently scoped tree (e.g.
  stale param), the trigger falls back to "All categories" while the
  param remains in the URL — same effective behaviour as before.
- No screenshots committed; verify visually in light/dark themes if a
  design pass is wanted — all colors come from existing tokens.
