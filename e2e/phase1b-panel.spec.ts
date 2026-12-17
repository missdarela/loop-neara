/**
 * Phase 1B — Window Shop discovery panel verification.
 *
 * Covers the ≥1280px desktop panel: three tabs in order, Fynd Picks
 * default, comment-button → Comments tab integration through the shared
 * tab state, From This Store real-data states, and the mobile sheet
 * regression (comment button still opens CommentsSheet below xl).
 *
 * Desktop project viewport is 1440×900 → shell (≥1024) + panel (≥1280)
 * + theatre on immersive tabs.
 */

import { test, expect, type Page } from "@playwright/test";

const DESKTOP_ONLY = { annotation: { type: "desktop-only" } };

async function gotoTheatre(page: Page) {
  await page.goto("/");
  // Wait for the theatre stage — the item counter announces position.
  await expect(page.getByText(/Item \d+ of \d+/)).toBeVisible({
    timeout: 30_000,
  });
}

function panel(page: Page) {
  return page.getByRole("tablist", { name: "Discovery panel" });
}

test.describe("Phase 1B — discovery panel (desktop)", () => {
  test.skip(
    ({ viewport }) => (viewport?.width ?? 0) < 1280,
    "panel requires ≥1280px",
  );

  test("renders three tabs in order with Fynd Picks active by default", async ({
    page,
  }) => {
    await gotoTheatre(page);
    const tabs = panel(page).getByRole("tab");
    await expect(tabs).toHaveCount(3);
    await expect(tabs.nth(0)).toHaveText(/Fynd Picks/);
    await expect(tabs.nth(1)).toHaveText(/Comments/);
    await expect(tabs.nth(2)).toHaveText(/From This Store/);
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "false");
    await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "false");
  });

  test("Fynd Picks rows are real links that navigate on click", async ({
    page,
  }) => {
    await gotoTheatre(page);
    const picksPanel = page.locator("#discovery-panel-fyndPicks");

    // Picks are context-aware links (listing / creator post / store) —
    // fetched asynchronously, so allow for the request to resolve.
    const pick = picksPanel
      .locator('a[href^="/listings/"], a[href^="/creators/"], a[href^="/stores/"]')
      .first();
    await expect(pick).toBeVisible({ timeout: 30_000 });
    const href = await pick.getAttribute("href");
    expect(href).toMatch(/^\/(listings|creators|stores)\//);

    // Clicking navigates to the pick's destination — playback state is
    // irrelevant once the route changes.
    await pick.click();
    await page.waitForURL(/\/(listings|creators|stores)\//, { timeout: 15_000 });
    expect(page.url()).toContain(href!.split("?")[0]);
  });

  test("video comment button selects the Comments tab", async ({ page }) => {
    await gotoTheatre(page);
    // Rail comment button — aria-label is "N comments" or "Comment".
    const commentBtn = page
      .locator("button[aria-label*='comment' i]")
      .first();
    await expect(commentBtn).toBeVisible({ timeout: 15_000 });
    await commentBtn.click();

    const commentsTab = panel(page).getByRole("tab", { name: /Comments/ });
    await expect(commentsTab).toHaveAttribute("aria-selected", "true", {
      timeout: 5_000,
    });
    // Comments body mounts — composer or empty state is visible.
    await expect(
      page.getByLabel(/Write a comment|Sign in to comment/i).first(),
    ).toBeVisible({ timeout: 15_000 });
    // No sheet dialog should appear on desktop-xl.
    await expect(
      page.getByRole("dialog", { name: "Comments" }),
    ).toHaveCount(0);
  });

  test("Comments tab shows the current item's comments", async ({ page }) => {
    await gotoTheatre(page);
    await panel(page).getByRole("tab", { name: /Comments/ }).click();
    // Composer or empty state proves the body mounted for this item.
    await expect(
      page.getByLabel(/Write a comment|Sign in to comment/i).first(),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("From This Store tab loads real related-listings states", async ({
    page,
  }) => {
    await gotoTheatre(page);
    await panel(page)
      .getByRole("tab", { name: /From This Store/ })
      .click();
    const tab = panel(page).getByRole("tab", { name: /From This Store/ });
    await expect(tab).toHaveAttribute("aria-selected", "true");

    // Resolve to one of the honest end states or real listing links —
    // scoped to this tabpanel so keep-alive sibling panels can't
    // satisfy the locator.
    const storePanel = page.locator("#discovery-panel-fromThisStore");
    await expect(
      storePanel
        .locator(
          "text=/Nothing else from this store|No store linked|Couldn't load this store/i",
        )
        .or(storePanel.locator('a[href^="/listings/"]').first()),
    ).toBeVisible({ timeout: 20_000 });
  });

  test("tab switching does not interrupt theatre playback state", async ({
    page,
  }) => {
    await gotoTheatre(page);
    const counter = page.getByText(/Item \d+ of \d+/);
    const before = await counter.textContent();

    await panel(page).getByRole("tab", { name: /Comments/ }).click();
    await panel(page).getByRole("tab", { name: /Fynd Picks/ }).click();
    await panel(page).getByRole("tab", { name: /From This Store/ }).click();

    // Same item still on stage — tabs never touch theatreIndex.
    await expect(counter).toHaveText(before ?? "");
  });
});

test.describe("Phase 1B — mobile regression", () => {
  test.skip(
    ({ viewport }) => (viewport?.width ?? 0) >= 1280,
    "mobile sheet path only below xl",
  );

  test("comment button still opens the CommentsSheet, not a panel", async ({
    page,
  }) => {
    await page.goto("/");
    const vw = page.viewportSize()?.width ?? 0;
    if (vw < 768) {
      // Mobile snap feed — wait for a card.
      await expect(
        page.locator(".snap-y.snap-mandatory article, .snap-y.snap-mandatory > div").first(),
      ).toBeVisible({ timeout: 30_000 });
    }
    // 768–1279 renders the desktop poster grid instead — either way a
    // comment button must be present.
    const commentBtn = page
      .locator("button[aria-label*='comment' i]")
      .first();
    await expect(commentBtn).toBeVisible({ timeout: 30_000 });
    // Grid cards SSR before hydration — a click that lands early is
    // swallowed, so let the bundle attach handlers first.
    await page.waitForTimeout(2_000);
    await commentBtn.click();

    await expect(
      page.getByRole("dialog", { name: "Comments" }),
    ).toBeVisible({ timeout: 15_000 });
    // No discovery panel tablist on mobile.
    await expect(
      page.getByRole("tablist", { name: "Discovery panel" }),
    ).toHaveCount(0);
  });
});
