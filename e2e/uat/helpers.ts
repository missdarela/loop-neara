/**
 * Shared UAT helpers — API client, auth injection, fixture loading.
 */
import path from "path";
import fs from "fs";
import type { Page } from "@playwright/test";

export const API = process.env.E2E_API_URL ?? "http://localhost:4000/api";
export const BASE = "http://localhost:3000";

// ── Fixtures ─────────────────────────────────────────────────────────────────

export interface Fixtures {
  password: string;
  shopper: { email: string; username: string };
  shopper2: { email: string; username: string; token: string };
  vendor: { email: string; username: string; token: string };
  vendor2: { email: string; username: string; token: string };
  creator: { email: string; username: string; token: string };
  allThree: { email: string; username: string; token: string };
  gate: { email: string };
  grand: { email: string; username: string; token: string };
}

export function loadFixtures(): Fixtures {
  return JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", ".fixtures.json"), "utf-8"),
  ) as Fixtures;
}

// ── API client ────────────────────────────────────────────────────────────────

export async function api(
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

/** Login and return access token. */
export async function login(email: string, password: string): Promise<string> {
  const r = await api("POST", "/auth/login", { body: { email, password } });
  if (r.status !== 201 && r.status !== 200) {
    throw new Error(`login failed for ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  }
  return r.body.accessToken as string;
}

/** Inject a JWT token into page localStorage so the app considers the user signed in. */
export async function authedPage(page: Page, token: string) {
  await page.addInitScript((t) => {
    window.localStorage.setItem("loop_neara.access_token", t);
  }, token);
}

/** Clear any interests prompt suppression flags so the prompt can appear. */
export async function clearInterestsPromptFlag(page: Page) {
  await page.addInitScript(() => {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith("fynd.interestsPrompted.")) {
        window.localStorage.removeItem(key);
      }
    }
  });
}

/** Suppress the one-time interests prompt for the account represented by token. */
export async function suppressInterestsPrompt(page: Page, token: string) {
  const me = await api("GET", "/users/me", { token });
  const userId = me.body?.user?.id as string | undefined;
  if (!userId) throw new Error("could not resolve user id for interests prompt suppression");
  await page.addInitScript((key) => {
    window.localStorage.setItem(key, "1");
  }, `fynd.interestsPrompted.${userId}`);
}

// ── Well-known category IDs from the canonical taxonomy ─────────────────────
// These IDs were verified in QA and are stable (slug-upserted seed).
export const CATEGORIES = {
  // PRODUCT, allowsRent=true (rentable leaf)
  laptops: "cmuvztbds000fq15gjgxsfjyn",
  farmEquipment: "cmxn6ax260005q1c8j96douec",
  // PRODUCT, allowsRent=false (non-rentable leaf)
  smartphones: "cmvucbfts008fq1mck1jpmn0d",
  // PRODUCT, allowsRent=false but subtree modes include RENT (D1 parent)
  fashion: "cmuvztb9w0001q15go0n1ehh1",
  shoesFootwear: "cmuvztbc20007q15ga7cctwrk",
  // SERVICE (allowsRent always false) — active leaf; the legacy
  // cleaning-services parent is deprecated and must not be assigned.
  officeCleaning: "cmuvztc5c0045q15gqpk61rta",
} as const;
