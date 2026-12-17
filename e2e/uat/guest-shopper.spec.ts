/**
 * UAT — A. Guest Shopper Journey
 *
 * Verifies that unauthenticated visitors can browse public content and
 * that restricted interactions show the sign-in prompt without executing
 * the action.
 *
 * UAT-A-01 through UAT-A-14
 */
import { test, expect } from "@playwright/test";
import { api, BASE } from "./helpers";

// ── Public browsing ──────────────────────────────────────────────────────────

test.describe("UAT-A: Guest Shopper — Public browsing", () => {
  test("UAT-A-01: homepage loads and Window Shop feed is visible", async ({ page }) => {
    await page.goto(BASE, { waitUntil: "networkidle" });
    // Main nav + feed surface
    await expect(page.locator("body")).toBeVisible();
    // At least one tab (Window Shop / Nearby / Following) should exist
    const tabs = page.getByRole("button", { name: /Window Shop|Nearby|Following/i });
    await expect(tabs.first()).toBeVisible();
  });

  test("UAT-A-02: Search page loads idle Browse-categories state", async ({ page }) => {
    await page.goto(`${BASE}/search`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Browse categories/i })).toBeVisible();
  });

  test("UAT-A-03: category browsing — drill into first branch and back-navigate", async ({ page }) => {
    await page.goto(`${BASE}/search`, { waitUntil: "networkidle" });
    const firstBranch = page
      .locator('ul[aria-label="All categories"] li')
      .filter({ has: page.getByRole("button", { name: "All", exact: true }) })
      .first();
    await expect(firstBranch).toBeVisible({ timeout: 15000 });
    await firstBranch.getByRole("button").first().click();
    await expect(page.locator("button", { hasText: "Back" }).first()).toBeVisible();
  });

  test("UAT-A-04: public listing detail page loads for guests", async ({ page }) => {
    // Find any published listing slug
    const feed = await api("GET", "/listings/feed?limit=1");
    const slug = feed.body?.items?.[0]?.slug;
    test.skip(!slug, "no published listing in feed");
    await page.goto(`${BASE}/listings/${slug}`, { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toBeVisible();
  });

  test("UAT-A-05: public search works for guests", async ({ page }) => {
    await page.goto(`${BASE}/search?q=test`, { waitUntil: "networkidle" });
    await expect(page.locator("body")).toBeVisible();
    // Should not redirect to login
    await expect(page).not.toHaveURL(/\/login/);
  });

  test("UAT-A-06: API — public feed returns 200 without auth", async () => {
    const r = await api("GET", "/listings/feed");
    expect(r.status).toBe(200);
  });

  test("UAT-A-07: API — public category roots return 200 without auth", async () => {
    const r = await api("GET", "/categories?roots=true");
    expect(r.status).toBe(200);
    expect(r.body.categories.length).toBeGreaterThan(0);
  });

  test("UAT-A-08: API — deprecated categories excluded from roots listing", async () => {
    const r = await api("GET", "/categories?roots=true");
    const deprecatedInRoots = (r.body?.categories ?? []).filter((c: { deprecated?: boolean }) => c.deprecated);
    expect(deprecatedInRoots).toHaveLength(0);
  });
});

// ── Guest-restricted interactions ────────────────────────────────────────────

test.describe("UAT-A: Guest Shopper — Restricted interactions", () => {
  test("UAT-A-09: guest like attempt opens auth prompt with return path", async ({ page }) => {
    const feed = await api("GET", "/listings/feed?limit=1");
    const item = feed.body?.items?.[0];
    test.skip(!item?.slug, "no listing to test against");

    await page.goto(`${BASE}/listings/${item.slug}`, { waitUntil: "networkidle" });
    const likeBtn = page.getByRole("button", { name: "React", exact: true }).first();
    await likeBtn.click();

    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible({ timeout: 8000 });
    const loginLink = sheet.getByRole("link", { name: /log in|sign in/i });
    await expect(loginLink).toBeVisible();
    const href = await loginLink.getAttribute("href");
    expect(href).toContain("next=");
    // Page stays at listing — content preserved
    await expect(page).toHaveURL(/\/listings\//);
  });

  test("UAT-A-10: API — POST comment returns 401 without auth", async () => {
    const r = await api("POST", "/engagement/comments", {
      body: { targetType: "listing", targetId: "fake-listing", body: "hello" },
    });
    expect(r.status).toBe(401);
  });

  test("UAT-A-11: API — PUT reaction returns 401 without auth", async () => {
    const r = await api("PUT", "/engagement/reactions", {
      body: { targetType: "listing", targetId: "fake-listing", type: "LOVE" },
    });
    expect(r.status).toBe(401);
  });

  test("UAT-A-12: API — POST save returns 401 without auth", async () => {
    const r = await api("POST", "/engagement/saves", {
      body: { targetType: "listing", targetId: "fake-listing" },
    });
    expect(r.status).toBe(401);
  });

  test("UAT-A-13: API — POST create listing returns 401 without auth", async () => {
    const r = await api("POST", "/listings", { body: { title: "hack", type: "PRODUCT", categoryId: "x" } });
    expect(r.status).toBe(401);
  });

  test("UAT-A-14: API — GET interests returns 401 for guest", async () => {
    const r = await api("GET", "/users/me/interests");
    expect(r.status).toBe(401);
  });
});
