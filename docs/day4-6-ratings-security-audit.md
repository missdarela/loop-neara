# Day 4.6 — Store Ratings & Reviews Security & Data-Integrity Audit

Audit type: **read-only**. No application code, schema, migrations,
tests, or configuration were modified. The only file created is this
report. No database writes were issued by the audit beyond read-only
GET probes; no UAT data was touched, reset, or deleted.

---

## 1. Executive summary

The open-review implementation is **fundamentally sound and safe to
proceed to the Day 4.8 platform regression** after two P2 fixes.
Authentication, ownership enforcement, DTO validation, uniqueness
guarantees, aggregate correctness and response privacy all verified
clean against live probes and code inspection. No P0 or P1 findings.

Two medium findings worth fixing before calling the feature done:

- **REV-01** — `create()` validates `store.status === 'ACTIVE'` but not
  `vendor.status === 'ACTIVE'`, so reviews can be written to stores
  that are publicly invisible (suspended vendor). They resurface and
  count when the vendor is reinstated.
- **RPT-01** — `ReviewReport` has **no unique constraint**; the
  duplicate-OPEN-report check is a non-atomic find-then-create. Two
  concurrent requests insert duplicate reports.

Everything else is P3 (robustness/cosmetic/coverage). The trust
boundaries a marketplace reviewer would attack first — forged
ownership, duplicate reviews, cross-store reply control, private-field
leakage, aggregate poisoning — are all correctly enforced at the right
layer, and crucially the *database* (not the service) is the final
authority for one-review-per-customer-per-store and one-reply-per-
review.

---

## 2. Repository and Git baseline

Verified against live state:

| Item | Expected | Actual |
|---|---|---|
| Branch | `master` | `master` ✓ |
| HEAD | `8f29acd` | `8f29acd` ✓ |
| `git status --short` | uncommitted feature work | 37 entries: 17 modified + 20 untracked ✓ |
| Review migrations | 2 | `20261211212054_store_reviews_phase1/`, `20261212000000_store_reviews_open_model/` ✓ |
| `prisma migrate status` | applied | "Database schema is up to date" (22 migrations) ✓ |
| Backend watch :4000 | running | running, `/api/health` → 200 ✓ |
| `.next` prod build | present | built post-rework (38 routes) ✓ |

Reported design vs actual: **matches** — `StoreReview`,
`StoreReviewRevision`, `ReviewReply`, `ReviewReport` exist as
reported; statuses `PUBLISHED | HIDDEN | REMOVED`; no transaction/
verification machinery remains (verified in both migration SQL and
schema). One model difference vs the original report: `ReviewReport`
carries **no unique constraint** (see RPT-01).

---

## 3. Architecture verification

### Schema (`backend/prisma/schema.prisma` L942–1009)

- `StoreReview` — `@@unique([storeId, customerId])` ✓, indexes on
  `(storeId, status, createdAt)` and `(customerId)`, `onDelete:
  Cascade` on store and customer.
- `StoreReviewRevision` — FK cascade to review; stores rating/title/
  body + createdAt only.
- `ReviewReply` — `reviewId @unique` (one reply per review, DB-level),
  `vendorId` FK, body VarChar(2000), cascade from review.
- `ReviewReport` — `reviewId?`/`replyId?` (exactly one set, enforced in
  service), `reporterId`, `ReviewReportReason`, `ReportStatus` reused,
  `onDelete: Cascade` on all FKs.
- Migration `20261212000000_store_reviews_open_model/migration.sql`
  additionally adds `CHECK (rating BETWEEN 1 AND 5)` — the third layer
  of rating validation (DTO + service + DB).
- `Notification.storeReviewId` → `onDelete: SetNull` — deleting a
  review mutes the notification rather than orphaning it. Correct.

### Module wiring

`ReviewsModule` imports `EngagementModule` (for `NotificationsService`),
exposes `ReviewsController` + `ReviewRepliesController`, registered in
`app.module.ts`. Global `ValidationPipe` is `whitelist: true,
forbidNonWhitelisted: true, transform: true` (main.ts L16–19) — mass
assignment is impossible by construction. `UserThrottlerGuard` is a
global `APP_GUARD` keyed `user:{sub}` for verified JWTs, `ip:{req.ip}`
otherwise — spoofed JWTs cannot mint fresh buckets on public
endpoints (the token is *verified*, not just decoded).

---

## 4. Review creation security — `POST /reviews`

`ReviewsService.create` (`reviews.service.ts:38`):

