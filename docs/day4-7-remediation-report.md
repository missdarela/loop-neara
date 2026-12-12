# Day 4.7 — Ratings & Reviews Remediation Report

Companion to `day4-6-ratings-security-audit.md`. All nine in-scope
findings were implemented; the remaining audit items were deferred to
Day 4.8+/backlog by design.

## Fixes

| Finding | Fix |
|---|---|
| REV-01 | `create()` requires `store.vendor.status === 'ACTIVE'` — suspended-vendor stores 404 identically to unknown stores. |
| RPT-01 | `@@unique([reviewId, reporterId])` + `@@unique([replyId, reporterId])` on `ReviewReport`; P2002 → 409 on both report paths. |
| GEN-01 | `limit` validated via `@Type(() => Number)` + `@IsInt() @Min(1) @Max(50)` — malformed values 400 before Prisma. |
| NOTIFY-01 | `create()` wraps review insert + `REVIEW_RECEIVED` notify in one `$transaction` (notify called with the tx client; its dedupe P2002 handling preserved). |
| REPLY-01 | `findReplyWithOwner` selects vendor status; `updateReply`/`removeReply` 403 while the owning vendor is suspended. |
| REPLY-02 | `createReply` requires PUBLISHED review + ACTIVE store + ACTIVE vendor — 409/403 otherwise. |
| RPT-02 | `reportReply` gates on parent review `status === 'PUBLISHED'` — HIDDEN/REMOVED → 404. |
| REV-03 | `update()` treats semantically identical edits as no-ops — no revision, no `updatedAt` bump, no edited marker. |
| RACE-01 | P2025 inside update/delete maps → 404 (mid-edit/mid-delete races). |

## Files changed

- `backend/src/modules/reviews/reviews.service.ts` — all nine fixes
- `backend/src/modules/reviews/dto/` — typed limit validation
- `backend/src/modules/reviews/reviews.controller.ts` — numeric `limit` pass-through
- `backend/src/modules/reviews/reviews.service.spec.ts` — 26 → 40 tests
- `backend/prisma/schema.prisma` — two `@@unique` constraints
- `e2e/day4-reviews.spec.ts` — +limit-validation and concurrent report-burst tests

## Migration

`20261212010000_review_report_unique_target_reporter` — generated via
`migrate diff`, applied via `migrate deploy` (non-interactive env).
Pre-check found **zero existing reports** → no conflict path needed.
`prisma migrate status`: 23 migrations, schema up to date.

## Verification (at time of fix)

- Backend Jest: 342/342 (reviews spec 40/40); backend tsc clean.
- Live probes: `?limit=abc|5.5|-3|0|999|10²⁰` → 400; `limit=10` → 200.
- E2e `day4-reviews`: 51/51 incl. concurrent report burst (exactly 1
  row persisted from 5 simultaneous reports).
- All results re-confirmed under Day 4.8 regression (257 e2e passed).

## Deferred

REV-02, REV-04, PERF-01, UI-01/02, UX-01, MOD-01, OWN-01, DATA-01 and
all UI/e2e coverage gaps — closed or re-documented in
`day4-8-platform-regression-uat-report.md`.
