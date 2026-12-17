# FYND Phase 2 — Playwright-Led End-to-End Manual UAT Report

**Date:** 14 December 2026  
**Repository:** `C:\Users\HP\OneDrive\Desktop\websites\Near\loop-neara`  
**Branch / commit:** `master` / `3674b250aa659a4bdb097f8c60221cfac46d73e5`  
**Working tree:** dirty with pre-existing Phase 2 implementation/hardening changes; all existing work was preserved. UAT harness files, logs, account manifests and this report are uncommitted.

---

## 1. Executive Summary

The dedicated FYND Phase 2 Playwright UAT was executed against the integrated local development environment across desktop, tablet and mobile projects.

| Measure | Result |
|---|---:|
| Dedicated UAT device-level runs | **450 passed / 0 failed / 3 blocked / 0 not run** |
| Dedicated UAT logical tests | **150 passed / 1 blocked / 0 failed / 0 not run** |
| Application defects found by final automated UAT | **0** |
| D1 revalidation | **PASS** |
| D2 revalidation | **PASS** |
| D3 revalidation | **PASS** |
| Frontend unit tests | **18 files / 167 tests passed** |
| Backend unit tests | **18 suites / 406 tests passed** |
| Frontend/backend TypeScript | **PASS** |
| UAT harness ESLint | **PASS** |
| Selected existing e2e regression | **111/111 final device-level results passed after one harness-only selector correction** |

The only blocked automated UAT case is `UAT-G-10`, the destructive canonical-taxonomy create/rename/deprecate/restore workflow. It was intentionally not executed because the shared development taxonomy has no safe delete/rollback path for a test category. Positive admin access, public exclusion of deprecated categories, and admin page/API authorization were all validated.

Real media upload/publishing and human judgement checks remain manual founder checks; they are not claimed as automated passes.

**Final recommendation: READY WITH MINOR ACCEPTED ISSUES** — no automated application defect was found, but Phase 2 should not be administratively closed until the founder completes the manual checklist and accepts the documented media-upload/admin-mutation coverage boundaries.

---

## 2. Environment and Repository Details

| Item | Value / evidence |
|---|---|
| Repository | `C:\Users\HP\OneDrive\Desktop\websites\Near\loop-neara` |
| Branch | `master` |
| Commit | `3674b250aa659a4bdb097f8c60221cfac46d73e5` |
| Frontend | Next.js 16.3.8 / React 19.2.8, `npm run dev`, `http://localhost:3000` |
| Backend | NestJS 11.2.7 API, `http://localhost:4000/api` |
| Database | Local MySQL `loop_neara` on `localhost:3306`; credentials intentionally redacted. `backend/docker-compose.yml` identifies this as the local development database. |
| Node / npm / Playwright | Node v22.13.1, npm 11.4.2, Playwright 1.65.2 |
| Backend process used for final UAT | Compiled local process: `cd backend && ADMIN_EMAILS=pw_admin@e2e.test node dist/main` after `npm run build`; this was a local-only process environment, not a production configuration change. |
| Admin configuration | `ADMIN_EMAILS` contained only the dedicated test admin address `pw_admin@e2e.test` for the local UAT process. AdminGuard was not weakened. |
| Email delivery | `RESEND_API_KEY` absent; dev verification tokens were consumed through the normal confirmation endpoint by test setup. |
| Cloudinary | Credentials are present in local backend env. Real media upload was not automated because the target account/environment could not be proven non-production; safe fixture media rows were used only for discovery integration. |

### Environment incidents / execution notes

- An earlier UAT attempt was invalidated and is **not counted**: the backend watch process crashed/restarted during the run, producing fetch failures and Playwright artifact ENOENT errors. The final UAT used a freshly built compiled backend process.
- The UAT fixture harness was corrected for the current auth contract: registration now sends the required `ageConfirmed: true`, and fixture/directly-created seller accounts confirm `devVerificationToken` before vendor onboarding.
- Existing regression `day4-batchA.spec.ts` had a harness-only selector collision with the Next.js dev-tools button. The selector was changed to `exact: true`; no application code was changed.

---

## 3. Test Accounts and Data

