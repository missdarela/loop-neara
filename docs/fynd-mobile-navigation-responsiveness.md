# FYND — Mobile Window Shop Navigation Responsiveness

Focused responsive-layout correction for the Window Shop (`/`) top
navigation: main tab strip, category chip row, site header fit, and the
mobile snap-feed height. No redesign; existing tokens, components and
behaviour preserved.

## Components changed

| File | Change |
|---|---|
| `src/components/feed/WindowShopFeed.tsx` | Tab strip + category row scrolling/snapping/fade; feed height calc; keyboard scrolling |
| `src/components/SiteHeader.tsx` | Tighter mobile padding/gaps so the header fits 320px |

## Root causes found (measured with Playwright, live dev server)

1. **Page-level horizontal overflow at 320px.** The shared `SiteHeader`
   nav (4 icon buttons + Sign up) ended at x=327 in a 320px viewport —
   7px of page overflow. Logo and nav are both `shrink-0`, so nothing
   could compress.
2. **Feed height miscalc.** The snap feed used `h-[calc(100dvh-9.5rem)]`
   (152px chrome). Measured chrome was header 66 + tab row 56 + category
   row 33 = 155px, so the feed bottom landed 3px below the viewport.
   For anonymous shoppers the sticky "Join FYND" banner (55px) additionally
   overlapped the bottom ~50px of every snap card.
3. **No scroll affordance.** Both pill rows already scrolled
   (`overflow-x-auto no-scrollbar`) but gave no visual hint that more
   tabs/categories existed off-screen — the reported "Following cut off"
   symptom.

## Fixes applied

### Tab strip (`WindowShopFeed.tsx`)

- `py-3` → `py-2` (row 56px → 48px; pills unchanged at ~34px tall).
- `snap-x snap-mandatory` on the strip + `snap-start` on every pill
  (tabs and the location picker) for polished snap scrolling.
- Trailing `w-2` spacer so the last pill always keeps end padding even
  where container end-padding is not counted in scroll overflow.
- Right-edge fade mask while content overflows and the strip is not at
  its end; removed at the end or when everything fits. Recomputed on
  scroll, resize, tab switch, auth change, category load and area change.
- `ArrowLeft`/`ArrowRight` on a focused strip scrolls it by 80% of its
  width (standard carousel keyboard behaviour; buttons remain tabbable).

### Category chip row

- Same ref-based edge fade + arrow-key scrolling.
- `snap-x snap-proximity` + `snap-start` on chips and the sort control
  (gentler than mandatory for the long chip list).
- Trailing `w-2` spacer after the sort control so the final category/sort
  is never clipped.
- Row remains an independent scroller from the tab strip (separate
  overflow containers, verified).

### Site header (`SiteHeader.tsx`)

- `px-4` → `px-3` and nav `gap-1.5` → `gap-1` below `sm:` only. Saves
  ~16px at 320px; all controls (search, theme, notifications, menu,
  Log in, Sign up) remain. ≥640px unchanged.

### Feed height

- Anonymous: `h-[calc(100dvh-12.75rem)]` — subtracts header + nav rows +
  category row + the 55px join banner, so the last card clears the banner.
- Authenticated: `h-[calc(100dvh-9.25rem)]` — matches the measured 147px
  chrome with a 1px margin.

## Viewport test results (Playwright, live :3000, anonymous)

| Width | Page h-overflow | Feed bottom | Banner top | Notes |
|---|---|---|---|---|
| 320 | 0px (was 7px) | 743 | 745 | header fits, strips scroll |
| 360 | 0px | 743 | 745 | |
| 375 | 0px | 743 | 745 | |
| 390 | 0px | 743 | 745 | |
| 430 | 0px | 743 | 745 | |
| 768 | 0px | n/a (grid) | 745 | |
| 1440 | 0px | n/a (grid) | 745 | |

- Tab strip scrollWidth ≈ 700px vs ~320–430px client — scrolls
  independently; verified `scrollLeft` reaches the end on both strips.
- Category row scrollWidth ≈ 3600px — scrolls independently of tabs.
- Edge fade verified applied (`mask-image` gradient) on overflowing
  strips and removed at scroll end.
- All tab labels reachable by scrolling, including Following (authed).
- Desktop grid layout unchanged (`md:hidden` snap feed, `md:block` grid).

## Verification

- `npx tsc --noEmit` — clean.
- `npx eslint` on both changed files — clean.
- `npx vitest run` — 153/153 pass.
- Playwright viewport sweep — 7/7 pass (temporary spec, removed after).
- No commits, staging, stash or reverts; all pre-existing uncommitted
  work preserved.

## Known limitations

- Pill height (~34px) is below the 44px ideal touch target — kept as the
  existing design to preserve the compact nav look; increasing it would
  change the measured chrome constants above.
- Feed height uses measured constants; a future header/banner height
  change requires updating the two `calc()` values.
- Tabs without the category row (Following, Stores) leave ~33px of
  breathing room below the feed — same behaviour as before.
