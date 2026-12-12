/**
 * Reaction toggle + floating meaning label — regression coverage for
 * the remove→re-add bug and the success-feedback label.
 *
 * Two surfaces are exercised:
 *  - listing detail (lazy /engagement/summary viewer path)
 *  - the Window Shop feed grid (batched /engagement/state viewer path)
 *
 * Runs at desktop/tablet/mobile viewports via the project matrix.
 */

import { test, expect, type Page, type TestInfo } from "@playwright/test";
import path from "path";
import fs from "fs";

const API = "http://localhost:4000/api";
const fixtures = JSON.parse(
  fs.readFileSync(path.join(__dirname, ".fixtures.json"), "utf-8"),
) as {
  password: string;
  shopper: { email: string };
  shopper2: { email: string };
  vendor: { email: string };
  gate: { email: string };
  grand: { email: string };
};

async function api(
  method: string,
  p: string,
  { body, token }: { body?: unknown; token?: string } = {},
) {
  const res = await fetch(`${API}${p}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return {
    status: res.status,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: (await res.json().catch(() => null)) as any,
  };
}

async function login(email: string) {
  const r = await api("POST", "/auth/login", {
    body: { email, password: fixtures.password },
  });
  if (r.status !== 201 && r.status !== 200) {
    throw new Error(`login failed for ${email}: ${JSON.stringify(r.body)}`);
  }
  return r.body.accessToken as string;
}

const ACTORS = ["shopper", "shopper2", "vendor", "gate", "grand"] as const;
const PROJECTS = ["desktop", "tablet", "mobile"];

/** Rotating actor per project keeps throttle buckets clear. */
async function actorToken(testInfo: TestInfo, slot: number) {
  const idx =
    (PROJECTS.indexOf(testInfo.project.name) + slot) % ACTORS.length;
  return login(fixtures[ACTORS[idx]].email);
}

async function anyListing() {
  const r = await api("GET", "/listings/feed?limit=1");
  if (r.status !== 200 || !r.body?.items?.[0]) {
    throw new Error(`feed empty: ${JSON.stringify(r.body)}`);
  }
  return r.body.items[0] as { id: string; slug: string };
}

async function injectSession(page: Page, token: string) {
  await page.addInitScript((t) => {
    window.localStorage.setItem("loop_neara.access_token", t);
  }, token);
}

const REACT_BTN =
  'button[aria-label="React"]:visible, button[aria-label="Change reaction"]:visible';

test("listing detail — remove, re-add, switch + meaning label", async ({
  page,
}, testInfo) => {
  const token = await actorToken(testInfo, 3);
  const listing = await anyListing();
  // Clean slate + baseline total for count assertions.
  await api("DELETE", `/engagement/reactions?targetType=listing&targetId=${listing.id}`, {
    token,
  });
  const base = (
    await api(
      "GET",
      `/engagement/summary?targetType=listing&targetId=${listing.id}`,
      { token },
    )
  ).body.total as number;

  await injectSession(page, token);
  await page.goto(`/listings/${listing.slug}`);
  const btn = page.locator(REACT_BTN).first();
  await btn.waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200); // let the lazy summary resolve

  const meaning = page.locator("[data-floating-meaning]");
  const pick = async (title: string) => {
    await btn.click();
    await page.locator(`button[title="${title}"]`).click();
  };

  // 1. Add LOVE — label "Love" appears, then disappears on its own.
  await pick("Love");
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect(meaning).toHaveText("Love");
  await expect(btn).toContainText(String(base + 1));
  await expect(meaning).toHaveCount(0); // auto-clears after ~0.9s

  // 2. Remove LOVE — no label on removal.
  await pick("Love");
  await expect(btn).toHaveAttribute("aria-pressed", "false");
  await expect(meaning).toHaveCount(0);
  await expect(btn).toContainText(String(base));

  // 3. Re-add LOVE — the toggle bug lived here.
  await pick("Love");
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect(meaning).toHaveText("Love");
  await expect(meaning).toHaveCount(0);

  // 4. Switch to FIRE — replacement keeps total flat.
  await pick("Fire");
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect(btn).toContainText("🔥");
  await expect(btn).toContainText(String(base + 1));
  await expect(meaning).toHaveText("Fire");

  // 5. Remove FIRE.
  await pick("Fire");
  await expect(btn).toHaveAttribute("aria-pressed", "false");
  await expect(btn).toContainText(String(base));
});

test("listing detail — failed requests keep prior state, no label", async ({
  page,
}, testInfo) => {
  const token = await actorToken(testInfo, 7);
  const listing = await anyListing();
  await api("DELETE", `/engagement/reactions?targetType=listing&targetId=${listing.id}`, {
    token,
  });

  await injectSession(page, token);
  await page.goto(`/listings/${listing.slug}`);
  const btn = page.locator(REACT_BTN).first();
  await btn.waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200);

  const meaning = page.locator("[data-floating-meaning]");

  // Failed PUT — stays unreacted, no success label.
  await page.route("**/api/engagement/reactions", (route) => {
    if (route.request().method() === "PUT") {
      return route.fulfill({ status: 500, body: "{}" });
    }
    return route.continue();
  });
  await btn.click();
  await page.locator('button[title="Love"]').click();
  await expect(btn).toHaveAttribute("aria-pressed", "false");
  await expect(meaning).toHaveCount(0);
  await page.unroute("**/api/engagement/reactions");

  // Real add succeeds after the failure.
  await btn.click();
  await page.locator('button[title="Love"]').click();
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect(meaning).toHaveCount(0);

  // Failed DELETE — stays reacted, still no label.
  await page.route("**/api/engagement/reactions**", (route) => {
    if (route.request().method() === "DELETE") {
      return route.fulfill({ status: 500, body: "{}" });
    }
    return route.continue();
  });
  await btn.click();
  await page.locator('button[title="Love"]').click();
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect(meaning).toHaveCount(0);
  await page.unroute("**/api/engagement/reactions**");

  // Cleanup — real delete works.
  await btn.click();
  await page.locator('button[title="Love"]').click();
  await expect(btn).toHaveAttribute("aria-pressed", "false");
});

test("feed card — batched viewer path survives refetch", async ({
  page,
}, testInfo) => {
  const token = await actorToken(testInfo, 9);
  await injectSession(page, token);
  await page.goto("/");
  const btn = page.locator(REACT_BTN).first();
  await btn.waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500); // batched viewer state

  const meaning = page.locator("[data-floating-meaning]").first();
  const pick = async (title: string) => {
    await btn.click();
    await page.locator(`button[title="${title}"]`).first().click();
  };

  // Full cycle on a batched card.
  await pick("Love");
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect(meaning).toHaveText("Love");

  // Scroll to trigger a page append — the resulting /engagement/state
  // refresh must not stomp the applied reaction.
  await page.mouse.wheel(0, 3000);
  await page.waitForTimeout(2500);
  await page.mouse.wheel(0, -6000);
  await page.waitForTimeout(500);
  await expect(btn).toHaveAttribute("aria-pressed", "true");

  await pick("Love"); // remove
  await expect(btn).toHaveAttribute("aria-pressed", "false");
  await pick("Slay"); // re-add a different reaction
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect(meaning).toHaveText("Slay");

  await pick("Slay"); // cleanup
  await expect(btn).toHaveAttribute("aria-pressed", "false");
});