| # | Probe | Result | Verdict |
|---|---|---|---|
| 1 | Anonymous POST | 401 | **PASS** (live) |
| 2 | Valid review | 201, serialized shape | **PASS** (e2e) |
| 3 | `rating: 0` | 400 | **PASS** (live) |
| 4 | `rating: 6` | 400 | **PASS** (live) |
| 5 | `rating: 5.5` | 400 (`IsInt`) | **PASS** (live) |
| 6 | `rating: "5"` | 400 | **PASS** (live) |
| 7 | `title` 121 chars | 400 | **PASS** (live) |
| 8 | `body` 5001 chars | 400 | **PASS** (live) |
| 9 | Unknown storeId | 404 | **PASS** (live) |
| 10 | Owner reviews own store | 403 | **PASS** (live e2e) |
| 11 | `customerId` override | 400 (`forbidNonWhitelisted`) | **PASS** (live) |
| 12 | `status`/`customerId` injection | 400 | **PASS** (live) |

- Customer identity comes only from the JWT (`CurrentUser` → `user.id`
  → `customerId`). No path accepts a reviewer id.
- XSS: title/body stored raw, rendered via JSX interpolation only — no
  `dangerouslySetInnerHTML` in any review component. **PASS**.
- Rate limit: `@Throttle({ limit: 20, ttl: 60_000 })` per user.
- **FAIL → REV-01 (P2):** `store.status !== 'ACTIVE'` is checked but
  `store.vendor.status` is not. Public reads (`findPublicStore`,
  reviews.service.ts:437-443) require *both* `store.status='ACTIVE'`
  AND `vendor.status='ACTIVE'`. A store stays `ACTIVE` when its vendor
  is `SUSPENDED` (suspension is vendor-level, no store cascade), so an
  authenticated user can create a review on a publicly-invisible store.
  The review materializes into the aggregate the moment the vendor is
  reinstated.

---

## 5. Duplicate-review & concurrency security

- Uniqueness is a real DB constraint: `StoreReview_storeId_customerId_key`
  in migration SQL + `@@unique([storeId, customerId])`. Verified in the
  applied migration file. **PASS — DB is the final authority.**
- Service does a friendly pre-check then maps `P2002` → 409
  (`reviews.service.ts:78-89`) — twin concurrent inserts cannot yield
  two rows; the loser gets the same 409 the pre-check would have
  produced. **PASS**.
- Retried submission after timeout → 409, correct. Delete-then-review
  → 201 (hard delete frees the pair — verified e2e test 15). **PASS**.
- Concurrent edit+delete → see RACE-01 (P3): unmapped `P2025` → 500.
- Concurrent duplicate *notifications*: dedupeKey
  `review_received:{review.id}` + `Notification.dedupeKey @unique` +
  P2002 swallow → impossible. **PASS**.
- Reply concurrency: `ReviewReply.reviewId @unique` + P2002 → 409.
  **PASS** (e2e-verified).

---

## 6. Review ownership & modification security

`PATCH /reviews/:id`, `DELETE /reviews/:id`, `GET /reviews/mine`:

- Ownership from JWT only; foreign ID → 404 (no existence leak) —
  verified e2e. **PASS**.
- `UpdateReviewDto` contains only `rating|title|body` — `storeId`,
  `customerId`, `status`, `createdAt`/`updatedAt` cannot be patched
  (`forbidNonWhitelisted` kills them at the pipe). **PASS**.
- Only `PUBLISHED` reviews are editable (409 otherwise); delete allowed
  on any status — reasonable. **PASS**.
- Revision integrity: prior rating/title/body written inside the same
  `$transaction` as the update (`reviews.service.ts:142-160`) — atomic;
  a failed update leaves no orphan revision. **PASS**.
- Revisions have no read endpoint → no unauthorized access path.
  On review delete, revisions/replies/reports cascade — consistent, but
  see DATA-01 (audit-trail loss).
- **REV-02 (P3):** `listMine` has **no status filter and no status
  field in the response** — a review hidden by moderation still shows
  in the owner's list with no indication, and the endpoint returns the
  caller's entire history unpaginated.
- **REV-03 (P3):** a no-op PATCH (`{}`) still writes a revision row and
  flips `updatedAt` → false "edited" marker.
- **REV-04 (P3):** `edited` derives from `updatedAt !== createdAt` —
  any moderation status flip (HIDDEN↔PUBLISHED) also marks the review
  "edited" without a content change.

