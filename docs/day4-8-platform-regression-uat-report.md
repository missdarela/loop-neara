# Day 4.8 — Platform Regression & UAT Report

## A. Executive summary

- **Overall platform health:** strong. Every automated suite is green;
  no P0/P1 defects found during this phase.
- **Regression verdict:** PASS. All Playwright suites, backend Jest,
  frontend Vitest, typecheck and lint pass.
- **UAT verdict:** PASS for every journey that can be exercised
  through the dev stack (browser + real API + MySQL). Journeys that
  require real binary media uploads or external integrations are
  documented as limitations, not failures.
- **Major blockers:** none. One environment incident (Docker Desktop /
  MySQL was stopped mid-run) was recovered by restarting the container
  and re-running the suite cleanly.

## B. Environment

- Branch `master`, HEAD `8f29acdc921c18a62e371e5201250181dec6a891`.
- Frontend: `next start -p 3000` served by Playwright `webServer`
  (production build; frontend code unchanged since the last build —
  no rebuild was required or performed).
- Backend: `nest start --watch` on :4000 against MySQL 8.4 in Docker
  (`loop-neara-mysql`, `backend/docker-compose.yml`).
- Database: dev `loop_neara`, 23 migrations, schema up to date.
- Browser projects: Chromium engine, three viewport projects —
  desktop 1440×900, tablet 768×1024, mobile 390×844 (Pixel 7 device
  profile). The repo configures no Firefox/WebKit projects, so
  cross-browser coverage is Chromium-only (see Limitations).
- One batchB test additionally validates 360×800.

## C. UAT account inventory

All identities are `pw_*` accounts created per-run by
`e2e/global-setup.ts` against the real API — no pre-existing or
production-like accounts are touched. Credentials live in
`e2e/.fixtures.json` (gitignored, machine-local); the shared password
is a test-only value, never printed here.

| Role in UAT | Fixture | Capabilities |
|---|---|---|
| Shopper A | `allThree` | shopper + creator + vendor (acts as shopper) |
| Shopper B | `shopper2` (new Day 4.8) | shopper |
| Creator A | `creator` | shopper + creator |
| Vendor A | `vendor` | shopper + vendor, owns Store 1 (+ Store 2 created in-test) |
| Vendor B | `vendor2` (new Day 4.8) | shopper + vendor, owns its own store |
| — | `shopper` | shopper (login-flow fixture, no token) |
| — | `gate`, `grand` | legacy-username gate fixtures |
| — | `pw_rv_*`, `pw_ntf_*` | disposable per-test reviewers |

## D. Automated regression matrix

| Module | Coverage | Result |
|---|---|---|
| Auth & username gate | register, username availability + gate, session persist/logout, hub links (day2 ×3 vp) + new: bad-password/unknown 401, case-insensitive duplicate 409, anonymous route bounce | PASS |
| Discovery | Nearby location prompt/empty/geo-denial, search page, creator search API, autocomplete incl. keyboard nav (day3 ×3 vp) | PASS |
| Listings | related listings, PATCH validation matrix, wizard store targeting + stale-store error, Next-button click (day4-batchA ×3 vp) | PASS |
| Dashboard | mobile overflow on all routes incl. NEW `/dashboard/reviews`, 360×800, store switcher, suspension banners (batchB ×3 vp) | PASS |
| Reviews | 17 tests ×3 vp (day4-reviews) + 11 new ×3 vp (day4-8-uat): UI form submit, sort select, report dropdown, show-more pagination, UI edit+delete, multi-store isolation, suspended-vendor block, hidden-review gating, cross-user 404s, decimal/over-length 400s, notification integrity | PASS |
| Engagement | reactions/comments/saves/notifications/listing UI/permalink/mark-all-read (×3 vp) | PASS |
| Messaging | NEW cross-account journey: conversation, unread count, reply, foreign read/write blocked, block → read-only (×3 vp) | PASS |
| Rate limiting | comments 20/min, unread-count 120/min | PASS |

Test types: all Playwright tests are real browser + real API + real
MySQL (no mocked APIs). Prisma is used for fixture setup/teardown and
status flips only.

## E. UAT results — by persona

### Shopper (Shopper A = allThree, Shopper B = shopper2)

| Scenario | Expected | Result |
|---|---|---|
| Register + username | account created, lands on hub | PASS (day2) |
| Session | persists reload; logout re-locks /account | PASS (day2) |
| Protected routes anon | bounced to /login | PASS (new) |
| Nearby w/o location | prompt, no global fetch | PASS (day3) |
| Search + autocomplete | results navigate; keyboard works | PASS (day3) |
| Open store + review | Rate→stars→publish→review visible | PASS (UI, new) |
| Edit review via UI | updated title + "edited" marker | PASS (new) |
| Delete review via UI | confirm → panel gone, slot freed | PASS (new) |
| Sort reviews | highest-rated ordering applies | PASS (new) |
| Report a review | dropdown → reason → "Reported" | PASS (new) |
| Pagination | Show more appends unique items | PASS (new) |
| Message vendor | conversation + unread + reply visible | PASS (new) |
| Account → Reviews | submitted review listed | PASS (day4) |
| React/comment/save | engagement flows on listing + post | PASS (engagement) |