Passwords and bearer tokens are intentionally omitted. Account identities below are `@e2e.test` fixtures created through normal registration/setup for this UAT.

Primary full-UAT fixture generation (`uat-test-accounts.redacted.json`):

| Role | Email / username |
|---|---|
| Guest | anonymous browser context |
| Shopper | `pw_sh_mxnoez06@e2e.test` / `pw_sh_mxnoez06` |
| Shopper 2 / non-admin | `pw_sh2_mxnoez06@e2e.test` / `pw_sh2_mxnoez06` |
| Vendor | `pw_vn_mxnoez06@e2e.test` / `pw_vn_mxnoez06` |
| Vendor 2 | `pw_vn2_mxnoez06@e2e.test` / `pw_vn2_mxnoez06` |
| Creator | `pw_cr_mxnoez06@e2e.test` / `pw_cr_mxnoez06` |
| All-three non-admin | `pw_all_mxnoez06@e2e.test` / `pw_all_mxnoez06` |
| Legacy gate account | `pw_gate_mxnoez06@e2e.test` |
| Grandfathered handle | `pw_grand_mxnoez06@e2e.test` / `grandfathered_handle_mxnoez06` |
| Admin | `pw_admin@e2e.test` / `pw_admin` |

Supplemental UAT-H fixture generation (`uat-test-accounts-discovery.redacted.json`) used the same role matrix with a later run suffix; see that file for the exact identities.

Representative UAT data names:

- `UAT Laptop Rental`, `UAT Laptop Sale`, `UAT Phone Sale`, `UAT Cleaning Service`
- `UAT Phone Rent (should fail)`, `UAT Fashion Rent (should fail)`, `UAT Service Rent (should fail)`
- `UAT creator draft …`, `UAT Onboarding Store …`, `UAT-H sale/rent/service …`

Cleanup/residue notes:

- UAT listing drafts created through the API were deleted by test teardown.
- UAT-H published discovery fixtures were created through Prisma for deterministic feed coverage and deleted in `afterAll`.
- Vendor onboarding stores and secondary stores created for onboarding/deactivation coverage remain as clearly named test records; no safe delete/rollback path was used for destructive cleanup.
- No canonical category was created, renamed, deprecated or deleted.

---

## 4. Guest Shopper Results

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-A-01 | homepage loads and Window Shop feed is visible | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-02 | Search page loads idle Browse-categories state | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-03 | category browsing — drill into first branch and back-navigate | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-04 | public listing detail page loads for guests | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-05 | public search works for guests | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-06 | API — public feed returns 200 without auth | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-07 | API — public category roots return 200 without auth | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-08 | API — deprecated categories excluded from roots listing | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-09 | guest like attempt opens auth prompt with return path | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-10 | API — POST comment returns 401 without auth | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-11 | API — PUT reaction returns 401 without auth | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-12 | API — POST save returns 401 without auth | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-13 | API — POST create listing returns 401 without auth | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |
| UAT-A-14 | API — GET interests returns 401 for guest | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/guest-shopper.spec.ts` |

**Result:** all guest public-browsing and unauthorised-mutation checks passed on desktop, tablet and mobile. Public feed/search/listing/store/category reads worked without authentication; restricted interactions redirected or prompted as expected.

---

## 5. Registered Shopper Results

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-B-01 | interests persist via API (PUT then GET) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-02 | interests PUT replaces (not appends) the set | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-03 | interests PUT with empty array clears interests | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-04 | interests PUT rejects deprecated category ID | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-05 | interests prompt appears and can be skipped (UI) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-06 | interests prompt offers category chips from live API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-07 | profile interests editor is accessible when signed in | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-08 | authenticated reactions succeed via API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-09 | authenticated saves succeed via API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-10 | browsing is not blocked when no interests are selected | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-11 | creator follow returns 401 for guest via API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |
| UAT-B-12 | messaging POST returns 401 for guest via API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/registered-shopper.spec.ts` |

**Result:** shopper authentication, engagement, saves, follows, profile/interests and feed navigation checks passed. Interests were verified through backend GET/PUT rather than only browser state.

---

