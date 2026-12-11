/**
 * Day 3 closure — batch 1 behaviours:
 *  - Nearby without a selected area opens the location picker instead of
 *    silently serving the global feed (and fires no unfiltered fetch).
 *  - Geolocation denial degrades to a usable prompt, not a dead end.
 *  - Creator search: API + search-page results + navigation to profile.
 *  - The deleted audit fixtures (example.com videos) are gone from the
 *    feed.
 *
 * Mostly anonymous — these are shopper-facing surfaces. Runs under all
 * three viewport projects; request-level assertions are viewport-agnostic.
 */

import { test, expect } from "@playwright/test";
import path from "path";
import fs from "fs";

const API = "http://localhost:4000/api";
const fixtures = JSON.parse(
  fs.readFileSync(path.join(__dirname, ".fixtures.json"), "utf-8"),
) as {
  password: string;
  creator: { email: string; username: string };
};

test("Nearby without a selected area prompts for a location — no global fetch", async ({
  page,
}) => {
  // Track feed requests — Nearby must not fire an unfiltered one.
  const feedCalls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/feed")) feedCalls.push(r.url());
  });

  await page.goto("/", { waitUntil: "networkidle" });
  // Anonymously — no saved preference on this fresh context.
  await page.getByRole("button", { name: "Nearby" }).first().click();

  // The picker opens instead of silently serving global content.
  await expect(
    page.getByRole("dialog", { name: /search area|location/i }),
  ).toBeVisible({ timeout: 5000 });

  // Nearby itself never fetched — the window-shop SSR page makes no
  // client /feed call before the click, so anything here is the bug.
  expect(feedCalls.length).toBe(0);
});

test("Nearby empty state offers a location CTA", async ({ page }) => {
  await page.goto("/?tab=nearby", { waitUntil: "networkidle" });
  // Deep-link: picker opens once hydration settles.
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 8000 });
  // Close it — the empty state behind it still offers the CTA.
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Select a location" }),
  ).toBeVisible();
});

test("geolocation denial inside the picker shows a usable error", async ({
  page,
}) => {
  // Playwright contexts deny geolocation by default — clicking "use
  // current location" must degrade to a message, not hang.
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Nearby" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 5000 });
  const useLocation = dialog.getByRole("button", {
    name: /current location|my location/i,
  });
  if ((await useLocation.count()) === 0) {
    test.skip(true, "no geolocation affordance in this picker mode");
  }
  await useLocation.click();
  await expect(
    dialog.getByText(/couldn't get your location|permissions/i),
  ).toBeVisible({ timeout: 15000 });
  // Place search still works after the denial.
  const placeInput = dialog.getByRole("textbox").first();
  await expect(placeInput).toBeEnabled();
});

test("creator search API matches username and display name", async () => {
  const username = fixtures.creator.username;
  const byUsername = await fetch(
    `${API}/creators/search?q=${encodeURIComponent(username)}`,
  );
  expect(byUsername.status).toBe(200);
  const body = await byUsername.json();
  expect(
    body.creators.some((c: { username: string }) => c.username === username),
  ).toBe(true);

  // Public-safe shape — no account internals.
  const hit = body.creators.find(
    (c: { username: string }) => c.username === username,
  );
  expect(hit).not.toHaveProperty("userId");
  expect(hit).not.toHaveProperty("email");
  expect(hit).not.toHaveProperty("user");

  // Display-name match — take a fragment of the public display name.
  const frag = (hit.displayName || hit.fallbackName || "").slice(0, 6);
  if (frag.length >= 3) {
    const byName = await fetch(
      `${API}/creators/search?q=${encodeURIComponent(frag)}`,
    );
    const nameBody = await byName.json();
    expect(
      nameBody.creators.some(
        (c: { username: string }) => c.username === username,
      ),
    ).toBe(true);
  }

  // Blank query → empty page, never a browse-all.
  const blank = await fetch(`${API}/creators/search?q=%20`);
  const blankBody = await blank.json();
  expect(blankBody.creators).toHaveLength(0);
});

test("search page — Creators scope renders results that navigate to the profile", async ({
  page,
}) => {
  const username = fixtures.creator.username;
  // The query commits through ?q= — go straight to a submitted search.
  await page.goto(`/search?q=${encodeURIComponent(username)}`, {
    waitUntil: "networkidle",
  });
  await page.getByRole("button", { name: "Creators" }).click();
  const result = page.getByRole("link", { name: new RegExp(username) });
  await expect(result.first()).toBeVisible({ timeout: 10000 });
  await result.first().click();
  await expect(page).toHaveURL(new RegExp(`/creators/${username}`));
});

test("audit fixtures are gone — no example.com media in the feed", async () => {
  const feed = await fetch(`${API}/feed?limit=20`);
  const body = await feed.json();
  const slugs = (body.items ?? [])
    .map((i: { card?: { slug?: string } }) => i.card?.slug)
    .filter(Boolean);
  expect(slugs).not.toContain("audit-listing");
  expect(slugs).not.toContain("second-audit-item");
  const serialized = JSON.stringify(body);
  expect(serialized).not.toContain("example.com");
});
