/**
 * Composite cursor for newest-first discovery pagination.
 *
 * Newest-first ordering on `createdAt` alone is unstable under bursts
 * (rows sharing a timestamp can be skipped or repeated across pages), so
 * the cursor carries (createdAt, id) — the composite is the page boundary.
 *
 * Wire format: base64url of `${createdAtMs}:${id}` — opaque to clients,
 * cheap to decode, no extra dependency.
 */

import { Prisma } from '@prisma/client';

export interface FeedCursor {
  createdAt: Date;
  id: string;
}

export function encodeCursor(cursor: FeedCursor): string {
  return Buffer.from(`${cursor.createdAt.getTime()}:${cursor.id}`, 'utf8').toString(
    'base64url',
  );
}

/** Returns null for malformed input — callers treat it as "start from top". */
export function decodeCursor(raw: string): FeedCursor | null {
  const decoded = Buffer.from(raw, 'base64url').toString('utf8');
  const sep = decoded.indexOf(':');
  if (sep <= 0) return null;
  const ms = Number(decoded.slice(0, sep));
  const id = decoded.slice(sep + 1);
  if (!Number.isFinite(ms) || !id) return null;
  return { createdAt: new Date(ms), id };
}

/**
 * Prisma where-fragment for "rows strictly older than this cursor" under
 * ORDER BY createdAt DESC, id DESC — the same ordering the feed applies.
 */
export function cursorWhere(cursor: FeedCursor): Prisma.ListingWhereInput {
  return {
    OR: [
      { createdAt: { lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, id: { lt: cursor.id } },
    ],
  };
}
