// Day-2 API verification — global username across capability combos.
// Run from backend/ with the API live on :4000.
//   node scripts/day2-api-verify.cjs
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

const API = 'http://localhost:4000/api';
const T = Date.now().toString(36);
let pass = 0, fail = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; failures.push(name); console.log(`  FAIL ${name} ${detail}`); }
}

async function req(method, path, { body, token } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, body: json };
}

(async () => {
  console.log('== availability endpoint ==');
  let r = await req('GET', '/auth/username-availability?username=ab');
  check('too-short -> valid:false', r.status === 200 && r.body.valid === false);
  r = await req('GET', '/auth/username-availability?username=Has CAPS!');
  check('bad chars -> valid:false', r.body.valid === false);
  r = await req('GET', `/auth/username-availability?username=free_${T}`);
  check('free handle -> valid+available', r.body.valid === true && r.body.available === true);
  r = await req('GET', '/auth/username-availability?username=uat_creator_19360920');
  check('legacy handle -> taken', r.body.valid === false || (r.body.valid === true && r.body.available === false), JSON.stringify(r.body));

  console.log('== registration (requires username) ==');
  const sh = `d2s_${T}`;
  r = await req('POST', '/auth/register', { body: { email: `${sh}@e.test`, username: sh, password: 'password123', firstName: 'Shop', lastName: 'One' } });
  check('register shopper 201', r.status === 201, `got ${r.status} ${JSON.stringify(r.body)}`);
  const shToken = r.body.accessToken;
  check('register returns username', r.body.user?.username === sh);
  r = await req('POST', '/auth/register', { body: { email: `x${sh}@e.test`, username: sh, password: 'password123', firstName: 'A', lastName: 'B' } });
  check('dup username -> 409 username msg', r.status === 409 && /username/i.test(r.body.message));
  r = await req('POST', '/auth/register', { body: { email: `${sh}@e.test`, username: `other_${T}`, password: 'password123', firstName: 'A', lastName: 'B' } });
  check('dup email -> 409 email msg', r.status === 409 && /email/i.test(r.body.message));
  r = await req('POST', '/auth/register', { body: { email: `no_${T}@e.test`, password: 'password123', firstName: 'A', lastName: 'B' } });
  check('missing username -> 400', r.status === 400, `got ${r.status}`);
  r = await req('POST', '/auth/register', { body: { email: `bad_${T}@e.test`, username: 'NO-GOOD!', password: 'password123', firstName: 'A', lastName: 'B' } });
  check('invalid username -> 400', r.status === 400);
  r = await req('GET', `/auth/username-availability?username=${sh}`);
  check('registered handle -> taken', r.body.available === false);
  // case-insensitive uniqueness
  r = await req('GET', `/auth/username-availability?username=${sh.toUpperCase()}`);
  check('case-insensitive taken', r.body.available === false);

  console.log('== shopper-only: profile PATCH + username rules ==');
  r = await req('GET', '/users/me', { token: shToken });
  check('GET /users/me', r.status === 200 && r.body.user.username === sh);
  r = await req('PATCH', '/users/me', { token: shToken, body: { bio: 'hello' } });
  check('PATCH bio keeps username', r.status === 200 && r.body.user.username === sh);
  r = await req('PATCH', '/users/me', { token: shToken, body: { username: 'ab' } });
  check('PATCH too-short username -> 400', r.status === 400);
  r = await req('PATCH', '/users/me', { token: shToken, body: { username: 'x'.repeat(21) } });
  check('PATCH >20 username -> 400', r.status === 400);
  r = await req('PATCH', '/users/me', { token: shToken, body: { username: null } });
  check('PATCH null username -> 400 (never cleared)', r.status === 400, `got ${r.status}`);
  r = await req('PATCH', '/users/me', { token: shToken, body: { username: `sh2_${T}` } });
  check('PATCH new valid username', r.status === 200 && r.body.user.username === `sh2_${T}`);

  console.log('== shopper+creator: global handle ==');
  r = await req('POST', '/creators/activate', { token: shToken, body: { displayName: 'Shop Creator', topics: ['tech'] } });
  check('activate creator 201', r.status === 201, `got ${r.status} ${JSON.stringify(r.body)}`);
  check('creator profile.username == user.username', r.body.profile?.username === `sh2_${T}`);
  r = await req('GET', '/creators/me', { token: shToken });
  check('GET /creators/me', r.status === 200 && r.body.profile.username === `sh2_${T}`);
  // rename globally -> creator handle follows automatically
  r = await req('PATCH', '/users/me', { token: shToken, body: { username: `sh3_${T}` } });
  check('global rename ok', r.status === 200);
  r = await req('GET', `/creators/sh3_${T}`, { token: shToken });
  check('public profile at NEW handle', r.status === 200 && r.body.profile.username === `sh3_${T}`);
  r = await req('GET', `/creators/sh2_${T}`, { token: shToken });
  check('old handle now 404', r.status === 404, `got ${r.status}`);
  r = await req('PATCH', '/creators/me', { token: shToken, body: { username: 'hacker' } });
  check('creator PATCH ignores/rejects username', r.status === 400 || (r.status === 200 && r.body.profile.username === `sh3_${T}`), `got ${r.status}`);

  console.log('== shopper+vendor ==');
  const vn = `d2v_${T}`;
  r = await req('POST', '/auth/register', { body: { email: `${vn}@e.test`, username: vn, password: 'password123', firstName: 'Ven', lastName: 'Dor', primaryIntent: 'SELLER' } });
  const vnToken = r.body.accessToken;
  check('register seller 201', r.status === 201);
  r = await req('POST', '/vendors', { token: vnToken, body: { storeName: `Store ${T}` } });
  check('become vendor 201', r.status === 201, `got ${r.status} ${JSON.stringify(r.body)}`);
  r = await req('GET', '/vendors/me', { token: vnToken });
  check('GET /vendors/me', r.status === 200);
  r = await req('GET', '/creators/me', { token: vnToken });
  check('vendor not a creator -> 404', r.status === 404);

  console.log('== all three ==');
  const all = `d2a_${T}`;
  r = await req('POST', '/auth/register', { body: { email: `${all}@e.test`, username: all, password: 'password123', firstName: 'All', lastName: 'Caps' } });
  const allToken = r.body.accessToken;
  r = await req('POST', '/vendors', { token: allToken, body: { storeName: `AllStore ${T}` } });
  check('all-three vendor 201', r.status === 201, JSON.stringify(r.body));
  r = await req('POST', '/creators/activate', { token: allToken, body: { displayName: 'All Creator' } });
  check('all-three creator 201 + unified handle', r.status === 201 && r.body.profile.username === all, JSON.stringify(r.body));
  r = await req('GET', `/creators/${all}`, { token: allToken });
  check('all-three public creator profile', r.status === 200);

  console.log('== existing user WITHOUT username (legacy/Google path) ==');
  const legacyEmail = `d2gate_${T}@e.test`;
  const legacyHash = await bcrypt.hash('password123', 10);
  const legacy = await prisma.user.create({
    data: { email: legacyEmail, passwordHash: legacyHash, firstName: 'Legacy', lastName: 'User', username: null },
  });
  r = await req('POST', '/auth/login', { body: { email: legacyEmail, password: 'password123' } });
  check('legacy login ok, username null', r.status === 200 && !!r.body.accessToken && r.body.user.username === null, `${r.status} ${JSON.stringify(r.body?.user?.username)}`);
  const lgToken = r.body.accessToken;
  r = await req('POST', '/creators/activate', { token: lgToken, body: { displayName: 'Gate Creator' } });
  check('creator activate blocked w/o username', r.status === 400 && /username/i.test(r.body.message), `got ${r.status} ${JSON.stringify(r.body)}`);
  r = await req('PATCH', '/users/me', { token: lgToken, body: { username: `gate_${T}` } });
  check('setup: PATCH sets first username', r.status === 200 && r.body.user.username === `gate_${T}`);
  r = await req('POST', '/creators/activate', { token: lgToken, body: { displayName: 'Gate Creator' } });
  check('creator activate ok after username', r.status === 201 && r.body.profile.username === `gate_${T}`);

  console.log('== grandfathered >20-char handle ==');
  const grand = `grandfatheredhandle_${T}`; // >20 chars on purpose
  const grandEmail = `d2grand_${T}@e.test`;
  const grandUser = await prisma.user.create({
    data: { email: grandEmail, passwordHash: legacyHash, firstName: 'Grand', lastName: 'Father', username: grand },
  });
  await prisma.creatorProfile.create({ data: { userId: grandUser.id, displayName: 'Grand Pa' } });
  r = await req('GET', `/creators/${grand}`);
  check('public profile at grandfathered handle', r.status === 200 && r.body.profile.username === grand, `got ${r.status}`);
  r = await req('POST', '/auth/login', { body: { email: grandEmail, password: 'password123' } });
  const grToken = r.body.accessToken;
  check('grandfathered login', r.status === 200 && !!grToken, `got ${r.status}`);
  r = await req('PATCH', '/users/me', { token: grToken, body: { bio: 'still valid' } });
  check('PATCH other fields keeps legacy handle', r.status === 200 && r.body.user.username === grand);
  r = await req('GET', `/auth/username-availability?username=${grand}`);
  check('grandfathered handle reports taken', r.body.available === false, JSON.stringify(r.body));
  r = await req('PATCH', '/users/me', { token: grToken, body: { username: grand } });
  check('re-saving legacy handle -> 400 (new-write rule)', r.status === 400, `got ${r.status}`);

  await prisma.creatorProfile.deleteMany({ where: { userId: { in: [grandUser.id, legacy.id] } } }).catch(() => {});
  // leave test users in dev DB (consistent with existing uat-* rows)
  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  if (failures.length) console.log('failed:', failures.join(' | '));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('VERIFY CRASHED:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
