# FYND UI Copy Cleanup — Dash Separator Removal

Date: 2026-12-12 · Scope: user-facing copy only. No logic, API, schema, route
or identifier changes.

## Method

Scanned all of `src/` and `backend/src/` for em dashes (—) and en dashes (–),
filtered out code comments, docstrings, test names and non-UI strings, then
reviewed every remaining occurrence individually. Rewrites prefer short
sentences or simple conjunctions over comma chains.

## Files modified

**Page metadata titles** (19 files, `src/app/**/page.tsx`): separator changed
` — `/` – ` → ` · ` (e.g. `Your reviews · FYND`,
`Set Location · Create Listing · FYND`).

**Frontend copy** (~35 files):
- `src/app/layout.tsx` — meta description rewritten.
- `src/components/AnonBanner.tsx`, `LocationPickerDialog.tsx` (9 strings,
  incl. all three examples from the brief), `SiteMenu` untouched (comments only).
- Account/auth: `AccountReviewsView`, `ProfileEditor`, `SavedView`,
  `UsernameAvailabilityHint`, `UsernameSetup`.
- Creators: `CreatorProfileEditor`, `CreatorStudioHome`, `PostComposer`.
- Dashboard/vendors: `DashboardReviews`, `ListingEditor`, `StoreEditor`,
  `SellPanel`, `VerifyContact`, `Step3Appearance`, `Step4Location`.
- Feed/listings: `WindowShopFeed` (5 empty-state strings), `ListingImageStep`,
  `ListingPreviewStep`, `ListingTypeStep`, `ListingVideoStep`, `FeedCard`.
- Engagement/notifications/messages/reviews/search/stores:
  `EngagementBar`, `ReactionButton`, `ConversationView`, `NotificationBell`,
  `ReviewForm`, `SearchPage`, `StorePage`, `StoreReviews`.
- Lib error strings: `active-store.ts`, `creator-media.ts`,
  `onboarding-slugs.ts`.

**Backend user-facing strings** (6 files):
- `mail/mail.service.ts` — verification email subject, body sentence and
  footer tagline.
- `creator-posts.service.ts`, `listings.service.ts`, `reviews.service.ts`,
  `vendors.service.ts`, `engagement/comments.service.ts` — API error
  messages surfaced verbatim in the UI via `ApiError`.

**Tests updated to match new copy**:
- `src/components/reviews/ReviewForm.test.tsx` (star aria-labels).
- `e2e/day4-8-uat.spec.ts` (`"5 stars, Excellent"` radio name).
- `e2e/engagement.spec.ts` (comments button regex → `/[0-9]+ comments/`).

## Phrases rewritten

≈75 dash-separated phrases across ≈60 files, including all examples from
the brief (Set Location modal intro, "City — up to about a city across.",
"Wider distance — a broad area search around the place.").

## Dashes retained (deliberate)

- **Numeric ranges** (en dash is correct typography): `3–20 characters`,
  `2–10 images`, `1–3 videos`, `30–180 seconds`, `30 sec – 3 min`,
  `{PASSWORD_MIN}–{PASSWORD_MAX}`.
- **Compound words**: `video-first`, `sign-in`, `image-only`, etc.
- **Empty-value markers**: `"—"` for missing price (`dashboard-listings.ts`)
  and missing join date (`ProfileEditor`) — a null glyph, not punctuation.
- **Category tree indent** in `<option>` labels (`categories.ts`
  `"— ".repeat(depth)`) — a structural indent glyph, not sentence copy.
- **Code comments, docstrings, test names** — not user-facing.
- **Dev-only logs**: Cloudinary ping warning, `[DEV]` mail log,
  `GoogleSignInButton` console warning — developer-facing diagnostics.
- **Legal wording**: none found containing dash separators; nothing flagged.

## Verification

- Re-scan of `src/` + `backend/src/`: zero remaining em/en dashes in
  user-facing strings (only comments, ranges, markers above).
- `npx tsc --noEmit`: clean (frontend and backend).
- `npx eslint src e2e`: 0 errors; 4 pre-existing warnings unrelated to copy.
- `npx vitest run`: **153/153 pass** (16 files).
- `npx jest` (creators, reviews, vendors, engagement): **218/218 pass**.
- Copy lengths reviewed for mobile: longest rewrites are two short
  sentences; no layout structure changed, so wrapping/overflow risk is nil.
- E2E specs referencing changed strings were updated; full Playwright suite
  not run (requires live stack).

## Notes

- All changes are uncommitted, alongside the pre-existing uncommitted work
  (search autocomplete improvements, vendor/engagement changes). Nothing was
  staged, committed, stashed or reverted.
- Backend error messages keep their original wording minus the dash —
  punctuation-only change, no contract or meaning change.