## 6. Category Browsing and Search Results

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-C-01 | GET /categories?roots=true returns 22 active root categories | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-02 | deprecated categories excluded from public listing | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-03 | GET /categories?type=PRODUCT returns only PRODUCT nodes | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-04 | GET /categories?type=SERVICE returns only SERVICE nodes | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-05 | GET /categories/:slug resolves a known rentable leaf correctly | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-06 | GET /categories/:slug resolves a non-rentable PRODUCT parent (fashion) with correct modes | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-07 | GET /categories/:slug resolves a deprecated slug with deprecated flag | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-08 | GET /categories/:slug for non-existent slug returns 404 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-09 | modes field on fashion reflects subtree RENT capability | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-10 | Search idle state shows Browse categories heading | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-11 | category search finds results for valid names | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-12 | category search shows empty state for no-match query | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-13 | selecting a category updates URL with category param | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-14 | URL-restored category state works on page reload | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-15 | mode chips only appear for categories that support multiple modes | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |
| UAT-C-16 | browser back navigation restores previous category filter | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/category-discovery.spec.ts` |

**Result:** canonical category API, roots/type filters, deprecated-category exclusion, category search, URL restoration, mode chips and invalid-query handling passed. The category tree is API-driven; no obsolete hardcoded category list was observed in the tested paths.

---

## 7. Vendor and Store Results

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-D-01 | GET /vendors/me returns vendor with active store | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-02 | GET /stores/:slug returns public store data | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-03 | vendor dashboard page loads when authenticated | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-04 | PATCH store with valid active primary category succeeds | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-05 | PATCH store with valid secondary categories succeeds | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-06 | POST /vendors/me/stores with deprecated primary category → 400 (D3) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-07 | POST /vendors/me/stores with deprecated secondary category → 400 (D3) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-08 | PATCH store with deprecated primary category → 400 (D3) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-09 | PATCH store with deprecated secondary category → 400 (D3) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-10 | existing store with historical deprecated category ref stays readable (D3) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-11 | POST /vendors/me/stores with valid primary category → 201 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-12 | store onboarding frontend page loads for vendor | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-13 | non-vendor accessing /listings/new redirected appropriately | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-14 | store page includes category info in public response | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-15 | vendor can DEACTIVATE and REACTIVATE own store | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-16 | GET /vendors/me returns 401 for guest | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-17 | PATCH store returns 401 for guest | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-18 | category API consumed by onboarding is the canonical /categories endpoint | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |
| UAT-D-19 | fresh seller can save and complete an onboarding draft | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/vendor-journey.spec.ts` |

**Result:** vendor store reads/updates, public store page, dashboard/onboarding surfaces, primary/secondary category validation, deprecated-category rejection (D3), store deactivate/reactivate, guest/vendor authorization and fresh-seller onboarding draft completion passed.

---

