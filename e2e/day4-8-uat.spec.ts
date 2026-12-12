/**
 * Day 4.8 — platform regression + UAT additions.
 *
 * Closes the Day 4.6 audit's named e2e gaps and exercises the
 * cross-account journeys the audit could not reach through unit tests:
 *
 *   A. auth boundaries — bad logins, duplicate usernames, route guards
 *   B. reviews through the real UI — form submit, sort select, report
 *      dropdown, "show more" pagination, edit and delete
 *   C. multi-store isolation — a second store on the same vendor
 *   D. suspended-vendor enforcement (REV-01 / REPLY-01/02 live)
 *   E. hidden-review behaviour (RPT-02 live)
 *   F. review authorization boundaries — cross-user writes 404
 *   G. notification integrity — one REVIEW_RECEIVED, right recipient,
 *      none on edit/delete
 *   H. messaging — cross-account conversation, unread counts, replies,
 *      foreign access, blocking
 *
 * Fixture identities come from global-setup (shopper2/vendor2 added in
 * Day 4.8). Created content is cleaned up via Prisma; fixture accounts
 * persist like every other pw_* run.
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
  shopper: { email: string; username: string };
  shopper2: { email: string; username: string; token: string };
  creator: { email: string; username: string; token: string };
  vendor: { email: string; username: string; token: string };
  vendor2: { email: string; username: string; token: string };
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

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

// ─── A. auth boundaries ──────────────────────────────────────────────

test.describe("auth boundaries", () => {
  test("invalid password and unknown account both fail with 401", async () => {
    const badPass = await api("POST", "/auth/login", {
      body: { email: fixtures.shopper.email, password: "wrong-pass" },
    });
    expect(badPass.status).toBe(401);

    const unknown = await api("POST", "/auth/login", {
      body: { email: "nobody@e2e.test", password: fixtures.password },
    });
    expect(unknown.status).toBe(401);
  });

  test("duplicate username is rejected case-insensitively", async () => {
    const taken = fixtures.shopper.username.toUpperCase();
    const r = await api("POST", "/auth/register", {
      body: {
        email: `pw_dup_${Date.now().toString(36)}@e2e.test`,
        username: taken,
        password: fixtures.password,
        firstName: "Dup",
        lastName: "User",
      },
    });
    expect(r.status).toBe(409);
  });

  test("anonymous visitors are bounced from protected routes", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
  });
});

// ─── shared store handles ────────────────────────────────────────────

test.describe.serial("reviews + messaging UAT", () => {
  const vendorToken = fixtures.vendor.token;
  const vendorUserId = jwtSub(vendorToken);
  const shopperToken = fixtures.allThree.token; // shopper A
  const shopperBToken = fixtures.shopper2.token; // shopper B
  const creatorToken = fixtures.creator.token;
  const vendorBToken = fixtures.vendor2.token;

  let storeId = "";
  let storeSlug = "";
  let store2Id = "";
  let store2Slug = "";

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
        where: { storeId: { in: [storeId, store2Id].filter(Boolean) } },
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
        .deleteMany({ where: { storeId: { in: [storeId, store2Id].filter(Boolean) } } })
        .catch(() => undefined);
      if (store2Id) {
        await prisma.store
          .delete({ where: { id: store2Id } })
          .catch(() => undefined);
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  // ─── B. reviews through the real UI ────────────────────────────────

  test("UI: shopper submits a review through the form", async ({ page }) => {
    await login(page, shopperToken);
    await page.goto(`/stores/${storeSlug}`);
    const section = page.getByRole("region", { name: "Store rating and reviews" });
    await expect(section).toBeVisible({ timeout: 15000 });

    await section.getByRole("button", { name: "Rate this store" }).click();
    await page.getByRole("radio", { name: "5 stars — Excellent" }).click();
    await page.getByPlaceholder("Title (optional)").fill("UAT five stars");
    await page
      .getByPlaceholder("Tell other shoppers about your experience (optional)")
      .fill("Submitted through the UI form.");
    await page.getByRole("button", { name: "Publish review" }).click();

    await expect(section.getByText("Your review")).toBeVisible({
      timeout: 15000,
    });
    await expect(section.getByText("UAT five stars").first()).toBeVisible();
  });

  test("UI: sort select switches to highest-rated ordering", async ({
    page,
  }) => {
    // A second, lower review gives the sort something to reorder.
    await api("POST", "/reviews", {
      token: creatorToken,
      body: { storeId, rating: 1, title: "UAT one star" },
    });

    await login(page, shopperToken);
    await page.goto(`/stores/${storeSlug}`);
    const section = page.getByRole("region", {
      name: "Store rating and reviews",
    });
    await expect(section.getByText("UAT five stars").first()).toBeVisible({
      timeout: 15000,
    });

    // newest-first default: the 1-star review is newer, so it leads
    const firstItem = section.locator("ul > li").first();
    await expect(firstItem).toContainText("UAT one star");

    await page.getByLabel("Sort reviews").selectOption("highest");
    await expect(section.locator("ul > li").first()).toContainText(
      "UAT five stars",
      { timeout: 15000 },
    );
  });

  test("UI: report dropdown files a report and shows confirmation", async ({
    page,
  }) => {
    await login(page, shopperBToken);
    await page.goto(`/stores/${storeSlug}`);
    const section = page.getByRole("region", {
      name: "Store rating and reviews",
    });
    const item = section.locator("ul > li", { hasText: "UAT one star" });
    await expect(item).toBeVisible({ timeout: 15000 });

    await item.getByRole("button", { name: "Report" }).click();
    await item.getByLabel("Report reason").selectOption("FAKE_SPAM");
    await expect(item.getByText("Reported")).toBeVisible({ timeout: 15000 });
  });

  test("UI: show-more pagination appends unique reviews", async ({ page }) => {
    // Ten extra reviewers push the list past the 10-per-page limit.
    const stamp = Date.now().toString(36);
    for (let i = 0; i < 10; i++) {
      const uname = `pw_rv_${stamp}_${i}`;
      const reg = await api("POST", "/auth/register", {
        body: {
          email: `${uname}@e2e.test`,
          username: uname,
          password: fixtures.password,
          firstName: "RV",
          lastName: `${i}`,
        },
      });
      expect(reg.status).toBe(201);
      const r = await api("POST", "/reviews", {
        token: reg.body.accessToken,
        body: { storeId, rating: 3, title: `UAT filler ${i}` },
      });
      expect(r.status).toBe(201);
    }

    await login(page, shopperBToken);
    await page.goto(`/stores/${storeSlug}`);
    const section = page.getByRole("region", {
      name: "Store rating and reviews",
    });
    const items = section.locator("ul > li");
    await expect(items).toHaveCount(10, { timeout: 15000 });

    await section
      .getByRole("button", { name: "Show more reviews" })
      .click();
    await expect(items).toHaveCount(12, { timeout: 15000 });

    const ids = await items.evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-review-id") ?? el.textContent),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("UI: shopper edits and deletes their own review", async ({ page }) => {
    await login(page, shopperToken);
    await page.goto(`/stores/${storeSlug}`);
    const section = page.getByRole("region", {
      name: "Store rating and reviews",
    });
    await expect(section.getByText("Your review")).toBeVisible({
      timeout: 15000,
    });

    await section.getByRole("button", { name: "Edit" }).click();
    await page.getByPlaceholder("Title (optional)").fill("UAT five stars — updated");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(
      section.getByText("UAT five stars — updated").first(),
    ).toBeVisible({ timeout: 15000 });

    // The "edited" marker renders on the public list item — the 5-star
    // review leads under highest-first sorting.
    await page.getByLabel("Sort reviews").selectOption("highest");
    const ownItem = section.locator("ul > li", {
      hasText: "UAT five stars — updated",
    });
    await expect(ownItem).toContainText("edited", { timeout: 15000 });

    await section.getByRole("button", { name: "Delete" }).click();
    await section.getByRole("button", { name: "Yes, delete" }).click();
    await expect(
      section.getByRole("button", { name: "Rate this store" }),
    ).toBeVisible({ timeout: 15000 });
  });

  // ─── C. multi-store isolation ──────────────────────────────────────

  test("multi-store: a second store keeps reviews isolated", async ({
    page,
  }) => {
    const s2 = await api("POST", "/vendors/me/stores", {
      token: vendorToken,
      body: { storeName: `PW Store Two ${Date.now().toString(36)}` },
    });
    expect(s2.status).toBe(201);
    store2Id = s2.body.store.id;
    store2Slug = s2.body.store.slug;
    if (!store2Slug) {
      const stores = await api("GET", "/vendors/me/stores", { token: vendorToken });
      store2Slug = stores.body.stores.find(
        (s: { id: string }) => s.id === store2Id,
      )?.slug;
    }
    expect(store2Slug).toBeTruthy();

    const r = await api("POST", "/reviews", {
      token: shopperBToken,
      body: { storeId: store2Id, rating: 4, title: "UAT store two" },
    });
    expect(r.status).toBe(201);

    // Public lists are store-scoped.
    const list1 = await api("GET", `/reviews/store/${storeSlug}?limit=50`);
    const list2 = await api("GET", `/reviews/store/${store2Slug}?limit=50`);
    expect(
      list1.body.items.some((i: { title?: string }) => i.title === "UAT store two"),
    ).toBe(false);
    expect(
      list2.body.items.some((i: { title?: string }) => i.title === "UAT store two"),
    ).toBe(true);

    // Vendor dashboard switcher respects the selected store.
    await login(page, vendorToken);
    await page.goto("/dashboard");
    const switcher = page.getByRole("combobox", { name: "Active store" });
    await expect(switcher).toBeVisible({ timeout: 15000 });
    await switcher.selectOption({ value: store2Id });
    await page.goto("/dashboard/reviews");
    await expect(page.getByText("UAT store two")).toBeVisible({
      timeout: 15000,
    });
    // Restore selection for other specs.
    await page.goto("/dashboard");
    await page
      .getByRole("combobox", { name: "Active store" })
      .selectOption({ value: storeId });
  });

  // ─── D. suspended vendor — REV-01 / REPLY-01/02 live ───────────────

  test("suspended vendor: reviews and reply management are blocked", async () => {
    const prisma = getPrisma();
    const review = await api("POST", "/reviews", {
      token: shopperToken,
      body: { storeId, rating: 5, title: "UAT suspension target" },
    });
    expect(review.status).toBe(201);
    const reviewId = review.body.review.id as string;

    try {
      await prisma.vendor.update({
        where: { userId: vendorUserId },
        data: { status: "SUSPENDED" },
      });

      // REV-01: no new reviews on a suspended vendor's store.
      const create = await api("POST", "/reviews", {
        token: shopperBToken,
        body: { storeId, rating: 5 },
      });
      expect(create.status).toBe(404);

      // REPLY-02: no new replies while suspended.
      const reply = await api("POST", `/reviews/${reviewId}/replies`, {
        token: vendorToken,
        body: { body: "should not work" },
      });
      expect(reply.status).toBe(403);
    } finally {
      await prisma.vendor.update({
        where: { userId: vendorUserId },
        data: { status: "ACTIVE" },
      });
      await prisma.$disconnect();
    }

    // Reinstated — normal operation resumes.
    const reply = await api("POST", `/reviews/${reviewId}/replies`, {
      token: vendorToken,
      body: { body: "UAT reply after reinstatement" },
    });
    expect(reply.status).toBe(201);
    const replyId = (reply.body.reply?.id ?? reply.body.id) as string;

    // REPLY-01: suspension also blocks edit/delete of an existing reply.
    const prisma2 = getPrisma();
    try {
      await prisma2.vendor.update({
        where: { userId: vendorUserId },
        data: { status: "SUSPENDED" },
      });
      const edit = await api("PATCH", `/review-replies/${replyId}`, {
        token: vendorToken,
        body: { body: "nope" },
      });
      expect(edit.status).toBe(403);
      const del = await api("DELETE", `/review-replies/${replyId}`, {
        token: vendorToken,
      });
      expect(del.status).toBe(403);
    } finally {
      await prisma2.vendor.update({
        where: { userId: vendorUserId },
        data: { status: "ACTIVE" },
      });
      await prisma2.$disconnect();
    }

    // Free the reviewer's slot on this store for later tests.
    const cleanup = await api("DELETE", `/reviews/${reviewId}`, {
      token: shopperToken,
    });
    expect(cleanup.status).toBe(200);
  });

  // ─── E. hidden review — RPT-02 live ────────────────────────────────

  test("hidden review: invisible publicly; its reply cannot be reported", async () => {
    const review = await api("POST", "/reviews", {
      token: creatorToken,
      body: { storeId: store2Id, rating: 2, title: "UAT hidden" },
    });
    expect(review.status).toBe(201);
    const reviewId = review.body.review.id as string;
    const reply = await api("POST", `/reviews/${reviewId}/replies`, {
      token: vendorToken,
      body: { body: "reply on a soon-hidden review" },
    });
    expect(reply.status).toBe(201);
    const replyId = (reply.body.reply?.id ?? reply.body.id) as string;

    const prisma = getPrisma();
    try {
      await prisma.storeReview.update({
        where: { id: reviewId },
        data: { status: "HIDDEN" },
      });

      const list = await api("GET", `/reviews/store/${store2Slug}?limit=50`);
      expect(
        list.body.items.some((i: { id: string }) => i.id === reviewId),
      ).toBe(false);
      const summary = await api(
        "GET",
        `/reviews/store/${store2Slug}/summary`,
      );
      expect(summary.body.summary.total).toBe(1); // only "UAT store two" remains

      // RPT-02: the reply on the hidden review rejects new reports.
      const report = await api("POST", `/review-replies/${replyId}/report`, {
        token: shopperBToken,
        body: { reason: "OTHER" },
      });
      expect(report.status).toBe(404);
    } finally {
      await prisma.$disconnect();
    }
  });

  // ─── F. cross-user authorization boundaries ────────────────────────

  test("cross-user review writes are rejected", async () => {
    const review = await api("POST", "/reviews", {
      token: shopperToken,
      body: { storeId, rating: 5, title: "UAT boundary" },
    });
    expect(review.status).toBe(201);
    const reviewId = review.body.review.id as string;

    const edit = await api("PATCH", `/reviews/${reviewId}`, {
      token: shopperBToken,
      body: { rating: 1 },
    });
    expect(edit.status).toBe(404);
    const del = await api("DELETE", `/reviews/${reviewId}`, {
      token: shopperBToken,
    });
    expect(del.status).toBe(404);

    // Vendor B cannot reply on Vendor A's store review.
    const reply = await api("POST", `/reviews/${reviewId}/replies`, {
      token: vendorBToken,
      body: { body: "not my store" },
    });
    expect(reply.status).toBe(403);

    // Vendor A cannot edit the customer's review itself.
    const vendorEdit = await api("PATCH", `/reviews/${reviewId}`, {
      token: vendorToken,
      body: { rating: 1 },
    });
    expect(vendorEdit.status).toBe(404);

    // Validation stays tight at the edges.
    const decimal = await api("POST", "/reviews", {
      token: shopperBToken,
      body: { storeId, rating: 4.5 },
    });
    expect(decimal.status).toBe(400);
    const tooLong = await api("POST", "/reviews", {
      token: shopperBToken,
      body: { storeId, rating: 5, body: "x".repeat(5001) },
    });
    expect(tooLong.status).toBe(400);
  });

  // ─── G. notification integrity ─────────────────────────────────────

  test("one REVIEW_RECEIVED for the owner — none on edit or delete", async () => {
    // A fresh reviewer — prior tests already hold slots on this store.
    const uname = `pw_ntf_${Date.now().toString(36)}`;
    const reg = await api("POST", "/auth/register", {
      body: {
        email: `${uname}@e2e.test`,
        username: uname,
        password: fixtures.password,
        firstName: "NTF",
        lastName: "User",
      },
    });
    expect(reg.status).toBe(201);
    const reviewerToken = reg.body.accessToken as string;

    const prisma = getPrisma();
    const count = async () =>
      prisma.notification.count({
        where: { recipientId: vendorUserId, type: "REVIEW_RECEIVED" },
      });

    try {
      const before = await count();
      const review = await api("POST", "/reviews", {
        token: reviewerToken,
        body: { storeId, rating: 5, title: "UAT notify" },
      });
      expect(review.status).toBe(201);
      const reviewId = review.body.review.id as string;

      expect(await count()).toBe(before + 1);
      const notif = await prisma.notification.findFirst({
        where: {
          recipientId: vendorUserId,
          type: "REVIEW_RECEIVED",
          storeReviewId: reviewId,
        },
      });
      expect(notif).not.toBeNull();
      expect(notif.actorId).toBe(jwtSub(reviewerToken));
      expect(notif.storeReviewId).toBe(reviewId);

      // Edit + delete produce no further REVIEW_RECEIVED notifications.
      await api("PATCH", `/reviews/${reviewId}`, {
        token: reviewerToken,
        body: { title: "UAT notify — edited" },
      });
      await api("DELETE", `/reviews/${reviewId}`, { token: reviewerToken });
      expect(await count()).toBe(before + 1);

      // The reviewer is never notified about their own review.
      const self = await prisma.notification.count({
        where: {
          recipientId: jwtSub(reviewerToken),
          type: "REVIEW_RECEIVED",
        },
      });
      expect(self).toBe(0);
    } finally {
      await prisma.$disconnect();
    }
  });

  // ─── H. cross-account messaging ────────────────────────────────────

  test("messaging: shopper↔vendor conversation with unread + boundaries", async () => {
    const started = await api("POST", "/messages/conversations", {
      token: shopperToken,
      body: { storeId },
    });
    expect(started.status).toBe(201);
    const convoId = started.body.conversation.id as string;

    const first = await api(
      "POST",
      `/messages/conversations/${convoId}/messages`,
      { token: shopperToken, body: { content: "Hi — is this still available?" } },
    );
    expect(first.status).toBe(201);

    // Vendor inbox sees it with an unread badge.
    const inbox = await api("GET", "/messages/conversations", {
      token: vendorToken,
    });
    const convo = inbox.body.conversations.find(
      (c: { id: string }) => c.id === convoId,
    );
    expect(convo).toBeTruthy();
    expect(convo.unreadCount).toBeGreaterThan(0);

    // Vendor replies; shopper sees the reply.
    const reply = await api("POST", `/messages/conversations/${convoId}/messages`, {
      token: vendorToken,
      body: { content: "Yes — still available!" },
    });
    expect(reply.status).toBe(201);
    const msgs = await api("GET", `/messages/conversations/${convoId}/messages`, {
      token: shopperToken,
    });
    const msgItems = msgs.body.messages ?? msgs.body.items ?? [];
    expect(
      msgItems.some(
        (m: { content: string }) => m.content === "Yes — still available!",
      ),
    ).toBe(true);

    // Foreign users cannot read or write the conversation.
    const foreign = await api("GET", `/messages/conversations/${convoId}`, {
      token: creatorToken,
    });
    expect([403, 404]).toContain(foreign.status);
    const foreignSend = await api(
      "POST",
      `/messages/conversations/${convoId}/messages`,
      { token: shopperBToken, body: { content: "intruder" } },
    );
    expect([403, 404]).toContain(foreignSend.status);

    // Blocking makes the conversation read-only for the sender.
    const block = await api("POST", "/messages/blocks", {
      token: vendorToken,
      body: { userId: jwtSub(shopperToken) },
    });
    expect(block.status).toBe(201);
    const blockedSend = await api(
      "POST",
      `/messages/conversations/${convoId}/messages`,
      { token: shopperToken, body: { content: "can I still send?" } },
    );
    expect(blockedSend.status).toBe(403);
    await api("DELETE", `/messages/blocks/${jwtSub(shopperToken)}`, {
      token: vendorToken,
    });
  });
});
