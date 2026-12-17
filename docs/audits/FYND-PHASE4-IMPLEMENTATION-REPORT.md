# FYND Phase 4 — Trust, Safety & Content Moderation Implementation Report

**Batches:** B (reporting), C (admin moderation), D (enforcement/appeals), E (QA)
**Date:** 2026-12-15
**Companion audit:** `docs/audits/FYND-PHASE4-TRUST-SAFETY-AUDIT.md`
**Scope:** additive only — no existing report models, endpoints, or user data were removed or destructively changed.

---

## 1. Executive summary

Phase 4 closes the gaps identified in the Batch A audit:

- **Reporting** now covers all seven surfaces: listings, stores, creator posts, users (new unified `ContentReport` + `POST /reports`), plus the pre-existing comment, review/review-reply and conversation endpoints — all now surfaced through one shared `ReportDialog` with reason picker, optional details, confirmation and duplicate handling.
- **Admin moderation** is a new `ModerationModule`: a unified queue merging all four report tables with status/type/severity filters, report detail with content context and repeat-offender counts, resolve/dismiss/escalate decisions, enforcement actions, an appeals queue, and an append-only `ModerationAction` audit trail — all behind the existing `AdminGuard` (JWT + `ADMIN_EMAILS`, fail-closed).
- **Enforcement** implements 13 audited actions mapped onto existing primitives (archive listing/post, hide/remove review, remove/restore comment, suspend/restore store and vendor, suspend/unsuspend user). Suspension is enforced at the JWT layer; suspended admins lose admin access; suspended users retain access only to the appeals endpoints via a new `@AllowSuspendedUser` opt-out.
- **Appeals** support both action-linked appeals (USER-targeted actions, ownership-checked) and general appeals (suspended accounts only). A granted appeal reverses the linked action — or lifts the suspension for a general appeal — and the reversal is itself audited.
- **Copyright** complaints are now a first-class report reason (`COPYRIGHT`) on both reason enums, triaged HIGH severity for manual legal review. There is no automated takedown — documented as a deliberate boundary.

Two defects were found and fixed during end-to-end verification (see §6).

---

## 2. Schema changes (all additive)

Migrations applied to the local `loop_neara` dev database:

| Migration | Change |
|---|---|
| `20261215004011_phase4_trust_safety` | `ContentReport`, `ModerationAction`, `ModerationAppeal` models; `ContentReport.targetType` (`ReportTargetType`: LISTING/STORE/CREATOR_POST/USER); `ModerationActionType`, `ModerationTargetType`, `AppealStatus` enums; `User.suspendedAt`, `User.suspensionReason`; relations on `User` |
| `20261215004135_phase4_moderation_previous_state` | `ModerationAction.previousState` — captures pre-enforcement state so granted appeals restore exactly what was there |
| `20261215004255_phase4_content_restored` | `CONTENT_RESTORED` action type + `contentRestored` marker support |
| `20261215010324_phase4_copyright_reasons` | `COPYRIGHT` value added to `ReportReason` and `ReviewReportReason` enums |

`ContentReport` keeps `@@unique([reporterId, targetType, targetId])` and `ReportStatus` (OPEN/RESOLVED/DISMISSED) shared with the legacy tables. `ModerationAction.moderatorId` is `SetNull` so the audit trail survives account deletion; `sourceReportType`/`sourceReportId` link polymorphically back to whichever report table motivated the action.

---

## 3. Backend implementation

### 3.1 `ReportsModule` — `backend/src/modules/reports/`

- `POST /api/reports` — JWT-guarded, throttled (20/min). Accepts `{ targetType, targetId, reason, details? }` for LISTING / STORE / CREATOR_POST / USER.
- Target resolution enforces public visibility (published listing under active store+vendor; active store under active vendor; published creator post; non-deleted user) — hidden/draft targets answer 404 so reporting can't probe private state.
- USER targets accept id **or username** (public surfaces expose handles) and are always stored under the canonical user id, so the unique index and moderation queue see one identity per target.
- Self-report → 400; duplicate → 409 via pre-check **and** P2002 race mapping; reason/details validated by DTO (`ReportReason`, details ≤1000 chars).

### 3.2 `ModerationModule` — `backend/src/modules/moderation/`

Admin controller (`@Controller('admin/moderation')`, class-level `AdminGuard`):

