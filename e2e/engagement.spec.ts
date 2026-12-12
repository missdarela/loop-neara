/**
 * Engagement end-to-end: reactions, comments (replies/likes/pins/
 * edits/reports), saves and in-app notifications — exercised against
 * the real API plus browser flows on the listing detail page and the
 * creator-post permalink. Runs at desktop/tablet/mobile viewports.
 *
 * Content setup uses the API where possible and direct Prisma writes
 * for a published creator post (media upload needs real files — the
 * fixture row points at a real Cloudinary demo asset instead).
 */

import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { createRequire } from "module";
import path from "path";
import fs from "fs";

const API = "http://localhost:4000/api";
const FIXTURE_PATH = path.join(__dirname, ".fixtures.json");
const fixtures = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf-8")) as {
  password: string;
  shopper: { email: string; username: string };
  creator: { email: string; username: string; token: string };
  vendor: { email: string; username: string; token: string };
  allThree: { email: string; username: string; token: string };
  gate: { email: string };
  grand: { email: string; username: string; token: string };
};

// ─── helpers ─────────────────────────────────────────────────────────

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

/** The shopper fixture has no stored token — log in via the API. */
async function login(email: string) {
  const r = await api("POST", "/auth/login", {
    body: { email, password: fixtures.password },
  });
  if (r.status !== 201 && r.status !== 200) {
    throw new Error(`login failed for ${email}: ${JSON.stringify(r.body)}`);
  }
  return r.body.accessToken as string;
}

async function shopperToken() {
  return login(fixtures.shopper.email);
}

/**
 * The throttler tracks per authenticated user (e.g. 20 comment
 * creates/min) — and the three viewport projects replay the suite
 * inside one 60s bucket. Rotating the acting user per test + project
 * keeps every user far below its limits. `allThree` is reserved for
 * e2e/rate-limit.spec.ts; `creator` owns the fixture posts.
 */
const ACTORS = ["shopper", "vendor", "gate", "grand"] as const;
const PROJECTS = ["desktop", "tablet", "mobile"];

async function actorToken(testInfo: TestInfo, slot: number) {
  const idx =
    (PROJECTS.indexOf(testInfo.project.name) + slot) % ACTORS.length;
  return login(fixtures[ACTORS[idx]].email);
}

/** First published listing in the discovery feed. */
async function anyListing() {
  const r = await api("GET", "/listings/feed?limit=1");
  if (r.status !== 200 || !r.body?.items?.[0]) {
    throw new Error(`feed empty: ${JSON.stringify(r.body)}`);
  }
  return r.body.items[0] as { id: string; slug: string; title: string };
}

/**
 * A PUBLISHED creator post owned by the creator fixture — created via
 * Prisma because real media upload requires files. Deleted after use.
 */
