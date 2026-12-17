/**
 * Builds the Day-2 capability fixture users once per run:
 *   shopper-only, shopper+creator, shopper+vendor, all-three,
 *   a legacy account with username NULL (the /setup/username gate),
 *   and a grandfathered account with a >20-char handle.
 * Emails/usernames are stamped with the run id so re-runs never collide.
 */
import { createRequire } from "module";
import path from "path";
import fs from "fs";

const API = process.env.E2E_API_URL ?? "http://localhost:4000/api";
const FIXTURE_PATH = path.join(__dirname, ".fixtures.json");

interface ReqOptions {
  body?: unknown;
  token?: string;
}

async function req(method: string, p: string, { body, token }: ReqOptions = {}) {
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

export default async function globalSetup() {
  const requireBackend = createRequire(
    path.join(__dirname, "..", "backend", "package.json"),
  );
  const { PrismaClient } = requireBackend("@prisma/client");
  const bcrypt = requireBackend("bcryptjs");
  const prisma = new PrismaClient();

  const T = Date.now().toString(36);
  const password = "playwright-pass-1";

  async function registerUser(uname: string, intent?: string) {
    const r = await req("POST", "/auth/register", {
      body: {
        email: `${uname}@e2e.test`,
        username: uname,
        password,
        firstName: "E2E",
        lastName: uname,
        ageConfirmed: true,
        ...(intent ? { primaryIntent: intent } : {}),
      },
    });
    if (r.status !== 201) throw new Error(`register ${uname} failed: ${JSON.stringify(r.body)}`);
    // Fixture accounts must be email-verified — publishing endpoints
    // (vendor/creator activation, listings) require it. In dev without
    // RESEND_API_KEY the register response carries devVerificationToken.
    const devToken = (r.body as { devVerificationToken?: string } | null)
      ?.devVerificationToken;
    if (devToken) {
      const c = await req("POST", "/auth/email-verification/confirm", {
        body: { token: devToken },
      });
      if (c.status !== 200)
        throw new Error(`verify ${uname} failed: ${JSON.stringify(c.body)}`);
    }
    return r.body?.accessToken as string;
  }

  // shopper-only
  const shU = `pw_sh_${T}`;
  await registerUser(shU);

  // shopper+creator
  const crU = `pw_cr_${T}`;
  const crToken = await registerUser(crU);
  const act = await req("POST", "/creators/activate", {
    token: crToken,
    body: { displayName: "PW Creator" },
  });
  if (act.status !== 201) throw new Error(`activate failed: ${JSON.stringify(act.body)}`);

  // shopper+vendor
  const vnU = `pw_vn_${T}`;
  const vnToken = await registerUser(vnU, "SELLER");
  const vn = await req("POST", "/vendors", {
    token: vnToken,
    body: { storeName: `PW Store ${T}` },
  });
  if (vn.status !== 201) throw new Error(`vendor failed: ${JSON.stringify(vn.body)}`);

  // second shopper + second vendor — Day 4.8 cross-account UAT identities
  const sh2U = `pw_sh2_${T}`;
  const sh2Token = await registerUser(sh2U);
  const vn2U = `pw_vn2_${T}`;
  const vn2Token = await registerUser(vn2U, "SELLER");
  const vn2 = await req("POST", "/vendors", {
    token: vn2Token,
    body: { storeName: `PW Store B ${T}` },
  });
  if (vn2.status !== 201) throw new Error(`vendor2 failed: ${JSON.stringify(vn2.body)}`);

  // all three
  const allU = `pw_all_${T}`;
  const allToken = await registerUser(allU, "SELLER");
  await req("POST", "/vendors", { token: allToken, body: { storeName: `All ${T}` } });
  await req("POST", "/creators/activate", { token: allToken, body: { displayName: "All Creator" } });

  // legacy account — username NULL (pre-unification / Google-style row)
  const gateEmail = `pw_gate_${T}@e2e.test`;
  const hash = await bcrypt.hash(password, 10);
  await prisma.user.create({
    data: {
      email: gateEmail,
      passwordHash: hash,
      firstName: "Gate",
      lastName: "User",
      username: null,
      ageConfirmedAt: new Date(),
      ageDeclarationVersion: "18-plus-v1",
      emailVerifiedAt: new Date(),
    },
  });

  // grandfathered handle — >20 chars, stored verbatim (legacy rules)
  const grandU = `grandfathered_handle_${T}`; // 27+ chars, fails new-write rule
  const grandEmail = `pw_grand_${T}@e2e.test`;
  const grand = await prisma.user.create({
    data: {
      email: grandEmail,
      passwordHash: hash,
      firstName: "Grand",
      lastName: "Father",
      username: grandU,
      ageConfirmedAt: new Date(),
      ageDeclarationVersion: "18-plus-v1",
      emailVerifiedAt: new Date(),
    },
  });
  await prisma.creatorProfile.create({
    data: { userId: grand.id, displayName: "Grand Creator" },
  });

  await prisma.$disconnect();

  // session tokens for fixture users — injected into localStorage by specs
  const grandLogin = await req("POST", "/auth/login", {
    body: { email: grandEmail, password },
  });

  const fixtures = {
    password,
    shopper: { email: `${shU}@e2e.test`, username: shU },
    shopper2: { email: `${sh2U}@e2e.test`, username: sh2U, token: sh2Token },
    vendor2: { email: `${vn2U}@e2e.test`, username: vn2U, token: vn2Token },
    creator: { email: `${crU}@e2e.test`, username: crU, token: crToken },
    vendor: { email: `${vnU}@e2e.test`, username: vnU, token: vnToken },
    allThree: { email: `${allU}@e2e.test`, username: allU, token: allToken },
    gate: { email: gateEmail },
    grand: {
      email: grandEmail,
      username: grandU,
      token: grandLogin.body?.accessToken,
    },
  };
  fs.writeFileSync(FIXTURE_PATH, JSON.stringify(fixtures, null, 2));
  console.log("[e2e fixtures]", FIXTURE_PATH);
}