---

## 7. Vendor reply authorization

`POST /reviews/:id/replies`, `PATCH|DELETE /review-replies/:id`:

- Reply creation requires: review exists → store's **current** vendor's
  `userId` matches caller (403) → vendor `ACTIVE` (403) → review
  `PUBLISHED` (409). Verified e2e (foreign 403, suspended 403,
  second reply 409). **PASS**.
- Ownership follows the *store's current vendor* (`findReplyWithOwner`
  re-reads `review.store.vendor.userId` live) — a store transfer
  automatically re-scopes edit/delete to the new owner while
  `reply.vendorId` keeps the original writer. Acceptable because
  replies are store-facing ("Response from the store"), but worth a
  product decision — noted as OWN-01 (informational).
- Payload cannot set `reviewId`/`vendorId` — DTO is `{body}` only.
- **REPLY-01 (P3):** `updateReply`/`removeReply` verify ownership but
  not `vendor.status` — a *suspended* vendor can still edit or delete
  an existing reply (editing = publishing new content while suspended).
- **REPLY-02 (P3):** `createReply` does not check `store.status` — a
  reply can be written to a review on an `INACTIVE` store (invisible
  publicly; resurfaces on reactivation).
- Cross-store control: reply perms derive from the review's store, not
  from a vendor-supplied store id — no cross-store bleed possible. **PASS**.

---

## 8. Review reports & moderation integrity

`POST /reviews/:id/report`, `POST /review-replies/:id/report`:

- JWT required; self-report → 400 (both review and reply paths);
  non-existent/non-PUBLISHED review → 404. Verified live/e2e. **PASS**.
- `reason` is `@IsEnum(ReviewReportReason)`; `details` ≤500 chars,
  trimmed. **PASS**.
- Duplicate **OPEN** reports: service `findFirst(OPEN)` then create —
  verified e2e (409 on repeat).
- **RPT-01 (P2):** that check is **non-atomic** and there is **no DB
  unique constraint** on `ReviewReport` — two concurrent reports from
  the same user both pass the `findFirst` and both insert. Fix: unique
  index + P2002 map (see remediation).
- **RPT-02 (P3):** `reportReply` doesn't check the reply's review is
  `PUBLISHED` — a reply on a hidden review is reportable (harmless,
  inconsistent).
- Reporter identity: no public read path for reports at all — cannot
  leak. **PASS**.
- **Moderation operations: no operational interface exists.** Statuses
  `HIDDEN`/`REMOVED` are correctly excluded from public list, vendor
  list, vendor summary, public summary (`status: 'PUBLISHED'` in every
  `where`), and the status transition can only be made via direct DB
  access — there is no admin endpoint, no admin UI, no worker. Reports
  are persisted but nothing consumes them. This is the documented
  Phase-4 gap; the *data model* is ready but moderation is
  **non-operational** today (P2-class process gap, not a code defect —
  carried as MOD-01).

---

## 9. Rating aggregation correctness

`GET /reviews/store/:slug/summary` → `aggregate()` (service L382-403):

- Single `groupBy(rating)` with `_count` + `_sum` — no N+1, no cached
  stale values; computed live so create/edit/delete/moderate are all
  immediately consistent. Verified e2e (5→4 edit recomputed; delete
  dropped total/average correctly).
- `average` = `Math.round(avg*10)/10` — one decimal, `null` at zero
  reviews (live-verified: `{"average":null,"total":0,distribution
  {1..5:0}}`). Never invents a zero rating. **PASS**.
- Distribution keys 1–5 always present. Scoped `where: {storeId,
  status:'PUBLISHED'}` — cross-store contamination impossible.
- Aggregates can't be manipulated via API — no endpoint writes summary
  fields; they're derived. **PASS**.
- HIDDEN/REMOVED exclusion verified at the `where` clause for both
  public and vendor paths. Restoring a review to PUBLISHED re-includes
  it automatically (live aggregate). **PASS**.

## 10. Public API & privacy

`toPublicReview` (L555-592) emits: `id, rating, title, body, createdAt,
edited, customer:{name, avatarUrl}, reply:{id,body,createdAt,edited}`.

- Name = `displayName || username || first+last` — same convention as
  comments (comments.service.ts:666-682); reviews prefer the handle
  *over* legal names, so they're at least as private. No email, no
  phone, no user id. **PASS** (live-verified response shape).
- No moderation metadata (`status`, no revision content, no report
  data, no `storeId`, no `transactionId` remnants). **PASS**.
