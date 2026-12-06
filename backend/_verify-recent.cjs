// Temp read-only check: recent listings (verification artifacts).
process.env.DATABASE_URL = (process.env.DATABASE_URL || '').replace(/^['"]|['"]$/g, '');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const ls = await p.listing.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: { _count: { select: { videos: true, images: true } }, store: { select: { name: true } } },
  });
  for (const l of ls)
    console.log(l.id, l.status, l.mediaMode, JSON.stringify(l.title).slice(0, 44),
      'v=' + l._count.videos, 'i=' + l._count.images, l.store?.name, l.createdAt.toISOString());
  await p.$disconnect();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
