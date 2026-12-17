# FYND Phase 2 Hardening Report — D1, D2, D3

**Date:** 14 December 2026  
**Branch:** `master` (HEAD 3674b25, uncommitted changes)  
**Status:** All three defects fixed, all test suites green.

---

## Summary

Three defects identified in the Phase 2 Final Integration QA were resolved in this hardening pass.

| ID | Severity | Defect | Resolution |
|----|----------|--------|------------|
| D1 | Medium | Sale/Rent UI offered RENT for PRODUCT parent categories with `allowsRent=false` because frontend used subtree-aggregated `modes` | Added `categoryOwnAllowsRent()` helper using `category.allowsRent` only; applied to `ListingCategoryStep` and `ListingEditor` |
| D2 | Low | PATCH listing silently coerced `listingMode` RENT→SALE when type changed to SERVICE | Removed the pre-coercion; `assertListingMode` now receives the real next mode and rejects SERVICE+RENT with 400 |
| D3 | Low | Store `assertCategoryExists` / `assertCategoriesExist` validated existence but not deprecated status | Added `deprecated: true` check to all three category validators in `VendorsService` |

No production migrations, seeds, commits, pushes or deployments were performed.

---

## Files Modified

### Backend

| File | Change |
|------|--------|
| `backend/src/modules/listings/listings.service.ts` | Removed SERVICE coercion before `assertListingMode` (D2) |
| `backend/src/modules/listings/listings.service.spec.ts` | Added `update — RENT-to-SERVICE must be rejected (D2)` describe block (5 tests) |
| `backend/src/modules/vendors/vendors.service.ts` | Added `deprecated` check to `assertCategoryExists`, `assertCategoryExistsTx`, `assertCategoriesExist` (D3) |
| `backend/src/modules/vendors/vendors.service.spec.ts` | Added `store category assignment — deprecated categories rejected (D3)` describe block (6 tests) |

### Frontend

| File | Change |
|------|--------|
| `src/lib/categories.ts` | Added `categoryOwnAllowsRent(category)` exported helper (D1) |
| `src/lib/categories.test.ts` | Added `categoryOwnAllowsRent` describe block (5 tests) (D1) |
| `src/components/listings/ListingCategoryStep.tsx` | `pick()` uses `categoryOwnAllowsRent(leaf)` instead of `leaf.modes?.includes("RENT")` (D1) |
| `src/components/dashboard/ListingEditor.tsx` | `categoryAllowsRent` and category `onChange` both use `categoryOwnAllowsRent(...)` (D1) |

---

## Detailed Fix Notes

### D1 — `categoryOwnAllowsRent` helper

The root cause was in both `ListingCategoryStep.tsx` and `ListingEditor.tsx`: rent eligibility was determined by `node.modes?.includes("RENT")`. Because `modes` is subtree-aggregated, a PRODUCT parent with `allowsRent=false` but rent-capable children (e.g. `fashion`, `womens-clothing`, `shoes-footwear`) would show the "For rent" option. Backend correctly rejected the submission.

Fix: exported `categoryOwnAllowsRent(cat)` from `src/lib/categories.ts`. It returns `cat.allowsRent ?? false` for PRODUCT categories and `false` for SERVICE (and null/undefined). Both components now use this helper.

### D2 — PATCH listing RENT→SERVICE coercion

The old update path in `listings.service.ts` pre-substituted `ListingMode.SALE` when `nextType === SERVICE` before calling `assertListingMode`, bypassing the rejection. The fix removes that substitution: `nextListingMode` is now always `dto.listingMode ?? current.listingMode ?? SALE`. `assertListingMode` sees the real mode and throws `400 "Service listings cannot be offered for rent"` as expected.

Consequence: a client that holds a RENT listing and updates `type` to SERVICE must also set `listingMode: "SALE"` in the same PATCH. This is consistent with the create-path behaviour and surfaces the state clearly.

### D3 — Deprecated category gate in store validators

Three private methods in `VendorsService` now select and check `deprecated`:

- `assertCategoryExists` — single-category check (primary category for `createStore`, `updateStore`, onboarding draft)
- `assertCategoryExistsTx` — same, inside a transaction (onboarding completion)
- `assertCategoriesExist` — batch check for secondary categories; collects all deprecated IDs and names them in the error message

Historical store records with deprecated categories remain readable: none of the read paths (`getMyStore`, `getMyVendor`, `publicStore`) call these validators.

---

## Tests Added

### Backend Jest (`backend/src/modules/listings/listings.service.spec.ts`) — 5 new tests

```
update — RENT-to-SERVICE must be rejected (D2)
  ✓ rejects RENT when type is changed to SERVICE and listingMode=RENT is explicit
  ✓ rejects RENT when type is changed to SERVICE and listingMode is omitted (inherits current RENT)
  ✓ accepts SERVICE+SALE when both are provided explicitly
  ✓ accepts retaining PRODUCT+RENT when category is still rentable and mode unchanged
  ✓ rejects switching to a non-rentable category while mode is RENT
```

### Backend Jest (`backend/src/modules/vendors/vendors.service.spec.ts`) — 6 new tests

```
store category assignment — deprecated categories rejected (D3)
  ✓ createStore rejects a deprecated primary category
  ✓ createStore rejects a deprecated secondary category
  ✓ updateStore rejects a deprecated primary category
  ✓ updateStore rejects a deprecated secondary category
  ✓ createStore accepts valid non-deprecated categories
  ✓ getMyStore returns a store that holds a now-deprecated category (historical reference)
```

### Frontend Vitest (`src/lib/categories.test.ts`) — 5 new tests

```
categoryOwnAllowsRent
  ✓ returns true for a PRODUCT leaf with allowsRent=true
  ✓ returns false for a PRODUCT parent with allowsRent=false but rent modes in subtree (D1 regression)
  ✓ returns false for a PRODUCT category without allowsRent set
  ✓ returns false for a SERVICE category regardless of allowsRent
  ✓ returns false for null/undefined
```

---

## Test Commands and Results

```
# Backend (all suites)
cd backend && npx jest --forceExit
→ 15 suites, 383/383 PASS  (was 372; +11 new)

# Frontend (all suites)
npx vitest run
→ 18 files, 167/167 PASS  (was 162; +5 new)

# Frontend TypeScript
npx tsc --noEmit
→ exit 0, no errors

# Backend TypeScript
cd backend && npx tsc --noEmit
→ exit 0, no errors

# ESLint (affected frontend files)
npx eslint src/lib/categories.ts src/lib/categories.test.ts \
  src/components/listings/ListingCategoryStep.tsx \
  src/components/dashboard/ListingEditor.tsx
→ exit 0, 0 errors, 0 warnings

# Playwright (Phase 2 integration)
npx playwright test e2e/phase2-categories.spec.ts --reporter=line
→ 12/12 PASS (desktop, tablet, mobile)
```

---

## Remaining Defects / Limitations

None introduced by this hardening pass. The following pre-existing items from the original QA report remain deferred (unchanged):

- **OBS-1** Backend dev-server crash (once, cause unknown) — monitor.
- **OBS-2** `allowsRent` count is 49, not the stale 46 in the original report — no defect.
- **OBS-3** Interests prompt uses `localStorage` per-device — known, documented.
- Feed personalization from shopper interests not implemented — deferred to a later phase.
- Price/condition filters not in Phase 2 scope — product decision needed.

---

## Working Tree

All changes are **uncommitted**. The working tree contains 63 modified/untracked paths from both Phase 2 implementation windows plus this hardening pass. No commits, pushes, merges or deployments were performed.

**Phase 2 overall status: READY FOR MANUAL UAT.**
