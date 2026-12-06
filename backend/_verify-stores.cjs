// Temp read-only check: stores and their contact-verification state.
process.env.DATABASE_URL = (process.env.DATABASE_URL || '').replace(/^['"]|['"]$/g, '');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const stores = await p.store.findMany({
    select: {
      id: true, name: true, status: true,
      contactEmail: true, contactEmailVerified: true,
      contactPhone: true, contactPhoneVerified: true,
      vendor: { select: { user: { select: { id: true, email: true } } } },
    },
  });
  for (const s of stores)
    console.log(s.id, s.status, JSON.stringify(s.name).slice(0, 30),
      'emailV=' + s.contactEmailVerified, 'phoneV=' + s.contactPhoneVerified,
      'email=' + (s.contactEmail || '-'), 'user=' + s.vendor?.user?.email);
  await p.$disconnect();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
