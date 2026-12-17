/**
 * Phase 3 — unified video playback verification.
 *
 * Covers the V1 implementation: single-mount responsive layouts, the
 * feed PlaybackCoordinator (one active video, scroll pause/resume),
 * mute toggle, reduced-motion and Save-Data suppression, lazy preload,
 * error states, and independent playback on detail/permalink surfaces.
 *
 * Viewport notes: the snap feed mounts only below md (mobile project);
 * tablet (768px) and desktop render the hover-play grid.
 */

import { test, expect, type Page } from "@playwright/test";
import { api } from "./uat/helpers";

const isMobileProject = (page: Page) =>
  page.viewportSize()!.width < 768;

// ≥1024px mounts the desktop shell — immersive tabs show the 9:16
// theatre (one card), not the poster grid.
const isShellProject = (page: Page) =>
  page.viewportSize()!.width >= 1024;

async function gotoFeed(page: Page) {
  await page.goto("/");
  // Wait for the ACTIVE layout's items — SSR renders the mobile tree
  // everywhere, so wider layouts swap after hydration. ≥1024px shell
  // shows the theatre on immersive tabs; 768–1023 shows the grid.
  if (isMobileProject(page)) {
    await expect(
      page.locator(".snap-y.snap-mandatory article").first(),
    ).toBeVisible({ timeout: 20_000 });
  } else if (isShellProject(page)) {
    await expect(page.getByText(/Item \d+ of \d+/).first()).toBeVisible({
      timeout: 20_000,
    });
  } else {
    await expect(
      page.locator(".grid.grid-cols-3 > *").first(),
    ).toBeVisible({ timeout: 20_000 });
  }
}

/** Scroll the mobile snap container by one card height. */
async function scrollSnap(page: Page, direction: 1 | -1 = 1) {
  const scroller = page.locator(".snap-y.snap-mandatory");
  await scroller.evaluate((el, dir) => {
    el.scrollBy({ top: dir * el.clientHeight, behavior: "instant" as ScrollBehavior });
  }, direction);
}

async function playingVideos(page: Page) {
  return page.locator("video").evaluateAll((vids) =>
    vids.filter((v) => !(v as HTMLVideoElement).paused).length,
  );
}

