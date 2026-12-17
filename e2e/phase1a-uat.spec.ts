/**
 * Phase 1A — Window Shop desktop theatre UAT.
 *
 * Browser-level validation of the shell (NavRail + compact toolbar +
 * theatre + reserved panel slot), theatre navigation/mute, unread
 * badges, responsive fallbacks and real user journeys for anonymous,
 * shopper, vendor and creator fixture accounts.
 *
 * Viewport coverage: 1440×900, 1366×768, 1280×800, 1024×768, a short
 * viewport (grid fallback), 390×844, 430×932, 768×1024, 1023×768.
 * Custom sizes are set per-test; the configured projects (desktop
 * 1440, tablet 768, mobile 390) provide the baseline runs.
 *
 * Phase 1B note: the discovery panel (Fynd Picks/Comments/From This
 * Store) is present concurrently — this spec verifies Phase 1A
 * acceptance criteria and treats panel presence as environmental, not
 * as 1B completion evidence.
 */

import { test, expect, type Page } from "@playwright/test";
import {
  api,
  authedPage,
  loadFixtures,
  suppressInterestsPrompt,
} from "./uat/helpers";

const SHOTS = "e2e/screenshots/phase1a";
const fixtures = loadFixtures();

const width = (page: Page) => page.viewportSize()!.width;
const isShell = (page: Page) => width(page) >= 1024;
const isMobileLayout = (page: Page) => width(page) < 768;

async function gotoFeed(page: Page) {
  await page.goto("/");
  if (isShell(page)) {
    // Theatre normally wins on immersive tabs — but a viewport too short
    // for the 9:16 stage falls back to the grid (no item counter).
    await expect(
      page
        .getByText(/Item \d+ of \d+/)
        .first()
        .or(page.locator(".grid.grid-cols-3 > *").first()),
    ).toBeVisible({ timeout: 30_000 });
  } else if (isMobileLayout(page)) {
    await expect(
      page.locator(".snap-y.snap-mandatory > div").first(),
    ).toBeVisible({ timeout: 30_000 });
  } else {
    await expect(
      page.locator(".grid.grid-cols-3 > *").first(),
    ).toBeVisible({ timeout: 30_000 });
  }
}

const counter = (page: Page) => page.getByText(/Item \d+ of \d+/).first();
const rail = (page: Page) => page.getByRole("navigation", { name: "Window Shop" });

