// Non-destructive backfill: copy CreatorProfile.username → User.username
// VERBATIM (lowercased) for accounts whose User.username is null.
// Legacy usernames (e.g. >20 chars) are preserved exactly — grandfathered.
// Raw SQL reads the legacy column because the new Prisma schema no longer
// models it (the column still exists in the DB until the pending migration).
// Also writes a JSON backup of the creator username column for rollback.
// Usage: node scripts/username-backfill.cjs   (run from backend/)
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  const creators = await prisma.$queryRaw`
    SELECT id, userId, username FROM CreatorProfile
  `;
  const users = await prisma.$queryRaw`
    SELECT id, email, username FROM User
  `;
  const userById = new Map(users.map((u) => [u.id, u]));
  const userByLower = new Map(
    users.filter((u) => u.username).map((u) => [String(u.username).toLowerCase(), u]),
  );

  // Rollback backup — every creator username before any column drop.
  const backupDir = path.join(__dirname, '..', 'prisma', 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupPath = path.join(backupDir, 'creator-usernames.json');
  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      creators.map((c) => ({ creatorProfileId: c.id, userId: c.userId, username: c.username })),
      null,
      2,
    ),
  );
  console.log(`Backup written: ${backupPath} (${creators.length} rows)`);

  const results = { backfilled: [], skipped: [], conflicts: [] };
  for (const c of creators) {
    const owner = userById.get(c.userId);
    const target = String(c.username).toLowerCase();
    if (owner?.username) {
      results.skipped.push({ userId: c.userId, userUsername: owner.username, creatorUsername: c.username });
      continue;
    }
    const holder = userByLower.get(target);
    if (holder && holder.id !== c.userId) {
      results.conflicts.push({ userId: c.userId, creatorUsername: c.username, holderId: holder.id });
      continue;
    }
    await prisma.user.update({ where: { id: c.userId }, data: { username: target } });
    results.backfilled.push({ userId: c.userId, email: owner?.email, username: target });
  }

  console.log(JSON.stringify(results, null, 2));

  // Verification pass — every creator's handle must now exist verbatim in User.username
  const verify = await prisma.$queryRaw`
    SELECT cp.username AS creatorUsername, u.username AS userUsername
    FROM CreatorProfile cp JOIN User u ON u.id = cp.userId
  `;
  const mismatches = verify.filter(
    (r) => String(r.userUsername ?? '').toLowerCase() !== String(r.creatorUsername).toLowerCase(),
  );
  if (mismatches.length) {
    console.error('VERIFY FAILED — mismatches:', JSON.stringify(mismatches));
    process.exit(1);
  }
  console.log(`VERIFY OK — ${verify.length} creator username(s) safely in User.username:`);
  for (const r of verify) console.log(`  ${r.creatorUsername} -> ${r.userUsername}`);
})()
  .catch((e) => { console.error('FAILED:', e.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
