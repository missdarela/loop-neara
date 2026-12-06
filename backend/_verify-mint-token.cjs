// Mint a session JWT for an existing TEST vendor user (auth is Google-only;
// tests authenticate by injecting the token into localStorage).
if (process.env.DATABASE_URL) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace(/^["']|["']$/g, '');
}
const jwt = require('jsonwebtoken');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

const EMAIL = process.argv[2] || 'media-test-1791253875795@example.com';

(async () => {
  const user = await p.user.findUnique({ where: { email: EMAIL }, select: { id: true, email: true } });
  if (!user) throw new Error(`user not found: ${EMAIL}`);
  const secret = (process.env.JWT_SECRET || '').replace(/^["']|["']$/g, '');
  const expiresIn = (process.env.JWT_EXPIRES_IN || '7d').replace(/^["']|["']$/g, '');
  const token = jwt.sign({ sub: user.id, email: user.email }, secret, { expiresIn });
  fs.writeFileSync('C:/Users/HP/AppData/Local/Temp/loop-verify/token.txt', token);
  console.log(JSON.stringify({ userId: user.id, email: user.email }));
  await p.$disconnect();
})().catch(e => { console.error(e); process.exit(1); });