| Route | Purpose |
|---|---|
| `GET /reports?status&type&severity&limit&offset` | Unified queue merging CommentReport, ReviewReport (review + reply), MessageReport and ContentReport; severity derived from reason |
| `GET /reports/:kind/:id` | Report + resolved target detail + `reportStats` (total/open reports on the same target — repeat-offender signal) |
| `POST /reports/:kind/:id/resolve\|dismiss\|escalate` | Decision + audit row |
| `POST /actions` | Enforcement action (validated action↔target pairing) |
| `GET /actions?targetType&targetId&limit&cursor` | Audit log, cursor-paginated |
| `GET /appeals?status&limit&offset` | Appeal queue with appellant + linked action |
| `POST /appeals/:id/decision` | Grant/deny; granted reverses the linked action |

User-facing controller (`/moderation/appeals`, `JwtAuthGuard` + `@AllowSuspendedUser`):

- `POST /moderation/appeals` — action-linked appeal (only USER-targeted actions against the caller's own account) or general appeal (suspended accounts only). One PENDING appeal per user+action; throttled 10/min.
- `GET /moderation/appeals/mine` — caller's own appeal status, no moderator internals.

### 3.3 Enforcement actions

`CONTENT_ARCHIVED`/`CONTENT_RESTORED` (LISTING, CREATOR_POST) · `REVIEW_HIDDEN`/`REVIEW_RESTORED`/`REVIEW_REMOVED` · `COMMENT_REMOVED`/`COMMENT_RESTORED` (soft-delete via `deletedAt`) · `STORE_SUSPENDED`/`STORE_RESTORED` · `VENDOR_SUSPENDED`/`VENDOR_RESTORED` · `USER_SUSPENDED`/`USER_UNSUSPENDED`.

Every action writes a `ModerationAction` row with moderator, reason, notes, `previousState`, and optional report linkage; `resolveReport: true` closes the source report in the same transaction. Reversal uses an `INVERSE_ACTION` map and writes an inverse audited action. **No action is automatic** — permanent suspension requires an explicit admin decision with a recorded reason.

### 3.4 Suspension enforcement (auth layer)

- `JwtStrategy.validate` now returns `suspendedAt` on `AuthenticatedUser` instead of throwing — the check moved to the guards so appeals remain reachable.
- `JwtAuthGuard` rejects suspended users with 401 `Account suspended` on every guarded route **except** `@AllowSuspendedUser()` routes (currently only the appeals controller).
- `AdminGuard` rejects suspended admins unconditionally — no opt-out.
- `OptionalJwtAuthGuard` treats suspended users as guests on public surfaces.

---

## 4. Frontend implementation

| File | Change |
|---|---|
| `src/lib/reports-api.ts` | New client for `POST /reports` + shared reason list (now incl. COPYRIGHT) |
| `src/lib/moderation-api.ts` | New typed client for all `/admin/moderation/*` and `/moderation/appeals*` endpoints |
| `src/components/safety/ReportDialog.tsx` | New shared dialog: reason picker, optional details, auth-aware submit, success/error states; supports custom `onSubmit` for the legacy endpoints |
| `src/components/safety/AppealForm.tsx` + `src/app/appeal/page.tsx` | User-facing appeal form + status list, reachable without account guards so suspended users can file; linked from the login page |
| `src/components/admin/ModerationQueue.tsx` | New ~850-line admin UI: Reports / Appeals / Audit tabs, filters, detail pane with enforcement-action form |
| `src/app/admin/moderation/page.tsx` | New admin route |
| `src/app/admin/categories/page.tsx` | Moderation nav link added |
| Report entry points | `listings/[slug]/page.tsx` (LISTING), `StorePage.tsx` (STORE), `PublicPostView.tsx` + `CreatorProfileView.tsx` (CREATOR_POST/USER), `CommentsSheet.tsx` (comment report now collects details via dialog), `StoreReviews.tsx` (review/reply reporting with details), `ConversationView.tsx` (conversation report now uses reason picker + details instead of hardcoded OTHER) |
| Reason enums | `reviews-api.ts`, `engagement-api.ts`, `messages-api.ts` unions extended with `COPYRIGHT` to match the backend enums |

---

## 5. Verification evidence

### Automated

| Suite | Command | Result |
|---|---|---|
| Backend Jest | `cd backend && npm test -- --runInBand` | **22 suites / 453 tests passed** — incl. `reports.service.spec.ts` (9), `moderation.service.spec.ts` (17), `auth-guard-suspension.spec.ts` (5) |
| Frontend Vitest | `npm test` | **20 files / 184 tests passed** — incl. `moderation-api.test.ts` (8) |
| Backend typecheck | `cd backend && npx tsc --noEmit` | clean |
| Frontend typecheck | `npx tsc --noEmit` | clean |
| ESLint | `npx eslint` on all touched files | clean |

### Live end-to-end smoke (built `dist/`, port 4100, `ADMIN_EMAILS=smoke-admin@e2e.test`, disposable `@e2e.test` accounts)

**21/21 checks PASS:**

- Guest `POST /reports` → 401; authenticated non-admin `GET /admin/moderation/reports` → 403; guest → 401.
- USER report created (201); exact duplicate → 409; self-report → 400; **report-by-username → 409** (canonical-id dedupe verified).
- Admin queue lists the report with severity; report detail resolves target + stats.
- `USER_SUSPENDED` action → suspended user's existing JWT immediately 401s on `/auth/me`; `GET /moderation/appeals/mine` still reachable; general appeal → 201; unsuspended user appeal → 400.
- Admin appeal queue lists it; `GRANTED` decision lifts the suspension (inverse `USER_UNSUSPENDED` audited); `/auth/me` → 200 again.
- Audit log shows both suspend and unsuspend actions for the target.

### Defects found and fixed during verification

1. **Username-target duplicate bypass** — `POST /reports` resolved usernames for visibility but stored the raw string as `targetId`, so id-vs-username reports bypassed the unique index. Fixed by storing the canonical id (`reports.service.ts`).
2. **Suspended users could not appeal** — suspension was enforced inside `JwtStrategy`, which also guarded the appeals endpoints. Fixed by moving enforcement to the guards with an `@AllowSuspendedUser` opt-out.
3. **Granted general appeal didn't lift suspension** — only action-linked appeals reversed anything. Fixed: granted general appeals now unsuspend + audit when a suspension is active.

---

## 6. Known limitations / follow-ups

- **Copyright**: `COPYRIGHT` reports triage HIGH for manual legal review; there is no automated DMCA counter-notice workflow (out of scope — requires legal process design).
- **Evidence preservation**: reports store reason + details only; no content snapshots (pre-existing limitation, unchanged).
- **`MessageReport`** keeps application-level duplicate protection (no unique index) — pre-existing race window noted in the audit.
- **Comment reports** retain upsert semantics (re-report updates rather than 409s) for backward compatibility with the existing endpoint.
- **Blocked-users management UI** (`GET /messages/blocks` exists) was not built — out of Phase 4 scope, noted for a future pass.
- **Admin page access**: `/admin/moderation` renders for any signed-in user; the API enforces admin-ness server-side (same pattern as `/admin/categories`).
- **Responsive verification**: the queue uses a responsive `lg:` grid layout and was type/lint-verified, but device-level browser UAT of the admin surface was not run — recommend a manual pass at 375/768/1440px.
- **Residual test data**: smoke run left disposable `p4-*@e2e.test` users, reports, moderation actions and appeals in the local `loop_neara` dev DB (no production data touched).

## 7. Files changed (summary)

- **Schema/migrations:** `backend/prisma/schema.prisma`, 4 new migrations under `backend/prisma/migrations/`
- **Backend new:** `modules/reports/*`, `modules/moderation/*`, `auth/allow-suspended.decorator.ts`, `auth/auth-guard-suspension.spec.ts`
- **Backend modified:** `app.module.ts`, `jwt.strategy.ts`, `jwt-auth.guard.ts`, `admin.guard.ts`, `optional-jwt-auth.guard.ts`, `moderation-appeals.controller.ts`
- **Frontend new:** `lib/reports-api.ts`, `lib/moderation-api.ts` + `.test.ts`, `components/safety/ReportDialog.tsx`, `components/safety/AppealForm.tsx`, `components/admin/ModerationQueue.tsx`, `app/admin/moderation/page.tsx`, `app/appeal/page.tsx`
- **Frontend modified:** `lib/reviews-api.ts`, `lib/engagement-api.ts`, `lib/messages-api.ts`, `components/auth/LoginForm.tsx`, `components/engagement/CommentsSheet.tsx`, `components/stores/StoreReviews.tsx`, `components/stores/StorePage.tsx`, `components/creators/PublicPostView.tsx`, `components/creators/CreatorProfileView.tsx`, `components/messages/ConversationView.tsx`, `app/listings/[slug]/page.tsx`, `app/admin/categories/page.tsx`