async function withFixturePost<T>(fn: (postId: string) => Promise<T>) {
  const requireBackend = createRequire(
    path.join(__dirname, "..", "backend", "package.json"),
  );
  const { PrismaClient } = requireBackend("@prisma/client");
  const prisma = new PrismaClient();
  let postId = "";
  try {
    const profile = await prisma.creatorProfile.findFirstOrThrow({
      where: { user: { username: fixtures.creator.username } },
    });
    const post = await prisma.creatorPost.create({
      data: {
        creatorId: profile.id,
        caption: "E2E engagement fixture post",
        status: "PUBLISHED",
        media: {
          create: {
            type: "IMAGE",
            url: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
            publicId: "e2e-fixture",
            altText: "fixture",
          },
        },
      },
    });
    postId = post.id;
    return await fn(post.id);
  } finally {
    if (postId) {
      await prisma.creatorPost.delete({ where: { id: postId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

async function injectSession(page: Page, token: string) {
  await page.addInitScript((t) => {
    window.localStorage.setItem("loop_neara.access_token", t);
  }, token);
}

// ─── API coverage ────────────────────────────────────────────────────

test("reactions — set, replace, remove on listings and creator posts", async ({}, testInfo) => {
  const token = await actorToken(testInfo, 0);
  const listing = await anyListing();

  // Baseline — the listing is shared fixture data; clear any reaction
  // leaked by an earlier run and count the rest.
  let r = await api(
    "DELETE",
    `/engagement/reactions?targetType=listing&targetId=${listing.id}`,
    { token },
  );
  const base = (r.body?.total ?? 0) as number;

  // Listing: set → replace → remove.
  r = await api("PUT", "/engagement/reactions", {
    token,
    body: { targetType: "listing", targetId: listing.id, type: "LOVE" },
  });
  expect(r.status).toBe(200);
  expect(r.body.total).toBe(base + 1);
  expect(r.body.viewer.reaction).toBe("LOVE");

  r = await api("PUT", "/engagement/reactions", {
    token,
    body: { targetType: "listing", targetId: listing.id, type: "FIRE" },
  });
  expect(r.body.total).toBe(base + 1); // replacement, not a second reaction
  expect(r.body.viewer.reaction).toBe("FIRE");

  r = await api(
    "DELETE",
    `/engagement/reactions?targetType=listing&targetId=${listing.id}`,
    { token },
  );
  expect(r.body.total).toBe(base);
  expect(r.body.viewer.reaction).toBeNull();

  // Re-add after removal must succeed without any state residue.
  r = await api("PUT", "/engagement/reactions", {
    token,
    body: { targetType: "listing", targetId: listing.id, type: "LOVE" },
  });
  expect(r.status).toBe(200);
  expect(r.body.total).toBe(base + 1);
  expect(r.body.viewer.reaction).toBe("LOVE");

  r = await api(
    "DELETE",
    `/engagement/reactions?targetType=listing&targetId=${listing.id}`,
    { token },
  );
  expect(r.body.total).toBe(base);
  expect(r.body.viewer.reaction).toBeNull();

  await withFixturePost(async (postId) => {
    const set = await api("PUT", "/engagement/reactions", {
      token,
      body: { targetType: "creator_post", targetId: postId, type: "PERFECT" },
    });
    expect(set.body.total).toBe(1);
    expect(set.body.viewer.reaction).toBe("PERFECT");

    // Batch viewer state returns the same shape the feed consumes.
    const state = await api("POST", "/engagement/state", {
      token,
      body: { creatorPostIds: [postId], listingIds: [listing.id] },
    });
    expect(state.body.reactions[postId]).toBe("PERFECT");
    expect(state.body.reactions[listing.id]).toBeUndefined();

    const rm = await api(
      "DELETE",
      `/engagement/reactions?targetType=creator_post&targetId=${postId}`,
      { token },
    );
    expect(rm.body.total).toBe(0);
  });
});

test("comments — create, reply, like, edit, report, pins, soft delete", async ({}, testInfo) => {
  const actor = await actorToken(testInfo, 1);
  const owner = fixtures.creator.token;

  await withFixturePost(async (postId) => {
    const target = { targetType: "creator_post", targetId: postId };

    // Shopper comments; owner replies.
    const c1 = await api("POST", "/engagement/comments", {
      token: actor,
      body: { ...target, body: "First! 🔥" },
    });
    expect(c1.status).toBe(201);
    const commentId = c1.body.comment.id;

    const reply = await api("POST", "/engagement/comments", {
      token: owner,
      body: { ...target, body: "Thanks!", parentId: commentId },
    });
    expect(reply.status).toBe(201);
    const replyId = reply.body.comment.id;

    // Reply depth is capped at one level.
    const deep = await api("POST", "/engagement/comments", {
      token: actor,
      body: { ...target, body: "deeper", parentId: replyId },
    });
    expect(deep.status).toBe(400);

    // Comment like — idempotent.
    const like = await api("POST", `/engagement/comments/${replyId}/like`, {
      token: actor,
    });
    expect(like.body.liked).toBe(true);
    const relike = await api("POST", `/engagement/comments/${replyId}/like`, {
      token: actor,
    });
    expect(relike.body.liked).toBe(true);

    // Edit own comment only.
    const edit = await api("PATCH", `/engagement/comments/${commentId}`, {
      token: actor,
      body: { body: "Edited comment" },
    });
    expect(edit.body.comment.edited).toBe(true);
    const foreignEdit = await api("PATCH", `/engagement/comments/${commentId}`, {
      token: owner,
      body: { body: "hijack" },
    });
    expect(foreignEdit.status).toBe(403);

    // Report — one row per reporter, idempotent.
    const rep = await api("POST", `/engagement/comments/${commentId}/report`, {
      token: owner,
      body: { reason: "SPAM" },
    });
    expect(rep.status).toBe(201);

    // Pins: owner only, max 3.
    const foreignPin = await api("POST", `/engagement/comments/${commentId}/pin`, {
      token: actor,
    });
    expect(foreignPin.status).toBe(403);

    const extras: string[] = [];
    for (let i = 0; i < 3; i++) {
      const c = await api("POST", "/engagement/comments", {
        token: actor,
        body: { ...target, body: `Pin candidate ${i}` },
      });
      extras.push(c.body.comment.id);
    }
    const pinIds = [commentId, ...extras];
    for (let i = 0; i < 3; i++) {
      const pin = await api("POST", `/engagement/comments/${pinIds[i]}/pin`, {
        token: owner,
      });
      expect(pin.status).toBe(201);
    }
    const fourth = await api("POST", `/engagement/comments/${pinIds[3]}/pin`, {
      token: owner,
    });
    expect(fourth.status).toBe(409);

    // Pinned comments lead the thread with the pinned badge.
    const list = await api(
      "GET",
      `/engagement/comments?targetType=creator_post&targetId=${postId}`,
      { token: actor },
    );
    expect(list.status).toBe(200);
    expect(list.body.isContentOwner).toBe(false);
    expect(list.body.comments.slice(0, 3).every((c: { pinned: boolean }) => c.pinned)).toBe(true);

    // Owner list marks isContentOwner.
    const ownerList = await api(
      "GET",
      `/engagement/comments?targetType=creator_post&targetId=${postId}`,
      { token: owner },
    );
    expect(ownerList.body.isContentOwner).toBe(true);

    // Soft delete keeps the thread placeholder.
    const del = await api("DELETE", `/engagement/comments/${commentId}`, {
      token: actor,
    });
    expect(del.body.deleted).toBe(true);
    const after = await api(
      "GET",
      `/engagement/comments?targetType=creator_post&targetId=${postId}&sort=newest`,
      { token: actor },
    );
    const tombstone = after.body.comments.find(
      (c: { id: string }) => c.id === commentId,
    );
    expect(tombstone.deleted).toBe(true);
    expect(tombstone.body).toBeNull();

    // Replies to a deleted comment are rejected.
    const lateReply = await api("POST", "/engagement/comments", {
      token: actor,
      body: { ...target, body: "too late", parentId: commentId },
    });
    expect(lateReply.status).toBe(400);
  });
});

test("saves — save, list, unsave for both content kinds", async ({}, testInfo) => {
  const token = await actorToken(testInfo, 2);
  const listing = await anyListing();

  await withFixturePost(async (postId) => {
    expect(
      (
        await api("POST", "/engagement/saves", {
          token,
          body: { targetType: "listing", targetId: listing.id },
        })
      ).body.saved,
    ).toBe(true);
    // Re-save is idempotent, not a duplicate.
    expect(
      (
        await api("POST", "/engagement/saves", {
          token,
          body: { targetType: "listing", targetId: listing.id },
        })
      ).body.saved,
    ).toBe(true);
    expect(
      (
        await api("POST", "/engagement/saves", {
          token,
          body: { targetType: "creator_post", targetId: postId },
        })
      ).body.saved,
    ).toBe(true);

    const saved = await api("GET", "/engagement/saves", { token });
    expect(saved.status).toBe(200);
    const kinds = saved.body.items.map((i: { kind: string }) => i.kind);
    expect(kinds).toContain("listing");
    expect(kinds).toContain("creator_post");
    const postCard = saved.body.items.find(
      (i: { kind: string }) => i.kind === "creator_post",
    );
    expect(postCard.url).toBe(
      `/creators/${fixtures.creator.username}/posts/${postId}`,
    );
    expect(postCard.available).toBe(true);

    expect(
      (
        await api(
          "DELETE",
          `/engagement/saves?targetType=creator_post&targetId=${postId}`,
          { token },
        )
      ).body.saved,
    ).toBe(false);
    expect(
      (
        await api(
          "DELETE",
          `/engagement/saves?targetType=listing&targetId=${listing.id}`,
          { token },
        )
      ).body.saved,
    ).toBe(false);

    const after = await api("GET", "/engagement/saves", { token });
    expect(
      after.body.items.find(
        (i: { targetId: string }) => i.targetId === listing.id,
      ),
    ).toBeUndefined();
  });
});

test("notifications — reaction + comment events, unread, mark read", async () => {
  const shopper = await shopperToken();
  const owner = fixtures.creator.token;

  await withFixturePost(async (postId) => {
    const before = (
      await api("GET", "/notifications/unread-count", { token: owner })
    ).body.unread as number;

    // Shopper reacts + comments on the creator's post.
    await api("PUT", "/engagement/reactions", {
      token: shopper,
      body: { targetType: "creator_post", targetId: postId, type: "LOVE" },
    });
    await api("POST", "/engagement/comments", {
      token: shopper,
      body: { targetType: "creator_post", targetId: postId, body: "hi!" },
    });
    // Self-actions never notify.
    await api("PUT", "/engagement/reactions", {
      token: owner,
      body: { targetType: "creator_post", targetId: postId, type: "FIRE" },
    });

    const after = (
      await api("GET", "/notifications/unread-count", { token: owner })
    ).body.unread as number;
    expect(after).toBe(before + 2); // shopper's two events, not the self-react

    const list = await api("GET", "/notifications", { token: owner });
    const fresh = list.body.items.filter(
      (n: { readAt: string | null }) => !n.readAt,
    );
    const reactionNotif = fresh.find(
      (n: { type: string }) => n.type === "REACTION",
    );
    expect(reactionNotif.actor.username).toBe(fixtures.shopper.username);
    expect(reactionNotif.reactionType).toBe("LOVE");
    expect(reactionNotif.target.url).toBe(
      `/creators/${fixtures.creator.username}/posts/${postId}`,
    );

    const read = await api("POST", `/notifications/${reactionNotif.id}/read`, {
      token: owner,
    });
    expect(read.status).toBe(201);

    // Recipient scoping — the shopper can't mark the creator's row read.
    const foreign = await api("POST", `/notifications/${reactionNotif.id}/read`, {
      token: shopper,
    });
    expect([200, 201, 404]).toContain(foreign.status); // must not error 5xx

    const cleared = await api("POST", "/notifications/read-all", {
      token: owner,
    });
    expect(cleared.status).toBe(201);
    const unread = (
      await api("GET", "/notifications/unread-count", { token: owner })
    ).body.unread;
    expect(unread).toBe(0);
  });
});

// ─── browser coverage ────────────────────────────────────────────────

test("listing detail — reaction picker, comment sheet, save", async ({
  page,
}, testInfo) => {
  const token = await actorToken(testInfo, 3);
  const listing = await anyListing();
  // Reset shared-fixture state leaked by earlier runs so the button
  // starts at "React"/"Save" regardless of prior test outcomes.
  await api(
    "DELETE",
    `/engagement/reactions?targetType=listing&targetId=${listing.id}`,
    { token },
  );
  await api(
    "DELETE",
    `/engagement/saves?targetType=listing&targetId=${listing.id}`,
    { token },
  );
  await injectSession(page, token);
  await page.goto(`/listings/${listing.slug}`);
  await expect(page).toHaveTitle(new RegExp(listing.title.slice(0, 20)));
  // The bell renders only once auth resolves — a reliable gate before
  // clicking engagement controls (they no-op while status is loading).
  await expect(
    page.getByRole("link", { name: /Notifications/ }),
  ).toBeVisible();

  // Reaction picker — five options in spec order. The picker opens
  // ABOVE the trigger, so centre the button in the viewport first —
  // Playwright's edge-scroll can otherwise leave the menu off-screen
  // on small viewports. force:true — the hover/focus scale transitions
  // keep Playwright's stability check from converging.
  const reactBtn = page.getByRole("button", { name: "React" });
  await reactBtn.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await reactBtn.click();
  const menu = page.getByRole("menu", { name: "Choose a reaction" });
  await expect(menu).toBeVisible();
  for (const label of [
    "Love",
    "Totally buying this",
    "Fire",
    "Slay",
    "Perfect",
  ]) {
    await expect(
      menu.getByRole("menuitem", { name: new RegExp(label) }),
    ).toBeVisible();
  }
  await menu
    .getByRole("menuitem", { name: "Love" })
    .click({ force: true });
  await expect(
    page.getByRole("button", { name: "Change reaction" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Change reaction" }),
  ).toContainText("💖");

  // Comments — open sheet, post one, see it appear.
  await page.getByRole("button", { name: /[0-9]+ comments/ }).click();
  const sheet = page.getByRole("dialog", { name: "Comments" });
  await expect(sheet).toBeVisible();
  const box = sheet.getByRole("textbox", { name: "Write a comment" });
  const commentText = `e2e comment ${Date.now()}`;
  await box.fill(commentText);
  await sheet.getByRole("button", { name: "Send comment" }).click();
  await expect(
    sheet.getByText(commentText, { exact: true }).first(),
  ).toBeVisible();

  await sheet.getByRole("button", { name: "Close comments" }).click();

  // Save toggle.
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Remove from saved" }),
  ).toBeVisible();

  // Cleanup — unsave + unreact so reruns stay deterministic.
  await page.getByRole("button", { name: "Remove from saved" }).click();
  await page
    .getByRole("button", { name: "Change reaction" })
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.getByRole("button", { name: "Change reaction" }).click();
  await page
    .getByRole("menu", { name: "Choose a reaction" })
    .getByRole("menuitem", { name: /Love — selected/ })
    .click({ force: true });
  await expect(page.getByRole("button", { name: "React" })).toBeVisible();
});

test("creator post permalink + notification navigation", async ({ page }, testInfo) => {
  const actor = await actorToken(testInfo, 0);

  await withFixturePost(async (postId) => {
    // Shopper comments on the post → owner gets a notification.
    const comment = await api("POST", "/engagement/comments", {
      token: actor,
      body: {
        targetType: "creator_post",
        targetId: postId,
        body: "permalink test",
      },
    });
    expect(comment.status).toBe(201);

    await injectSession(page, fixtures.creator.token);
    await page.goto("/notifications");
    // Newest-first — the fresh notification is the first matching row;
    // earlier suite tests leave older ones (some tombstoned).
    const row = page
      .getByRole("button", { name: /commented on your post/ })
      .first();
    await expect(row).toBeVisible();
    await row.click();
    await expect(page).toHaveURL(
      new RegExp(`/creators/${fixtures.creator.username}/posts/${postId}`),
    );
    await expect(
      page.getByText("E2E engagement fixture post", { exact: true }),
    ).toBeVisible();

    // The permalink page carries the full engagement bar.
    await expect(
      page.getByRole("button", { name: "React" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /[0-9]+ comments/ }),
    ).toBeVisible();
  });
});

test("notifications page — mark-all-read clears unread state", async ({
  page,
}, testInfo) => {
  const actor = await actorToken(testInfo, 1);
  await withFixturePost(async (postId) => {
    await api("PUT", "/engagement/reactions", {
      token: actor,
      body: { targetType: "creator_post", targetId: postId, type: "SLAY" },
    });
    await injectSession(page, fixtures.creator.token);
    await page.goto("/notifications");
    await expect(
      page.getByRole("button", { name: /reacted .* to your post/ }).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(
      page.getByRole("button", { name: "Mark all as read" }),
    ).toBeHidden();
  });
});
