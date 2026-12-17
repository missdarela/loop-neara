/**
 * Day 4 Batch A — listing integrity (F-01) and multi-store listing
 * creation (F-02).
 *
 * F-02: POST /listings accepts an explicit storeId, validated server-side
 * as owned + ACTIVE; the dashboard's persisted selection reaches the
 * draft-creation call in the listing wizard.
 * F-01: a PUBLISHED listing cannot be PATCHed into a state the publish
 * gate would reject (empty description, missing condition/pricing,
 * removed coordinates) — while drafts stay freely editable.
 *
 * API-level checks are viewport-agnostic; they run under every project.
 * Fixture stores/listings are created per project run and cleaned up via
 * Prisma in afterAll.
 */

import { test, expect } from "@playwright/test";
import { createRequire } from "module";
import path from "path";
import fs from "fs";

const API = "http://localhost:4000/api";
const fixtures = JSON.parse(
  fs.readFileSync(path.join(__dirname, ".fixtures.json"), "utf-8"),
) as {
  password: string;
  vendor: { email: string; username: string; token: string };
  allThree: { email: string; username: string; token: string };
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

function getPrisma() {
  const requireBackend = createRequire(
    path.join(__dirname, "..", "backend", "package.json"),
  );
  const { PrismaClient } = requireBackend("@prisma/client");
  return new PrismaClient();
}

// A route callback awaiting route.fetch() can outlive its test when the
// backend is slow — drop leftover routes quietly instead of failing the
// next test with "route.fetch: Test ended".
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

/** First leaf node of the public category tree. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function firstLeaf(nodes: any[]): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const walk = (list: any[]): string | null => {
    for (const n of list) {
      if (!n.children || n.children.length === 0) return n.id;
      const hit = walk(n.children);
      if (hit) return hit;
    }
    return null;
  };
  const id = walk(nodes);
  if (!id) throw new Error("no leaf category found");
  return id;
}

async function leafCategoryId(type: "PRODUCT" | "SERVICE") {
  const r = await api("GET", `/categories?type=${type}`);
  if (r.status !== 200) throw new Error(`categories: ${r.status}`);
  return firstLeaf(r.body.categories);
}

async function vendorStoreIds(token: string) {
  const r = await api("GET", "/vendors/me", { token });
  if (r.status !== 200) throw new Error(`vendors/me: ${r.status}`);
  const stores = r.body.vendor.stores ?? [];
  if (!stores.length) throw new Error("vendor has no stores");
  return stores.map((s: { id: string }) => s.id) as string[];
}

// ─── F-02: explicit store selection on creation ──────────────────────

test.describe.serial("F-02 — multi-store listing creation", () => {
  const token = fixtures.vendor.token;
  let storeA = "";
  let storeB = "";
  let categoryId = "";
  const createdListingIds: string[] = [];

  test.beforeAll(async () => {
    [storeA] = await vendorStoreIds(token);
    const sb = await api("POST", "/vendors/me/stores", {
      token,
      body: { storeName: `E2E BatchA Store ${Date.now()}` },
    });
    if (sb.status !== 201 || !sb.body?.store?.id) {
      throw new Error(`store B create: ${JSON.stringify(sb.body)}`);
    }
    storeB = sb.body.store.id;
    categoryId = await leafCategoryId("PRODUCT");
  });

  test.afterAll(async () => {
    const prisma = getPrisma();
    try {
      if (createdListingIds.length) {
        await prisma.listing.deleteMany({
          where: { id: { in: createdListingIds } },
        });
      }
      if (storeB) {
        await prisma.store
          .delete({ where: { id: storeB } })
          .catch(() => undefined);
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  const draftBody = (storeId?: string) => ({
    title: "E2E BatchA draft",
    type: "PRODUCT",
    categoryId,
    ...(storeId ? { storeId } : {}),
  });

  test("explicit storeId targets that store (A and B)", async () => {
    for (const target of [storeA, storeB]) {
      const r = await api("POST", "/listings", {
        token,
        body: draftBody(target),
      });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      expect(r.body.listing.store.id).toBe(target);
      createdListingIds.push(r.body.listing.id);
    }
  });

  test("omitted storeId falls back to the primary ACTIVE store", async () => {
    const r = await api("POST", "/listings", { token, body: draftBody() });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.listing.store.id).toBe(storeA);
    createdListingIds.push(r.body.listing.id);
  });

  test("store owned by another vendor → 404", async () => {
    const [foreignId] = await vendorStoreIds(fixtures.allThree.token);
    const r = await api("POST", "/listings", {
      token,
      body: draftBody(foreignId),
    });
    expect(r.status).toBe(404);
    expect(r.body.listing).toBeUndefined();
  });

  test("non-existent store id → 404", async () => {
    const r = await api("POST", "/listings", {
      token,
      body: draftBody("clno_such_store_000000000000"),
    });
    expect(r.status).toBe(404);
  });

  test("inactive (deactivated) store → 400, reactivated store works again", async () => {
    const del = await api("DELETE", `/vendors/me/stores/${storeB}`, { token });
    expect(del.status).toBe(200);
    try {
      const r = await api("POST", "/listings", {
        token,
        body: draftBody(storeB),
      });
      expect(r.status).toBe(400);
    } finally {
      const re = await api("POST", `/vendors/me/stores/${storeB}/reactivate`, {
        token,
      });
      expect(re.status).toBe(201);
    }
    const again = await api("POST", "/listings", {
      token,
      body: draftBody(storeB),
    });
    expect(again.status).toBe(201);
    createdListingIds.push(again.body.listing.id);
  });

  test("suspended store → 400 (status set via Prisma, restored after)", async () => {
    const prisma = getPrisma();
    try {
      await prisma.store.update({
        where: { id: storeB },
        data: { status: "SUSPENDED" },
      });
      const r = await api("POST", "/listings", {
        token,
        body: draftBody(storeB),
      });
      expect(r.status).toBe(400);
    } finally {
      await prisma.store
        .update({ where: { id: storeB }, data: { status: "ACTIVE" } })
        .catch(() => undefined);
      await prisma.$disconnect();
    }
  });
});

// ─── F-01: published-listing edit invariants ─────────────────────────

test.describe.serial("F-01 — published listings cannot be edited invalid", () => {
  const token = fixtures.vendor.token;
  let listingId = "";
  let locationId = "";
  let serviceListingId = "";
  let serviceLocationId = "";
  let draftId = "";

  test.beforeAll(async () => {
    const prisma = getPrisma();
    try {
      const [storeId] = await vendorStoreIds(token);
      const productCat = await leafCategoryId("PRODUCT");
      const serviceCat = await leafCategoryId("SERVICE");
      const stamp = Date.now();
      const loc = await prisma.location.create({
        data: { city: "Lagos", latitude: 6.5244, longitude: 3.3792 },
      });
      locationId = loc.id;
      const listing = await prisma.listing.create({
        data: {
          storeId,
          categoryId: productCat,
          title: "E2E published fixture",
          slug: `e2e-ba-${stamp}`,
          type: "PRODUCT",
          condition: "NEW",
          status: "PUBLISHED",
          mediaMode: "VIDEO",
          description: "Published fixture description",
          locationId: loc.id,
          videos: {
            create: {
              url: "https://res.cloudinary.com/demo/video/upload/samples/sea-turtle.mp4",
              publicId: `e2e-ba-${stamp}`,
              durationSeconds: 60,
            },
          },
        },
      });
      listingId = listing.id;

      const loc2 = await prisma.location.create({
        data: { city: "Lagos", latitude: 6.5244, longitude: 3.3792 },
      });
      serviceLocationId = loc2.id;
      const svc = await prisma.listing.create({
        data: {
          storeId,
          categoryId: serviceCat,
          title: "E2E published service",
          slug: `e2e-ba-svc-${stamp}`,
          type: "SERVICE",
          servicePricingType: "FIXED",
          status: "PUBLISHED",
          mediaMode: "VIDEO",
          description: "Published service fixture",
          locationId: loc2.id,
          videos: {
            create: {
              url: "https://res.cloudinary.com/demo/video/upload/samples/sea-turtle.mp4",
              publicId: `e2e-ba-svc-${stamp}`,
              durationSeconds: 60,
            },
          },
        },
      });
      serviceListingId = svc.id;
    } finally {
      await prisma.$disconnect();
    }
  });

  test.afterAll(async () => {
    const prisma = getPrisma();
    try {
      for (const id of [listingId, serviceListingId, draftId]) {
        if (id) {
          await prisma.listing.delete({ where: { id } }).catch(() => undefined);
        }
      }
      for (const id of [locationId, serviceLocationId]) {
        if (id) {
          await prisma.location.delete({ where: { id } }).catch(() => undefined);
        }
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  test("PATCH description '' → 400, listing keeps its text", async () => {
    const r = await api("PATCH", `/listings/${listingId}`, {
      token,
      body: { description: "" },
    });
    expect(r.status).toBe(400);

    const prisma = getPrisma();
    try {
      const row = await prisma.listing.findUniqueOrThrow({
        where: { id: listingId },
      });
      expect(row.description).toBe("Published fixture description");
      expect(row.status).toBe("PUBLISHED");
    } finally {
      await prisma.$disconnect();
    }
  });

  test("PATCH location: null → 400 (cannot strip required coordinates)", async () => {
    const r = await api("PATCH", `/listings/${listingId}`, {
      token,
      body: { location: null },
    });
    expect(r.status).toBe(400);
  });

  test("PATCH location without coordinates → 400", async () => {
    const r = await api("PATCH", `/listings/${listingId}`, {
      token,
      body: { location: { city: "Nowhere" } },
    });
    expect(r.status).toBe(400);
  });

  test("PATCH condition: null on a PRODUCT → 400", async () => {
    const r = await api("PATCH", `/listings/${listingId}`, {
      token,
      body: { condition: null },
    });
    expect(r.status).toBe(400);
  });

  test("PATCH servicePricingType: null on a SERVICE → 400", async () => {
    const r = await api("PATCH", `/listings/${serviceListingId}`, {
      token,
      body: { servicePricingType: null },
    });
    expect(r.status).toBe(400);
  });

  test("valid description + location edits still succeed", async () => {
    const r = await api("PATCH", `/listings/${listingId}`, {
      token,
      body: {
        description: "Updated — still valid",
        location: { city: "Abuja", latitude: 9.0579, longitude: 7.4951 },
      },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.listing.description).toBe("Updated — still valid");
    expect(Number(r.body.listing.location.latitude)).toBeCloseTo(9.0579, 4);
  });

  test("unpublishing (→ ARCHIVED) bypasses the gate and succeeds", async () => {
    const r = await api("PATCH", `/listings/${serviceListingId}`, {
      token,
      body: { status: "ARCHIVED" },
    });
    expect(r.status).toBe(200);
    expect(r.body.listing.status).toBe("ARCHIVED");
  });

  test("a DRAFT can still be saved incomplete", async () => {
    const categoryId = await leafCategoryId("PRODUCT");
    const created = await api("POST", "/listings", {
      token,
      body: { title: "E2E draft", type: "PRODUCT", categoryId },
    });
    expect(created.status).toBe(201);
    draftId = created.body.listing.id;

    const r = await api("PATCH", `/listings/${draftId}`, {
      token,
      body: { description: "", condition: null },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  });
});

// ─── F-02 UI wiring: the wizard sends the selected store ─────────────

test("listing wizard sends the dashboard-selected store on draft creation", async ({
  page,
}) => {
  const token = fixtures.vendor.token;

  // A second, non-default store — selecting it proves the wizard honours
  // the dashboard's pick rather than always landing on the first store.
  const sb = await api("POST", "/vendors/me/stores", {
    token,
    body: { storeName: `E2E Wizard Store ${Date.now()}` },
  });
  expect(sb.status).toBe(201);
  const storeB = sb.body.store.id as string;
  let draftId = "";

  try {
    // Dashboard switcher persists the pick under this key; the wizard
    // reads it when the draft row is first created (first media upload).
    await page.addInitScript(
      ([t, sid]) => {
        window.localStorage.setItem("loop_neara.access_token", t);
        window.localStorage.setItem("fynd.dashboard.activeStoreId", sid);
      },
      [token, storeB],
    );

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let createBody: any = null;
    await page.route("**/api/listings", async (route) => {
      if (route.request().method() === "POST") {
        createBody = route.request().postDataJSON();
        const res = await route.fetch();
        const json = await res.json().catch(() => null);
        draftId = json?.listing?.id ?? "";
        await route.fulfill({ response: res });
        return;
      }
      await route.continue();
    });
    // Abort the media upload — a real file would create a Cloudinary asset.
    await page.route("**/api/listings/*/images", (route) => route.abort());

    await page.goto("/listings/new", { waitUntil: "domcontentloaded" });
    // Step 1 — type: keep PRODUCT, switch media format to images.
    const imageRadio = page.getByRole("radio", { name: /image listing/i });
    await expect(imageRadio).toBeVisible({ timeout: 15000 });
    await imageRadio.click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    // Step 2 — category: drill until a selection enables Next.
    await expect(page).toHaveURL(/\/listings\/new\/category/);
    const next = page.getByRole("button", { name: "Next", exact: true });
    for (let i = 0; i < 4 && !(await next.isEnabled()); i++) {
      await page.locator("li button").first().click();
    }
    await expect(next).toBeEnabled();
    await next.click();
    // Step 3 — images: picking a file creates the draft server-side.
    await expect(page).toHaveURL(/\/listings\/new\/images/);
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: "e2e.png", mimeType: "image/png", buffer: png });

    await expect
      .poll(() => createBody?.storeId, { timeout: 10000 })
      .toBe(storeB);
    expect(createBody.mediaMode).toBe("IMAGE");
  } finally {
    const prisma = getPrisma();
    try {
      if (draftId) {
        await prisma.listing.delete({ where: { id: draftId } }).catch(() => undefined);
      }
      await prisma.store.delete({ where: { id: storeB } }).catch(() => undefined);
    } finally {
      await prisma.$disconnect();
    }
  }
});

