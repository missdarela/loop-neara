/**
 * Email verification (Resend) flows — account-level, distinct from the
 * store contact verification covered elsewhere.
 *
 * In dev without RESEND_API_KEY the register/resend responses carry
 * devVerificationToken, which stands in for the emailed link. Coverage:
 *  - register issues a token and leaves emailVerifiedAt null
 *  - confirm rejects bad/expired/reused tokens generically
 *  - confirm stamps emailVerifiedAt server-side (single-use)
 *  - resend rotates tokens (old link dies) and is authenticated-only
 *  - publishing endpoints 403 EMAIL_VERIFICATION_REQUIRED until verified
 */
import { test, expect } from "@playwright/test";

const API = process.env.E2E_API_URL ?? "http://localhost:4000/api";

let seq = 0;
function uniqueUser() {
  seq += 1;
  const stamp = `${Date.now().toString(36)}${seq}`;
  return {
    email: `ev_${stamp}@e2e.test`,
    username: `ev_${stamp}`,
    password: "ev-pass-word",
    firstName: "EV",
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

async function registerAndToken() {
  const u = uniqueUser();
  const r = await api("POST", "/auth/register", {
    ...u,
    ageConfirmed: true,
  });
  expect(r.status).toBe(201);
  const body = r.body as {
    accessToken: string;
    devVerificationToken?: string;
    user: { emailVerifiedAt: string | null };
  };
  return { user: u, token: body.accessToken, devToken: body.devVerificationToken };
}

test.describe("email verification", () => {
  test("register issues a verification token and starts unverified", async () => {
    const { token } = await registerAndToken();
    const me = await api("GET", "/auth/me", undefined, token);
    expect(me.status).toBe(200);
    expect(
      (me.body as { user: { emailVerifiedAt: string | null } }).user
        .emailVerifiedAt,
    ).toBeNull();
  });

  test("confirm rejects an invalid token generically", async () => {
    const r = await api("POST", "/auth/email-verification/confirm", {
      token: "not-a-real-token",
    });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toMatch(/invalid or has expired/i);
  });

  test("confirm with the issued token verifies once, then rejects reuse", async () => {
    const { devToken } = await registerAndToken();
    expect(devToken).toBeTruthy();

    const ok = await api("POST", "/auth/email-verification/confirm", {
      token: devToken,
    });
    expect(ok.status).toBe(200);
    expect((ok.body as { verified: boolean }).verified).toBe(true);

    // Single-use — the same link cannot be replayed.
    const again = await api("POST", "/auth/email-verification/confirm", {
      token: devToken,
    });
    expect(again.status).toBe(400);
  });

  test("resend rotates the token — the older link stops working", async () => {
    const { token, devToken: first } = await registerAndToken();
    expect(first).toBeTruthy();

    const resend = await api(
      "POST",
      "/auth/email-verification/resend",
      undefined,
      token,
    );
    expect(resend.status).toBe(200);
    const second = (resend.body as { devToken?: string }).devToken;
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);

    // The superseded token is dead; only the newest link works.
    const stale = await api("POST", "/auth/email-verification/confirm", {
      token: first,
    });
    expect(stale.status).toBe(400);
    const fresh = await api("POST", "/auth/email-verification/confirm", {
      token: second,
    });
    expect(fresh.status).toBe(200);
  });

  test("resend requires authentication", async () => {
    const r = await api("POST", "/auth/email-verification/resend");
    expect(r.status).toBe(401);
  });

  test("publishing endpoints reject unverified users, accept after verify", async () => {
    const { user, token, devToken } = await registerAndToken();

    // All publishing surfaces are gated server-side.
    for (const [method, path, body] of [
      ["POST", "/vendors", { storeName: `EV Store ${Date.now()}` }],
      ["POST", "/creators/activate", { displayName: "EV Creator" }],
      ["POST", "/listings", { storeId: "any", title: "x" }],
    ] as const) {
      const r = await api(method, path, body, token);
      expect(r.status, `${method} ${path}`).toBe(403);
      expect(JSON.stringify(r.body)).toContain("EMAIL_VERIFICATION_REQUIRED");
    }

    // Ordinary account features stay available unverified.
    const interests = await api("GET", "/users/me/interests", undefined, token);
    expect(interests.status).toBe(200);

    // Verify, then publishing unlocks.
    const ok = await api("POST", "/auth/email-verification/confirm", {
      token: devToken,
    });
    expect(ok.status).toBe(200);

    const activate = await api(
      "POST",
      "/creators/activate",
      { displayName: "EV Creator" },
      token,
    );
    expect(activate.status).toBe(201);

    // And the email is freed for the delete-account flow.
    const del = await api(
      "DELETE",
      "/users/me",
      { confirmEmail: user.email, password: user.password },
      token,
    );
    expect(del.status).toBe(200);
  });
});
