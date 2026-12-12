# FYND — Testing & Coverage Gaps

Current state (all numbers executed this session):

- Backend Jest: **342 passing** across 12 spec files
- Frontend Vitest: **140 passing** (14 lib tests + 1 component render)
- Playwright: **257 passed / 4 desktop-only skips** across 8 spec
  files, all real browser + real API + real MySQL
- tsc (frontend + backend), ESLint: clean

## Backend coverage balance

| Module | Spec tests | Assessment |
|---|---|---|
| vendors | 74 | deep — onboarding/stores/coverage |
| listings | 45 | deep — validation matrix |
| engagement | 40 | strong — reactions/comments/saves/notify |
| reviews | 40 | strong — incl. Day 4.7 remediation |
| messages | 30 | solid |
| video-posts | 31 | **orphaned module** — test spend on dead code |
| feed | 18 | ok |
| auth | 15 | ok — but no OAuth e2e |
| creator-posts | 13 | ok — media rules covered |
| creators | 10 | thin for follows/profile |
| stores | 6 | **thin** — privacy/slug-history/contact paths under-covered |
| users | (inside others) | nearby-preference/avatar untested at unit level |

## Frontend coverage

- 14 lib tests cover API clients + pure helpers — good shape.
- Component tests: only `ReviewForm.test.tsx` (SSR render, no DOM
  interaction). No component test infra (node env, no testing-library).
- No dashboard/creator-studio component coverage.

## E2E coverage — what IS tested (real journeys)

Auth gate/registration/session; Nearby geo; search + autocomplete;
listing validation + wizard store targeting; dashboard overflow +
suspension banners; full reviews lifecycle incl. UI form, sort,
report dropdown, pagination, multi-store, suspension, hidden
reviews, boundaries, notification integrity; engagement reactions/
comments/saves/notifications; messaging journey + blocking; rate
limits. All ×3 viewports (1440/768/390) + 360×800 sweep.

## E2E gaps (honest)

1. **No binary media upload** — creator posts, listings (image/video),
   avatar, logo/cover. Biggest e2e hole; needs fixture files +
   Cloudinary test path.
2. **No OAuth journey** — Google sign-in untested end-to-end.
3. **Chromium engine only** — no Firefox/WebKit projects configured.
4. **No share-sheet, native APIs, geolocation grant paths** (denial
   tested; grant untested).
5. **No `next dev` (dev-server) coverage** — all e2e runs against
   `next start`; dev-mode-specific bugs could escape.
6. **No load/perf/soak tests; no security fuzzing; no migration
   rollback tests.**
7. **No contract/OpenAPI snapshot tests** — API shapes drift-checked
   only by unit specs + e2e.
8. **Creator studio UI journey** — studio pages render-checked via
   day2 capability tests only; post-edit studio flow untested in UI.
9. **Inbox UI** — messaging journey is API-level + blocked-sender;
   the `/messages` UI itself has no dedicated e2e.
10. **Notification page interactions beyond mark-all-read.**

## Test-infrastructure notes

- Fixtures rebuild per-run (`pw_*` stamped users) — no cross-run
  contamination; teardown via Prisma with status flips in `finally`.
- `.fixtures.json` correctly gitignored.
- Serial describes used where stateful — intentional.
- No mutation testing, no visual regression snapshots.
