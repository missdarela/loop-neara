# FYND — Redundancy & Consolidation Report

Suspected overlaps examined with evidence. Principle applied: similar
shape ≠ safe to merge; each entry states whether consolidation is
actually safe.

## 1. video-posts vs creator-posts — REAL redundancy (the big one)

- `backend/src/modules/video-posts/*`: controller (7 endpoints),
  service, DTOs, `VideoPost`/`VideoPostStatus` model, 31 spec tests.
- `backend/src/modules/creators/*`: CreatorPost system (posts, media,
  feed, followers) — the current, frontend-consumed path.
- **Evidence of orphaning:** `grep video-posts src/ e2e/` → zero hits.
  No frontend API client, no route, no component, no feed consumer
  (`feed.service.ts` merges listings + CreatorPost only). The module
  is reachable only by direct API calls.
- **What VideoPost was for:** vendor-authored standalone video posts —
  the pre-creator-post content type.
- **Consolidation verdict:** retire the write path; do **not** delete
  the model or service until (a) row count is checked and (b) a
  decision is made whether existing VideoPost rows should keep
  rendering (engagement targets are `listing|creator_post` only — they
  never were engageable). Safe plan: remove the module from
  `app.module` + archive the model behind a migration once data is
  audited. Until then it costs maintenance surface (31 tests run
  every suite) and a live unauthenticated-surface API.

## 2. Profile editors — intentional separation, keep both

- `ProfileEditor.tsx` — shared universal editor (account, vendor
  dashboard, creator surfaces).
- `CreatorProfileEditor.tsx` — creator-specific (bio/topics/location/
  display).
- **Verdict:** not redundant — different fields and audiences. The
  shared component is the correct dedup already.

## 3. Report reason enums — deliberate, keep separate

- `ReportReason` (comments/messages) vs `ReviewReportReason` —
  different taxonomies, explicitly documented in schema. Merging
  would couple unrelated product surfaces.

## 4. Review display surfaces — three legit roles, not duplication

- `StoreReviews` (public), `DashboardReviews` (vendor inbox/reply),
  `AccountReviewsView` (shopper's own). Same underlying API, three
  distinct jobs. Keep.

## 5. Notifications — single system already

- `NotificationsService` + `Notification` model are the *only* in-app
  mechanism; engagement + reviews share it via the tx-capable
  `notify()`. No duplicate notification infra exists. (The gap is
  coverage — no MESSAGE type — not duplication.)

## 6. Two "feed" services — coordinated, watch for drift

- `listings.service` feed + `creators/feed.service` — creator feed
  *delegates* to listings service and interleaves results; it is a
  composition layer, not a duplicate. Cursor contract is shared
  (`discovery/cursor`). Keep, but treat the cursor contract as a
  single point of truth.

## 7. Store update endpoints — mild API redundancy

- `PATCH /vendors/me` (primary-store legacy path) vs
  `PATCH /vendors/me/stores/:storeId` (current). Same for logo upload.
  Service marks the old pair "new clients should prefer…" — a planned
  deprecation, not accidental duplication. **Verdict:** deprecate in
  docs, keep for compatibility until callers confirmed migrated.

## 8. Rating aggregation — single path

- `aggregate()` groupBy per store is the only rating computation;
  public summary + vendor summary share it. No duplicate aggregates.

## 9. Throttling — one system

- Global `ThrottlerModule` + `user-throttler.guard` + per-route
  `@Throttle` budgets — layered correctly, not duplicated.

## 10. Store-suspension vs vendor-suspension

- Two distinct states (store INACTIVE vs vendor SUSPENDED) with
  correctly different semantics (banner tests prove they don't leak
  into each other). Intentional.

## Summary

| Item | Verdict |
|---|---|
| video-posts module | **Consolidate** — orphan; audit rows then retire |
| ProfileEditor / CreatorProfileEditor | Keep both |
| ReportReason / ReviewReportReason | Keep both |
| Three review surfaces | Keep |
| Notifications | Already unified |
| Dual feed services | Keep composition; protect shared cursor |
| PATCH /vendors/me vs /me/stores/:id | Deprecate legacy pair |
