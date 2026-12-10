// Read-only migration assessment for unifying CreatorProfile.username → User.username.
// Usage: node scripts/username-assessment.cjs   (run from backend/)
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const PATTERN = /^[a-z0-9_]{3,20}$/;

(async () => {
  const [users, creators] = await Promise.all([
    prisma.user.findMany({
      select: { id: true, email: true, username: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.creatorProfile.findMany({
      select: { id: true, userId: true, username: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const out = {
    counts: {
      users: users.length,
      usersWithUsername: users.filter((u) => u.username).length,
      usersWithoutUsername: users.filter((u) => !u.username).length,
      creators: creators.length,
    },
    issues: {
      // Creator usernames colliding with a DIFFERENT user's User.username (case-insensitive)
      crossNamespaceCollisions: [],
      // Creator usernames that violate the new 3–20 global rule
      invalidCreatorUsernames: [],
      // Two creators sharing a username (impossible — DB unique — but checked)
      creatorDuplicates: [],
      // Two Users sharing a username (impossible — DB unique — checked anyway)
      userDuplicates: [],
      // User.username and CreatorProfile.username set AND different on the same account
      divergentPairs: [],
      invalidUserUsernames: [],
    },
    safeBackfills: [], // creator.username → user.username where user.username is null
    existingUsernames: users
      .filter((u) => u.username)
      .map((u) => u.username.toLowerCase()),
  };

  const userById = new Map(users.map((u) => [u.id, u]));
  const userByLower = new Map(
    users.filter((u) => u.username).map((u) => [u.username.toLowerCase(), u]),
  );

  for (const u of users) {
    if (u.username && !PATTERN.test(u.username)) {
      out.issues.invalidUserUsernames.push({ id: u.id, email: u.email, username: u.username });
    }
  }
  for (const c of creators) {
    const owner = userById.get(c.userId);
    const lower = c.username.toLowerCase();
    if (!PATTERN.test(c.username)) {
      out.issues.invalidCreatorUsernames.push({ creatorId: c.id, userId: c.userId, username: c.username });
    }
    const holder = userByLower.get(lower);
    if (holder && holder.id !== c.userId) {
      out.issues.crossNamespaceCollisions.push({
        creatorUsername: c.username, creatorUserId: c.userId,
        holderUserId: holder.id, holderEmail: holder.email,
      });
    } else if (owner && owner.username && owner.username.toLowerCase() !== lower) {
      out.issues.divergentPairs.push({
        userId: c.userId, userUsername: owner.username, creatorUsername: c.username,
      });
    } else if (owner && !owner.username) {
      out.safeBackfills.push({ userId: c.userId, email: owner.email, username: lower });
    }
  }

  // duplicates within each namespace (case-insensitive)
  const bucket = (rows, key) => {
    const m = new Map();
    for (const r of rows) m.set(key(r).toLowerCase(), [...(m.get(key(r).toLowerCase()) ?? []), r]);
    return [...m.entries()].filter(([, v]) => v.length > 1).map(([k, v]) => ({ username: k, rows: v }));
  };
  out.issues.userDuplicates = bucket(users.filter((u) => u.username), (u) => u.username);
  out.issues.creatorDuplicates = bucket(creators, (c) => c.username);

  const issueCount =
    out.issues.crossNamespaceCollisions.length +
    out.issues.invalidCreatorUsernames.length +
    out.issues.creatorDuplicates.length +
    out.issues.userDuplicates.length +
    out.issues.divergentPairs.length +
    out.issues.invalidUserUsernames.length;

  out.verdict = issueCount === 0
    ? `SAFE — ${out.safeBackfills.length} creator username(s) will backfill User.username; ${out.counts.usersWithoutUsername} account(s) have no username (post-login setup will cover them).`
    : `BLOCKED — ${issueCount} issue(s) need review before merging.`;

  console.log(JSON.stringify(out, null, 2));
})()
  .catch((e) => { console.error('FAILED:', e.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
