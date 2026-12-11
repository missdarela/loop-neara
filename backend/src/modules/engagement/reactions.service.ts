import { Injectable } from '@nestjs/common';
import { Prisma, ReactionType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { withTransactionRetry } from '../../prisma/with-transaction-retry';
import { EngagementTargets } from './engagement-targets';
import { NotificationsService } from './notifications.service';
import type { EngagementTargetType } from './dto/engagement.dto';

type CountsMap = Partial<Record<ReactionType, number>>;

/** Reaction counts grouped by type for one content item. */
async function groupedCounts(
  prisma: PrismaService,
  targetType: EngagementTargetType,
  targetId: string,
): Promise<CountsMap> {
  const rows = await prisma.reaction.groupBy({
    by: ['type'],
    where:
      targetType === 'creator_post'
        ? { creatorPostId: targetId }
        : { listingId: targetId },
    _count: { _all: true },
  });
  const out: CountsMap = {};
  for (const r of rows) out[r.type] = r._count._all;
  return out;
}

@Injectable()
export class ReactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: EngagementTargets,
    private readonly notifications: NotificationsService,
  ) {}

  private where(targetType: EngagementTargetType, targetId: string) {
    return targetType === 'creator_post'
      ? { creatorPostId: targetId }
      : { listingId: targetId };
  }

  /** Denormalised counter bump — branched so the union delegate types stay callable. */
  private async bumpReactionCount(
    tx: Prisma.TransactionClient,
    targetType: EngagementTargetType,
    targetId: string,
    delta: number,
  ) {
    const data = { reactionCount: { increment: delta } };
    if (targetType === 'creator_post') {
      await tx.creatorPost.update({ where: { id: targetId }, data });
    } else {
      await tx.listing.update({ where: { id: targetId }, data });
    }
  }

  /**
   * PUT /engagement/reactions — one reaction per user per item.
   * Selecting a different type replaces the row; the stored count only
   * moves on create/delete, never on type changes.
   */
  async set(
    userId: string,
    targetType: EngagementTargetType,
    targetId: string,
    type: ReactionType,
  ) {
    const target = await this.targets.resolve(targetType, targetId);
    await this.targets.assertNotBlocked(userId, target.ownerId);

    const unique =
      targetType === 'creator_post'
        ? { userId_creatorPostId: { userId, creatorPostId: targetId } }
        : { userId_listingId: { userId, listingId: targetId } };

    // Create-first inside the tx: a P2002 on (userId, target) means a
    // concurrent or repeated request already made the row — fall back
    // to update, which is the same replace semantics and never moves
    // the counter. Retried on deadlock (shared counter row contention).
    await withTransactionRetry(() =>
      this.prisma.$transaction(async (tx) => {
        try {
          await tx.reaction.create({
            data: {
              userId,
              type,
              ...(targetType === 'creator_post'
                ? { creatorPostId: targetId }
                : { listingId: targetId }),
            },
          });
        } catch (error) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002'
          ) {
            await tx.reaction.update({ where: unique, data: { type } });
            return false;
          }
          throw error;
        }
        await this.bumpReactionCount(tx, targetType, targetId, 1);
        // Only a brand-new reaction can notify — and the dedupe key
        // means "ever", so a remove→react cycle still sends at most
        // one notification per user per item. Inside the tx so the
        // notification commits atomically with the reaction.
        await this.notifications.notify(
          {
            recipientId: target.ownerId,
            actorId: userId,
            type: 'REACTION',
            reactionType: type,
            ...(targetType === 'creator_post'
              ? { creatorPostId: targetId }
              : { listingId: targetId }),
            dedupeKey: NotificationsService.keys.reaction(
              userId,
              targetType,
              targetId,
            ),
          },
          tx,
        );
        return true;
      }),
    );

    return this.summary(userId, targetType, targetId);
  }

  /** DELETE /engagement/reactions — remove the caller's reaction. */
  async remove(
    userId: string,
    targetType: EngagementTargetType,
    targetId: string,
  ) {
    await this.targets.resolve(targetType, targetId);
    const where = this.where(targetType, targetId);

    await withTransactionRetry(() =>
      this.prisma.$transaction(async (tx) => {
        const deleted = await tx.reaction.deleteMany({
          where: { userId, ...where },
        });
        if (deleted.count > 0) {
          await this.bumpReactionCount(tx, targetType, targetId, -1);
        }
      }),
    );

    return this.summary(userId, targetType, targetId);
  }

  /**
   * GET /engagement/summary — public counts plus the viewer's state
   * when signed in (reaction + saved).
   */
  async summary(
    userId: string | null,
    targetType: EngagementTargetType,
    targetId: string,
  ) {
    const where = this.where(targetType, targetId);
    const commentRow =
      targetType === 'creator_post'
        ? await this.prisma.creatorPost.findUnique({
            where: { id: targetId },
            select: { commentCount: true },
          })
        : await this.prisma.listing.findUnique({
            where: { id: targetId },
            select: { commentCount: true },
          });
    const [byType, viewerReaction, viewerSaved] =
      await Promise.all([
        groupedCounts(this.prisma, targetType, targetId),
        userId
          ? this.prisma.reaction.findFirst({
              where: { userId, ...where },
              select: { type: true },
            })
          : null,
        userId
          ? this.prisma.savedItem.findFirst({
              where: { userId, ...where },
              select: { id: true },
            })
          : null,
      ]);

    const total = (Object.values(byType) as number[]).reduce(
      (sum, n) => sum + n,
      0,
    );
    return {
      total,
      byType,
      commentCount: commentRow?.commentCount ?? 0,
      viewer: userId
        ? { reaction: viewerReaction?.type ?? null, saved: !!viewerSaved }
        : null,
    };
  }

  /**
   * POST /engagement/state — batch viewer state for a page of feed
   * cards: which items the caller reacted to and/or saved.
   */
  async viewerState(
    userId: string,
    creatorPostIds: string[],
    listingIds: string[],
  ) {
    const [reactions, saves] = await Promise.all([
      this.prisma.reaction.findMany({
        where: {
          userId,
          OR: [
            { creatorPostId: { in: creatorPostIds } },
            { listingId: { in: listingIds } },
          ],
        },
        select: { type: true, creatorPostId: true, listingId: true },
      }),
      this.prisma.savedItem.findMany({
        where: {
          userId,
          OR: [
            { creatorPostId: { in: creatorPostIds } },
            { listingId: { in: listingIds } },
          ],
        },
        select: { creatorPostId: true, listingId: true },
      }),
    ]);

    const reactionsByItem: Record<string, ReactionType> = {};
    for (const r of reactions) {
      reactionsByItem[r.creatorPostId ?? r.listingId!] = r.type;
    }
    const savedSet: Record<string, true> = {};
    for (const s of saves) {
      savedSet[s.creatorPostId ?? s.listingId!] = true;
    }
    return { reactions: reactionsByItem, saved: savedSet };
  }
}
