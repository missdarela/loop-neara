/**
 * Day-2 end-to-end: the global account username across Shopper, Creator
 * and Vendor capabilities. Runs at desktop/tablet/mobile viewports
 * (Playwright projects) against the live dev servers.
 */

import { test, expect, type Page } from "@playwright/test";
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

// per-test unique stamp — projects run the same spec, handles must not collide
function stamp(testInfo: { project: { name: string } }) {
  return `${testInfo.project.name}${Date.now().toString(36).slice(-5)}`;
}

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
    body: (await res.json().catch(() => null)) as {
      accessToken?: string;
      [key: string]: unknown;
    } | null,
  };
}

/** Register a fresh account through the real API; returns creds + token. */
async function freshUser(uname: string) {
  const email = `${uname}@e2e.test`;
  const r = await api("POST", "/auth/register", {
    body: {
      email,
      username: uname,
      password: fixtures.password,
      firstName: "E2E",
      lastName: uname,
    },
  });
  if (r.status !== 201) throw new Error(`register failed: ${JSON.stringify(r.body)}`);
  return { email, username: uname, token: r.body?.accessToken as string };
}

/** Create a pre-unification style account: username NULL (gate fixture). */
async function gateUser(uname: string) {
  const requireBackend = createRequire(
    path.join(__dirname, "..", "backend", "package.json"),
  );
  const { PrismaClient } = requireBackend("@prisma/client");
  const bcrypt = requireBackend("bcryptjs");
  const prisma = new PrismaClient();
  try {
    const email = `${uname}@e2e.test`;
    await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(fixtures.password, 10),
        firstName: "Gate",
        lastName: uname,
        username: null,
      },
    });
    return { email };
  } finally {
    await prisma.$disconnect();
  }
}

/** Drop the stored JWT into localStorage before app code runs. */
async function injectSession(page: Page, token: string) {
  await page.addInitScript((t) => {
    window.localStorage.setItem("loop_neara.access_token", t);
  }, token);
}