// ─── Stale store selection: invalid explicit pick fails loudly ───────

test("stale persisted store id surfaces an actionable error — no silent fallback", async ({
  page,
}) => {
  const token = fixtures.vendor.token;
  // A store id that never existed — the persisted pick is stale.
  await page.addInitScript(
    ([t]) => {
      window.localStorage.setItem("loop_neara.access_token", t);
      window.localStorage.setItem(
        "fynd.dashboard.activeStoreId",
        "clno_stale_store_000000000000",
      );
    },
    [token],
  );

  let createStatus = 0;
  await page.route("**/api/listings", async (route) => {
    if (route.request().method() === "POST") {
      const res = await route.fetch();
      createStatus = res.status();
      await route.fulfill({ response: res });
      return;
    }
    await route.continue();
  });
  await page.route("**/api/listings/*/images", (route) => route.abort());

  await page.goto("/listings/new", { waitUntil: "domcontentloaded" });
  const imageRadio = page.getByRole("radio", { name: /image listing/i });
  await expect(imageRadio).toBeVisible({ timeout: 15000 });
  await imageRadio.click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/\/listings\/new\/category/);
  const next = page.getByRole("button", { name: "Next", exact: true });
  for (let i = 0; i < 4 && !(await next.isEnabled()); i++) {
    await page.locator("li button").first().click();
  }
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page).toHaveURL(/\/listings\/new\/images/);

  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "e2e.png", mimeType: "image/png", buffer: png });

  // The draft POST must 404 — never silently created under another store.
  await expect.poll(() => createStatus, { timeout: 10000 }).toBe(404);
  // …and the vendor sees a prompt to pick another store, not a dead end.
  await expect(
    page.getByText(/selected store is no longer available/i),
  ).toBeVisible({ timeout: 10000 });
});

// ─── Mobile hit-target: normal click must advance the wizard ─────────

test("Next button works with a normal click — VIDEO flow", async ({
  page,
}) => {
  await page.addInitScript(
    ([t]) => window.localStorage.setItem("loop_neara.access_token", t),
    [fixtures.vendor.token],
  );
  await page.goto("/listings/new", { waitUntil: "domcontentloaded" });
  // VIDEO is the default media mode — just advance.
  const videoRadio = page.getByRole("radio", { name: /video listing/i });
  await expect(videoRadio).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/\/listings\/new\/category/);
});

test("Next button works with a normal click — IMAGE flow", async ({
  page,
}) => {
  await page.addInitScript(
    ([t]) => window.localStorage.setItem("loop_neara.access_token", t),
    [fixtures.vendor.token],
  );
  await page.goto("/listings/new", { waitUntil: "domcontentloaded" });
  const imageRadio = page.getByRole("radio", { name: /image listing/i });
  await expect(imageRadio).toBeVisible({ timeout: 15000 });
  await imageRadio.click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/\/listings\/new\/category/);
});
