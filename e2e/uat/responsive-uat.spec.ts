/**
 * UAT — J. Responsive UAT
 *
 * Verifies layout integrity across the five required viewport sizes.
 * Tests run under the existing desktop/tablet/mobile viewport projects
 * plus additional explicit viewport overrides for 320 and 375.
 *
 * UAT-J-01 through UAT-J-21
 *
 * Overflow check: a page fails if document.body.scrollWidth > window.innerWidth
 * (indicates unintended horizontal overflow).
 */
import { test, expect, type Page } from "@playwright/test";
import { authedPage, loadFixtures, BASE, api } from "./helpers";

const fx = loadFixtures();

/** Returns the horizontal overflow in px (positive = overflow present). */
async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
}

/** Navigate to a page and assert no horizontal overflow. */
async function checkNoOverflow(page: Page, path: string) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  const overflow = await horizontalOverflow(page);
  expect(overflow, `horizontal overflow of ${overflow}px on ${path}`).toBeLessThanOrEqual(0);
}

// ── Core pages at all viewport projects ──────────────────────────────────────
// These run under desktop (1440), tablet (768), and mobile (390) projects.

test.describe("UAT-J: Responsive — Core pages", () => {
  test("UAT-J-01: homepage has no horizontal overflow", async ({ page }) => {
    await checkNoOverflow(page, "/");
  });

  test("UAT-J-02: Search page has no horizontal overflow", async ({ page }) => {
    await checkNoOverflow(page, "/search");
  });

  test("UAT-J-03: login page has no horizontal overflow", async ({ page }) => {
    await checkNoOverflow(page, "/login");
  });

  test("UAT-J-04: register page has no horizontal overflow", async ({ page }) => {
    await checkNoOverflow(page, "/register");
  });

  test("UAT-J-05: listing creation step 1 has no horizontal overflow", async ({ page }) => {
    await authedPage(page, fx.vendor.token);
    await checkNoOverflow(page, "/listings/new");
  });

  test("UAT-J-06: listing category step has no horizontal overflow", async ({ page }) => {
    await authedPage(page, fx.vendor.token);
    // Navigate through the wizard to reach the category step
    await page.goto(`${BASE}/listings/new`, { waitUntil: "networkidle" });
    const productBtn = page.getByRole("radio", { name: /Product/i });
    if (await productBtn.count() > 0) {
      await productBtn.click();
      const nextBtn = page.getByRole("button", { name: "Next", exact: true });
      if (await nextBtn.count() > 0) {
        await nextBtn.click();
        await page.waitForURL(/\/listings\/new\/category/, { timeout: 5000 });
      }
    }
    const overflow = await horizontalOverflow(page);
    expect(overflow, `category step overflow of ${overflow}px`).toBeLessThanOrEqual(0);
  });

  test("UAT-J-07: vendor dashboard has no horizontal overflow", async ({ page }) => {
    await authedPage(page, fx.vendor.token);
    await checkNoOverflow(page, "/dashboard");
  });

  test("UAT-J-08: /sell (vendor onboarding) has no horizontal overflow", async ({ page }) => {
    await authedPage(page, fx.vendor.token);
    await checkNoOverflow(page, "/sell");
  });
});

// ── Navigation accessibility ──────────────────────────────────────────────────

test.describe("UAT-J: Responsive — Navigation", () => {
  test("UAT-J-09: main navigation is accessible at mobile viewport", async ({ page }) => {
    await page.goto(BASE, { waitUntil: "networkidle" });
    // At least one nav element should be visible
    const nav = page.locator("nav").first();
    await expect(nav).toBeVisible({ timeout: 5000 });
  });

  test("UAT-J-10: home page tabs (Window Shop etc.) are clickable at all viewports", async ({ page }) => {
    await page.goto(BASE, { waitUntil: "networkidle" });
    const tab = page.getByRole("button", { name: /Window Shop/i }).first();
    await expect(tab).toBeVisible({ timeout: 5000 });
    await expect(tab).toBeEnabled();
  });

  test("UAT-J-11: Search page category search input is accessible at all viewports", async ({ page }) => {
    await page.goto(`${BASE}/search`, { waitUntil: "networkidle" });
    const searchInput = page.getByLabel("Search categories", { exact: true });
    await expect(searchInput).toBeVisible({ timeout: 5000 });
    // Input must be within the viewport (not clipped)
    const box = await searchInput.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0);
    }
  });

  test("UAT-J-12: listing detail page loads and is usable at all viewports", async ({ page }) => {
    const feed = await api("GET", "/listings/feed?limit=1");
    const slug = feed.body?.items?.[0]?.slug;
    test.skip(!slug, "no listing in feed");
    await page.goto(`${BASE}/listings/${slug}`, { waitUntil: "networkidle" });
    const overflow = await horizontalOverflow(page);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

// ── Small mobile specific — 320px wide ───────────────────────────────────────
// Use explicit viewport to cover the smallest required size.

test.describe("UAT-J: Responsive — Small mobile 320px", () => {
  test.use({ viewport: { width: 320, height: 720 } });

  test("UAT-J-13: homepage 320px — no horizontal overflow", async ({ page }) => {
    await checkNoOverflow(page, "/");
  });

  test("UAT-J-14: search 320px — no horizontal overflow", async ({ page }) => {
    await checkNoOverflow(page, "/search");
  });

  test("UAT-J-15: login 320px — no horizontal overflow", async ({ page }) => {
    await checkNoOverflow(page, "/login");
  });
});

// ── Standard mobile 375px ────────────────────────────────────────────────────

test.describe("UAT-J: Responsive — Standard mobile 375px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("UAT-J-16: homepage 375px — no horizontal overflow", async ({ page }) => {
    await checkNoOverflow(page, "/");
  });

  test("UAT-J-17: search 375px — no horizontal overflow", async ({ page }) => {
    await checkNoOverflow(page, "/search");
  });

  test("UAT-J-18: listing new 375px — no overflow (vendor)", async ({ page }) => {
    await authedPage(page, fx.vendor.token);
    await checkNoOverflow(page, "/listings/new");
  });
});

// ── Forms fit within viewport ─────────────────────────────────────────────────

test.describe("UAT-J: Responsive — Form usability", () => {
  test("UAT-J-19: login form fields visible and not clipped at mobile", async ({ page }) => {
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    const emailField = page.getByRole("textbox", { name: /email/i });
    await expect(emailField).toBeVisible();
    const box = await emailField.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const vp = page.viewportSize();
      if (vp) {
        expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
      }
    }
  });

  test("UAT-J-20: register form fields visible and not clipped at mobile", async ({ page }) => {
    await page.goto(`${BASE}/register`, { waitUntil: "networkidle" });
    const overflow = await horizontalOverflow(page);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

// ── Admin page ────────────────────────────────────────────────────────────────

test.describe("UAT-J: Responsive — Admin page (redirected guest)", () => {
  test("UAT-J-21: /admin/categories redirects guest cleanly at all viewports", async ({ page }) => {
    await page.goto(`${BASE}/admin/categories`, { waitUntil: "networkidle" });
    // Redirected to login — login page should not overflow
    const overflow = await horizontalOverflow(page);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