test.describe("Phase 3 — video playback", () => {
  test("only one responsive layout mounts feed items", async ({ page }) => {
    await gotoFeed(page);
    const snapCount = await page.locator(".snap-y.snap-mandatory").count();
    const gridCount = await page.locator(".grid.grid-cols-3").count();
    if (isMobileProject(page)) {
      expect(snapCount).toBe(1);
      // Desktop grid must not be mounted at all — no duplicate videos.
      expect(gridCount).toBe(0);
    } else if (isShellProject(page)) {
      // Desktop shell: the theatre mounts exactly one card — the grid
      // and snap feed must both be absent (no duplicate videos).
      expect(gridCount).toBe(0);
      expect(snapCount).toBe(0);
      await expect(page.getByText(/Item \d+ of \d+/).first()).toBeVisible();
    } else {
      expect(gridCount).toBe(1);
      expect(snapCount).toBe(0);
    }
  });

  test("at most one feed video plays at a time", async ({ page }) => {
    test.skip(!isMobileProject(page), "snap feed is mobile-only");
    await gotoFeed(page);
    // First card is an image listing — scroll to the first video card.
    for (let i = 0; i < 4; i++) {
      if ((await playingVideos(page)) > 0) break;
      await scrollSnap(page);
      await page.waitForTimeout(400);
    }
    await expect
      .poll(() => playingVideos(page), { timeout: 10_000 })
      .toBeLessThanOrEqual(1);
    // And at least one video is actually playing (feed has video cards).
    await expect
      .poll(() => playingVideos(page), { timeout: 10_000 })
      .toBeGreaterThanOrEqual(1);
  });

  test("scrolling away pauses the previous feed video", async ({ page }) => {
    test.skip(!isMobileProject(page), "snap feed is mobile-only");
    await gotoFeed(page);
    // Reach a playing video first (early cards may be images).
    for (let i = 0; i < 5; i++) {
      if ((await playingVideos(page)) > 0) break;
      await scrollSnap(page);
      await page.waitForTimeout(500);
    }
    await expect
      .poll(() => playingVideos(page), { timeout: 10_000 })
      .toBeGreaterThanOrEqual(1);
    const before = await page.locator("video").evaluateAll((vids) =>
      vids.map((v, i) => ({
        i,
        paused: (v as HTMLVideoElement).paused,
        src: (v as HTMLVideoElement).currentSrc || (v as HTMLVideoElement).src,
      })),
    );
    const playingSrc = before.find((v) => !v.paused)?.src;
    expect(playingSrc).toBeTruthy();
    // Scroll several cards down — the playing card must pause. Pauses
    // between snaps let IntersectionObserver/coordinator settle.
    for (let i = 0; i < 3; i++) {
      await scrollSnap(page);
      await page.waitForTimeout(500);
    }
    await page.waitForTimeout(600);
    const after = await page.locator("video").evaluateAll((vids) =>
      vids.map((v) => ({
        paused: (v as HTMLVideoElement).paused,
        src: (v as HTMLVideoElement).currentSrc || (v as HTMLVideoElement).src,
      })),
    );
    const stillPlaying = after.find(
      (v) => !v.paused && v.src === playingSrc,
    );
    expect(stillPlaying).toBeUndefined();
    expect(await playingVideos(page)).toBeLessThanOrEqual(1);
  });

  test("mute toggle switches video sound state", async ({ page }) => {
    test.skip(!isMobileProject(page), "snap feed controls are mobile-only");
    await gotoFeed(page);
    for (let i = 0; i < 4; i++) {
      const muteBtn = page.locator('button[aria-label="Unmute video"]').first();
      if (await muteBtn.count()) {
        await muteBtn.click();
        await expect
          .poll(async () =>
            page.locator("video").first().evaluate(
              (v) => !(v as HTMLVideoElement).muted,
            ),
          )
          .toBe(true);
        return;
      }
      await scrollSnap(page);
      await page.waitForTimeout(400);
    }
    test.skip(true, "no video card reached in feed");
  });

  test("reduced-motion disables feed autoplay", async ({ page }) => {
    test.skip(!isMobileProject(page), "snap feed is mobile-only");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoFeed(page);
    for (let i = 0; i < 4; i++) await scrollSnap(page);
    await page.waitForTimeout(1200);
    expect(await playingVideos(page)).toBe(0);
  });

  test("Save-Data pins preload to none and blocks autoplay", async ({
    page,
  }) => {
    test.skip(!isMobileProject(page), "snap feed is mobile-only");
    await page.addInitScript(() => {
      Object.defineProperty(window.navigator, "connection", {
        configurable: true,
        value: { saveData: true, effectiveType: "4g" },
      });
    });
    await gotoFeed(page);
    for (let i = 0; i < 4; i++) await scrollSnap(page);
    await page.waitForTimeout(1200);
    const videos = page.locator("video");
    const count = await videos.count();
    test.skip(count === 0, "no video cards in feed");
    const preloads = await videos.evaluateAll((vids) =>
      vids.map((v) => (v as HTMLVideoElement).preload),
    );
    expect(preloads.every((p) => p === "none")).toBe(true);
    expect(await playingVideos(page)).toBe(0);
  });

  test("video error renders a retry state", async ({ page }) => {
    test.skip(!isMobileProject(page), "snap feed is mobile-only");
    await page.route(/\.(mp4|webm|mov)(\?.*)?$/i, (route) => route.abort());
    await gotoFeed(page);
    // Scroll with settle time — instant scrolls coalesce and can skip
    // past every video card before the observer fires.
    for (let i = 0; i < 6; i++) {
      await scrollSnap(page);
      await page.waitForTimeout(500);
      if (await page.getByText("Video unavailable").count()) break;
    }
    await expect(
      page.getByText("Video unavailable").first(),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("listing detail video stays independently playable", async ({
    page,
  }) => {
    const feed = await api("GET", "/feed?limit=50");
    const item = feed.body?.items?.find(
      (i: { kind: string; card?: { video?: unknown; slug?: string } }) =>
        i.kind === "listing" && i.card?.video && i.card?.slug,
    );
    test.skip(!item, "no video listing in feed");
    await page.goto(`/listings/${item.card.slug}`);
    const video = page.locator("video[controls]").first();
    await expect(video).toBeVisible({ timeout: 15_000 });
    // Independent surface: native controls, manual play works.
    const canPlay = await video.evaluate(async (v) => {
      const el = v as HTMLVideoElement;
      el.muted = true;
      try {
        await el.play();
        return !el.paused;
      } catch {
        return false;
      }
    });
    expect(canPlay).toBe(true);
  });

  test("creator post permalink video stays independently playable", async ({
    page,
  }) => {
    const feed = await api("GET", "/feed?limit=50");
    const item = feed.body?.items?.find(
      (i: {
        kind: string;
        post?: {
          id: string;
          creator: { username: string };
          media: { type: string }[];
        };
      }) =>
        i.kind === "creator" &&
        i.post?.media?.length === 1 &&
        i.post.media[0].type === "VIDEO",
    );
    test.skip(!item, "no single-video creator post in feed");
    await page.goto(
      `/creators/${item.post.creator.username}/posts/${item.post.id}`,
    );
    const video = page.locator("video[controls]").first();
    await expect(video).toBeVisible({ timeout: 15_000 });
  });

  test("multi-media permalink carousel plays its active video slide", async ({
    page,
  }) => {
    const feed = await api("GET", "/feed?limit=50");
    const item = feed.body?.items?.find(
      (i: {
        kind: string;
        post?: {
          id: string;
          creator: { username: string };
          media: { type: string }[];
        };
      }) =>
        i.kind === "creator" &&
        (i.post?.media?.length ?? 0) > 1 &&
        i.post?.media?.some((m) => m.type === "VIDEO"),
    );
    test.skip(!item, "no multi-media creator post with video in feed");
    await page.goto(
      `/creators/${item.post.creator.username}/posts/${item.post.id}`,
    );
    // autoPlayActive: the visible active slide plays muted.
    await expect
      .poll(() => playingVideos(page), { timeout: 15_000 })
      .toBeGreaterThanOrEqual(1);
  });
});
