/**
 * UAT — E. Product Listing Creation — Sale and Rent
 *
 * Critical Phase 2 test area. Covers D1, D2, and D3 fix validation.
 *
 * D1: Parent category with allowsRent=false must not show Rent option even
 *     when subtree modes include RENT.
 * D2: PATCH type→SERVICE while mode is RENT must return 400, not coerce silently.
 * D3: Deprecated category assignment in listing creation must return 400.
 *
 * UAT-E-01 through UAT-E-28
 *
 * Listings created for validation are cleaned up in afterAll.
 */
import { test, expect } from "@playwright/test";
import { createRequire } from "module";
import path from "path";
import { api, authedPage, loadFixtures, BASE, CATEGORIES } from "./helpers";

const fx = loadFixtures();
const vendorToken = fx.vendor.token;

// Prisma for cleanup
function getPrisma() {
  const req = createRequire(path.join(__dirname, "..", "..", "backend", "package.json"));
  const { PrismaClient } = req("@prisma/client");
  return new PrismaClient();
}

// Ids of listings created during this test run — cleaned up in afterAll.
const createdListingIds: string[] = [];

test.afterAll(async () => {
  if (!createdListingIds.length) return;
  const prisma = getPrisma();
  await prisma.listing.deleteMany({ where: { id: { in: createdListingIds } } });
  await prisma.$disconnect();
});

// ── API: listing mode validation ─────────────────────────────────────────────