/** Advance the theatre until a video card (mute button) is on stage. */
async function gotoFirstVideo(page: Page, maxSteps = 12) {
  for (let i = 0; i < maxSteps; i++) {
    if (
      (await page
        .locator("button[aria-label='Unmute video'], button[aria-label='Mute video']")
        .count()) > 0
    ) {
      return true;
    }
    const next = page.getByRole("button", { name: "Next item" });
    if ((await next.isDisabled()) || i === maxSteps - 1) return false;
    await next.click();
    await page.waitForTimeout(500);
  }
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe("Phase 1A — desktop shell & navigation", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, "shell ≥1024px");

  test("shell renders rail + compact toolbar + theatre", async ({ page }) => {
    await gotoFeed(page);
    await expect(rail(page)).toBeVisible();
    // Compact toolbar: area picker present, tab pills absent.
    await expect(
      page.getByRole("button", { name: /Set location|Search area/i }),
    ).toBeVisible();
    await expect(page.getByText(/Item \d+ of \d+/).first()).toBeVisible();
    // No horizontal overflow.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/desktop-1440-theatre.png`, fullPage: false });
  });

  test("shell top bar: search submits to /search, area chip present", async ({
    page,
  }) => {
    await gotoFeed(page);
    // The global SiteHeader is gated off here — the shell top bar owns
    // search + location on the desktop feed.
    const search = page.getByRole("searchbox");
    await expect(search).toBeVisible();
    await search.fill("bag");
    await search.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=bag/);
  });

  test("rail carries brand logo + bottom promo card", async ({ page }) => {
    await gotoFeed(page);
    const nav = rail(page);
    await expect(
      nav.getByRole("link", { name: "FYND home" }),
    ).toBeVisible();
    // Anonymous promo — the rail carries the join CTA the gated
    // AnonBanner would otherwise supply.
    await expect(nav.getByText("Join FYND")).toBeVisible();
    await expect(nav.getByRole("link", { name: "Sign up" })).toBeVisible();
  });

  test("discovery chips row filters picks by real categories", async ({
    page,
  }) => {
    await gotoFeed(page);
    test.skip(width(page) < 1280, "panel chips are xl+");
    const chips = page.getByRole("group", {
      name: "Filter picks by category",
    });
    await expect(chips.getByRole("button", { name: "For You" })).toBeVisible();
    // At least one real category chip must exist alongside For You.
    expect(await chips.getByRole("button").count()).toBeGreaterThan(1);
  });

  test("rail active state + anonymous items", async ({ page }) => {
    await gotoFeed(page);
    const nav = rail(page);
    await expect(nav.getByRole("link", { name: "Window Shop" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // Anonymous: public destinations only.
    for (const label of ["Nearby", "Products", "Services", "Stores", "Sell on FYND"]) {
      await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
    for (const label of ["Saved", "Messages", "Notifications", "Following", "Vendor Dashboard", "Creator Studio"]) {
      await expect(nav.getByRole("link", { name: label })).toHaveCount(0);
    }
  });

  test("rail navigation switches feed tabs and resets theatre", async ({ page }) => {
    await gotoFeed(page);
    // Advance a couple of items first.
    await page.getByRole("button", { name: "Next item" }).click();
    await expect(counter(page)).toContainText("Item 2 of");
    // Rail link to Products (grid tab) — client nav remounts the feed.
    await rail(page).getByRole("link", { name: "Products" }).click();
    await expect(page.locator(".grid.grid-cols-3 > *").first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(rail(page).getByRole("link", { name: "Products" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // Back to Window Shop — theatre restarts at item 1.
    await rail(page).getByRole("link", { name: "Window Shop" }).click();
    await expect(counter(page)).toContainText("Item 1 of", { timeout: 20_000 });
  });

  test("chevron + arrow-key + wheel navigation", async ({ page }) => {
    await gotoFeed(page);
    await expect(counter(page)).toContainText("Item 1 of");
    // Prev disabled at the start.
    await expect(page.getByRole("button", { name: "Previous item" })).toBeDisabled();
    // Chevron next.
    await page.getByRole("button", { name: "Next item" }).click();
    await expect(counter(page)).toContainText("Item 2 of");
    // ArrowRight.
    await page.keyboard.press("ArrowRight");
    await expect(counter(page)).toContainText("Item 3 of");
    // ArrowLeft.
    await page.keyboard.press("ArrowLeft");
    await expect(counter(page)).toContainText("Item 2 of");
    // Wheel down advances (debounced — one tick per ~280ms).
    await page.mouse.move(720, 450);
    await page.mouse.wheel(0, 240);
    await expect(counter(page)).toContainText("Item 3 of", { timeout: 5_000 });
  });

  test("arrow keys ignored while a form control is focused", async ({ page }) => {
    await gotoFeed(page);
    const before = await counter(page).textContent();
    // Focus the sort select (an excluded interactive element).
    const sort = page.getByLabel("Sort feed");
    await sort.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(400);
    await expect(counter(page)).toHaveText(before ?? "");
  });

  test("mute persists across item changes (theatre)", async ({ page }) => {
    await gotoFeed(page);
    const foundVideo = await gotoFirstVideo(page);
    test.skip(!foundVideo, "no video items in the loaded feed");
    const muteBtn = page.locator("button[aria-label='Unmute video'], button[aria-label='Mute video']").first();
    // Currently muted → unmute.
    const wasMuted = await page.locator("button[aria-label='Unmute video']").count() > 0;
    if (wasMuted) await muteBtn.click();
    await expect(page.locator("button[aria-label='Mute video']").first()).toBeVisible();
    // Navigate to the next item — mute state must survive.
    await page.getByRole("button", { name: "Next item" }).click();
    await page.waitForTimeout(600);
    const stillVideo = await page
      .locator("button[aria-label='Mute video'], button[aria-label='Unmute video']")
      .count() > 0;
    if (stillVideo) {
      await expect(
        page.locator("button[aria-label='Mute video']").first(),
      ).toBeVisible();
    }
    await page.screenshot({ path: `${SHOTS}/desktop-mute-state.png` });
  });
});

test.describe("Phase 1A — viewport matrix", () => {
  const sizes: [number, number][] = [
    [1366, 768],
    [1280, 800],
    [1024, 768],
    [1440, 480], // short viewport → grid fallback
  ];
  for (const [w, h] of sizes) {
    test(`shell/theatre at ${w}×${h}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await gotoFeed(page);
      const shellVisible = await rail(page).isVisible().catch(() => false);
      expect(shellVisible).toBe(true);
      if (h >= 560) {
        // Theatre fits → stage counter visible, grid absent.
        await expect(page.getByText(/Item \d+ of \d+/).first()).toBeVisible();
        await expect(page.locator(".grid.grid-cols-3")).toHaveCount(0);
      } else {
        // Too short → grid fallback, no theatre counter.
        await expect(page.locator(".grid.grid-cols-3 > *").first()).toBeVisible();
        await expect(page.getByText(/Item \d+ of \d+/)).toHaveCount(0);
      }
      // Panel shows at ≥1280 only while the theatre is active — the
      // short-viewport grid fallback hides it (immersive tab, no stage).
      const panelTabs = page.getByRole("tablist", { name: "Discovery panel" });
      if (w >= 1280 && h >= 560) {
        await expect(panelTabs).toBeVisible();
      } else {
        await expect(panelTabs).toHaveCount(0);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `${SHOTS}/viewport-${w}x${h}.png` });
    });
  }
});

test.describe("Phase 1A — badges & auth", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, "shell ≥1024px");

  test("authenticated rail shows capability-gated items and badges", async ({
    page,
  }) => {
    const token = fixtures.allThree.token;
    await authedPage(page, token);
    await suppressInterestsPrompt(page, token);
    await gotoFeed(page);

    const nav = rail(page);
    // allThree has vendor + creator capabilities.
    await expect(
      nav.getByRole("link", { name: "Vendor Dashboard" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      nav.getByRole("link", { name: "Creator Studio" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(nav.getByRole("link", { name: "Following" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Saved" })).toBeVisible();

    // Badges: compare rendered counts with the real API totals.
    const [notif, convos] = await Promise.all([
      api("GET", "/engagement/unread-count", { token }),
      api("GET", "/messages/conversations", { token }),
    ]);
    const notifCount = notif.body?.unread ?? 0;
    const msgCount = (convos.body?.conversations ?? []).reduce(
      (s: number, c: { unreadCount: number }) => s + c.unreadCount,
      0,
    );
    const notifLink = nav.getByRole("link", { name: /Notifications/ });
    const msgLink = nav.getByRole("link", { name: /Messages/ });
    if (notifCount > 0) {
      const shown = notifCount > 99 ? "99+" : String(notifCount);
      await expect(notifLink).toContainText(shown);
    }
    if (msgCount > 0) {
      const shown = msgCount > 99 ? "99+" : String(msgCount);
      await expect(msgLink).toContainText(shown);
    }
    await page.screenshot({ path: `${SHOTS}/desktop-authed-rail.png` });
  });

  test("vendor-only account sees vendor link but not creator", async ({
    page,
  }) => {
    const token = fixtures.vendor.token;
    await authedPage(page, token);
    await suppressInterestsPrompt(page, token);
    await gotoFeed(page);
    const nav = rail(page);
    await expect(
      nav.getByRole("link", { name: "Vendor Dashboard" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      nav.getByRole("link", { name: "Creator Studio" }),
    ).toHaveCount(0);
  });
});

test.describe("Phase 1A — mobile & tablet regression", () => {
  test("no shell/rail below 1024; snap feed intact", async ({ page }) => {
    test.skip(isShell(page), "only below 1024px");
    await gotoFeed(page);
    await expect(rail(page)).toHaveCount(0);
    await expect(page.getByRole("tablist", { name: "Discovery panel" })).toHaveCount(0);
    if (isMobileLayout(page)) {
      await expect(page.locator(".snap-y.snap-mandatory")).toBeVisible();
      // Tab pills still present on mobile.
      await expect(
        page.getByRole("button", { name: "Window Shop", exact: true }),
      ).toBeVisible();
    } else {
      // 768–1023: desktop grid, no rail.
      await expect(page.locator(".grid.grid-cols-3 > *").first()).toBeVisible();
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    const vw = page.viewportSize()!.width;
    const vh = page.viewportSize()!.height;
    await page.screenshot({
      path: `${SHOTS}/layout-${vw}x${vh}.png`,
      fullPage: false,
    });
  });

  test("custom widths 430×932 and 1023×768", async ({ page }) => {
    for (const [w, h] of [
      [430, 932],
      [1023, 768],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await gotoFeed(page);
      await expect(rail(page)).toHaveCount(0);
      if (w < 768) {
        await expect(page.locator(".snap-y.snap-mandatory")).toBeVisible();
      } else {
        await expect(page.locator(".grid.grid-cols-3 > *").first()).toBeVisible();
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
      const vw = page.viewportSize()!.width;
      const vh = page.viewportSize()!.height;
      await page.screenshot({
        path: `${SHOTS}/layout-${vw}x${vh}.png`,
        fullPage: false,
      });
    }
  });

  test("comments sheet opens and closes on mobile", async ({ page }) => {
    test.skip(!isMobileLayout(page), "mobile snap feed only");
    await gotoFeed(page);
    const commentBtn = page
      .locator("button[aria-label*='comment' i]")
      .first();
    await commentBtn.click();
    const dialog = page.getByRole("dialog", { name: "Comments" });
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Close comments" }).click();
    await expect(dialog).toHaveCount(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// UAT journeys
// ─────────────────────────────────────────────────────────────────────────────

test.describe("Phase 1A — UAT: anonymous shopper", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, "desktop shell");

  test("browse, navigate, sign-in prompt on gated action", async ({ page }) => {
    await gotoFeed(page);
    // Browse: advance items.
    await page.getByRole("button", { name: "Next item" }).click();
    await expect(counter(page)).toContainText("Item 2 of");
    // Attempt a gated action — save button prompts sign-in.
    const saveBtn = page.locator("button[aria-label*='Save' i]").first();
    await saveBtn.click();
    // AuthPromptSheet appears — a "Sign in required" dialog.
    await expect(
      page.getByRole("dialog", { name: /Sign in required/i }),
    ).toBeVisible({ timeout: 10_000 });
    // Dismiss the modal so rail links are clickable again.
    await page
      .getByRole("dialog", { name: /Sign in required/i })
      .getByRole("button", { name: "Close" })
      .click();
    await expect(
      page.getByRole("dialog", { name: /Sign in required/i }),
    ).toBeHidden();
    // Public destinations still reachable via rail.
    await rail(page).getByRole("link", { name: "Stores" }).click();
    await expect(page).toHaveURL(/tab=stores/);
  });
});

test.describe("Phase 1A — UAT: authenticated shopper", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, "desktop shell");

  test("theatre + engagement + comments for correct item", async ({ page }) => {
    const token = fixtures.shopper2.token;
    await authedPage(page, token);
    await suppressInterestsPrompt(page, token);
    await gotoFeed(page);

    // Like/save/share controls exist on stage.
    await expect(
      page.locator("button[aria-label*='React' i], button[aria-label*='reaction' i]").first(),
    ).toBeVisible();

    // Comments → panel Comments tab (Phase 1B surface, 1A rail button).
    await page.locator("button[aria-label*='comment' i]").first().click();
    await expect(
      page.getByRole("tab", { name: /Comments/ }),
    ).toHaveAttribute("aria-selected", "true", { timeout: 5_000 });
    await expect(
      page.getByLabel(/Write a comment|Sign in to comment/i).first(),
    ).toBeVisible({ timeout: 15_000 });

    // Navigate to next item — comments retarget (no stale content crash).
    await page.getByRole("button", { name: "Next item" }).click();
    await expect(counter(page)).toContainText("Item 2 of");
    // Composer still present for the new item.
    await expect(
      page.getByLabel(/Write a comment|Sign in to comment/i).first(),
    ).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("Phase 1A — UAT: vendor & creator accounts", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, "desktop shell");

  test("vendor account: rail gating + dashboard reachable + theatre intact", async ({
    page,
  }) => {
    const token = fixtures.vendor.token;
    await authedPage(page, token);
    await suppressInterestsPrompt(page, token);
    await gotoFeed(page);
    const nav = rail(page);
    await expect(
      nav.getByRole("link", { name: "Vendor Dashboard" }),
    ).toBeVisible({ timeout: 15_000 });
    await nav.getByRole("link", { name: "Vendor Dashboard" }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
    // Return to Window Shop — theatre still works.
    await page.goto("/");
    await expect(page.getByText(/Item \d+ of \d+/).first()).toBeVisible({
      timeout: 30_000,
    });
  });

  test("creator account: creator studio link + creator posts play", async ({
    page,
  }) => {
    const token = fixtures.creator.token;
    await authedPage(page, token);
    await suppressInterestsPrompt(page, token);
    await gotoFeed(page);
    const nav = rail(page);
    await expect(
      nav.getByRole("link", { name: "Creator Studio" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      nav.getByRole("link", { name: "Vendor Dashboard" }),
    ).toHaveCount(0);
    // Browse to Following tab (creator posts stream).
    await nav.getByRole("link", { name: "Following" }).click();
    // Either theatre items or an empty state — must not error.
    await expect(
      page
        .getByText(/Item \d+ of \d+/)
        .first()
        .or(page.getByText(/feed is waiting|finding more|follow creators/i).first()),
    ).toBeVisible({ timeout: 15_000 });
  });
});
