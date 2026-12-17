/**
 * UAT — F. Creator Journey
 *
 * Verifies creator profile access, follow/unfollow, and feed visibility.
 * Media publishing is not automated (requires real file upload).
 *
 * UAT-F-01 through UAT-F-13
 */
import { test, expect } from "@playwright/test";
import { api, authedPage, loadFixtures, BASE } from "./helpers";

const fx = loadFixtures();

// ── Creator profile ───────────────────────────────────────────────────────────

test.describe("UAT-F: Creator — Profile and feed access", () => {
  test("UAT-F-01: creator profile page loads publicly", async ({ page }) => {
    await page.goto(`${BASE}/creators/${fx.creator.username}`, { waitUntil: "networkidle" });
    await expect(page.locator("body")).toBeVisible();
    await expect(page).not.toHaveURL(/\/login/);
  });

  test("UAT-F-02: GET /creators/search?q= returns creators list", async () => {
    const r = await api("GET", "/creators/search?q=pw");
    expect(r.status).toBe(200);
    expect(r.body).toHaveProperty("creators");
  });

  test("UAT-F-03: GET /creators/:username returns creator profile", async () => {
    const r = await api("GET", `/creators/${fx.creator.username}`);
    expect(r.status).toBe(200);
    expect(r.body.profile.username).toBe(fx.creator.username);
  });

  test("UAT-F-04: GET /creators/:username/posts returns public posts", async () => {
    const r = await api("GET", `/creators/${fx.creator.username}/posts`);
    expect(r.status).toBe(200);
    expect(r.body).toHaveProperty("posts");
  });
});

// ── Follow / unfollow ─────────────────────────────────────────────────────────

test.describe("UAT-F: Creator — Follow and unfollow", () => {
  test("UAT-F-05: authenticated shopper can follow a creator via API", async () => {
    const r = await api("POST", `/creators/${fx.creator.username}/follow`, {
      token: fx.shopper2.token,
    });
    expect([200, 201, 409]).toContain(r.status);
  });

  test("UAT-F-06: authenticated shopper can unfollow a creator via API", async () => {
    // Follow first (idempotent)
    await api("POST", `/creators/${fx.creator.username}/follow`, {
      token: fx.shopper2.token,
    });
    const r = await api("DELETE", `/creators/${fx.creator.username}/follow`, {
      token: fx.shopper2.token,
    });
    expect([200, 204]).toContain(r.status);
  });

  test("UAT-F-07: guest cannot follow a creator — 401", async () => {
    const r = await api("POST", `/creators/${fx.creator.username}/follow`);
    expect(r.status).toBe(401);
  });

  test("UAT-F-08: Following feed requires auth — 401 for guest via API", async () => {
    const r = await api("GET", "/feed/following");
    expect(r.status).toBe(401);
  });
});

// ── Creator Studio ────────────────────────────────────────────────────────────

test.describe("UAT-F: Creator — Studio access", () => {
  test("UAT-F-09: creator can access Creator Studio page", async ({ page }) => {
    await authedPage(page, fx.creator.token);
    await page.goto(`${BASE}/creator`, { waitUntil: "networkidle" });
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByText(/Creator Studio/i).first()).toBeVisible();
  });

  test("UAT-F-10: authenticated non-creator sees creator activation surface", async ({ page }) => {
    // shopper2 is not an activated creator. The implemented product design
    // intentionally lets any authenticated user open Creator Studio and
    // activate; publishing remains guarded server-side.
    await authedPage(page, fx.shopper2.token);
    await page.goto(`${BASE}/creator`, { waitUntil: "networkidle" });
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: /Become a creator/i })).toBeVisible({ timeout: 10000 });
  });
});

// ── Creator post lifecycle (media upload itself remains a manual check) ──────

test.describe("UAT-F: Creator — Post lifecycle API", () => {
  test("UAT-F-11: creator can create, edit and delete a draft post", async () => {
    const create = await api("POST", "/creators/me/posts", {
      body: { caption: `UAT creator draft ${Date.now()}` },
      token: fx.creator.token,
    });
    expect(create.status).toBe(201);
    const postId = create.body?.post?.id as string | undefined;
    expect(postId).toBeTruthy();
    expect(create.body.post.status).toBe("DRAFT");

    const update = await api("PATCH", `/creators/me/posts/${postId}`, {
      body: { caption: "UAT creator draft — edited" },
      token: fx.creator.token,
    });
    expect(update.status).toBe(200);
    expect(update.body.post.caption).toBe("UAT creator draft — edited");

    const remove = await api("DELETE", `/creators/me/posts/${postId}`, {
      token: fx.creator.token,
    });
    expect([200, 204]).toContain(remove.status);
  });

  test("UAT-F-12: non-creator cannot create a creator post via API", async () => {
    const r = await api("POST", "/creators/me/posts", {
      body: { caption: "should not be created" },
      token: fx.shopper2.token,
    });
    expect([403, 404]).toContain(r.status);
  });

  test("UAT-F-13: guest cannot create a creator post via API", async () => {
    const r = await api("POST", "/creators/me/posts", {
      body: { caption: "should not be created" },
    });
    expect(r.status).toBe(401);
  });
});