async function uiLogin(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill(fixtures.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

test.describe("Day 2 — global username", () => {
  test("registration: live availability feedback + account lands on hub", async ({
    page,
  }, testInfo) => {
    const uname = `pwreg_${stamp(testInfo)}`;
    await page.goto("/register");

    // taken handle → live "already taken" hint
    const usernameInput = page.getByLabel(/username/i);
    await usernameInput.fill(fixtures.creator.username);
    await expect(page.getByText(/already taken/i)).toBeVisible();

    // fresh handle → live "is available" hint
    await usernameInput.fill(uname);
    await expect(page.getByText(`@${uname} is available`)).toBeVisible();

    await page.getByLabel(/first name/i).fill("E2E");
    await page.getByLabel(/last name/i).fill("Reg");
    await page.getByLabel(/^email$/i).fill(`${uname}@e2e.test`);
    await page.getByLabel(/^password$/i).fill(fixtures.password);
    await page.getByLabel(/confirm password/i).fill(fixtures.password);
    await page.getByRole("button", { name: /create account/i }).click();

    await expect(page).toHaveURL(/\/account/, { timeout: 15000 });
    await expect(page.getByText(`@${uname}`)).toBeVisible();
  });

  test("gate: existing user without username is forced through /setup/username", async ({
    page,
  }, testInfo) => {
    const gate = await gateUser(`g_${stamp(testInfo)}`);
    const newHandle = `gateok_${stamp(testInfo)}`;

    await uiLogin(page, gate.email);
    // post-login lands on /account, then the gate redirects to setup
    await expect(page).toHaveURL(/\/setup\/username/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: /pick your username/i }),
    ).toBeVisible();

    const input = page.getByLabel(/username/i);
    await input.fill(newHandle);
    await expect(page.getByText(`@${newHandle} is available`)).toBeVisible();
    await page.getByRole("button", { name: /continue/i }).click();

    await expect(page).toHaveURL(/\/account/, { timeout: 15000 });
    await expect(page.getByText(`@${newHandle}`)).toBeVisible();
  });

  test("gate: taken username is rejected inline", async ({ page }, testInfo) => {
    const gate = await gateUser(`g2_${stamp(testInfo)}`);
    await uiLogin(page, gate.email);
    await expect(page).toHaveURL(/\/setup\/username/, { timeout: 15000 });
    await page.getByLabel(/username/i).fill(fixtures.creator.username);
    await expect(page.getByText(/already taken/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /continue/i }),
    ).toBeDisabled();
  });

  test("shopper-only: account hub links and universal profile editor", async ({
    page,
  }, testInfo) => {
    const u = await freshUser(`hub_${stamp(testInfo)}`);
    await injectSession(page, u.token);
    await page.goto("/account");

    // hub elements
    await expect(page.getByText(`@${u.username}`)).toBeVisible();
    await expect(
      page.getByRole("link", { name: /edit profile/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /messages/i })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /become a creator/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /start selling/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /log out/i }),
    ).toBeVisible();

    // universal editor at /account/profile — rename the global handle
    const next = `ren_${stamp(testInfo)}`;
    await page.goto("/account/profile");
    await expect(page.getByLabel(/first name/i)).toBeVisible();
    const unameInput = page.getByLabel(/username/i);
    await expect(unameInput).toHaveValue(u.username);
    await unameInput.fill(next);
    await expect(page.getByText(`@${next} is available`)).toBeVisible();
    await page.getByRole("button", { name: /save profile/i }).click();
    await expect(page.getByText(/profile saved/i)).toBeVisible();

    // hub now shows the renamed handle
    await page.goto("/account");
    await expect(page.getByText(`@${next}`)).toBeVisible();
  });

  test("shopper+creator: activation uses the account handle; editor links to account profile", async ({
    page,
  }, testInfo) => {
    const u = await freshUser(`act_${stamp(testInfo)}`);
    await injectSession(page, u.token);
    await page.goto("/creator");

    // activation shows the global handle read-only — no username input
    await expect(page.getByText(`@${u.username}`)).toBeVisible();
    await page.getByLabel(/display name/i).fill("PW Creator");
    // Wait for the activation POST to commit before navigating away —
    // the read-only @handle is already on screen pre-activation, so it
    // can't be used as the completion signal.
    const activated = page.waitForResponse(
      (r) =>
        r.url().includes("/api/creators/activate") &&
        r.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: /create creator profile/i })
      .click();
    await activated;

    // studio overview renders only for activated creators
    await expect(
      page.getByRole("heading", { name: /recent posts/i }),
    ).toBeVisible();

    // creator profile editor points to the account editor for the handle
    await page.goto("/creator/profile");
    await expect(
      page.getByRole("link", { name: /change it in account profile/i }),
    ).toBeVisible();
    await expect(page.getByText(`@${u.username}`)).toBeVisible();
  });

  test("shopper+vendor: dashboard renders the universal editor", async ({
    page,
  }) => {
    await injectSession(page, fixtures.vendor.token);
    await page.goto("/account");
    await expect(
      page.getByRole("link", { name: /vendor dashboard/i }),
    ).toBeVisible();

    await page.goto("/dashboard/profile");
    await expect(
      page.getByRole("heading", { name: "Profile" }),
    ).toBeVisible();
    await expect(page.getByLabel(/username/i)).toHaveValue(
      fixtures.vendor.username,
    );
  });

  test("all three capabilities: hub shows creator studio + vendor dashboard", async ({
    page,
  }) => {
    await injectSession(page, fixtures.allThree.token);
    await page.goto("/account");
    await expect(
      page.getByRole("link", { name: /creator studio/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /vendor dashboard/i }),
    ).toBeVisible();
    await expect(page.getByText(`@${fixtures.allThree.username}`)).toBeVisible();
  });

  test("session: persists across reload, logout clears it and re-locks /account", async ({
    page,
  }, testInfo) => {
    const u = await freshUser(`sess_${stamp(testInfo)}`);
    // Real UI login — injectSession's init script would silently re-add
    // the token on every later navigation and mask the logout.
    await uiLogin(page, u.email);
    await expect(page).toHaveURL(/\/account/, { timeout: 15000 });
    await expect(page.getByText(`@${u.username}`)).toBeVisible();

    // reload — stored token keeps the session alive
    await page.reload();
    await expect(page.getByText(`@${u.username}`)).toBeVisible();

    // logout clears the token and /account is protected again
    await page.getByRole("button", { name: /log out/i }).click();
    await expect(
      page.evaluate(() =>
        window.localStorage.getItem("loop_neara.access_token"),
      ),
    ).resolves.toBeNull();
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
  });

  test("grandfathered >20-char handle: usable everywhere, profile shows legacy note", async ({
    page,
  }) => {
    await injectSession(page, fixtures.grand.token);
    await page.goto("/account");
    await expect(page.getByText(`@${fixtures.grand.username}`)).toBeVisible();

    // public creator profile at the legacy handle still resolves
    await page.goto(`/creators/${fixtures.grand.username}`);
    await expect(
      page.getByText(`@${fixtures.grand.username}`),
    ).toBeVisible();

    // editor shows the carry-over note; saving other fields keeps the handle
    await page.goto("/account/profile");
    await expect(
      page.getByText(/carried over from before the new rules/i),
    ).toBeVisible();
    await page.getByLabel(/bio/i).fill("legacy still works");
    await page.getByRole("button", { name: /save profile/i }).click();
    await expect(page.getByText(/profile saved/i)).toBeVisible();
    await page.goto("/account");
    await expect(page.getByText(`@${fixtures.grand.username}`)).toBeVisible();
  });
});