## 8. Sale/Rent Listing Results

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-E-01 | PRODUCT + rentable category + RENT → 201 (listing created) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-02 | PRODUCT + rentable category + SALE → 201 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-03 | PRODUCT + non-rentable category + RENT → 400 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-04 | PRODUCT + fashion parent (allowsRent=false, modes has RENT) + RENT → 400 (D1 backend guard) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-05 | SERVICE + RENT → 400 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-06 | SERVICE + SALE → 201 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-07 | PRODUCT + no-rentable category + SALE → 201 (default mode) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-08 | PATCH type→SERVICE while mode=RENT → 400 (not silent coercion) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-09 | PATCH type→SERVICE + explicit listingMode=SALE → accepted | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-10 | PATCH to non-rentable category while mode=RENT → 400 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-11 | listing with deprecated category ID → 400 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-12 | wizard type step renders Product and Service cards | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-13 | wizard category step loads — navigate to it via Product selection | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-14 | D1 fix — fashion parent category (allowsRent=false) does NOT show Rent option | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-15 | D1 fix — laptops (allowsRent=true) DOES show Sale and Rent options | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-16 | D1 fix — SERVICE category shows no Sale/Rent selector | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-17 | GET /listings/search?listingMode=RENT returns only RENT listings | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |
| UAT-E-18 | GET /listings/search?listingMode=INVALID → 400 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/listing-sale-rent.spec.ts` |

### H. Listing and discovery integration

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-H-01 | parent category feed filter includes child-category SALE and RENT fixtures exactly once | PASS | PASS | PASS | uat-discovery-run.log; `e2e/uat/discovery-integration.spec.ts` |
| UAT-H-02 | search category filter returns the same child-category fixtures | PASS | PASS | PASS | uat-discovery-run.log; `e2e/uat/discovery-integration.spec.ts` |
| UAT-H-03 | PRODUCT+RENT filter returns RENT items only | PASS | PASS | PASS | uat-discovery-run.log; `e2e/uat/discovery-integration.spec.ts` |
| UAT-H-04 | PRODUCT+SALE filter returns SALE items only | PASS | PASS | PASS | uat-discovery-run.log; `e2e/uat/discovery-integration.spec.ts` |
| UAT-H-05 | SERVICE filter returns service items with no Sale/Rent label | PASS | PASS | PASS | uat-discovery-run.log; `e2e/uat/discovery-integration.spec.ts` |
| UAT-H-06 | public store listing feed contains all UAT fixtures once | PASS | PASS | PASS | uat-discovery-run.log; `e2e/uat/discovery-integration.spec.ts` |
| UAT-H-07 | vendor dashboard listing list contains all UAT fixtures once | PASS | PASS | PASS | uat-discovery-run.log; `e2e/uat/discovery-integration.spec.ts` |
| UAT-H-08 | SERVICE subtree category filter includes the service fixture | PASS | PASS | PASS | uat-discovery-run.log; `e2e/uat/discovery-integration.spec.ts` |

**Result:** Sale/Rent API creation and editing, D1 parent-category UI behaviour, D2 SERVICE transition rejection, deprecated-category rejection and invalid mode filtering passed. The supplemental H suite verified category subtree filtering, SALE/RENT/SERVICE filters, public store feed and vendor dashboard listing visibility without duplicate fixture IDs.

---

## 9. Creator Results

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-F-01 | creator profile page loads publicly | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-02 | GET /creators/search?q= returns creators list | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-03 | GET /creators/:username returns creator profile | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-04 | GET /creators/:username/posts returns public posts | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-05 | authenticated shopper can follow a creator via API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-06 | authenticated shopper can unfollow a creator via API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-07 | guest cannot follow a creator — 401 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-08 | Following feed requires auth — 401 for guest via API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-09 | creator can access Creator Studio page | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-10 | authenticated non-creator sees creator activation surface | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-11 | creator can create, edit and delete a draft post | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-12 | non-creator cannot create a creator post via API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |
| UAT-F-13 | guest cannot create a creator post via API | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/creator-journey.spec.ts` |

**Result:** public creator profile/posts/search, follow/unfollow, feed authorization, Creator Studio access and draft post create/edit/delete passed. Real media upload/publish remains a manual founder check because it would write to the configured Cloudinary account.

---

## 10. Admin Results

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-G-01 | GET /categories/admin/tree without auth → 401 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |
| UAT-G-02 | GET /categories/admin/tree with vendor token (non-admin) → 403 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |
| UAT-G-03 | GET /categories/admin/tree with creator token (non-admin) → 403 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |
| UAT-G-04 | GET /categories/admin/tree with allThree token (non-admin) → 403 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |
| UAT-G-05 | POST /categories/admin without auth → 401 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |
| UAT-G-06 | PATCH /categories/admin/:id without auth → 401 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |
| UAT-G-07 | regular GET /categories does NOT include admin tree data for guests | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |
| UAT-G-08 | /admin/categories page redirects guest to login | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |
| UAT-G-09 | authorised admin can access the category tree API and admin page | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |
| UAT-G-10 | authorised admin can create, rename, deprecate and restore a test category — BLOCKED: no safe delete/rollback path in shared dev taxonomy | BLOCKED | BLOCKED | BLOCKED | uat-full-run.log; `e2e/uat/admin-journey.spec.ts` |

**Result:** guest → 401/redirect, authenticated non-admin → 403, authorised admin → 200/API and admin page access all passed. Deprecated categories are excluded from the public category response. `UAT-G-10` remains BLOCKED by design because no safe delete/rollback path exists for a dedicated test category in the shared dev taxonomy.

