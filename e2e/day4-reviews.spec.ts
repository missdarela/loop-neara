/**
 * Day 4 — Store reviews (open-review model).
 *
 * Any authenticated user rates a store — no purchase verification, no
 * vendor request, no customer confirmation. Covers the full lifecycle:
 * create/edit/delete own review, one review per customer per store,
 * the owning vendor's reply (create/edit/delete), reporting rules,
 * sorting and pagination, the public store page surfaces, the shopper
 * account page, and the vendor dashboard reviews section.
 *
 * The vendor fixture owns the store; allThree and creator are the two
 * reviewers. All rows are cleaned up via Prisma in afterAll.
 */

import { test, expect, type Page } from "@playwright/test";
import { createRequire } from "module";
import path from "path";
import fs from "fs";

const API = "http://localhost:4000/api";
const fixtures = JSON.parse(
  fs.readFileSync(path.join(__dirname, ".fixtures.json"), "utf-8"),
) as {
  vendor: { email: string; token: string };
  allThree: { email: string; token: string };
  creator: { email: string; token: string };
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

function jwtSub(token: string): string {
  return JSON.parse(
    Buffer.from(token.split(".")[1], "base64").toString(),
  ).sub;
}

function getPrisma() {
  const requireBackend = createRequire(
    path.join(__dirname, "..", "backend", "package.json"),
  );
  const { PrismaClient } = requireBackend("@prisma/client");
  return new PrismaClient();
}

async function login(page: Page, token: string) {
  await page.addInitScript((t) => {
    window.localStorage.setItem("loop_neara.access_token", t);
  }, token);
}

// Route callbacks can outlive a slow backend at teardown — drop them.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe.serial("store reviews — open customer reviews", () => {
  const vendorToken = fixtures.vendor.token;
  const customerToken = fixtures.allThree.token;
  const otherToken = fixtures.creator.token;
  let storeId = "";
  let storeSlug = "";
  let reviewId = "";
  let otherReviewId = "";
  let replyId = "";

  test.beforeAll(async () => {
    const me = await api("GET", "/vendors/me", { token: vendorToken });
    if (me.status !== 200 || !me.body?.vendor?.stores?.length) {
      throw new Error(`vendor stores: ${JSON.stringify(me.body)}`);
    }
    storeId = me.body.vendor.stores[0].id;
    storeSlug = me.body.vendor.stores[0].slug;
  });

  test.afterAll(async () => {
    const prisma = getPrisma();
    try {
      const ids = await prisma.storeReview.findMany({
        where: { storeId },
        select: { id: true },
      });
      const reviewIds = ids.map((r: { id: string }) => r.id);
      await prisma.reviewReport
        .deleteMany({ where: { reviewId: { in: reviewIds } } })
        .catch(() => undefined);
      await prisma.reviewReply
        .deleteMany({ where: { reviewId: { in: reviewIds } } })
        .catch(() => undefined);
      await prisma.storeReviewRevision
        .deleteMany({ where: { reviewId: { in: reviewIds } } })
        .catch(() => undefined);
      await prisma.storeReview
        .deleteMany({ where: { storeId } })
        .catch(() => undefined);
    } finally {
      await prisma.$disconnect();
    }
  });

  test("unauthenticated and invalid reviews are rejected", async () => {
    const anon = await api("POST", "/reviews", {
      body: { storeId, rating: 5 },
    });
    expect(anon.status).toBe(401);

    const badRating = await api("POST", "/reviews", {
      token: customerToken,
      body: { storeId, rating: 6 },
    });
    expect(badRating.status).toBe(400);

    const zero = await api("POST", "/reviews", {
      token: customerToken,
      body: { storeId, rating: 0 },
    });
    expect(zero.status).toBe(400);
  });

  test("the vendor cannot review their own store", async () => {
    const r = await api("POST", "/reviews", {
      token: vendorToken,
      body: { storeId, rating: 5, body: "Great shop, would shop again" },
    });
    expect(r.status).toBe(403);
  });

  test("customer creates a review — the vendor is notified", async () => {
    const r = await api("POST", "/reviews", {
      token: customerToken,
      body: {
        storeId,
        rating: 5,
        title: "Excellent service",
        body: "Exactly as described.",
      },
    });
    expect(r.status).toBe(201);
    reviewId = r.body.review.id;
    expect(r.body.review.customer.name).toBeTruthy();

    const notifs = await api("GET", "/notifications?limit=10", {
      token: vendorToken,
    });
    const n = notifs.body.items.find(
      (x: { type: string }) => x.type === "REVIEW_RECEIVED",
    );
    expect(n).toBeTruthy();
    expect(n?.target?.url).toContain(`/stores/${storeSlug}`);
  });

  test("one review per customer per store is enforced", async () => {
    const dup = await api("POST", "/reviews", {
      token: customerToken,
      body: { storeId, rating: 1 },
    });
    expect(dup.status).toBe(409);
  });

  test("public summary and list reflect the review", async () => {
    const s = await api("GET", `/reviews/store/${storeSlug}/summary`);
    expect(s.status).toBe(200);
    expect(s.body.summary.total).toBe(1);
    expect(s.body.summary.average).toBe(5);
    expect(s.body.summary.distribution["5"]).toBe(1);

    const l = await api("GET", `/reviews/store/${storeSlug}`);
    expect(l.status).toBe(200);
    const found = l.body.items.find((x: { id: string }) => x.id === reviewId);
    expect(found).toBeTruthy();
    expect(found.customer.name).toBeTruthy();
    // The response must never claim purchase verification.
    expect(JSON.stringify(found)).not.toMatch(/verified/i);
  });

  test("customer edits their own review — average recalculates", async () => {
    const r = await api("PATCH", `/reviews/${reviewId}`, {
      token: customerToken,
      body: { rating: 4 },
    });
    expect(r.status).toBe(200);

    const s = await api("GET", `/reviews/store/${storeSlug}/summary`);
    expect(s.body.summary.average).toBe(4);

    // A different user cannot edit it.
    const foreign = await api("PATCH", `/reviews/${reviewId}`, {
      token: otherToken,
      body: { rating: 1 },
    });
    expect(foreign.status).toBe(404);
  });

  test("only the owning vendor can reply — once, editable", async () => {
    const foreign = await api("POST", `/reviews/${reviewId}/replies`, {
      token: otherToken,
      body: { body: "Not my store" },
    });
    expect(foreign.status).toBe(403);

    const r = await api("POST", `/reviews/${reviewId}/replies`, {
      token: vendorToken,
      body: { body: "Thank you for shopping with us!" },
    });
    expect(r.status).toBe(201);
    replyId = r.body.reply.id;

    const second = await api("POST", `/reviews/${reviewId}/replies`, {
      token: vendorToken,
      body: { body: "Second reply" },
    });
    expect(second.status).toBe(409);

    const edit = await api("PATCH", `/review-replies/${replyId}`, {
      token: vendorToken,
      body: { body: "Thank you — updated reply" },
    });
    expect(edit.status).toBe(200);

    const foreignEdit = await api("PATCH", `/review-replies/${replyId}`, {
      token: otherToken,
      body: { body: "Hijack" },
    });
    expect(foreignEdit.status).toBe(403);
  });

  test("a second reviewer makes sorting and pagination observable", async () => {
    const r = await api("POST", "/reviews", {
      token: otherToken,
      body: { storeId, rating: 2, body: "Slow delivery." },
    });
    expect(r.status).toBe(201);
    otherReviewId = r.body.review.id;

    const s = await api("GET", `/reviews/store/${storeSlug}/summary`);
    expect(s.body.summary.total).toBe(2);
    expect(s.body.summary.average).toBe(3);
    expect(s.body.summary.distribution["4"]).toBe(1);
    expect(s.body.summary.distribution["2"]).toBe(1);

    const newest = await api(
      "GET",
      `/reviews/store/${storeSlug}?sort=newest&limit=1`,
    );
    expect(newest.body.items[0].id).toBe(otherReviewId);
    expect(newest.body.nextCursor).toBeTruthy();

    const highest = await api(
      "GET",
      `/reviews/store/${storeSlug}?sort=highest&limit=1`,
    );
    expect(highest.body.items[0].id).toBe(reviewId);

    const page2 = await api(
      "GET",
      `/reviews/store/${storeSlug}?sort=highest&limit=1&cursor=${encodeURIComponent(
        highest.body.nextCursor,
      )}`,
    );
    expect(page2.body.items[0].id).toBe(otherReviewId);
  });

  test("report rules — no self-reports, no duplicates", async () => {
    const self = await api("POST", `/reviews/${reviewId}/report`, {
      token: customerToken,
      body: { reason: "OTHER" },
    });
    expect(self.status).toBe(400);

    const ok = await api("POST", `/reviews/${reviewId}/report`, {
      token: otherToken,
      body: { reason: "OTHER" },
    });
    expect(ok.status).toBe(201);

    const dup = await api("POST", `/reviews/${reviewId}/report`, {
      token: otherToken,
      body: { reason: "HARASSMENT" },
    });
    expect(dup.status).toBe(409);
  });

  test("concurrent duplicate reports — DB keeps exactly one", async () => {
    // RPT-01: the unique (reviewId, reporterId) index is the final
    // authority — a burst from the same user can only persist one row.
    const statuses = await Promise.all(
      Array.from({ length: 5 }, () =>
        api("POST", `/reviews/${otherReviewId}/report`, {
          token: vendorToken,
          body: { reason: "OTHER" },
        }).then((r) => r.status),
      ),
    );
    expect(statuses.filter((s) => s === 201).length).toBe(1);
    expect(statuses.filter((s) => s === 409).length).toBe(4);

    const prisma = getPrisma();
    try {
      const n = await prisma.reviewReport.count({
        where: { reviewId: otherReviewId, reporterId: jwtSub(vendorToken) },
      });
      expect(n).toBe(1);
    } finally {
      await prisma.$disconnect();
    }
  });

  test("invalid pagination limits are 400, not 500 — GEN-01", async () => {
    for (const bad of ["abc", "5.5", "-3", "0", "999", "99999999999999999999"]) {
      const r = await api(
        "GET",
        `/reviews/store/${storeSlug}?limit=${encodeURIComponent(bad)}`,
      );
      expect(r.status, `limit=${bad}`).toBe(400);
    }
    for (const good of ["1", "10", "50"]) {
      const r = await api("GET", `/reviews/store/${storeSlug}?limit=${good}`);
      expect(r.status, `limit=${good}`).toBe(200);
    }
    const def = await api("GET", `/reviews/store/${storeSlug}`);
    expect(def.status).toBe(200);
  });

  test("store page — anonymous visitor sees rating, reviews, reply", async ({
    page,
  }) => {
    await page.goto(`/stores/${storeSlug}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: "Customer reviews" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("3.0")).toBeVisible();
    await expect(page.getByText("2 reviews")).toBeVisible();
    await expect(page.getByText("Excellent service")).toBeVisible();
    await expect(page.getByText("Response from the store")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Log in to rate this store" }),
    ).toBeVisible();
    // Nothing on the page may claim purchase verification.
    await expect(page.getByText(/verified/i)).toHaveCount(0);
  });

  test("store page — the reviewer sees their own review panel", async ({
    page,
  }) => {
    await login(page, customerToken);
    await page.goto(`/stores/${storeSlug}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: "Customer reviews" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Your review")).toBeVisible();
    // No second Rate-this-store action while a review exists.
    await expect(
      page.getByRole("button", { name: "Rate this store" }),
    ).toHaveCount(0);
    // Sorting control is offered once reviews exist.
    await expect(page.getByLabel("Sort reviews")).toBeVisible();
  });

  test("vendor dashboard — reviews section shows feedback + reply", async ({
    page,
  }) => {
    await login(page, vendorToken);
    await page.goto("/dashboard/reviews", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Reviews" }).first(),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("3.0")).toBeVisible();
    await expect(page.getByText("Excellent service")).toBeVisible();
    await expect(page.getByText("Your response").first()).toBeVisible();

    // Reply edit through the UI.
    await page
      .getByRole("button", { name: "Edit" })
      .first()
      .click();
    const editor = page.getByLabel("Your public reply");
    await editor.fill("We appreciate the feedback!");
    await page.getByRole("button", { name: "Save reply" }).click();
    await expect(
      page.getByText("We appreciate the feedback!"),
    ).toBeVisible({ timeout: 10000 });
  });

  test("account reviews page lists the submitted review", async ({
    page,
  }) => {
    await login(page, customerToken);
    await page.goto("/account/reviews", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Your reviews" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Excellent service")).toBeVisible();
  });

  test("the vendor deletes their reply", async () => {
    const r = await api("DELETE", `/review-replies/${replyId}`, {
      token: vendorToken,
    });
    expect(r.status).toBe(200);

    const foreign = await api("DELETE", `/review-replies/${replyId}`, {
      token: otherToken,
    });
    expect(foreign.status).toBe(404);

    const l = await api("GET", `/reviews/store/${storeSlug}`);
    const found = l.body.items.find((x: { id: string }) => x.id === reviewId);
    expect(found.reply).toBeNull();
  });

  test("customer deletes their own review — slot is freed", async ({
    page,
  }) => {
    await login(page, customerToken);
    await page.goto(`/stores/${storeSlug}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: "Customer reviews" }),
    ).toBeVisible({ timeout: 15000 });

    // Confirmation step, then delete.
    await page.getByRole("button", { name: "Delete" }).first().click();
    await page.getByRole("button", { name: "Yes, delete" }).click();
    await expect(page.getByText("Your review")).toHaveCount(0, {
      timeout: 10000,
    });
    await expect(
      page.getByRole("button", { name: "Rate this store" }),
    ).toBeVisible();

    const s = await api("GET", `/reviews/store/${storeSlug}/summary`);
    expect(s.body.summary.total).toBe(1);
    expect(s.body.summary.average).toBe(2);

    // Deleting frees the slot — a fresh review is accepted.
    const again = await api("POST", "/reviews", {
      token: customerToken,
      body: { storeId, rating: 5 },
    });
    expect(again.status).toBe(201);
  });
});
