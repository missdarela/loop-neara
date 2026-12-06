// READ-ONLY verification inventory — no writes.
if (process.env.DATABASE_URL) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace(/^["']|["']$/g, '');
}
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const listings = await p.listing.findMany({
    select: { id: true, slug: true, status: true, mediaMode: true,
              _count: { select: { videos: true, images: true } } }
  });
  const byMode = { VIDEO: 0, IMAGE: 0, NULL: 0 };
  const mixed = [], nullMode = [], imageMode = [];
  const ineligible = [];
  for (const l of listings) {
    const m = l.mediaMode ?? 'NULL';
    byMode[m]++;
    if (m === 'NULL') nullMode.push(l.id);
    if (m === 'IMAGE') imageMode.push({ id: l.id, slug: l.slug, status: l.status });
    if (l._count.videos > 0 && l._count.images > 0) mixed.push(l.id);
    if (l.status === 'PUBLISHED') {
      const v = l._count.videos, i = l._count.images;
      const mode = l.mediaMode ?? 'VIDEO';
      if (v > 0 && i > 0) ineligible.push({ id: l.id, reason: 'mixed media', mode });
      else if (mode === 'IMAGE' && i < 1) ineligible.push({ id: l.id, reason: 'IMAGE w/o images', mode });
      else if (mode !== 'IMAGE' && (v < 1 || i > 0)) ineligible.push({ id: l.id, reason: 'VIDEO invalid', mode });
    }
  }
  console.log(JSON.stringify({ total: listings.length, byMode, nullMode, imageMode, mixed, publishedIneligible: ineligible }, null, 1));
  await p.$disconnect();
})().catch(e => { console.error(e); process.exit(1); });