---

## 11. Authentication and Access Control Results

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-I-01 | POST /auth/login with valid credentials returns access token | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-02 | POST /auth/login with wrong password → 401 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-03 | POST /auth/login with non-existent email → 401 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-04 | POST /auth/register with duplicate email → 409 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-05 | POST /auth/register with duplicate username → 409 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-06 | login UI page loads and contains email/password fields | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-07 | /account/profile requires auth — guest redirected to login | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-08 | /listings/new requires auth — guest redirected to login | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-09 | /dashboard requires auth — guest redirected to login | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-10 | /creator requires auth — guest redirected to login | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-11 | redirect after login — next= param preserved | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-12 | authenticated user reaches /account/profile without redirect | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-13 | GET /users/me returns 401 without token | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-14 | GET /users/me returns 200 with valid token | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-15 | invalid JWT returns 401 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-16 | vendor-only endpoint returns 403 for shopper token | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-17 | creator-only endpoint returns 403 for shopper | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-18 | cross-vendor store update returns 403 or 404 | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-19 | GET /health returns 200 without auth (public endpoint) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |
| UAT-I-20 | session persistence — token from localStorage re-authenticates correctly | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/authentication-access.spec.ts` |

**Result:** registration/login/logout-equivalent session checks, duplicate email/username handling, protected-route redirects, invalid JWT rejection, vendor/creator/admin boundary checks and session persistence passed.

---

## 12. Responsive UAT Results

| Test ID | Description | Desktop 1440×900 | Tablet 768×1024 | Mobile 390×844 | Evidence |
|---|---|---:|---:|---:|---|
| UAT-J-01 | homepage has no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-02 | Search page has no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-03 | login page has no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-04 | register page has no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-05 | listing creation step 1 has no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-06 | listing category step has no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-07 | vendor dashboard has no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-08 | /sell (vendor onboarding) has no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-09 | main navigation is accessible at mobile viewport | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-10 | home page tabs (Window Shop etc.) are clickable at all viewports | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-11 | Search page category search input is accessible at all viewports | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-12 | listing detail page loads and is usable at all viewports | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-13 | homepage 320px — no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-14 | search 320px — no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-15 | login 320px — no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-16 | homepage 375px — no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-17 | search 375px — no horizontal overflow | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-18 | listing new 375px — no overflow (vendor) | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-19 | login form fields visible and not clipped at mobile | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-20 | register form fields visible and not clipped at mobile | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |
| UAT-J-21 | /admin/categories redirects guest cleanly at all viewports | PASS | PASS | PASS | uat-full-run.log; `e2e/uat/responsive-uat.spec.ts` |

Coverage included the configured desktop 1440×900, tablet 768×1024 and mobile 390×844 projects, plus explicit 320×720 and 375×812 overrides for homepage, search, auth forms and listing creation. No horizontal overflow or viewport clipping was detected in the automated checks.

---

## 13. Existing Regression Test Results

| Suite / command | Result | Evidence |
|---|---:|---|
| Frontend unit tests — `npm test` | **18 files / 167 tests passed** | `uat-frontend-vitest.log` |
| Backend unit tests — `cd backend && npm test -- --runInBand` | **18 suites / 406 tests passed** | `uat-backend-jest.log` |
| Frontend TypeScript — `npx tsc --noEmit` | **PASS, exit 0** | `uat-frontend-typecheck.log` |
| Backend TypeScript — `cd backend && npx tsc --noEmit` | **PASS, exit 0** | `uat-backend-typecheck.log` |
| UAT harness lint — `npx eslint e2e/uat e2e/global-setup.ts e2e/day4-batchA.spec.ts` | **PASS, exit 0** | `uat-eslint.log` |
| Selected existing e2e — `npx playwright test e2e/phase2-categories.spec.ts e2e/email-verification.spec.ts e2e/p0-data-protection.spec.ts e2e/day4-batchA.spec.ts --reporter=list --output=C:/Users/HP/AppData/Local/Temp/fynd-regression-e2e` | Initial run: **99 passed / 12 failed**, all 12 caused by the same test-harness selector collision | `uat-existing-regression-e2e.log` |
| Corrected existing regression — `npx playwright test e2e/day4-batchA.spec.ts --reporter=list --output=C:/Users/HP/AppData/Local/Temp/fynd-regression-day4-rerun` | **54 passed / 0 failed** | `uat-day4-batchA-rerun.log` |

Final regression coverage by test identity is therefore **111/111 device-level results passed**: 57 non-`day4-batchA` results from the first run plus all 54 `day4-batchA` results after the harness-only correction.

---

## 14. Defects and Observations

### Application defects

**None found in the final automated UAT or corrected regression evidence.**

### Observations / limitations

| ID | Severity | Area | Classification | Reproducible? | Evidence / recommended action |
|---|---|---|---|---|---|
| OBS-UAT-01 | Low | Test harness | Existing `day4-batchA` used a non-exact `Next` button selector; Next.js dev-tools exposed a second matching button, causing 12 strict-mode failures. | Yes, under `next dev` only | `uat-existing-regression-e2e.log`; corrected selector to `exact: true`; rerun passed 54/54. No app change required. |
| OBS-UAT-02 | Low | Local dev environment | Backend watch mode crashed once during an earlier UAT attempt (missing compiled DTO during incremental watch state). | Intermittent | Invalidated attempt was discarded; final run used `npm run build` + `node dist/main`. Monitor watch-mode stability on the OneDrive-synced tree. |
| OBS-UAT-03 | Low | Coverage limitation | Real creator/listing media upload and publish were not automated because Cloudinary is an external shared service whose environment safety could not be proven. | N/A | Manual founder checklist item; safe fixture media was used only for discovery-data validation. |
| OBS-UAT-04 | Low | Admin taxonomy safety | Admin create/rename/deprecate/restore workflow remains unexecuted because categories have no safe delete/rollback path. | N/A | `UAT-G-10` blocked; positive admin read/page access passed. Founder should test in a controlled environment if mutation UX must be signed off. |
| OBS-UAT-05 | Low | Known product limitation | Interests prompt suppression is per-device via localStorage. | Expected | Documented behaviour; backend interest persistence was verified independently. |
| OBS-UAT-06 | Low | Deferred product scope | Interests do not currently personalise ranking/feed ordering. | Expected | No ranking requirement was introduced; tests verify persistence and non-blocking browsing only. |

No screenshot or trace is presented as an application defect because the final automated UAT had zero failures. The only retained failure artifacts are the 12 pre-correction regression harness failures under `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\`; each directory contains `error-context.md`, `test-failed-1.png` and `trace.zip`:

- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-listing-wizard-fa2df-ted-store-on-draft-creation-desktop\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-listing-wizard-fa2df-ted-store-on-draft-creation-tablet\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-listing-wizard-fa2df-ted-store-on-draft-creation-mobile\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-stale-persiste-a1984--error-—-no-silent-fallback-desktop\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-stale-persiste-a1984--error-—-no-silent-fallback-tablet\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-stale-persiste-a1984--error-—-no-silent-fallback-mobile\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-Next-button-wo-d881c-a-normal-click-—-VIDEO-flow-desktop\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-Next-button-wo-d881c-a-normal-click-—-VIDEO-flow-tablet\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-Next-button-wo-d881c-a-normal-click-—-VIDEO-flow-mobile\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-Next-button-wo-83eb0-a-normal-click-—-IMAGE-flow-desktop\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-Next-button-wo-83eb0-a-normal-click-—-IMAGE-flow-tablet\`
- `C:\Users\HP\AppData\Local\Temp\fynd-regression-e2e\day4-batchA-Next-button-wo-83eb0-a-normal-click-—-IMAGE-flow-mobile\`

---

## 15. Manual Founder Checklist

The following require human judgement and are **NOT RUN / MANUAL**, not passed by automation:

- [ ] Is the navigation understandable to a first-time shopper?
- [ ] Can categories be discovered without prior product knowledge?
- [ ] Are For Sale / For Rent choices clear at every supported step?
- [ ] Does vendor/store onboarding feel understandable end-to-end?
- [ ] Are validation messages helpful and non-technical?
- [ ] Are empty, loading and error states meaningful?
- [ ] Does the app feel consistent across small mobile, tablet and desktop?
- [ ] Do real image and video uploads render correctly in listings and creator posts?
- [ ] Does Creator Studio publishing feel complete and recoverable?
- [ ] Does the admin category-management experience make sense?
- [ ] Are dropdowns, modals, bottom sheets and keyboard interactions usable?
- [ ] Does feed merging/rendering ever show the same listing twice in real use?

---

## 16. Outstanding Risks

1. **Media upload/publish path:** automated coverage stops at draft/API boundaries and deterministic discovery fixtures; real Cloudinary upload, transcoding/playback and publish UX need founder verification.
2. **Admin mutation workflow:** positive access is proven, but create/rename/deprecate/restore was not exercised against a safely disposable category.
3. **Local dev watch instability:** one backend watch-mode crash occurred during testing; production build/runtime was not implicated, but it can invalidate long local UAT runs.
4. **Human UX judgement:** copy clarity, visual polish, media rendering, loading/error states and admin usability cannot be certified by DOM/API assertions alone.
5. **Residual UAT data:** clearly named test accounts/stores/listings remain in the local development database; no production data was touched.

---

## 17. Final UAT Recommendation

**READY WITH MINOR ACCEPTED ISSUES**

Rationale:

- All critical automated journeys passed across desktop, tablet and mobile.
- D1, D2 and D3 were revalidated after hardening.
- Guest/authenticated/vendor/creator/admin access boundaries behaved correctly.
- Category browsing/filtering, store onboarding, Sale/Rent creation/editing and discovery consistency were exercised.
- No application defect was found in the final evidence.

This is **not** a declaration that Phase 2 is administratively closed: the founder must complete the manual checklist and explicitly accept the media-upload and admin-mutation coverage boundaries before closure.

---

## Commands Executed (final evidence)

```bash
# Backend stabilisation / local-only admin UAT environment
cd backend && npm run build
cd backend && ADMIN_EMAILS=pw_admin@e2e.test node dist/main

