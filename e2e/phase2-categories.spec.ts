/**
 * Phase 2 — shared CategoryBrowser on Search, guest auth gating and
 * the shopper interests prompt.
 *
 * Anonymous flows need no fixtures. The interests prompt requires a
 * signed-in shopper with an empty interest set — the spec clears
 * interests via the API first so the assertion is deterministic.
 */
import { test, expect, type Page } from "@playwright/test";
import path from "path";
import fs from "fs";

const API = process.env.E2E_API_URL ?? "http://localhost:4000/api";
const FIXTURE_PATH = path.join(__dirname, ".fixtures.json");
const fixtures = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf-8")) as {
  password: string;
  shopper: { email: string };
};

async function api(method: string, p: string, body?: unknown, token?: string) {
  const res = await fetch(`${API}${p}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function shopperToken() {
  const r = await api("POST", "/auth/login", {
    email: fixtures.shopper.email,
    password: fixtures.password,
  });
  const token = (r.body as { accessToken?: string })?.accessToken;
  if (!token) {
    throw new Error(`shopper login failed: ${r.status} ${JSON.stringify(r.body)}`);
  }
  return token;
}

async function authedPage(page: Page, token: string) {
  await page.addInitScript((t) => {
    window.localStorage.setItem("loop_neara.access_token", t);
  }, token);
}

test.describe("CategoryBrowser on Search", () => {
  test("idle state browses categories and selection filters results", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/search", {
      waitUntil: "networkidle",
    });
    // Idle state shows the shared browser, not a dead end.
    await expect(
      page.getByRole("heading", { name: "Browse categories" }),
    ).toBeVisible();
    await expect(
      page.getByLabel("Search categories", { exact: true }),
    ).toBeVisible();

    // Drill into the first root card that has children — branch cards
    // carry the small "All" select chip, leaves don't.
    const firstBranch = page
      .locator('ul[aria-label="All categories"] li')
      .filter({
        has: page.getByRole("button", { name: "All", exact: true }),
      })
      .first();
    await expect(firstBranch).toBeVisible();
    // The card button is the first button inside the <li>.
    await firstBranch.getByRole("button").first().click();

    // Breadcrumb Back appears and the level changed. (has-text avoids
    // the Search page's own header Back button, which has no text.)
    await expect(
      page.locator("button", { hasText: "Back" }).first(),
    ).toBeVisible();

    // Category search inside the browser finds a nested leaf directly.
    await page.getByLabel("Search categories", { exact: true }).fill("dress");
    const hit = page
      .locator('ul[aria-label="Matching categories"] li button')
      .first();
    await expect(hit).toBeVisible();
    await hit.click();

    // Selection applied the ?category= filter and ran the search.
    await expect(page).toHaveURL(/category=/);
    // The CategoryPicker trigger now shows the resolved selection.
    await expect(
      page.getByRole("button", { name: /Filter by category/ }),
    ).not.toContainText("All categories");
  });

  test("category search with no match shows a graceful empty state", async ({
    page,
  }) => {
    await page.goto("http://localhost:3000/search", {
      waitUntil: "networkidle",
    });
    await page
      .getByLabel("Search categories", { exact: true })
      .fill("zzz-no-such-category-xyz");
    await expect(
      page.getByText(/No categories match/),
    ).toBeVisible();
  });
});

test.describe("Guest auth gating", () => {
  test("anonymous like attempt opens the auth prompt with a return path", async ({
    page,
  }) => {
    // Any published listing — the engagement bar gates like/save/comment.
    const feed = await api("GET", "/listings/feed?limit=1");
    const item = (feed.body as { items?: { slug?: string }[] })?.items?.[0];
    test.skip(!item?.slug, "feed has no listing to test against");
    await page.goto(`http://localhost:3000/listings/${item!.slug}`, {
      waitUntil: "networkidle",
    });
    // First reaction button in the engagement bar ("React").
    const like = page
      .getByRole("button", { name: "React", exact: true })
      .first();
    await like.click();
    // AuthPromptSheet — a dialog prompting sign up / log in.
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    const login = sheet.getByRole("link", { name: /log in/i });
    await expect(login).toBeVisible();
    const href = await login.getAttribute("href");
    expect(href).toContain("next=");
    // Content preserved — the listing page is still there.
    await expect(page).toHaveURL(/\/listings\//);
  });
});

test.describe("Shopper interests", () => {
  test("prompt appears for a shopper with no interests and can be skipped", async ({
    page,
  }) => {
    const token = await shopperToken();
    // Deterministic: clear any saved interests so the prompt is eligible.
    await api("PUT", "/users/me/interests", { categoryIds: [] }, token);
    await authedPage(page, token);
    await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
    const sheet = page.getByRole("dialog", { name: "Pick your interests" });
    await expect(sheet).toBeVisible({ timeout: 15000 });
    // Multi-select chips come from the live roots endpoint.
    await expect(sheet.locator("button[aria-pressed]").first()).toBeVisible();
    await sheet.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(sheet).toBeHidden();
    // Feed still usable — no gate.
    await expect(page.locator("body")).toBeVisible();
  });
});