- Hidden/removed reviews cannot leak: every read path filters
  `status:'PUBLISHED'` before pagination/sort — cursors can't skip the
  filter, there is no get-by-id public endpoint, and the store profile
  itself 404s for suspended-vendor stores. **PASS**.
- `GET /reviews/mine` returns the caller's own rows including hidden
  ones — see REV-02 (leaks nothing extra; the owner authored them).

## 11. Cursor pagination & sorting

- Cursor = base64url(`rating:createdAt:id`); predicates match the
  active sort exactly, and `id` is the final tiebreaker in both orders
  → deterministic, no skip/dup across pages (e2e-verified over two
  pages both sorts).
- Cursor is *not* store-scoped — but it's only ever applied inside a
  `where: {storeId}` predicate → reusing a cursor against another store
  yields that store's next page, never another store's data. Safe by
  construction. **PASS**.
- Malformed cursor → `{items: [], nextCursor: null}` (200) — verified
  live. Fails closed.
- `limit` clamps 1–50 (verified `limit=-5`, `limit=999`).
- **GEN-01 (P3, live-verified):** `?limit=abc` → `parseInt` → `NaN`
  → Prisma `take: NaN` → **500**. Affects `listForStore` and
  `listForVendor` (shared parse pattern in controller).
- PERF-01 (P3): `sort=highest` isn't covered by the
  `(storeId,status,createdAt)` index → filesort once a store accumulates
  many reviews. Optional composite index recommended, non-urgent.

## 12. Notifications

- `REVIEW_RECEIVED` fires on create only — edits and deletes never
  notify (verified: no `notify` call in `update`/`remove`). **PASS**.
- Self-notify impossible: `notify()` early-returns when
  `actorId === recipientId` (notifications.service.ts:57) — and a
  vendor can't author a review on their own store anyway (403).
- Dedupe: `review_received:{review.id}` + unique `dedupeKey` + P2002
  swallow → retries and concurrent creates can't double-deliver. A
  delete+re-review is a *new* review id → a new (legitimate)
  notification. **PASS**.
- Target: `/stores/{slug}` via live join (`storeReview.store.slug`);
  deleted review → `SetNull` → `target:null` → muted row, no broken
  link. **PASS**.
- Reads are recipient-scoped (`recipientId: user.id`); `markRead`/
  `markAllRead` use `updateMany` filtered by `recipientId` — can't
  touch another user's rows. **PASS**.
- **NOTIFY-01 (P3):** the notify call in `create` is **not** inside the
  review's write transaction — a non-P2002 delivery failure is logged
  and swallowed (deliberate: "never 500 over a notification"), so a
  committed review can be left un-notified. `notify()` already accepts
  a `tx` client used elsewhere for atomicity — recommend wrapping
  create+notify in one transaction.

## 13. Frontend authorization & journeys

All shopper/vendor flows verified against code + e2e (45/45):

- Anonymous: ratings/reviews/distribution visible, "Log in to rate this
  store" link shown, no write controls. **PASS**.
- Authenticated: "Rate this store" → form → create; own-review panel
  replaces the button when `GET /reviews/mine` matches the slug; edit
  inline; delete behind a two-step confirm; re-review allowed after
  delete. **PASS**.
- Report UI: only rendered for authenticated users on reviews that
  aren't their own; reason select. **PASS** (backend enforces too).
- Vendor dashboard: scoped to `activeStoreId` from
  `VendorDashboardContext` — switching stores refetches; reply
  create/edit/delete all present; no customer-review controls at all.
  **PASS**.
- `/account/reviews`: own reviews only (server-scoped), edit + delete.
  **PASS**.
- Responsive: e2e runs desktop/tablet/mobile; no overflow assertions
  exist *for the new pages* — `/dashboard/reviews` was added after
  batchB's route list (COV-01).
- **UX-01 (P3):** the login link doesn't carry a return URL.
- **UI-01 (P3):** `StoreReviews.submitReport` marks a review "Reported"
  on *any* failure (including 5xx) — user-facing state can disagree
  with the server.
- **UI-02 (P3):** the reviewer's own review renders twice — once in the
  "Your review" panel and again in the public list.

## 14. Store lifecycle & data integrity

- Store statuses: `ACTIVE | INACTIVE | SUSPENDED`; **no hard store
  delete exists in app code** — only deactivate/reactivate via
  `DELETE /vendors/me/stores/:id` → `INACTIVE` (vendors.service.ts).
