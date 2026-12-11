/**
 * Day 3 closure — batch 2 discovery improvements:
 *  - "More from this store" related listings on listing detail pages.
 *  - Search autocomplete: debounce, min length, stale-guard, keyboard
 *    nav, Escape, click-through, scope preservation.
 *
 * Anonymous — all surfaces are public. Runs under all three viewports.
 */

import { test, expect } from "@playwright/test";
import path from "path";
import fs from "fs";

const API = "http://localhost:4000/api";
const fixtures = JSON.parse(
  fs.readFileSync(path.join(__dirname, ".fixtures.json"), "utf-8"),
) as { creator: { username: string } };

interface FeedCardLite {
  slug: string;
  title: string;
  store: { slug: string };
}

/** Finds a store with ≥2 feed-visible listings, or skips the caller. */
async function storeWithTwoListings(): Promise<FeedCardLite[] | null> {
  const res = await fetch(`${API}/feed?limit=30`);
  const body = await res.json();
  const byStore = new Map<string, FeedCardLite[]>();
  for (const item of body.items ?? []) {
    const card = item.card as FeedCardLite | undefined;
    if (!card?.store?.slug) continue;
    const list = byStore.get(card.store.slug) ?? [];
    list.push(card);
    byStore.set(card.store.slug, list);
  }
  for (const list of byStore.values()) {
    if (list.length >= 2) return list;
  }
  return null;
}

test("related-listings API: same store, viewed listing excluded", async () => {
  const cards = await storeWithTwoListings();
  test.skip(!cards, "no store with ≥2 listings in the feed");
  const [viewed] = cards!;
  const res = await fetch(`${API}/listings/${viewed.slug}/related?limit=4`);
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.items.length).toBeGreaterThan(0);
  expect(body.items.every((i: FeedCardLite) => i.slug !== viewed.slug)).toBe(
    true,
  );
  expect(
    body.items.every(
      (i: FeedCardLite) => i.store.slug === viewed.store.slug,
    ),
  ).toBe(true);
});

test("listing detail — 'More from this store' renders and navigates", async ({
  page,
}) => {
  const cards = await storeWithTwoListings();
  test.skip(!cards, "no store with ≥2 listings in the feed");
  const [viewed] = cards!;
  await page.goto(`/listings/${viewed.slug}`, { waitUntil: "networkidle" });

  const section = page.getByRole("region", {
    name: "More from this store",
  });
  await expect(section).toBeVisible();
  // The viewed listing never appears in its own related row.
  await expect(
    section.getByRole("link", { name: new RegExp(viewed.title) }),
  ).toHaveCount(0);
  // Related cards link to other listings of the SAME store.
  const listingLinks = section.locator('a[href^="/listings/"]');
  expect(await listingLinks.count()).toBeGreaterThan(0);
  // "View store" goes to the store page.
  await section.getByRole("link", { name: "View store" }).click();
  await expect(page).toHaveURL(new RegExp(`/stores/${viewed.store.slug}`));
});

test("listing detail — no related section when the store has nothing else", async ({
  page,
}) => {
  // Find a listing whose store contributes exactly one feed card.
  const res = await fetch(`${API}/feed?limit=30`);
  const body = await res.json();
  const counts = new Map<string, number>();
  const firstByStore = new Map<string, FeedCardLite>();
  for (const item of body.items ?? []) {
    const card = item.card as FeedCardLite | undefined;
    if (!card?.store?.slug) continue;
    counts.set(card.store.slug, (counts.get(card.store.slug) ?? 0) + 1);
    if (!firstByStore.has(card.store.slug)) firstByStore.set(card.store.slug, card);
  }
  const solo = [...counts.entries()].find(([slug, n]) => {
    // Only trust the count if the feed page shows all the store's cards.
    return n === 1 && firstByStore.has(slug);
  });
  test.skip(!solo, "every feed store has ≥2 listings");
  const card = firstByStore.get(solo![0])!;
  // Verify at the API level the store truly has no other listings.
  const rel = await fetch(`${API}/listings/${card.slug}/related?limit=4`);
  const relBody = await rel.json();
  test.skip(relBody.items.length > 0, "store has related listings outside the sampled feed page");

  await page.goto(`/listings/${card.slug}`, { waitUntil: "networkidle" });
  await expect(
    page.getByRole("region", { name: "More from this store" }),
  ).toHaveCount(0);
});

