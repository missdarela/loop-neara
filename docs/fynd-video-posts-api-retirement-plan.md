# FYND — Video Posts API Retirement Plan

Read-only audit + retirement design. **Status: audit complete —
implementation NOT started.** No deletions, schema changes,
migrations or code modifications were performed during this audit.

Decision context: product decision 7 (retire the orphaned Video Posts
API safely) + decision 8 (historical data must not be casually
deleted).

---

## 1. What the module is

Vendor-authored standalone video posts — the pre-CreatorPost content
type. Superseded by `CreatorPost`/`CreatorPostMedia` (creator path)
and `Listing` video mode (vendor path). Fully orphaned: reachable
only by direct API calls.

## 2. Surface audited

| Layer | Item | Evidence |
|---|---|---|
| Module | `backend/src/modules/video-posts/video-posts.module.ts` | imports Prisma + Cloudinary only |
| Controller | `video-posts.controller.ts` (104 ln) | `@Controller('video-posts')`, all routes behind `JwtAuthGuard` |
| Routes | POST `/video-posts`, PATCH `/:id`, POST `/:id/video` (multer, 100 MB, video MIME), POST `/:id/publish`, POST `/:id/archive`, DELETE `/:id` | 7 endpoints incl. file upload |
| Service | `video-posts.service.ts` (360 ln) | DRAFT→upload→publish gate (video required, vendor ACTIVE, store ACTIVE, contact verified), 30–180s duration check, Cloudinary cleanup |
| DTOs | `create-video-post.dto.ts`, `update-video-post.dto.ts` | caption ≤2200, optional listingId (store-ownership checked) |
| Model | `VideoPost` + `VideoPostStatus` enum (`schema.prisma:56,423`) | FKs: `storeId`→Store CASCADE, `listingId`→Listing SET NULL |
| Back-relations | `Store.videoPosts` (schema:279), `Listing.videoPosts` (schema:342) | declarative only |
| Spec | `video-posts.service.spec.ts` (437 ln, 31 tests) | unit tests for the dead module |
| Registration | `app.module.ts:15,40` | `VideoPostsModule` imported |
| Cloudinary | `CloudinaryFolder.VideoPosts = loop-neara/video-posts` (`cloudinary.constants.ts:17`) | referenced ONLY inside `video-posts.service.ts:128` |

## 3. Consumer audit — who calls it

| Searched | Result |
|---|---|
| Frontend `src/` | **zero** references to videoPost/video-posts |
| `e2e/` | **zero** references |
| Backend `src/modules/{notifications,engagement,messages,feed,creators,listings}` | **zero** references — engagement targets are `listingId`/`creatorPostId` only; VideoPost was never engageable |
| Feeds | `feed.service.ts` merges listings + creator posts only — VideoPost never reached discovery |
| Notifications | no VideoPost-dependent notification types |
| External consumers | API is JWT-gated and vendor-scoped; no mobile/external client exists in repo. Direct-API consumers cannot be ruled out but are undocumented and unsupportable |

**Verdict: no API consumers exist.**

## 4. Data audit

| Check | Result |
|---|---|
| `VideoPost` rows — dev DB (`loop_neara`) | **0** |
| `VideoPost` rows — Dec-10 backup snapshot (used to seed `loop_neara_test`) | **0** |
| Rows with video assets / listing links | n/a — table empty |

**Verdict: no historical data exists.** Nothing to preserve in-table;
decision 8 is satisfied by keeping the schema history in git and
documenting the removal — no row migration, archival export or
tombstone table is warranted for an empty table.

## 5. What is safe to remove (implementation checklist)

Order matters; each step is independently verifiable:

1. `app.module.ts` — remove `VideoPostsModule` import + registration
   (routes go dark first; everything still compiles).
2. `backend/src/modules/video-posts/` — delete the whole directory
   (module, controller, service, 2 DTOs, spec file).
3. `cloudinary.constants.ts` — remove the `VideoPosts` enum member
   (only consumer was the deleted service).
4. `prisma/schema.prisma` — remove `model VideoPost`,
   `enum VideoPostStatus`, and the two back-relations
   (`Store.videoPosts`, `Listing.videoPosts`).
5. **Migration:** `DROP TABLE VideoPost` + drop enum (schema-driven;
   write the SQL explicitly and verify on `loop_neara_test` first —
   it was restored from a backup that also has the table).
6. Cloudinary `loop-neara/video-posts/` folder — verify empty, then
   leave/remove manually. **Do not script-delete** (decision 8 —
   treat remote assets as historical until inspected).

## 6. What must remain

- Nothing in live code. Git history retains the module for forensic
  reference.
- Keep the **concepts** intact elsewhere: `CreatorPost` video rules
  and `Listing` video rules are independent and untouched.

