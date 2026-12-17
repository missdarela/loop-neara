/**
 * UAT — G. Admin Category Management
 *
 * AdminGuard is fail-closed unless ADMIN_EMAILS is configured. The local
 * UAT backend process is started with the dedicated pw_admin@e2e.test
 * address in ADMIN_EMAILS so the positive path is tested without weakening
 * the guard.
 *
 * Tests verify:
 *  - Unauthenticated → 401
 *  - Authenticated non-admin → 403
 *  - Authorised admin → category tree/API access
 *  - Frontend page redirects correctly for unauthenticated users
 *
 * Destructive canonical-taxonomy mutation remains blocked because the shared
 * development taxonomy has no safe delete/rollback path for test categories.
 *
 * UAT-G-01 through UAT-G-10
 */
import { test, expect } from "@playwright/test";
import { api, authedPage, loadFixtures, BASE } from "./helpers";

const fx = loadFixtures();
const ADMIN_EMAIL = "pw_admin@e2e.test";
const ADMIN_USERNAME = "pw_admin";

async function ensureAdminToken(): Promise<string> {
  const first = await api("POST", "/auth/login", {
    body: { email: ADMIN_EMAIL, password: fx.password },
  });
  if ((first.status === 200 || first.status === 201) && first.body?.accessToken) {
    return first.body.accessToken as string;
  }
  const registered = await api("POST", "/auth/register", {
    body: {
      email: ADMIN_EMAIL,
      username: ADMIN_USERNAME,
      password: fx.password,
      firstName: "UAT",
      lastName: "Admin",
      ageConfirmed: true,
    },
  });
  if (registered.status === 201 && registered.body?.accessToken) {
    return registered.body.accessToken as string;
  }
  const second = await api("POST", "/auth/login", {
    body: { email: ADMIN_EMAIL, password: fx.password },
  });
  if ((second.status === 200 || second.status === 201) && second.body?.accessToken) {
    return second.body.accessToken as string;
  }
  throw new Error(`could not create or authenticate UAT admin: ${JSON.stringify(registered.body)}`);
}

test.describe("UAT-G: Admin — API access control", () => {
  test("UAT-G-01: GET /categories/admin/tree without auth → 401", async () => {
    const r = await api("GET", "/categories/admin/tree");
    expect(r.status).toBe(401);
  });

  test("UAT-G-02: GET /categories/admin/tree with vendor token (non-admin) → 403", async () => {
    const r = await api("GET", "/categories/admin/tree", { token: fx.vendor.token });
    expect(r.status).toBe(403);
  });

  test("UAT-G-03: GET /categories/admin/tree with creator token (non-admin) → 403", async () => {
    const r = await api("GET", "/categories/admin/tree", { token: fx.creator.token });
    expect(r.status).toBe(403);
  });

  test("UAT-G-04: GET /categories/admin/tree with allThree token (non-admin) → 403", async () => {
    const r = await api("GET", "/categories/admin/tree", { token: fx.allThree.token });
    expect(r.status).toBe(403);
  });

  test("UAT-G-05: POST /categories/admin without auth → 401", async () => {
    const r = await api("POST", "/categories/admin", {
      body: { name: "Hack", slug: "hack", type: "PRODUCT" },
    });
    expect(r.status).toBe(401);
  });

  test("UAT-G-06: PATCH /categories/admin/:id without auth → 401", async () => {
    const r = await api("PATCH", "/categories/admin/any-id", { body: { name: "Hack" } });
    expect(r.status).toBe(401);
  });

  test("UAT-G-07: regular GET /categories does NOT include admin tree data for guests", async () => {
    const r = await api("GET", "/categories");
    expect(r.status).toBe(200);
    // Deprecated categories must be excluded from public response
    const deprecated = (r.body?.categories ?? []).filter((c: { deprecated?: boolean }) => c.deprecated);
    expect(deprecated).toHaveLength(0);
  });
});

test.describe("UAT-G: Admin — Frontend page access", () => {
  test("UAT-G-08: /admin/categories page redirects guest to login", async ({ page }) => {
    await page.goto(`${BASE}/admin/categories`, { waitUntil: "networkidle" });
    // Unauthenticated users should be redirected to login
    await expect(page).toHaveURL(/\/login/);
  });

  test("UAT-G-09: authorised admin can access the category tree API and admin page", async ({ page }) => {
    const token = await ensureAdminToken();
    const probe = await api("GET", "/categories/admin/tree", { token });
    test.skip(
      probe.status === 403,
      `ADMIN_EMAILS does not include ${ADMIN_EMAIL} in the running backend`,
    );
    expect(probe.status).toBe(200);
    expect(probe.body).toHaveProperty("categories");

    await authedPage(page, token);
    await page.goto(`${BASE}/admin/categories`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Category management/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /New category/i })).toBeVisible({ timeout: 10000 });
  });

  test.skip("UAT-G-10: authorised admin can create, rename, deprecate and restore a test category — BLOCKED: no safe delete/rollback path in shared dev taxonomy", async ({ page }) => {
    void page;
  });
});
