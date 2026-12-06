// READ-ONLY — list users/vendors/stores to identify a usable test account.
if (process.env.DATABASE_URL) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace(/^["']|["']$/g, '');
}
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const users = await p.user.findMany({
    select: { id: true, email: true, username: true, displayName: true, primaryIntent: true,
      vendor: { select: { id: true, status: true,
        stores: { select: { id: true, name: true, slug: true } } } } },
    take: 20,
  });
  console.log(JSON.stringify(users, null, 1));
  await p.$disconnect();
})().catch(e => { console.error(e); process.exit(1); });
