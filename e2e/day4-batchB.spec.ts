/**
 * Day 4 Batch B — dashboard UX:
 *  F-03: no page-level horizontal overflow on any /dashboard/* route at
 *        mobile widths, with the header controls still usable.
 *  F-04: a non-ACTIVE VENDOR sees a persistent, accurate suspension
 *        notice — vendor-level only (store suspension must not show it).
 *
 * Vendor/store status is toggled via Prisma (no public suspend API) and
 * always restored in finally. Runs under all viewport projects;
 * 360x800 is covered by an explicit setViewportSize test.
 */

import { test, expect, type Page } from "@playwright/test";
import { createRequire } from "module";
import path from "path";
import fs from "fs";

const API = "http://localhost:4000/api";
const fixtures = JSON.parse(
  fs.readFileSync(path.join(__dirname, ".fixtures.json"), "utf-8"),
) as {
  password: string;
  vendor: { email: string; username: string; token: string };
};

const DASHBOARD_ROUTES = [
  "/dashboard",
  "/dashboard/stores",
  "/dashboard/listings",
  "/dashboard/messages",
  "/dashboard/reviews",
  "/dashboard/profile",
  "/dashboard/settings",
];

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

async function injectSession(page: Page) {
  await page.addInitScript((t) => {
    window.localStorage.setItem("loop_neara.access_token", t);
  }, fixtures.vendor.token);
}

/** Assert the document never overflows its viewport horizontally. */
async function expectNoPageOverflow(page: Page, label: string) {
  const m = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }));
  expect(m.scrollW, `${label}: scrollWidth ${m.scrollW} > clientWidth ${m.clientW}`).toBe(
    m.clientW,
  );
}

async function vendorId(): Promise<string> {
  const prisma = getPrisma();
  try {
    const v = await prisma.vendor.findFirstOrThrow({
      where: { user: { username: fixtures.vendor.username } },
    });
    return v.id;
  } finally {
    await prisma.$disconnect();
  }
}

// ─── F-03: mobile header overflow ────────────────────────────────────

test("no horizontal overflow on any dashboard route at mobile width", async ({
  page,
}) => {
  await injectSession(page);
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  for (const route of DASHBOARD_ROUTES) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    // Let the dashboard data render before measuring.
    await page.waitForTimeout(600);
    await expectNoPageOverflow(page, route);
  }
  expect(consoleErrors).toEqual([]);
});

test("no horizontal overflow at 360x800 on key routes", async ({ page }) => {
  await injectSession(page);
  await page.setViewportSize({ width: 360, height: 800 });
  for (const route of ["/dashboard", "/dashboard/listings", "/dashboard/settings"]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(600);
    await expectNoPageOverflow(page, `360px ${route}`);
  }
});

test("store switcher remains usable at mobile width", async ({ page }) => {
  // Second store so the switcher has a real choice.
  const sb = await api("POST", "/vendors/me/stores", {
    token: fixtures.vendor.token,
    body: { storeName: `E2E Switch Store ${Date.now()}` },
  });
  expect(sb.status).toBe(201);
  const storeB = sb.body.store.id as string;

  try {
    await injectSession(page);
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    const switcher = page.getByRole("combobox", { name: "Active store" });
    await expect(switcher).toBeVisible({ timeout: 15000 });
    await switcher.selectOption(storeB);
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.localStorage.getItem("fynd.dashboard.activeStoreId"),
        ),
      )
      .toBe(storeB);
    await expectNoPageOverflow(page, "switcher");
  } finally {
    const prisma = getPrisma();
    try {
      await prisma.store.delete({ where: { id: storeB } }).catch(() => undefined);
    } finally {
      await prisma.$disconnect();
    }
  }
});

// ─── F-04: vendor-level suspension banner ────────────────────────────

test.describe.serial("vendor suspension banner", () => {
  test("SUSPENDED vendor sees a persistent notice across routes", async ({
    page,
  }) => {
    const id = await vendorId();
    const prisma = getPrisma();
    try {
      await prisma.vendor.update({
        where: { id },
        data: { status: "SUSPENDED" },
      });
      await injectSession(page);
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });

      const alert = page
        .getByRole("alert")
        .filter({ hasText: /vendor account is suspended/i });
      await expect(alert).toBeVisible({ timeout: 15000 });
      await expect(alert).toContainText(/publish/i);
      // Neutral support wording — no fabricated channel.
      await expect(alert).toContainText(/FYND support team/i);
      await expectNoPageOverflow(page, "banner /dashboard");

      // Navigation still works and the banner persists across routes.
      await page
        .getByRole("navigation", { name: "Dashboard" })
        .first()
        .getByRole("link", { name: "Listings" })
        .click();
      await expect(page).toHaveURL(/\/dashboard\/listings/);
      await expect(
        page.getByRole("alert").filter({ hasText: /vendor account/i }),
      ).toBeVisible({ timeout: 15000 });
    } finally {
      const p2 = getPrisma();
      await p2.vendor
        .update({ where: { id }, data: { status: "ACTIVE" } })
        .catch(() => undefined);
      await p2.$disconnect();
      await prisma.$disconnect();
    }
  });

  test("suspended STORE with ACTIVE vendor shows no vendor-level banner", async ({
    page,
  }) => {
    const prisma = getPrisma();
    try {
      const store = await prisma.store.findFirstOrThrow({
        where: { vendorId: await vendorId() },
        orderBy: { createdAt: "asc" },
      });
      await prisma.store.update({
        where: { id: store.id },
        data: { status: "SUSPENDED" },
      });
      await injectSession(page);
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      // Let the dashboard fully load, then assert no alert.
      await expect(
        page.getByRole("combobox", { name: "Active store" }),
      ).toBeVisible({ timeout: 15000 });
      await expect(
        page.getByRole("alert").filter({ hasText: /vendor account/i }),
      ).toHaveCount(0);
      await prisma.store
        .update({ where: { id: store.id }, data: { status: "ACTIVE" } })
        .catch(() => undefined);
    } finally {
      // Belt-and-braces restore.
      const p2 = getPrisma();
      await p2.store
        .updateMany({
          where: { vendorId: await vendorId() },
          data: { status: "ACTIVE" },
        })
        .catch(() => undefined);
      await p2.$disconnect();
      await prisma.$disconnect();
    }
  });

  test("ACTIVE vendor shows no banner", async ({ page }) => {
    await injectSession(page);
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("combobox", { name: "Active store" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByRole("alert").filter({ hasText: /vendor account/i }),
    ).toHaveCount(0);
  });
});