# Dedicated UAT — primary suite
npx playwright test e2e/uat/ --reporter=list --output=C:/Users/HP/AppData/Local/Temp/fynd-uat-final > uat-full-run.log 2>&1
# Result: 426 passed, 3 skipped/blocked, 0 failed (11.2m)

# Dedicated UAT — supplemental discovery integration
npx playwright test e2e/uat/discovery-integration.spec.ts --reporter=list --output=C:/Users/HP/AppData/Local/Temp/fynd-uat-discovery > uat-discovery-run.log 2>&1
# Result: 24 passed, 0 failed

# Combined dedicated UAT result: 450 passed, 3 blocked, 0 failed

# Existing regression suites
npx playwright test e2e/phase2-categories.spec.ts e2e/email-verification.spec.ts e2e/p0-data-protection.spec.ts e2e/day4-batchA.spec.ts --reporter=list --output=C:/Users/HP/AppData/Local/Temp/fynd-regression-e2e > uat-existing-regression-e2e.log 2>&1
npx playwright test e2e/day4-batchA.spec.ts --reporter=list --output=C:/Users/HP/AppData/Local/Temp/fynd-regression-day4-rerun > uat-day4-batchA-rerun.log 2>&1

# Unit/type/lint regression
npm test > uat-frontend-vitest.log 2>&1
cd backend && npm test -- --runInBand > ../uat-backend-jest.log 2>&1
npx tsc --noEmit > uat-frontend-typecheck.log 2>&1
cd backend && npx tsc --noEmit > ../uat-backend-typecheck.log 2>&1
npx eslint e2e/uat e2e/global-setup.ts e2e/day4-batchA.spec.ts > uat-eslint.log 2>&1
```

## Safety Confirmation

- No application source fixes were implemented during UAT.
- No schema changes, migrations or seeds were run.
- No production configuration was changed; `ADMIN_EMAILS` was set only on the local UAT backend process.
- No commits, pushes, merges or deployments were performed.
- No production accounts or real customer data were used.
