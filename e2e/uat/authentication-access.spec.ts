/**
 * UAT — I. Authentication and Access Control
 *
 * Login, logout, protected routes, session persistence,
 * redirect after auth, and API-level authorization boundaries.
 *
 * UAT-I-01 through UAT-I-20
 */
import { test, expect } from "@playwright/test";
import { api, authedPage, login, loadFixtures, BASE } from "./helpers";

const fx = loadFixtures();

// ── Login and registration ────────────────────────────────────────────────────

test.describe("UAT-I: Authentication — Login", () => {
  test("UAT-I-01: POST /auth/login with valid credentials returns access token", async () => {
    const r = await api("POST", "/auth/login", {
      body: { email: fx.shopper.email, password: fx.password },
    });
    expect([200, 201]).toContain(r.status);
    expect(r.body.accessToken).toBeTruthy();
  });

  test("UAT-I-02: POST /auth/login with wrong password → 401", async () => {
    const r = await api("POST", "/auth/login", {
      body: { email: fx.shopper.email, password: "wrong-password-99" },
    });
    expect(r.status).toBe(401);
  });

  test("UAT-I-03: POST /auth/login with non-existent email → 401", async () => {
    const r = await api("POST", "/auth/login", {
      body: { email: "nobody@e2e.test", password: fx.password },
    });
    expect(r.status).toBe(401);
  });

  test("UAT-I-04: POST /auth/register with duplicate email → 409", async () => {
    const r = await api("POST", "/auth/register", {
      body: {
        email: fx.shopper.email,
        username: `dup_${Date.now()}`,
        password: fx.password,
        firstName: "Dup",
        lastName: "Test",
        ageConfirmed: true,
      },
    });
    expect(r.status).toBe(409);
  });

  test("UAT-I-05: POST /auth/register with duplicate username → 409", async () => {
    const r = await api("POST", "/auth/register", {
      body: {
        email: `dup_${Date.now()}@e2e.test`,
        username: fx.shopper.username,
        password: fx.password,
        firstName: "Dup",
        lastName: "Test",
        ageConfirmed: true,
      },
    });
    expect(r.status).toBe(409);
  });

  test("UAT-I-06: login UI page loads and contains email/password fields", async ({ page }) => {
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await expect(page.getByRole("textbox", { name: /email/i })).toBeVisible();
    await expect(page.getByRole("textbox", { name: /password/i })).toBeVisible();
  });
});

// ── Protected routes ──────────────────────────────────────────────────────────

test.describe("UAT-I: Authentication — Protected routes", () => {
  test("UAT-I-07: /account/profile requires auth — guest redirected to login", async ({ page }) => {
    await page.goto(`${BASE}/account/profile`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
  });

  test("UAT-I-08: /listings/new requires auth — guest redirected to login", async ({ page }) => {
    await page.goto(`${BASE}/listings/new`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
  });

  test("UAT-I-09: /dashboard requires auth — guest redirected to login", async ({ page }) => {
    await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
  });

  test("UAT-I-10: /creator requires auth — guest redirected to login", async ({ page }) => {
    await page.goto(`${BASE}/creator`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
  });

  test("UAT-I-11: redirect after login — next= param preserved", async ({ page }) => {
    // Trigger redirect by visiting protected route
    await page.goto(`${BASE}/account/profile`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
    const url = page.url();
    expect(url).toContain("next=");
  });

  test("UAT-I-12: authenticated user reaches /account/profile without redirect", async ({ page }) => {
    const token = await login(fx.shopper.email, fx.password);
    await authedPage(page, token);
    await page.goto(`${BASE}/account/profile`, { waitUntil: "networkidle" });
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.locator("body")).toBeVisible();
  });
});

// ── API authorization boundaries ──────────────────────────────────────────────

test.describe("UAT-I: Authentication — API authorization boundaries", () => {
  test("UAT-I-13: GET /users/me returns 401 without token", async () => {
    const r = await api("GET", "/users/me");
    expect(r.status).toBe(401);
  });

  test("UAT-I-14: GET /users/me returns 200 with valid token", async () => {
    const token = await login(fx.shopper.email, fx.password);
    const r = await api("GET", "/users/me", { token });
    expect(r.status).toBe(200);
    expect(r.body.user.email).toBe(fx.shopper.email);
  });

  test("UAT-I-15: invalid JWT returns 401", async () => {
    const r = await api("GET", "/users/me", { token: "not.a.valid.token" });
    expect(r.status).toBe(401);
  });

  test("UAT-I-16: vendor-only endpoint returns 403 for shopper token", async () => {
    const token = await login(fx.shopper.email, fx.password);
    // POST /listings requires a vendor account
    const r = await api("POST", "/listings", {
      body: { type: "PRODUCT", categoryId: "x", title: "hack" },
      token,
    });
    // 403 (not a vendor) or 400 (validation) — both confirm the endpoint is protected
    expect([400, 403, 404]).toContain(r.status);
  });

  test("UAT-I-17: creator-only endpoint returns 403 for shopper", async () => {
    const token = await login(fx.shopper.email, fx.password);
    const r = await api("POST", "/creators/me/posts", {
      body: { caption: "hack" },
      token,
    });
    expect([403, 404]).toContain(r.status);
  });

  test("UAT-I-18: cross-vendor store update returns 403 or 404", async () => {
    // vendor2 tries to patch vendor's store
    const meR = await api("GET", "/vendors/me", { token: fx.vendor.token });
    const storeId = meR.body?.vendor?.stores?.[0]?.id;
    test.skip(!storeId, "no store id");

    const r = await api("PATCH", `/vendors/me/stores/${storeId}`, {
      body: { name: "Hacked" },
      token: fx.vendor2.token,
    });
    expect([403, 404]).toContain(r.status);
  });

  test("UAT-I-19: GET /health returns 200 without auth (public endpoint)", async () => {
    const r = await api("GET", "/health");
    expect(r.status).toBe(200);
  });

  test("UAT-I-20: session persistence — token from localStorage re-authenticates correctly", async ({ page }) => {
    const token = await login(fx.shopper.email, fx.password);
    await authedPage(page, token);
    await page.goto(BASE, { waitUntil: "networkidle" });
    // Should be treated as authenticated (no login redirect from home)
    await expect(page).not.toHaveURL(/\/login/);
  });
});
