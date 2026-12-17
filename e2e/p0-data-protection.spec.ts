/**
 * P0 data-protection flows — 18+ declaration and account deletion.
 *
 * API-level coverage (the UI checkbox is exercised by the register
 * page itself):
 *  - register rejects a missing/false declaration (direct API bypass)
 *  - register with the declaration succeeds and returns a server stamp
 *  - an authenticated DELETE /users/me verifies email (+password) and
 *    anonymises; outstanding tokens die immediately afterwards
 *  - a pre-existing account without a declaration is gated on
 *    restricted routes but can still record it (403 → confirm → 200)
 */
import { test, expect } from "@playwright/test";
import { createRequire } from "module";
import path from "path";

const API = process.env.E2E_API_URL ?? "http://localhost:4000/api";

let seq = 0;
function uniqueUser() {
  seq += 1;
  const stamp = `${Date.now().toString(36)}${seq}`;
  return {
    email: `p0_${stamp}@e2e.test`,
    username: `p0_${stamp}`,
    password: "p0-pass-word",
    firstName: "P0",
    lastName: "User",
  };
}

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

test.describe("18+ age declaration", () => {
  test("register rejects a request without the declaration", async () => {
    const u = uniqueUser();
    const r = await api("POST", "/auth/register", {
      email: u.email,
      username: u.username,
      password: u.password,
      firstName: u.firstName,
      lastName: u.lastName,
      // ageConfirmed intentionally omitted — simulates a client bypass
    });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toMatch(/18 years or older/);
  });

  test("register rejects ageConfirmed: false", async () => {
    const u = uniqueUser();
    const r = await api("POST", "/auth/register", {
      ...u,
      ageConfirmed: false,
    });
    expect(r.status).toBe(400);
  });

  test("register with the declaration succeeds and returns a server stamp", async () => {
    const u = uniqueUser();
    const r = await api("POST", "/auth/register", {
      ...u,
      ageConfirmed: true,
    });
    expect(r.status).toBe(201);
    const user = (r.body as { user: { ageConfirmedAt: string | null } }).user;
    expect(user.ageConfirmedAt).toBeTruthy();
    // Server-generated timestamp — close to now, not client supplied.
    expect(
      Math.abs(Date.now() - new Date(user.ageConfirmedAt!).getTime()),
    ).toBeLessThan(60_000);
  });

  test("register page shows an unchecked declaration checkbox", async ({
    page,
  }) => {
    await page.goto("/register", { waitUntil: "networkidle" });
    const box = page.getByRole("checkbox", {
      name: /18 years or older/i,
    });
    await expect(box).toBeVisible();
    await expect(box).not.toBeChecked();
  });
});

test.describe("account deletion", () => {
  test("unauthenticated deletion is rejected", async () => {
    const r = await api("DELETE", "/users/me", {
      confirmEmail: "x@y.z",
    });
    expect(r.status).toBe(401);
  });

  test("wrong email confirmation is rejected", async () => {
    const u = uniqueUser();
    const reg = await api("POST", "/auth/register", {
      ...u,
      ageConfirmed: true,
    });
    const token = (reg.body as { accessToken: string }).accessToken;
    const r = await api(
      "DELETE",
      "/users/me",
      { confirmEmail: "someone-else@e2e.test", password: u.password },
      token,
    );
    expect(r.status).toBe(403);
  });

  test("password account without the password is rejected", async () => {
    const u = uniqueUser();
    const reg = await api("POST", "/auth/register", {
      ...u,
      ageConfirmed: true,
    });
    const token = (reg.body as { accessToken: string }).accessToken;
    const r = await api(
      "DELETE",
      "/users/me",
      { confirmEmail: u.email },
      token,
    );
    expect(r.status).toBe(403);
  });

  test("successful deletion kills the session and protected access", async () => {
    const u = uniqueUser();
    const reg = await api("POST", "/auth/register", {
      ...u,
      ageConfirmed: true,
    });
    const token = (reg.body as { accessToken: string }).accessToken;

    const del = await api(
      "DELETE",
      "/users/me",
      { confirmEmail: u.email, password: u.password },
      token,
    );
    expect(del.status).toBe(200);
    expect((del.body as { deleted: boolean }).deleted).toBe(true);

    // Outstanding JWT is rejected on the very next request.
    const me = await api("GET", "/auth/me", undefined, token);
    expect(me.status).toBe(401);
    const protectedRoute = await api(
      "GET",
      "/users/me/interests",
      undefined,
      token,
    );
    expect(protectedRoute.status).toBe(401);

    // The email is freed — the anonymised address no longer matches.
    const login = await api("POST", "/auth/login", {
      email: u.email,
      password: u.password,
    });
    expect(login.status).toBe(401);

    // Re-registration with the same email succeeds (fresh account).
    const again = await api("POST", "/auth/register", {
      ...u,
      ageConfirmed: true,
    });
    expect(again.status).toBe(201);
  });
});

test.describe("pre-existing account without a declaration", () => {
  test("restricted routes 403 until the declaration is recorded", async () => {
    // Simulate a pre-existing account: a user row with no declaration,
    // exactly like accounts created before this feature shipped.
    const requireBackend = createRequire(
      path.join(__dirname, "..", "backend", "package.json"),
    );
    const { PrismaClient } = requireBackend("@prisma/client");
    const bcrypt = requireBackend("bcryptjs");
    const prisma = new PrismaClient();

    const stamp = `${Date.now().toString(36)}legacy`;
    const email = `p0_legacy_${stamp}@e2e.test`;
    const username = `p0_leg_${stamp}`.slice(0, 20);
    const password = "p0-legacy-pass";
    try {
      await prisma.user.create({
        data: {
          email,
          username,
          passwordHash: await bcrypt.hash(password, 10),
          firstName: "Legacy",
          lastName: "User",
          // ageConfirmedAt intentionally NULL — pre-existing account.
        },
      });
    } finally {
      await prisma.$disconnect();
    }

    const login = await api("POST", "/auth/login", { email, password });
    expect(login.status).toBe(200);
    const token = (login.body as { accessToken: string }).accessToken;

    // Session bootstrap still works — the client can read its state.
    const me = await api("GET", "/auth/me", undefined, token);
    expect(me.status).toBe(200);
    expect(
      (me.body as { user: { ageConfirmedAt: string | null } }).user
        .ageConfirmedAt,
    ).toBeNull();

    // Restricted functionality is gated server-side.
    const gated = await api("GET", "/users/me/interests", undefined, token);
    expect(gated.status).toBe(403);
    expect(JSON.stringify(gated.body)).toContain("AGE_CONFIRMATION_REQUIRED");

    // Recording the declaration unlocks the account.
    const confirm = await api(
      "POST",
      "/users/me/age-confirmation",
      undefined,
      token,
    );
    expect(confirm.status).toBe(201);
    const unblocked = await api(
      "GET",
      "/users/me/interests",
      undefined,
      token,
    );
    expect(unblocked.status).toBe(200);
  });
});