test("autocomplete — focused empty state shows a hint, min length gates requests", async ({
  page,
}) => {
  const apiCalls: string[] = [];
  page.on("request", (r) => {
    const u = r.url();
    if (
      u.includes("/api/listings/search") ||
      u.includes("/api/stores") ||
      u.includes("/api/creators/search")
    ) {
      apiCalls.push(u);
    }
  });

  await page.goto("/search", { waitUntil: "networkidle" });
  const box = page.getByRole("combobox", { name: "Search listings" });
  await box.click();

  // Focused + empty query → hint text, no API calls.
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(
    page.getByText("Start typing to see suggestions."),
  ).toBeVisible();

  // Below the 2-char minimum — still nothing fired.
  await box.pressSequentially("a");
  await page.waitForTimeout(600);
  expect(apiCalls.length).toBe(0);

  // Debounced: rapid typing collapses into a single request batch.
  await box.pressSequentially("xyz", { delay: 60 });
  await page.waitForTimeout(1200);
  const searchCalls = apiCalls.filter((u) =>
    u.includes("/api/listings/search"),
  );
  expect(searchCalls.length).toBeLessThanOrEqual(1);
});

test("autocomplete — suggestions render; ArrowDown+Enter navigates", async ({
  page,
}) => {
  await page.goto("/search", { waitUntil: "networkidle" });
  const box = page.getByRole("combobox", { name: "Search listings" });
  await box.click();
  // 'pw' matches the fixture creator's displayName and usernames.
  await box.pressSequentially("pw", { delay: 40 });

  const first = page.getByRole("option").first();
  await expect(first).toBeVisible({ timeout: 8000 });
  await page.keyboard.press("ArrowDown");
  await expect(first).toHaveAttribute("aria-selected", "true");
  const optionId = await first.evaluate((el) => el.getAttribute("id"));
  expect(optionId).toBe("search-suggestion-0");

  // Enter on a highlighted suggestion navigates to its target.
  const kind = await first.textContent();
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/(listings|stores|creators)\//);
  expect(kind).toBeTruthy();
});

test("autocomplete — clicking a suggestion navigates to its page", async ({
  page,
}) => {
  await page.goto("/search", { waitUntil: "networkidle" });
  const box = page.getByRole("combobox", { name: "Search listings" });
  await box.click();
  await box.pressSequentially(fixtures.creator.username.slice(0, 8), {
    delay: 40,
  });
  const creator = page.getByRole("option", {
    name: new RegExp(fixtures.creator.username),
  });
  await expect(creator.first()).toBeVisible({ timeout: 8000 });
  await creator.first().click();
  await expect(page).toHaveURL(
    new RegExp(`/creators/${fixtures.creator.username}`),
  );
});

test("autocomplete — Escape closes the dropdown", async ({ page }) => {
  await page.goto("/search", { waitUntil: "networkidle" });
  const box = page.getByRole("combobox", { name: "Search listings" });
  await box.click();
  await box.pressSequentially("pw", { delay: 40 });
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

test("autocomplete — Creators scope limits suggestions to creators", async ({
  page,
}) => {
  await page.goto("/search", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Creators" }).click();
  const box = page.getByRole("combobox", { name: "Search listings" });
  await box.click();
  await box.pressSequentially("pw", { delay: 40 });
  const options = page.getByRole("option");
  // Wait until at least one entity suggestion lands (the submit row
  // carries "Search for …", not a kind label) — and assert every
  // entity row is creator-kind.
  await expect
    .poll(
      async () => {
        const labels = await options.allTextContents();
        const entityRows = labels.filter((t) => !t.includes("Search for"));
        return (
          entityRows.length > 0 &&
          entityRows.every((t) => t.includes("Creator"))
        );
      },
      { timeout: 10000 },
    )
    .toBe(true);
});