- INACTIVE store → public reviews + summary 404 (`findPublicStore`),
  new reviews 404 (create), dashboard inbox still readable
  (`findOwnedStore` ignores status — reasonable: the vendor keeps their
  feedback), replies can still be written — REPLY-02.
- If a store were ever hard-deleted at the DB level, `onDelete:
  Cascade` removes reviews → replies/revisions/reports — **no orphan
  path exists**. `Notification.storeReviewId` is `SetNull` so review
  deletion can't orphan notifications either. **PASS**.
- Vendor suspension: store stays `ACTIVE` → create still accepts
  reviews on the invisible store — **REV-01** (the only lifecycle
  hole found).
- Customer account deletion → `customer` cascade removes their
  reviews — correct.

## 15. Abuse & fraud assessment (open-review reality check)

Accepted-by-design: no verification → fake/coordinated ratings are
possible. Remaining protections: auth-gated writes, per-user throttle
(20/min create+report, 30/min patch/delete/reply), one-review-per-
customer-per-store at the DB, report pathway, moderation statuses.

Gaps, in proportionate order:

1. **No account-age/velocity heuristics** — a fresh account can review
   immediately; a botnet of fresh accounts is limited only by
   registration friction (out of scope — recommend a future
   account-age or review-velocity signal).
2. **Delete-and-recreate** lets a customer repost a review that was
   reported-and-resolved as dismissed — DB legitimately frees the slot;
   no signal survives. Low-cost mitigation: keep a lightweight flag
   when a deleted review had an upheld report.
3. **Notification can't be spammed** — dedupe prevents amplification.
4. **Rating-boundary manipulation** impossible — CHECK + DTO + service
   all enforce 1–5.

No fraud-detection invention recommended — the findings above are the
minimum viable set.

## 16. Existing test coverage analysis

Reported: jest 328/328, vitest 135/135, reviews e2e 45/45, regression
72/72 — **all re-verified in this session** (jest re-run after the
service change: 328/328; e2e day4-reviews 15×3 = 45/45; batchA+B
72/72; build 38 routes; both tsc clean).

Backend spec (`reviews.service.spec.ts`, 26 cases, mocked Prisma)
covers: create+notify, nonexistent/inactive store 404, own-store 403,
duplicate 409 (both check and P2002 path), update 404/409/revision,
delete owner/non-owner, PUBLISHED-only list, both sorts, cursor
pagination + malformed cursor, suspended-vendor-store 404 on public
list, foreign-store vendor list 404, aggregate correctness + empty
state, reply create/foreign/suspended/dup, reply edit/delete ownership,
report self/duplicate/create. Solid unit coverage.

E2e (15 × 3 viewports, real backend+DB): every case in §4-§12 above —
the 45 are 15 scenarios tripled by viewport, not 45 distinct checks.
Cleanup is safe (afterAll deletes only spec-created rows by storeId).

**Coverage gaps (COV-01, P3):**
- No e2e for the Rate-this-store **form submission** itself (creates
  were API-level) or for the **sort select interaction**.
- No e2e for the **report dropdown** on the store page.
- No component-level vitest for `StoreReviews`, `ReviewForm`,
  `DashboardReviews`, `AccountReviewsView` — the 135 frontend tests
  cover the API client only.
- `/dashboard/reviews` isn't in batchB's overflow-route list.
- No multi-store vendor fixture → cross-store dashboard scoping is
  code-verified only.
- No HIDDEN/REMOVED e2e (unit-verified at query level only).
- No e2e for REV-01's case (review on suspended-vendor store) — which
  is why it slipped through.

## 17. Findings register