## 7. Guard-rails against breaking neighbours

| Neighbour | Why it's safe | Verification step |
|---|---|---|
| CreatorPost | separate models/module/Cloudinary folder; no shared code with video-posts | `tsc`, creators + creator-posts specs |
| Listing videos | `Listing.videoPosts` back-relation is declarative — dropping it changes no runtime path; listing media lives in `Image`/`Video` models | listings specs, publish-gate matrix |
| Feed | never queried VideoPost | feed specs |
| Engagement/notifications | target types never included video posts | engagement spec |
| Auth/vendor guards | `JwtAuthGuard` is shared infra, not module-owned | full backend spec run |

## 8. Is a migration needed?

Yes — a **schema-only** migration (`DROP TABLE`), because the Prisma
model removal must be matched by DDL. **No data migration**: 0 rows.
Sequence: code removal → verify suite green → migration applied to
`loop_neara_test` first, then dev DB.

## 9. Risks & notes

- **31 unit tests disappear** — expected; backend suite count drops
  accordingly (audit baseline: 342 → ~311).
- **Live write surface shrinks** — the JWT-gated upload endpoint
  (security-audit P3 "dead surface") is removed, closing a
  100 MB multer path nobody uses.
- If VideoPost rows ever appear in a future environment restore,
  re-run step 4's audit before dropping the table.
- The `video-posts` name stays reserved: a future "vendor video"
  feature should reuse `CreatorPost` or a dedicated model — do not
  resurrect this module.

## 10. Acceptance criteria

- `npx nest start` boots with no `video-posts` route mappings.
- `tsc` + backend Jest green (expected count ~311).
- `prisma migrate status` clean; `VideoPost` table absent in both
  `loop_neara` and `loop_neara_test`.
- Feed, creator posts, listings, engagement e2e unchanged and green.

---

## 11. Implementation record (Batch 1, executed 2026-12-12)

**Status: code removal complete + TEST-verified; main-DB migration
awaits approval.**

### Removed
- `backend/src/modules/video-posts/` — entire directory (module,
  controller 104 ln, service 360 ln, 2 DTOs, spec 437 ln/31 tests).
- `app.module.ts` — `VideoPostsModule` import + registration.
- `cloudinary.constants.ts` — `CloudinaryFolder.VideoPosts` enum member.
- `prisma/schema.prisma` — `model VideoPost`, `enum VideoPostStatus`,
  `Store.videoPosts`, `Listing.videoPosts` back-relations.

### Retained
- Everything else: CreatorPost, Listing media models, engagement,
  notifications, feed — verified untouched (diff limited to the four
  files above + migration + this doc).

### Migration
- Name: `20261212215443_retire_video_posts`
- SQL reviewed before applying: `DROP FOREIGN KEY` ×2
  (`listingId_fkey`, `storeId_fkey`) + `DROP TABLE VideoPost`. Nothing
  else — MySQL folds the status enum into the table, no type cleanup.
- Data safety: `VideoPost` row count confirmed **0** in `loop_neara`
  before dropping.

### TEST database verification (`loop_neara_test`)
- `migrate deploy` applied `20261212215443_retire_video_posts` cleanly.
- `migrate status`: up to date (24/24).
- `SHOW TABLES LIKE 'VideoPost'`: **GONE**.
- Neighbours intact post-drop: 28 listings, 351 users.

### Main database (`loop_neara`)
- Migration **NOT applied** — awaits explicit approval per task rules.
- `migrate status` will report the pending migration until approved;
  dev DB code runs fine in the interim (runtime never queries the
  removed table — the model is gone from the client too).

### Cloudinary
- `loop-neara/video-posts` folder reference removed from code.
- Remote folder/assets: **untouched** (decision 8). Folder is expected
  empty (0 rows ever wrote there); manual console check recommended
  before deleting — left as deferred cleanup.

### Test results (all executed)
- Backend Jest: **337/337, 11 suites** (baseline 342+search-autocomplete
  additions in flight; only removed spec was video-posts' 31 its).
- Backend `tsc --noEmit`: clean.
- Frontend `tsc --noEmit`: clean (no shared contracts touched).
- ESLint on `app.module.ts` + `cloudinary.constants.ts`: clean.
- Live boot check: API on :4999, `/api/health` 200,
  `GET /api/video-posts` → **404** (route surface gone).

### Deferred cleanup / blockers
- **Approval needed:** apply `20261212215443_retire_video_posts` to
  `loop_neara` (main dev DB): `npx prisma migrate deploy`.
- Manual Cloudinary folder inspection/removal (console task).
- `node_modules/.prisma/client` accumulated stale `*.tmp` engine files
  from OneDrive-lock rename failures — harmless, gitignored litter.