### Creator (Creator A = creator)

| Scenario | Expected | Result |
|---|---|---|
| Activation | reuses account handle | PASS (day2) |
| Post engagement | reactions/comments/permalink notifications | PASS (engagement) |
| Profile + follow | covered by engagement + day2 hub | PASS |
| Publish video/image/carousel | NOT exercised — needs real media upload (Cloudinary); see Limitations | BLOCKED |

### Vendor (Vendor A, Vendor B)

| Scenario | Expected | Result |
|---|---|---|
| Activation + store | POST /vendors + extra stores | PASS (fixtures + batchA) |
| Multi-store | switcher respected; reviews/listings isolated per store | PASS (new + batchA) |
| Dashboard sections | overview/stores/listings/messages/reviews/profile/settings render, no mobile overflow | PASS (batchB + day4) |
| Reply to review | create/edit/delete reply | PASS (day4) |
| Suspension | create-review 404, reply create/edit/delete 403; reinstatement restores | PASS (new) |
| Receive shopper message | unread count, reply delivered | PASS (new) |
| Foreign vendor ops | cannot reply/edit on Vendor A's store | PASS (new) |

## F. Cross-persona results

- **Shopper↔Vendor (Scenario A):** shopper opens store → conversation →
  vendor unread badge → reply → shopper sees it → review → vendor
  REVIEW_RECEIVED notification → vendor reply visible on store page. PASS.
- **Creator discovery (Scenario B):** engagement spec covers post →
  reactions/comments/permalink notification navigation. Window-Shop
  feed render covered by day3 feed checks. PASS (media-publish leg
  BLOCKED as above).
- **Multi-store (Scenario C):** Store 2 created mid-test; reviews land
  on the correct store; dashboard switcher drives the reviews section;
  public lists stay isolated. PASS.
- **Authorization boundaries (Scenario D):** foreign review edit/delete
  404, foreign reply 403, foreign conversation read/write 403/404,
  anonymous protected ops rejected. PASS.

## G. Security & authorization results

All negative tests pass: cross-user review writes 404, foreign replies
403, foreign conversation access denied, blocked sender → read-only,
duplicate username 409, invalid logins 401, anonymous guards redirect,
suspended-vendor enforcement at both create and reply layers,
hidden-review reply reports 404, report dedupe enforced by DB unique
indexes (concurrent burst → exactly one row).

## H. Responsive testing

- Every Playwright spec runs at 1440×900, 768×1024 and 390×844.
- batchB additionally sweeps all dashboard routes at mobile width and
  360×800: no horizontal overflow, switcher usable, banners render.
- New UI interactions (review form, sort, report, pagination, edit,
  delete) all pass at mobile width.

## I. Test execution summary

| Suite | Result |
|---|---|
| Backend Jest | **342/342** (reviews spec 40/40) |
| Frontend Vitest | **140/140** (incl. 5 new ReviewForm render tests) |
| Frontend tsc --noEmit | clean |
| Backend tsc --noEmit | clean |
| ESLint (touched files) | clean |
| Playwright | **257 passed / 4 intentionally skipped / 0 failed** — the API-only rate-limit spec is gated to the desktop project (`test.skip` on tablet/mobile) so it does not run per-viewport |
| Production build | not run — no frontend code changed; `next dev` never ran concurrently |

Skipped/blocked: Creator media-publish journeys (binary upload not
exercisable); native share; real geolocation grant; Google OAuth login.

## J. Findings register

- **P0/P1:** none.
- **P2:** none new — Day 4.7 remediation holds under live e2e.
- **P3 (carried from Day 4.6, unchanged):** REV-02 (`/reviews/mine`
  unbounded + no status field), REV-04 (edited-marker semantics),
  UI-01 (Reported shown on any failure), UI-02 (own review renders
  twice), UX-01 (no login return URL), PERF-01 (highest-sort index),
  MOD-01 (no moderation consumer), OWN-01/DATA-01 (product decisions).
- **Environment note (not a product defect):** suite aborted once when
  Docker Desktop/MySQL was stopped; recovered by restarting
  `loop-neara-mysql`. No data loss — migration status unchanged.

## K. UAT limitations

1. Creator media publishing (video/image/carousel upload, duration and
   type validation) requires real Cloudinary uploads — not exercised;
   existing legacy posts remain readable.
2. Listing media upload flows (30–180s video, 2–10 image rules) not
   re-verified end-to-end this phase; API-level validation covered by
   batchA PATCH matrix.
3. Chromium engine only — no Firefox/WebKit projects configured.
4. Native share sheet, real geolocation grant, OAuth login and
   Cloudinary-backed image listing UI flows are outside automated
   reach in this environment.
5. ReviewForm component tests cover render output only (SSR markup);
   interaction paths are covered by the Playwright UI journeys.

## L. Day 4 closure recommendation

**READY WITH NON-BLOCKING ISSUES.** All automated regression suites and
exercisable UAT journeys pass; the remaining items are the documented
P3 backlog (Day 4.6 carry-over) plus media-upload journeys that need a
real-file staging path. No regressions were introduced.
