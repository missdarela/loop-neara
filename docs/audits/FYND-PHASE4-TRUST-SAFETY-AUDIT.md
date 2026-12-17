# FYND Phase 4 — Trust, Safety & Content Moderation Audit

**Batch:** A (read-only audit)
**Date:** 2026 (Phase 4 kickoff)
**Scope:** reporting, blocking, admin moderation, enforcement, copyright handling across FYND.
**Method:** static inspection of `backend/src`, `backend/prisma/schema.prisma`, `src/` (Next.js frontend), and existing specs. No code was modified; no database or production actions were performed.

---

## 1. Executive summary

FYND already has a **partial reporting foundation** covering three surfaces — comments, store reviews/review-replies, and message conversations — plus user-to-user blocking in messaging. All three report types persist rows with a shared `ReportStatus` lifecycle (`OPEN` / `RESOLVED` / `DISMISSED`) and enforce one-open-report-per-reporter duplicate protection.

However, the system is **incomplete end-to-end**:

- **No reporting exists** for listings, stores, creator posts, or user profiles — the four highest-risk marketplace surfaces.
- **No moderation backend exists.** Nothing reads the report tables: there is no admin endpoint to list, inspect, resolve, dismiss, or escalate reports, and no audit trail of moderation decisions.
- **No admin moderation UI exists.** The only admin surface is `/admin/categories` (Phase 2), guarded by `AdminGuard` (JWT + `ADMIN_EMAILS` allowlist).
- **Enforcement primitives exist but are unreachable.** `VendorStatus.SUSPENDED`, `StoreStatus.SUSPENDED`, `StoreReviewStatus.HIDDEN/REMOVED`, and listing `ARCHIVED` are all enforced in discovery/publish/review/messaging paths — but no code path ever sets them for moderation reasons. There is no user-level suspension field, no moderation action log, and no appeals mechanism.
- **Copyright/DMCA handling does not exist** — no endpoint, model, or documented process.
- Several UX gaps in existing report flows: the conversation report hardcodes reason `OTHER` with no reason picker or explanation field; the comment report dialog offers reasons but no optional explanation; review reports support `details` in the API but the UI never collects it.

**Verdict:** Batch B–D require new implementation. The existing report tables and status enums are reusable; a generic report target model plus a moderation module and admin UI are needed.

---

## 2. What already exists

### 2.1 Reporting (user-facing)

