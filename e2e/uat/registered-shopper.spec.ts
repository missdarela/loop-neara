/**
 * UAT — B. Registered Shopper Journey
 *
 * Shopper interests: persistence, prompt, skip, profile editing.
 * Authenticated engagement: reactions, saves, follow.
 *
 * UAT-B-01 through UAT-B-12
 */
import { test, expect } from "@playwright/test";
import { api, login, authedPage, clearInterestsPromptFlag, suppressInterestsPrompt, loadFixtures, BASE } from "./helpers";

const fx = loadFixtures();

// ── Shopper interests ─────────────────────────────────────────────────────────

test.describe("UAT-B: Registered Shopper — Interests", () => {
  test("UAT-B-01: interests persist via API (PUT then GET)", async () => {
    const token = await login(fx.shopper.email, fx.password);
    // Set specific root category interests
    const catR = await api("GET", "/categories?roots=true");
    const rootIds: string[] = catR.body.categories.slice(0, 2).map((c: { id: string }) => c.id);

    const put = await api("PUT", "/users/me/interests", { body: { categoryIds: rootIds }, token });
    expect(put.status).toBe(200);

    const get = await api("GET", "/users/me/interests", { token });
    expect(get.status).toBe(200);
    const savedIds: string[] = get.body.interests.map((i: { id: string }) => i.id);
    expect(savedIds.sort()).toEqual(rootIds.sort());
  });

  test("UAT-B-02: interests PUT replaces (not appends) the set", async () => {
    const token = await login(fx.shopper.email, fx.password);
    const catR = await api("GET", "/categories?roots=true");
    const all: string[] = catR.body.categories.map((c: { id: string }) => c.id);
    // Set 3, then replace with 1
    await api("PUT", "/users/me/interests", { body: { categoryIds: all.slice(0, 3) }, token });
    await api("PUT", "/users/me/interests", { body: { categoryIds: [all[0]] }, token });
    const get = await api("GET", "/users/me/interests", { token });
    expect(get.body.interests).toHaveLength(1);
    expect(get.body.interests[0].id).toBe(all[0]);
  });

  test("UAT-B-03: interests PUT with empty array clears interests", async () => {
    const token = await login(fx.shopper.email, fx.password);
    await api("PUT", "/users/me/interests", { body: { categoryIds: [] }, token });
    const get = await api("GET", "/users/me/interests", { token });
    expect(get.body.interests).toHaveLength(0);
  });

  test("UAT-B-04: interests PUT rejects deprecated category ID", async () => {
    const token = await login(fx.shopper.email, fx.password);
    // The API validates that only active root categories are accepted.
    const r = await api("PUT", "/users/me/interests", {
      body: { categoryIds: ["non-existent-id-xyz"] },
      token,
    });
    expect(r.status).toBe(400);
  });

  test("UAT-B-05: interests prompt appears and can be skipped (UI)", async ({ page }) => {
    const token = await login(fx.shopper.email, fx.password);
    // Clear interests to trigger prompt
    await api("PUT", "/users/me/interests", { body: { categoryIds: [] }, token });
    clearInterestsPromptFlag(page);
    await authedPage(page, token);
    await page.goto(BASE, { waitUntil: "networkidle" });
    const sheet = page.getByRole("dialog", { name: /Pick your interests/i });
    await expect(sheet).toBeVisible({ timeout: 15000 });
    await sheet.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(sheet).toBeHidden();
    // Feed still visible — no access gate
    await expect(page.locator("body")).toBeVisible();
  });

  test("UAT-B-06: interests prompt offers category chips from live API", async ({ page }) => {
    const token = await login(fx.shopper.email, fx.password);
    await api("PUT", "/users/me/interests", { body: { categoryIds: [] }, token });
    clearInterestsPromptFlag(page);
    await authedPage(page, token);
    await page.goto(BASE, { waitUntil: "networkidle" });
    const sheet = page.getByRole("dialog", { name: /Pick your interests/i });
    await expect(sheet).toBeVisible({ timeout: 15000 });
    // Category chips loaded from API
    await expect(sheet.locator("button[aria-pressed]").first()).toBeVisible();
  });

  test("UAT-B-07: profile interests editor is accessible when signed in", async ({ page }) => {
    const token = await login(fx.shopper.email, fx.password);
    await authedPage(page, token);
    await page.goto(`${BASE}/account/profile`, { waitUntil: "networkidle" });
    // Should not redirect to login
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.locator("body")).toBeVisible();
  });
});

// ── Authenticated engagement ──────────────────────────────────────────────────

test.describe("UAT-B: Registered Shopper — Engagement", () => {
  test("UAT-B-08: authenticated reactions succeed via API", async () => {
    const token = fx.shopper2.token;
    // Find any published listing
    const feed = await api("GET", "/listings/feed?limit=1", { token });
    const item = feed.body?.items?.[0];
    test.skip(!item?.id, "no listing for reaction test");

    const r = await api("PUT", "/engagement/reactions", {
      body: { targetType: "listing", targetId: item.id, type: "LOVE" },
      token,
    });
    expect([200, 201]).toContain(r.status);
    // Clean up the reaction created by this UAT test.
    await api(
      "DELETE",
      `/engagement/reactions?targetType=listing&targetId=${encodeURIComponent(item.id)}`,
      { token },
    );
  });

  test("UAT-B-09: authenticated saves succeed via API", async () => {
    const token = fx.shopper2.token;
    const feed = await api("GET", "/listings/feed?limit=1", { token });
    const item = feed.body?.items?.[0];
    test.skip(!item?.id, "no listing for save test");

    const r = await api("POST", "/engagement/saves", {
      body: { targetType: "listing", targetId: item.id },
      token,
    });
    expect([200, 201]).toContain(r.status);
    // Clean up the save created by this UAT test.
    await api(
      "DELETE",
      `/engagement/saves?targetType=listing&targetId=${encodeURIComponent(item.id)}`,
      { token },
    );
  });

  test("UAT-B-10: browsing is not blocked when no interests are selected", async ({ page }) => {
    const token = await login(fx.shopper.email, fx.password);
    await api("PUT", "/users/me/interests", { body: { categoryIds: [] }, token });
    await authedPage(page, token);
    // Skip prompt using the app's user-specific prompt-once key.
    await suppressInterestsPrompt(page, token);
    await page.goto(BASE, { waitUntil: "networkidle" });
    // No dialog blocking browsing
    const dialog = page.getByRole("dialog", { name: /interests/i });
    await expect(dialog).toBeHidden();
    // Feed still visible
    await expect(page.locator("body")).toBeVisible();
  });

  test("UAT-B-11: creator follow returns 401 for guest via API", async () => {
    const r = await api("POST", "/creators/fake-slug/follow");
    expect(r.status).toBe(401);
  });

  test("UAT-B-12: messaging POST returns 401 for guest via API", async () => {
    const r = await api("POST", "/messages/conversations", { body: { recipientId: "x" } });
    expect(r.status).toBe(401);
  });
});
