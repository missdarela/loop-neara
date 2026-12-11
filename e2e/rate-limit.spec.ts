/**
 * Rate-limit enforcement: proves the global ThrottlerGuard (APP_GUARD)
 * is live and @Throttle overrides return HTTP 429 once a limit is
 * exceeded. Uses the `allThree` fixture account — a different user key
 * than engagement.spec's shopper, so per-user buckets never collide.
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
  allThree: { email: string; username: string };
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
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function token() {
  const r = await api("POST", "/auth/login", {
    body: { email: fixtures.allThree.email, password: fixtures.password },
  });
  expect([200, 201]).toContain(r.status);
  return r.body.accessToken as string;
}

// API-only spec — per-user throttle buckets persist ~60s, so run it in a
// single project instead of once per viewport.
test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "API-only spec — runs under the desktop project only",
  );
});

test("POST /engagement/comments — 21st rapid create is throttled (20/min)", async () => {
  const t = await token();

  // Own published post to comment on (Prisma — media needs real files).
  const requireBackend = createRequire(
    path.join(__dirname, "..", "backend", "package.json"),
  );
  const { PrismaClient } = requireBackend("@prisma/client");
  const prisma = new PrismaClient();
  let postId = "";
  try {
    const profile = await prisma.creatorProfile.findFirstOrThrow({
      where: { user: { username: fixtures.allThree.username } },
    });
    const post = await prisma.creatorPost.create({
      data: {
        creatorId: profile.id,
        caption: "rate-limit fixture",
        status: "PUBLISHED",
      },
    });
    postId = post.id;

    const statuses: number[] = [];
    // Slightly over the 20/min limit — fired sequentially so bucket
    // depletion is deterministic.
    for (let i = 0; i < 24; i++) {
      const r = await api("POST", "/engagement/comments", {
        token: t,
        body: {
          targetType: "creator_post",
          targetId: postId,
          body: `rl ${i}`,
        },
      });
      statuses.push(r.status);
    }
    expect(statuses).toContain(429);
    // The first requests succeed — the limiter degrades, not blocks all.
    expect(statuses[0]).toBe(201);
  } finally {
    if (postId) {
      await prisma.creatorPost.delete({ where: { id: postId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
});

test("GET /notifications/unread-count — polling past 120/min returns 429", async () => {
  const t = await token();
  const statuses: number[] = [];
  for (let i = 0; i < 130; i++) {
    const r = await api("GET", "/notifications/unread-count", { token: t });
    statuses.push(r.status);
    if (r.status === 429) break;
  }
  expect(statuses).toContain(429);
});