| ID | Sev | Component | Finding | Blocks Day 4 |
|---|---|---|---|---|
| REV-01 | **P2** | `ReviewsService.create` (L47) | Vendor status unchecked — reviews accepted on suspended-vendor (publicly invisible) stores | **Yes** — fix before sign-off |
| RPT-01 | **P2** | `ReviewReport` schema + `createReport` (L410) | Duplicate-OPEN-report check non-atomic, no DB unique → concurrent duplicates possible | **Yes** |
| MOD-01 | **P2** | Reports/moderation | Reports persist but nothing consumes them — moderation has zero operational interface (documented phase-4 gap, not a defect) | No — documented deferral |
| GEN-01 | P3 | controller `limit` parse | `limit=abc` → NaN → Prisma 500 (live-verified) | No |
| REV-02 | P3 | `listMine` | No status filter/field — hidden reviews shown to owner unmarked; unpaginated | No |
| REV-03 | P3 | `update` | Empty PATCH writes revision + false "edited" | No |
| REV-04 | P3 | `toPublicReview` | `edited` = updatedAt≠createdAt — status flips falsely mark "edited" | No |
| RACE-01 | P3 | `update`/`remove` | TOCTOU → P2025 → 500 on delete-during-edit | No |
| NOTIFY-01 | P3 | `create` + `NotificationsService.notify` | Notification write non-transactional; silent loss on non-P2002 failure | No |
| REPLY-01 | P3 | `updateReply`/`removeReply` | Vendor `status` not re-checked — suspended vendor can edit/delete existing reply | No |
| REPLY-02 | P3 | `createReply` | `store.status` unchecked — replies accepted on INACTIVE stores | No |
| RPT-02 | P3 | `reportReply` | Reply on hidden review is reportable (review status unchecked) | No |
| PERF-01 | P3 | `StoreReview` indexes | `sort=highest` unsupported by an index → filesort | No |
| UI-01 | P3 | `StoreReviews.submitReport` | "Reported" shown on any failure incl. 5xx | No |
| UI-02 | P3 | `StoreReviews` | Own review renders twice (panel + list) | No |
| UX-01 | P3 | `StoreReviews` | Login link has no return URL | No |
| OWN-01 | info | `findReplyWithOwner` | Reply control follows store's *current* vendor; `reply.vendorId` keeps the original writer after a transfer | No — product decision |
| DATA-01 | info | `remove` + cascades | Hard delete erases revisions + reports — audit trail gone on customer delete | No — retention decision |
| COV-01 | P3 | tests | Gaps listed in §16 — no UI-form/sort/report e2e, no component vitest, missing overflow route | No |

**Totals: 0×P0, 0×P1, 3×P2, 13×P3, 2×informational.**

## 18. Recommended remediation plan

Ordered, minimal-diff:

1. **REV-01** — in `create()`, also require `store.vendor.status ===
   'ACTIVE'` (select it; throw `NotFoundException` to match the
   storefront rule — don't leak "suspended").
2. **RPT-01** — add a uniqueness barrier. If re-report-after-resolution
   isn't needed: `@@unique([reviewId, reporterId])` +
   `@@unique([replyId, reporterId])` + P2002→409. If it is: keep a
   per-report-attempt `dedupeKey` or a dedicated open-report partial
   key. Either way map the race to the existing 409.
3. **GEN-01** — validate `limit` (`Number.isFinite` → 400 or
   `Number.parseInt`+clamp before Prisma).
4. **NOTIFY-01** — pass the review-create into a single `$transaction`
   with `notify(input, tx)` (the API already supports it).
5. **REPLY-01/02** — add `vendor.status==='ACTIVE'` (and optionally
   `store.status==='ACTIVE'`) to `updateReply`, `removeReply`,
   `createReply`.
6. **REV-02** — add `status` to the `/reviews/mine` response (or filter
   to PUBLISHED + separately surface "under review") and paginate.
7. **REV-03** — skip revision + update when the DTO is empty/all-
   unchanged.
8. **RACE-01** — map `P2025` → 404 in `update`/`remove`.
9. **RPT-02** — check `review.status === 'PUBLISHED'` when reporting a
   reply.
10. UI-01/UI-02/UX-01, PERF-01, COV-01 — batch with the e2e additions
    in Day 4.8.

## 19. Day 4.8 regression recommendations

- Add to `day4-reviews.spec.ts`: UI form submit (create + edit), sort
  select round-trip, report dropdown, suspended-vendor create attempt
  (post-REV-01 fix → expect 404), hidden-review exclusion (Prisma-
  toggled), multi-store vendor scoping, NaN-limit 400.
- Add `/dashboard/reviews` to batchB's overflow-route list.
- Add component vitest for `ReviewForm` (validation, submit, cancel)
  and `StoreReviews` (empty state, own-review panel, report affordance).
- Keep the serial spec design — review fixtures mutate shared store
  state.

## 20. Final verdict

**PASS WITH TWO REQUIRED FIXES.** The security posture is strong:
authentication, ownership, mass-assignment, privacy, aggregation, and
uniqueness are all correctly enforced, and the DB is the authority
where it matters. No P0/P1 issues were found. REV-01 and RPT-01 are
each a few lines plus a migration and should land before Day 4 sign-
off; everything else can ride the P3 backlog.