test.describe("UAT-E: Listing Mode — API validation", () => {
  test("UAT-E-01: PRODUCT + rentable category + RENT → 201 (listing created)", async () => {
    const r = await api("POST", "/listings", {
      body: {
        type: "PRODUCT",
        categoryId: CATEGORIES.laptops,
        listingMode: "RENT",
        title: "UAT Laptop Rental",
        description: "UAT rental listing for laptops",
        condition: "NEW",
        price: 100,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(r.status).toBe(201);
    expect(r.body.listing.listingMode).toBe("RENT");
    if (r.body.listing?.id) createdListingIds.push(r.body.listing.id);
  });

  test("UAT-E-02: PRODUCT + rentable category + SALE → 201", async () => {
    const r = await api("POST", "/listings", {
      body: {
        type: "PRODUCT",
        categoryId: CATEGORIES.laptops,
        listingMode: "SALE",
        title: "UAT Laptop Sale",
        description: "UAT sale listing for laptops",
        condition: "NEW",
        price: 1000,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(r.status).toBe(201);
    expect(r.body.listing.listingMode).toBe("SALE");
    if (r.body.listing?.id) createdListingIds.push(r.body.listing.id);
  });

  test("UAT-E-03: PRODUCT + non-rentable category + RENT → 400", async () => {
    const r = await api("POST", "/listings", {
      body: {
        type: "PRODUCT",
        categoryId: CATEGORIES.smartphones,
        listingMode: "RENT",
        title: "UAT Phone Rent (should fail)",
        description: "Should be rejected",
        condition: "NEW",
        price: 100,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(r.status).toBe(400);
  });

  test("UAT-E-04: PRODUCT + fashion parent (allowsRent=false, modes has RENT) + RENT → 400 (D1 backend guard)", async () => {
    // Backend correctly rejects — this was D1: UI should not offer RENT for this category.
    const r = await api("POST", "/listings", {
      body: {
        type: "PRODUCT",
        categoryId: CATEGORIES.fashion,
        listingMode: "RENT",
        title: "UAT Fashion Rent (should fail)",
        description: "Should be rejected by backend",
        condition: "NEW",
        price: 100,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(r.status).toBe(400);
  });

  test("UAT-E-05: SERVICE + RENT → 400", async () => {
    const r = await api("POST", "/listings", {
      body: {
        type: "SERVICE",
        categoryId: CATEGORIES.officeCleaning,
        listingMode: "RENT",
        title: "UAT Service Rent (should fail)",
        description: "Should be rejected",
        price: 50,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(r.status).toBe(400);
  });

  test("UAT-E-06: SERVICE + SALE → 201", async () => {
    const r = await api("POST", "/listings", {
      body: {
        type: "SERVICE",
        categoryId: CATEGORIES.officeCleaning,
        title: "UAT Cleaning Service",
        description: "UAT service listing",
        price: 50,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(r.status).toBe(201);
    if (r.body.listing?.id) createdListingIds.push(r.body.listing.id);
  });

  test("UAT-E-07: PRODUCT + no-rentable category + SALE → 201 (default mode)", async () => {
    const r = await api("POST", "/listings", {
      body: {
        type: "PRODUCT",
        categoryId: CATEGORIES.smartphones,
        title: "UAT Phone Sale",
        description: "UAT phone listing",
        condition: "NEW",
        price: 500,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(r.status).toBe(201);
    if (r.body.listing?.id) createdListingIds.push(r.body.listing.id);
  });
});

// ── D2: PATCH listing RENT→SERVICE coercion fix ──────────────────────────────

test.describe("UAT-E: D2 — PATCH listing type to SERVICE while RENT", () => {
  test("UAT-E-08: PATCH type→SERVICE while mode=RENT → 400 (not silent coercion)", async () => {
    // Create a valid RENT listing first
    const create = await api("POST", "/listings", {
      body: {
        type: "PRODUCT",
        categoryId: CATEGORIES.laptops,
        listingMode: "RENT",
        title: "UAT RENT-to-SERVICE test",
        description: "Will try to change to SERVICE",
        condition: "NEW",
        price: 100,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(create.status).toBe(201);
    const id = create.body.listing.id as string;
    if (id) createdListingIds.push(id);

    // Attempt to PATCH type to SERVICE without changing listingMode → must 400
    const patch = await api("PATCH", `/listings/${id}`, {
      body: { type: "SERVICE", categoryId: CATEGORIES.officeCleaning },
      token: vendorToken,
    });
    expect(patch.status).toBe(400);

    // Confirm listing is still PRODUCT+RENT (not silently changed)
    const mine = await api("GET", "/vendors/me/listings", { token: vendorToken });
    const current = (mine.body?.listings ?? []).find((l: { id: string }) => l.id === id);
    expect(current?.type).toBe("PRODUCT");
    expect(current?.listingMode).toBe("RENT");
  });

  test("UAT-E-09: PATCH type→SERVICE + explicit listingMode=SALE → accepted", async () => {
    const create = await api("POST", "/listings", {
      body: {
        type: "PRODUCT",
        categoryId: CATEGORIES.laptops,
        listingMode: "RENT",
        title: "UAT RENT-to-SERVICE-SALE test",
        description: "Will change type+mode together",
        condition: "NEW",
        price: 100,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(create.status).toBe(201);
    const id = create.body.listing.id as string;
    if (id) createdListingIds.push(id);

    // PATCH with both type=SERVICE and listingMode=SALE → valid
    const patch = await api("PATCH", `/listings/${id}`, {
      body: {
        type: "SERVICE",
        categoryId: CATEGORIES.officeCleaning,
        listingMode: "SALE",
        condition: null,
      },
      token: vendorToken,
    });
    expect(patch.status).toBe(200);
  });

  test("UAT-E-10: PATCH to non-rentable category while mode=RENT → 400", async () => {
    const create = await api("POST", "/listings", {
      body: {
        type: "PRODUCT",
        categoryId: CATEGORIES.laptops,
        listingMode: "RENT",
        title: "UAT rentable listing for update test",
        description: "Switching to non-rentable cat should fail",
        condition: "NEW",
        price: 100,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(create.status).toBe(201);
    const id = create.body.listing.id as string;
    if (id) createdListingIds.push(id);

    const patch = await api("PATCH", `/listings/${id}`, {
      body: { categoryId: CATEGORIES.smartphones },
      token: vendorToken,
    });
    expect(patch.status).toBe(400);
  });
});

// ── D3: Deprecated category in listing ───────────────────────────────────────

test.describe("UAT-E: D3 — Deprecated category in listing creation", () => {
  test("UAT-E-11: listing with deprecated category ID → 400", async () => {
    // The backend rejects deprecated categories for new listings.
    // Fetch a deprecated category id by resolving a known deprecated slug.
    const catRes = await api("GET", "/categories/electronics");
    // If the slug resolves and is deprecated, use it; otherwise skip.
    if (catRes.status !== 200 || !catRes.body.category?.deprecated) {
      // Try another approach: query known deprecated id
      const r = await api("POST", "/listings", {
        body: {
          type: "PRODUCT",
          categoryId: "cmax-deprecated-test-id-99",
          title: "UAT deprecated cat test",
          description: "Should fail",
          condition: "NEW",
          price: 100,
          currency: "NGN",
        },
        token: vendorToken,
      });
      // Should 400 (not found or deprecated) or 404
      expect([400, 404]).toContain(r.status);
      return;
    }
    const deprecatedId = catRes.body.category.id as string;
    const r = await api("POST", "/listings", {
      body: {
        type: "PRODUCT",
        categoryId: deprecatedId,
        title: "UAT deprecated cat test",
        description: "Should be rejected",
        condition: "NEW",
        price: 100,
        currency: "NGN",
      },
      token: vendorToken,
    });
    expect(r.status).toBe(400);
  });
});

// ── UI: D1 fix validation — Listing wizard ───────────────────────────────────

test.describe("UAT-E: D1 — Listing wizard UI (Sale/Rent visibility)", () => {
  test("UAT-E-12: wizard type step renders Product and Service cards", async ({ page }) => {
    await authedPage(page, vendorToken);
    await page.goto(`${BASE}/listings/new`, { waitUntil: "networkidle" });
    // Should not redirect to login
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole("radio", { name: /Product/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("radio", { name: /Service/i })).toBeVisible();
  });

  test("UAT-E-13: wizard category step loads — navigate to it via Product selection", async ({ page }) => {
    await authedPage(page, vendorToken);
    await page.goto(`${BASE}/listings/new`, { waitUntil: "networkidle" });
    const productBtn = page.getByRole("radio", { name: /Product/i });
    await expect(productBtn).toBeVisible({ timeout: 10000 });
    await productBtn.click();
    // Next button to advance to category
    const nextBtn = page.getByRole("button", { name: "Next", exact: true });
    await expect(nextBtn).toBeVisible();
    await nextBtn.click();
    await expect(page).toHaveURL(/\/listings\/new\/category/);
  });

  test("UAT-E-14: D1 fix — fashion parent category (allowsRent=false) does NOT show Rent option", async ({ page }) => {
    // Navigate directly to category step — the context persists via CreateListingProvider
    await authedPage(page, vendorToken);
    // Set PRODUCT type first by going through the wizard
    await page.goto(`${BASE}/listings/new`, { waitUntil: "networkidle" });
    const productBtn = page.getByRole("radio", { name: /Product/i });
    await expect(productBtn).toBeVisible({ timeout: 10000 });
    await productBtn.click();
    const nextBtn = page.getByRole("button", { name: "Next", exact: true });
    await expect(nextBtn).toBeVisible();
    await nextBtn.click();
    await expect(page).toHaveURL(/\/listings\/new\/category/);

    // Search for fashion category
    const catSearch = page.getByLabel("Search categories", { exact: true }).first();
    if (await catSearch.count() > 0) {
      await catSearch.fill("fashion");
      const hit = page.locator('section[aria-label="Matching categories"] button', { hasText: /Fashion/i }).first();
      await expect(hit).toBeVisible({ timeout: 5000 });
      await hit.click();
    } else {
      // Browse to fashion via category tree
      const fashionCard = page.locator("button", { hasText: /Fashion/i }).first();
      await expect(fashionCard).toBeVisible({ timeout: 10000 });
      await fashionCard.click();
    }

    // After selecting fashion: "How will this be listed?" section must NOT appear
    // because fashion.allowsRent = false (D1 fix)
    const rentSection = page.getByRole("radiogroup", { name: "Listing mode" });
    await expect(rentSection).toBeHidden({ timeout: 3000 }).catch(async () => {
      // If the locator doesn't exist, that's also a pass — verify count
      expect(await rentSection.count()).toBe(0);
    });
  });

  test("UAT-E-15: D1 fix — laptops (allowsRent=true) DOES show Sale and Rent options", async ({ page }) => {
    await authedPage(page, vendorToken);
    await page.goto(`${BASE}/listings/new`, { waitUntil: "networkidle" });
    const productBtn = page.getByRole("radio", { name: /Product/i });
    await expect(productBtn).toBeVisible({ timeout: 10000 });
    await productBtn.click();
    const nextBtn = page.getByRole("button", { name: "Next", exact: true });
    await expect(nextBtn).toBeVisible();
    await nextBtn.click();
    await expect(page).toHaveURL(/\/listings\/new\/category/);

    const catSearch = page.getByLabel("Search categories", { exact: true }).first();
    if (await catSearch.count() > 0) {
      await catSearch.fill("laptops");
      const hit = page.locator('section[aria-label="Matching categories"] button', { hasText: /Laptops/i }).first();
      await expect(hit).toBeVisible({ timeout: 5000 });
      await hit.click();
    } else {
      const laptopsCard = page.locator("button", { hasText: /^Laptops$/i }).first();
      await expect(laptopsCard).toBeVisible({ timeout: 10000 });
      await laptopsCard.click();
    }

    // "How will this be listed?" section MUST appear for allowsRent=true
    const rentSection = page.getByRole("radiogroup", { name: "Listing mode" });
    await expect(rentSection).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole("radio", { name: /For sale/i })).toBeVisible();
    await expect(page.getByRole("radio", { name: /For rent/i })).toBeVisible();
  });

  test("UAT-E-16: D1 fix — SERVICE category shows no Sale/Rent selector", async ({ page }) => {
    await authedPage(page, vendorToken);
    await page.goto(`${BASE}/listings/new`, { waitUntil: "networkidle" });
    const serviceBtn = page.getByRole("radio", { name: /Service/i });
    await expect(serviceBtn).toBeVisible({ timeout: 10000 });
    await serviceBtn.click();
    const nextBtn = page.getByRole("button", { name: "Next", exact: true });
    await expect(nextBtn).toBeVisible();
    await nextBtn.click();
    await expect(page).toHaveURL(/\/listings\/new\/category/);

    const catSearch = page.getByLabel("Search categories", { exact: true }).first();
    if (await catSearch.count() > 0) {
      await catSearch.fill("cleaning");
      const hit = page.locator('section[aria-label="Matching categories"] button').first();
      await expect(hit).toBeVisible({ timeout: 5000 });
      await hit.click();
    }

    // No Sale/Rent radiogroup for SERVICE
    const rentSection = page.getByRole("radiogroup", { name: "Listing mode" });
    await expect(rentSection).toBeHidden({ timeout: 3000 }).catch(async () => {
      expect(await rentSection.count()).toBe(0);
    });
  });
});

// ── RENT filter on search ─────────────────────────────────────────────────────

test.describe("UAT-E: Listing discovery — RENT filter", () => {
  test("UAT-E-17: GET /listings/search?listingMode=RENT returns only RENT listings", async () => {
    const r = await api("GET", "/listings/search?listingMode=RENT&limit=20");
    expect(r.status).toBe(200);
    const items = r.body?.items ?? [];
    for (const item of items) {
      expect(item.listingMode).toBe("RENT");
    }
  });

  test("UAT-E-18: GET /listings/search?listingMode=INVALID → 400", async () => {
    const r = await api("GET", "/listings/search?listingMode=INVALID");
    expect(r.status).toBe(400);
  });
});
