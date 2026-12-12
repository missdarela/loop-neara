# FYND — Partial & Broken Features

Features that exist but are unfinished, unreachable, or degraded.
**Zero BROKEN features were found** — every implemented path works.
The risk is concentrated in PARTIAL and INACCESSIBLE items.

## PARTIAL

| # | Feature | What exists | What's missing |
|---|---|---|---|
| 1 | **Reporting pipeline** | 4 report models (`ReviewReport`, `CommentReport`, `MessageReport`, persisted reasons/statuses), reporter privacy, duplicate guards, dedupe e2e | Any consumer: no queue, no status transitions, no moderator action, no reporter feedback. Reports accumulate unread forever. |
| 2 | **Vendor suspension** | `VendorStatus.SUSPENDED` enforced at listings, replies, reviews, dashboard banner (e2e-verified incl. Day 4.7/4.8) | Nothing can set it via the API; no appeal; no audit trail. It's a DB-only state. |
| 3 | **Following tab** | `creators/feed/following` works end-to-end | Only creator posts; shoppers can't follow stores — "Following" is half a concept. |
| 4 | **Notification coverage** | 6 types incl. REVIEW_RECEIVED, dedupe, read state | No MESSAGE type (shoppers' messages reach no vendor notification), no shopper-facing vendor-reply notification, no email/push fallback, no preferences. |
| 5 | **Notification reliability** | review+notify atomic (Day 4.7) | No retry queue; engagement-path notify failures still swallow-by-design — single-shot delivery. |
| 6 | **Creator Studio** | overview, posts, followers, profile sections | No settings section, no analytics. |
| 7 | **Feed ranking** | unified interleave + geo + category/topic filters | No personalisation or relevance ordering — acceptable now, will need a decision before launch-scale. |
| 8 | **Search** | listings/stores/creators + autocomplete + keyboard nav | No typo tolerance, synonyms, or listing attribute search — thin but functional. |
| 9 | **Shopper settings** | profile editor, nearby preference, saved, reviews | No general settings area (security/notifications/privacy prefs have no home — compound of missing account items). |

## INACCESSIBLE

| # | Feature | Evidence | Assessment |
|---|---|---|---|
| 10 | **video-posts module** | `backend/src/modules/video-posts/*` (controller + service + 31 spec tests, `VideoPost` model), live `/api/video-posts/*` routes — but **zero callers** anywhere in `src/` or `e2e/` | Dead-on-arrival write path: nothing in the app can create, edit or view a video post. Reads are also unreachable from UI. Keep or retire deliberately — see redundancy report. |

## NEEDS VERIFICATION

| # | Feature | Why |
|---|---|---|
| 11 | **video-posts data** | Whether any VideoPost rows exist in dev DB and whether legacy renders depend on the module — determine before consolidation. |
| 12 | **Google OAuth full journey** | Endpoint + token verification exist and unit-tested, but no e2e and no dev client id confirmed in `.env` (key present, may be empty). |

## Confirmed NOT broken (checked specifically)

- `ProfileEditor` shared across account/vendor/creator — **no
  `requireVendor` gate exists**; the reported restriction is stale.
- Review `edited` marker — works; the Day 4.8 "missing edited" moment
  was a test-locator issue (marker lives on the public list item).
- Legacy mixed creator posts — still render (verified Day 4.6/4.8).
- Dashboard store switcher — respected across all store-scoped
  sections incl. reviews (Day 4.8).
