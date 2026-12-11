import { Prisma } from '@prisma/client';

const MAX_RETRIES = 3; // 4 attempts total
const BASE_DELAY_MS = 25;

function isWriteConflict(error: unknown): boolean {
  // P2034 = transaction failed due to a write conflict or deadlock —
  // the ONLY error retried here; everything else propagates.
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2034'
  );
}

/**
 * Runs a callback (usually a `prisma.$transaction` body) with bounded
 * retries on InnoDB deadlock/write-conflict errors (P2034). Counters
 * shared by concurrent writers (e.g. commentCount on one row) deadlock
 * under bursts; retrying the whole transaction is safe because the
 * tx either commits fully or not at all — and any post-commit side
 * effects (notifications) live outside the retried unit.
 */
export async function withTransactionRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (!isWriteConflict(error) || attempt >= MAX_RETRIES) throw error;
      // Small bounded backoff with jitter to desynchronise contenders.
      const jitter = Math.floor(Math.random() * 15);
      await new Promise((r) =>
        setTimeout(r, BASE_DELAY_MS * (attempt + 1) + jitter),
      );
    }
  }
}
