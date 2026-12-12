# Reaction Toggle Fix + Floating Reaction Meaning — Implementation Report

Branch: `master` · HEAD at implementation: `0032b8c` · no commits/pushes by this task.

## 1. Root cause of the remove→re-add bug

Frontend-only. The backend `ReactionsService` is correct: `set()` is
create→P2002→update (replace, no double count) and `remove()` is
`deleteMany` + guarded −1, both transactional and block-aware.

The bug was **stale viewer-state resync** in
`src/components/engagement/use-engagement-item.ts`:

- Cards receive batched viewer state via the `viewer` prop
  (`viewerState[id]` built from `POST /engagement/state` in
  WindowShopFeed / SearchPage / StorePage).
- The hook resynced on **object-identity change**
  (`viewer !== prevViewer`). Every batch merge creates a *new* object
  per item, so any subsequent batch — fired on page append, tab switch,
  or auth transition — unconditionally overwrote `reaction`/`saved`.
- When a batch POST's server-side read predated a just-committed
  mutation (request issued before PUT/DELETE finished, or responses
  arriving out of order), the resync restored the **stale** reaction.
  The next tap's `reaction === type` decide-remove-vs-set then operated
  on the stale value — the observed one-step lag ("remove didn't take",
  re-add needed an extra tap).
- Same class on the lazy path: `getEngagementSummary` issued at mount
  could resolve *after* an early user mutation and overwrite it.
- Secondary defect: `ReactionButton.apply()` and
  `SaveButton.toggle()` guarded re-entry with `busy` — render-time
  state. Two same-frame taps could both pass the check and fire
  concurrent requests, leaving last-response-wins desync.

## 2. Files changed

| File | Change |
|---|---|
| `src/components/engagement/use-engagement-item.ts` | Per-field mutation guard (`adoptViewerFields`), lazy-fetch staleness guard, session-aware refetch key, guard reset on sign-out |
| `src/components/engagement/ReactionButton.tsx` | `busyRef` synchronous re-entry guard; floating meaning label |
| `src/components/engagement/SaveButton.tsx` | Same `busyRef` race guard (identical defect in the sibling control) |
| `src/components/engagement/use-engagement-item.test.ts` | **New** — 6 vitest cases for `adoptViewerFields` |
| `e2e/reaction-toggle.spec.ts` | **New** — 3 specs × 3 viewports |
| `e2e/engagement.spec.ts` | API coverage: remove→re-add round-trip added |
| `e2e/zz-reaction-repro.spec.ts` | Deleted (scratch repro, superseded) |

No backend, Prisma, migration, or API-contract changes.

## 3. Frontend changes

### `use-engagement-item.ts`
- `mutated: {reaction, saved}` tracks fields claimed by a local mutation
  (state for the render-phase check + ref mirror for async callbacks —
  `react-hooks/refs` bans ref reads during render).
- Viewer-prop sync now calls `adoptViewerFields(local, incoming, mutated)`:
  adopted fields are those the user has not touched; mutated fields keep
  the local (authoritative) value.
- Lazy `getEngagementSummary` applies the same per-field adoption and
  skips `total` when a reaction mutation already set it (reaction-derived).
- `fetchedFor` key is `${status}:${targetId}` — an auth transition
  refetches instead of serving the previous session's state.
- On sign-out the mutation flags clear so the next session syncs fresh.
- `applySummary` marks both fields; `setSaved` marks `saved`.

### `ReactionButton.tsx`
- `busyRef.current` checked/set synchronously — same-frame double taps
  can no longer race duplicate requests (`busy` state kept for
  `disabled` styling).
- Floating meaning label on successful add/change only.

## 4. Animation implementation

- Renders inside the button's relative icon wrapper —
  `position:absolute`, `bottom` anchored at `top-0`, rises `y: 6 → −36`,
  `scale: 1 → 0.82`, `opacity: 0 → 1 → 1 → 0` over **0.9 s** (keyframe
  times 0/0.18/0.7/1), `easeOut`.
- Text only — `REACTIONS[].label` (Love / Totally buying this / Fire /
  Slay / Perfect). Never the emoji.
- Pill styling: `rounded-full border-border bg-surface shadow-md`,
  `text-[11px] font-semibold` — readable over both row and rail
  (video-overlay) variants.
- `pointer-events-none`, `aria-hidden`, `z-30`; keyed by a monotonically
  increasing sequence so rapid repeats replace cleanly;
  `onAnimationComplete` unmounts it.
- Skipped entirely under `prefers-reduced-motion` (same convention as
  the existing particle burst).
- Uses existing `motion/react` — no new dependencies.
- Trigger rules honoured: fires only inside `apply()` after a summary
  with `viewer.reaction` — never on remove, failure, or re-render.

## 5. Reaction types covered

All five: LOVE, BUYING, FIRE, SLAY, PERFECT — label text comes from the
single `REACTIONS` table, so every type gets its meaning automatically.

## 6. Tests added and executed

- **Vitest** `use-engagement-item.test.ts` — 6 cases: adopt when clean,
  null/undefined viewer, stale-refresh rejection (remove + add), per-field
  adoption, full-mutation preservation. **6/6 pass**; suite 153/153.
- **Playwright** `e2e/reaction-toggle.spec.ts` — 9/9 across
  desktop/tablet/mobile:
  - detail page: add→remove→re-add→switch→remove with count assertions
    and label text/presence/auto-clear checks;
  - failure paths: 500-PUT leaves prior state & no label; 500-DELETE
    keeps the reaction; both recover on unroute;
  - feed card: full cycle + scroll-triggered `loadMore`/`/state` refresh
    asserting the applied reaction is not stomped.
- **API** `engagement.spec.ts` — set→replace→remove→**re-add**→remove
  extended; **21/21 pass** across viewports.
- Backend jest not rerun (no backend changes); tsc + ESLint clean on all
  touched files.

## 7. Desktop/tablet/mobile verification

- Playwright projects 1440/768/390 all pass the full toggle matrix and
  label assertions.
- Visual check (1440 screenshot): label renders as a small pill above
  the control — inside card bounds, not clipped by `overflow-hidden`
  cards, no layout shift (absolutely positioned), controls remain
  clickable (pointer-events-none).

## 8. Remaining issues

- A stale batch arriving between two *sequential* mutations still can't
  stomp mutated fields, but a same-item change made in a *second*
  browser session won't live-update a mounted card (accepted; viewer
  state is per-user).
- `apply()`'s silent catch leaves no toast on failure — unchanged,
  pre-existing UX.
- Failed mutation flags persist until sign-out/remount — harmless:
  the UI already holds the reverted (correct) value.

## 9. Final Git status

17 uncommitted entries; this task owns 7 of them
(`ReactionButton`, `SaveButton`, `use-engagement-item`, `engagement.spec`,
plus new `reaction-toggle.spec.ts` and `use-engagement-item.test.ts`,
plus deletion of the scratch `zz-reaction-repro.spec.ts`). The rest are
parallel in-flight work (search autocomplete + listings/stores) —
untouched. No commits, no pushes, no DB residue (a leftover test
reaction from the earlier repro was removed via DELETE).