| Surface | Endpoint | Model | Duplicate protection | Self-report blocked | Reason enum | Optional explanation |
|---|---|---|---|---|---|---|
| Comment | `POST /engagement/comments/:id/report` | `CommentReport` (`@@unique(commentId, reporterId)`) | Upsert — re-report **updates** reason/description (idempotent, always 200) | **No** — author can report own comment | `ReportReason`: SPAM, HARASSMENT, INAPPROPRIATE, OTHER | `description` ≤1000 chars; **UI does not collect it** |
| Store review | `POST /reviews/:id/report` | `ReviewReport` (`@@unique(reviewId, reporterId)`) | Pre-check + unique index → 409 Conflict | Yes (`customerId === userId` → 400) | `ReviewReportReason`: FAKE_SPAM, HARASSMENT, PERSONAL_INFO, IRRELEVANT, CONFLICT_OF_INTEREST, OTHER | `details` ≤500 chars; **UI does not collect it** |
| Review reply | `POST /review-replies/:id/report` | same `ReviewReport` (`@@unique(replyId, reporterId)`) | same | Yes (reply's vendor userId) | same | same |
| Conversation | `POST /messages/conversations/:id/report` | `MessageReport` (no unique; OPEN check per conversation+reporter) | One OPEN report per reporter per conversation → 409; re-report allowed after resolution | N/A (participant-only target) | `ReportReason` | `description` ≤1000 chars; **UI hardcodes `OTHER`, no picker** |

Report status lifecycle: `ReportStatus { OPEN, RESOLVED, DISMISSED }` — defined in schema, **never transitioned by any code**.

### 2.2 Blocking

- `UserBlock` model (`@@unique(blockerId, blockedId)`), one-directional row; "either direction blocks" semantics enforced in `MessagesService`.
- `POST /messages/blocks`, `DELETE /messages/blocks/:userId`, `GET /messages/blocks` — self-block rejected (400), unknown user → 404.
- Enforcement: `assertNotBlocked` in `startConversation` and `sendMessage` — a block in either direction prevents new conversations and makes existing ones read-only for sending (frontend maps 403 → "Messaging is unavailable").
- UI: `ConversationView` overflow menu → "Block this user" (`window.confirm`), plus local `blocked` state. **No blocked-users management UI** (list/unblock) exists despite `GET /messages/blocks`.

### 2.3 Admin authorization

- `AdminGuard` (`backend/src/modules/auth/admin.guard.ts`): JWT auth + email allowlist from `ADMIN_EMAILS` env. Fail-closed when unset.
- Sole admin surface: `CategoriesAdminController` (`/categories/admin/*`) + `src/app/admin/categories/page.tsx` + `src/components/admin/CategoriesAdmin.tsx`.
- Frontend protection: `ProtectedRoute` wrapper (auth-only; admin-ness is enforced server-side by the API — the page itself does not check admin status, it just fails API calls for non-admins).

### 2.4 Enforcement primitives already enforced (but unsettable)

| Mechanism | Enforced at | Set by |
|---|---|---|
| `VendorStatus.SUSPENDED` / `PENDING_VERIFICATION` | `assertVendorActive` blocks listing publish (`listings.service.ts:842,1521`); discovery eligibility requires `vendor.status = ACTIVE`; reviews reject suspended-vendor stores; messaging rejects suspended vendor stores | Nothing |
| `StoreStatus.SUSPENDED` / `INACTIVE` | Public store 404; discovery eligibility; listing publish gate; vendor cannot self-reactivate a SUSPENDED store | Vendor self-service (INACTIVE only) |
| `StoreReviewStatus.HIDDEN` / `REMOVED` | Excluded from aggregates and public lists; replies on non-PUBLISHED reviews reject reports | Nothing |
| `ListingStatus.ARCHIVED` | Hidden from public/discovery; slug 404 | Vendor self-service |
| `CreatorPostStatus.ARCHIVED` | Excluded from feeds/gallery | Owner self-service |
| `Comment.deletedAt` | Soft-delete renders "This comment was deleted" | Author or content owner |
| `User.deletedAt` | `JwtStrategy.validate` rejects outstanding JWTs immediately | Self-service account deletion (anonymise) |

### 2.5 What does NOT exist

- Reporting for: **listings, stores, creator posts, user profiles**.
- Any admin moderation endpoint or UI (report queue, detail view, decisions, enforcement actions, audit log).
- User-level suspension/restriction (no `suspendedAt` or role field on `User`).
- Moderation action/audit model.
- Appeals mechanism.
- Copyright/DMCA intake or process (zero matches for copyright/dmca/takedown/appeal in the repo).
- Reporter-identity privacy: reports store `reporterId` internally (fine) but there is no admin surface yet, so disclosure behaviour is undefined; no reporter identity is exposed to reported users today.
- Evidence preservation: reports store reason + short text only; no snapshot of reported content, no message excerpt capture for `MessageReport` (conversationId only — messages could be deleted later, losing evidence).

---

## 3. Gap analysis vs. Phase 4 requirements

### Batch B — Reporting system

| Requirement | Status |
|---|---|
| Report listings | Missing |
| Report stores | Missing |
| Report creator posts | Missing |
| Report comments | Exists (no self-report block, no UI explanation field) |
| Report reviews (+ replies) | Exists (UI lacks explanation field; reply-report UI absent — API only) |
| Report users | Missing |
| Report conversations | Exists (UI lacks reason choice + explanation) |
| Clear report reasons | Partial — enums exist; conversation UI doesn't expose them |
| Optional explanation | Partial — API supports `description`/`details`; most UIs don't collect it |
| Duplicate protection | Exists per-surface; inconsistent semantics (comment upsert vs. review/message 409) |
| Confirmation | Partial — comments/reviews silent-ish; conversation uses `alert()` |
| Private handling | Schema-private (reporterId never exposed publicly); no admin surface yet |
| Evidence preservation | Weak — no content snapshots; message reports can lose evidence if messages are deleted |
| No unnecessary reporter disclosure | Holds today (no surface exposes reporterId) |

### Batch C — Admin moderation

Nothing exists. Required: report queue with status/type/severity filters, report detail with content context, decision recording (resolve/dismiss), escalation, enforcement actions, and a persisted audit trail. `AdminGuard` is reusable as-is.

### Batch D — Enforcement

Primitives exist for: content removal (comment soft-delete, review HIDDEN/REMOVED, post archive, listing archive), listing deactivation, store suspension, vendor suspension. Missing: any endpoint that performs them for moderation, user suspension, repeat-offender signal, appeals.

### Batch E — QA

Existing specs cover comment/review/message report units (`engagement.service.spec.ts`, `reviews.service.spec.ts`, `messages.service.spec.ts`). No coverage for listing/store/post/user reports, admin moderation, enforcement, or appeals. No responsive moderation UI exists to test.

---

## 4. Risks & constraints discovered

1. **Schema is MySQL/Prisma** — new models need a migration; dev DB `loop_neara` is shared and heavily seeded with `@e2e.test` data. Migration must be additive only.
2. **`ReportStatus` is shared** across three tables — reusing it for a generic report model is consistent.
3. **Reason enums diverge**: `ReportReason` (SPAM/HARASSMENT/INAPPROPRIATE/OTHER) vs `ReviewReportReason` (six values). A unified user-facing reason set is needed for new surfaces; keep existing enums untouched for backward compatibility.
4. **Comment self-report is not blocked** — minor integrity gap to fix while wiring moderation.
5. **`MessageReport` has no unique constraint** — duplicate protection is application-level only (findFirst OPEN → 409). Acceptable; note race window.
6. **Admin frontend has no admin-check** — `ProtectedRoute` only enforces login; non-admin users reach the page and see API failures. Moderation UI should check/admin-gate gracefully (server remains authoritative).
7. **`assertNotBlocked`/`requireParticipant`** patterns in `MessagesService` are the model to reuse for report authorization.
8. **Cloudinary assets**: enforcement that removes listings/posts should follow the existing best-effort asset-deletion pattern (see `users.service.ts` deleteAccount) — do not attempt synchronous remote deletes in transactions.
9. **Uncommitted user work in tree** (feed playback refactor, Phase 2 admin/category work, UAT specs) must be preserved — all Phase 4 changes are additive.

---

## 5. Recommended implementation shape (input to Batches B–D)

1. **Generic `ContentReport` model** for new surfaces (LISTING, STORE, CREATOR_POST, USER) with `targetType`/`targetId`, shared reason enum, optional details, `ReportStatus`, and a uniqueness rule giving one OPEN report per reporter per target (re-report after resolution allowed).
2. **`ReportsModule`** — `POST /reports` (JWT + throttle), target validation + visibility rules + self-report rejection per target type.
3. **`ModerationModule`** — admin-only (`AdminGuard`) endpoints aggregating all four report sources (comment, review, message, content) into one queue with filters; detail view resolving the reported entity; decision endpoints (resolve/dismiss/escalate); enforcement action endpoints; `ModerationAction` audit model; appeal endpoints (user-facing submit + admin decision).
4. **Enforcement actions** mapped onto existing primitives: archive listing, archive/hide creator post, suspend/restore store, suspend/reactivate vendor, hide/remove review, soft-delete comment, suspend/unsuspend user (new `User.suspendedAt` enforced in `JwtStrategy`), plus repeat-offender counts surfaced in the queue. No automatic permanent bans — permanent suspension requires an explicit admin action with recorded reason.
5. **Frontend**: shared `ReportDialog` (reason + optional details + confirmation), entry points on listing detail, store page, creator post/profile, and user surfaces; upgrade existing comment/review/conversation report UIs to collect optional details and expose real reasons; `/admin/moderation` queue UI; blocked-users management surface.
6. **Copyright**: implement a `COPYRIGHT` report reason path routed as high-severity/escalated, plus a documented intake note — full DMCA agent workflow is out of scope for code but the report pipeline must carry it.

---

## 6. Audit conclusion

The codebase has a sound reporting *pattern* (per-target models, status enum, duplicate protection, participant/self checks) but covers only 3 of 7 required surfaces and has **no moderation backend, no enforcement path, and no audit trail**. Phase 4 Batches B–E are predominantly new implementation built on the existing patterns, plus targeted fixes (comment self-report, explanation fields, conversation reason picker).
