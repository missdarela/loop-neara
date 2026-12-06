// Read-only: dump published test + legacy listing fields needed for
// discovery verification (slug, category, location shape).
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
(async () => {
  const rows = await prisma.listing.findMany({
    where: { status: 'PUBLISHED' },
    select: {
      id: true, slug: true, title: true, mediaMode: true, type: true,
      categoryId: true, discoveryRadiusKm: true,
      location: true,
      store: { select: { name: true, slug: true } },
      _count: { select: { videos: true, images: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  for (const r of rows) {
    console.log(`${r.id} | ${r.mediaMode} | ${r.title.slice(0, 34)} | slug=${r.slug}`);
    console.log(`    store=${r.store.name}/${r.store.slug} cat=${r.categoryId} r=${r.discoveryRadiusKm} v=${r._count.videos} i=${r._count.images} loc=${JSON.stringify(r.location)}`);
  }
  const creator = await prisma.creatorPost?.count?.().catch(() => 'n/a').then((c) => c);
  console.log('creatorPost count:', creator === undefined ? 'model-missing' : creator);
  await prisma.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
