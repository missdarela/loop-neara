import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { withTransactionRetry } from '../../prisma/with-transaction-retry';
import { EngagementTargets } from './engagement-targets';
import { NotificationsService } from './notifications.service';
import type {
  CreateCommentDto,
  EngagementTargetType,
  ReportCommentDto,
  UpdateCommentDto,
} from './dto/engagement.dto';

const DEFAULT_LIMIT = 15;
const MAX_PINNED = 3;

const AUTHOR_SELECT = {
  username: true,
  displayName: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

type CommentRow = Prisma.CommentGetPayload<{
  select: {
    id: true;
    body: true;
    authorId: true;
    creatorPostId: true;
    listingId: true;
    parentId: true;
    likeCount: true;
    replyCount: true;
    pinnedSlot: true;
    editedAt: true;
    deletedAt: true;
    createdAt: true;
    author: { select: typeof AUTHOR_SELECT };
  };
}>;

const COMMENT_SELECT = {
  id: true,
  body: true,
  authorId: true,
  creatorPostId: true,
  listingId: true,
  parentId: true,
  likeCount: true,
  replyCount: true,
  pinnedSlot: true,
  editedAt: true,
  deletedAt: true,
  createdAt: true,
  author: { select: AUTHOR_SELECT },
} satisfies Prisma.CommentSelect;

/** Cursor payload for comment pagination (per sort mode). */
interface CommentCursor {
  l?: number; // likeCount (top sort)
  c: string; // createdAt ISO
  i: string; // id tiebreak
}

function encodeCommentCursor(c: CommentCursor): string {
  return Buffer.from(JSON.stringify(c), 'utf8').toString('base64url');
}

function decodeCommentCursor(raw?: string): CommentCursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as CommentCursor;
    if (typeof parsed !== 'object' || parsed === null) return null;
    return {
      l: typeof parsed.l === 'number' ? parsed.l : undefined,
      c: typeof parsed.c === 'string' ? parsed.c : '',
      i: typeof parsed.i === 'string' ? parsed.i : '',
    };
  } catch {
    return null;
  }
}

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: EngagementTargets,
    private readonly notifications: NotificationsService,
  ) {}

  private targetWhere(targetType: EngagementTargetType, targetId: string) {
    return targetType === 'creator_post'
      ? { creatorPostId: targetId }
      : { listingId: targetId };
  }

  /**
   * Batch-fetch which of `commentIds` the viewer liked — one query per
   * page, no N+1.
   */
  private async viewerLikes(userId: string | null, commentIds: string[]) {
    if (!userId || commentIds.length === 0) return new Set<string>();
    const rows = await this.prisma.commentLike.findMany({
      where: { userId, commentId: { in: commentIds } },
      select: { commentId: true },
    });
    return new Set(rows.map((r) => r.commentId));
  }

  /**
   * GET /engagement/comments — top-level thread for a target.
   * Pinned comments always lead page 1 (slot order); the rest follow
   * `sort`: "top" = likeCount desc, "newest" = createdAt desc.
   * Pinned rows are excluded from the regular stream so they never
   * appear twice.
   */
  async list(
    userId: string | null,
    targetType: EngagementTargetType,
    targetId: string,
    sort: 'top' | 'newest',
    cursor?: string,
    limit = DEFAULT_LIMIT,
  ) {
    const target = await this.targets.resolve(targetType, targetId);
    const take = Math.min(Math.max(limit, 1), 50);
    const decoded = decodeCommentCursor(cursor);
    if (cursor && !decoded) throw new BadRequestException('Invalid cursor');

    const targetFilter = this.targetWhere(targetType, targetId);
    const baseWhere: Prisma.CommentWhereInput = {
      ...targetFilter,
      parentId: null,
    };

    // Page 1 prepends pinned comments (slot order); they're filtered
    // out of the unpinned stream and out of later pages.
    let pinned: CommentRow[] = [];
    if (!cursor) {
      pinned = await this.prisma.comment.findMany({
        where: { ...baseWhere, pinnedSlot: { not: null } },
        orderBy: { pinnedSlot: 'asc' },
        select: COMMENT_SELECT,
      });
    }

    const where: Prisma.CommentWhereInput = {
      ...baseWhere,
      pinnedSlot: null,
      ...(decoded
        ? sort === 'top'
          ? {
              OR: [
                { likeCount: { lt: decoded.l ?? 0 } },
                {
                  likeCount: decoded.l ?? 0,
                  OR: [
                    { createdAt: { lt: new Date(decoded.c) } },
                    {
                      createdAt: new Date(decoded.c),
                      id: { lt: decoded.i },
                    },
                  ],
                },
              ],
            }
          : {
              OR: [
                { createdAt: { lt: new Date(decoded.c) } },
                { createdAt: new Date(decoded.c), id: { lt: decoded.i } },
              ],
            }
        : {}),
    };

    const rows = await this.prisma.comment.findMany({
      where,
      orderBy:
        sort === 'top'
          ? [
              { likeCount: 'desc' },
              { createdAt: 'desc' },
              { id: 'desc' },
            ]
          : [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      select: COMMENT_SELECT,
    });

    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;
    const last = page[page.length - 1];

    const all = [...pinned, ...page];
    const liked = await this.viewerLikes(
      userId,
      all.map((r) => r.id),
    );

    return {
      comments: all.map((r) => this.mapRow(r, userId, liked.has(r.id))),
      isContentOwner: userId !== null && userId === target.ownerId,
      nextCursor:
        hasMore && last
          ? encodeCommentCursor({
              l: last.likeCount,
              c: last.createdAt.toISOString(),
              i: last.id,
            })
          : null,
    };
  }

  /** GET /engagement/comments/:id/replies — newest-first, cursor-paged. */
  async replies(
    userId: string | null,
    commentId: string,
    cursor?: string,
    limit = DEFAULT_LIMIT,
  ) {
    const parent = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { id: true },
    });
    if (!parent) throw new NotFoundException('Comment not found');

    const take = Math.min(Math.max(limit, 1), 50);
    const decoded = decodeCommentCursor(cursor);
    if (cursor && !decoded) throw new BadRequestException('Invalid cursor');

    const rows = await this.prisma.comment.findMany({
      where: {
        parentId: commentId,
        ...(decoded
          ? {
              OR: [
                { createdAt: { lt: new Date(decoded.c) } },
                { createdAt: new Date(decoded.c), id: { lt: decoded.i } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      select: COMMENT_SELECT,
    });

    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;
    const last = page[page.length - 1];
    const liked = await this.viewerLikes(
      userId,
      page.map((r) => r.id),
    );

    return {
      comments: page.map((r) => this.mapRow(r, userId, liked.has(r.id))),
      nextCursor:
        hasMore && last
          ? encodeCommentCursor({
              c: last.createdAt.toISOString(),
              i: last.id,
            })
          : null,
    };
  }

  /**
   * POST /engagement/comments — new top-level comment or reply.
   * A reply's parent must be a live top-level comment on the same
   * target (one level only). Notifications: COMMENT to the content
   * owner for top-level; COMMENT_REPLY to the parent author.
   */
  async create(userId: string, dto: CreateCommentDto) {
    const target = await this.targets.resolve(dto.targetType, dto.targetId);
    await this.targets.assertNotBlocked(userId, target.ownerId);

    let parentOwnerId: string | null = null;
    if (dto.parentId) {
      const parent = await this.prisma.comment.findUnique({
        where: { id: dto.parentId },
        select: {
          id: true,
          parentId: true,
          deletedAt: true,
          authorId: true,
          creatorPostId: true,
          listingId: true,
        },
      });
      const parentTargetId = parent?.creatorPostId ?? parent?.listingId;
      if (!parent || parentTargetId !== target.id) {
        throw new NotFoundException('Comment not found');
      }
      if (parent.deletedAt) {
        throw new BadRequestException('Cannot reply to a deleted comment');
      }
      if (parent.parentId !== null) {
        throw new BadRequestException('Replies can only be one level deep');
      }
      parentOwnerId = parent.authorId;
    }

    // The whole write — counters, comment row AND the notification —
    // is one transaction, so a crash can't lose the notification and
    // a deadlock (P2034, retried) never half-writes.
    //
    // Lock order matters: the shared counter row is written FIRST so
    // concurrent creators serialize on it while holding no other
    // locks — insert-then-update ordering produced deadlock cycles
    // (comment index locks + waiting on the hot counter row).
    const comment = await withTransactionRetry(() =>
      this.prisma.$transaction(async (tx) => {
        if (dto.targetType === 'creator_post') {
          await tx.creatorPost.update({
            where: { id: target.id },
            data: { commentCount: { increment: 1 } },
          });
        } else {
          await tx.listing.update({
            where: { id: target.id },
            data: { commentCount: { increment: 1 } },
          });
        }
        const row = await tx.comment.create({
          data: {
            authorId: userId,
            body: dto.body,
            parentId: dto.parentId ?? null,
            ...(dto.targetType === 'creator_post'
              ? { creatorPostId: dto.targetId }
              : { listingId: dto.targetId }),
          },
          select: COMMENT_SELECT,
        });
        if (dto.parentId) {
          await tx.comment.update({
            where: { id: dto.parentId },
            data: { replyCount: { increment: 1 } },
          });
        }
        await this.notifications.notify(
          {
            recipientId:
              dto.parentId && parentOwnerId ? parentOwnerId : target.ownerId,
            actorId: userId,
            type: dto.parentId ? 'COMMENT_REPLY' : 'COMMENT',
            commentId: row.id,
            dedupeKey: dto.parentId
              ? NotificationsService.keys.reply(row.id)
              : NotificationsService.keys.comment(row.id),
          },
          tx,
        );
        return row;
      }),
    );

    return { comment: this.mapRow(comment, userId, false) };
  }

  /** PATCH /engagement/comments/:id — author only; deleted rows can't be edited. */
  async update(userId: string, id: string, dto: UpdateCommentDto) {
    const existing = await this.prisma.comment.findUnique({
      where: { id },
      select: { authorId: true, deletedAt: true },
    });
    if (!existing) throw new NotFoundException('Comment not found');
    if (existing.authorId !== userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }
    if (existing.deletedAt) {
      throw new BadRequestException('This comment has been deleted');
    }

    const comment = await this.prisma.comment.update({
      where: { id },
      data: { body: dto.body, editedAt: new Date() },
      select: COMMENT_SELECT,
    });
    return { comment: this.mapRow(comment, userId, false) };
  }

  /**
   * DELETE /engagement/comments/:id — soft delete. The author always
   * can; the content owner can also remove comments on their content
   * (moderation), but never edit them. Replies are kept — the row
   * renders as a placeholder so the thread doesn't break.
   */
  async remove(userId: string, id: string) {
    const existing = await this.prisma.comment.findUnique({
      where: { id },
      select: {
        authorId: true,
        deletedAt: true,
        pinnedSlot: true,
        creatorPostId: true,
        listingId: true,
      },
    });
    if (!existing) throw new NotFoundException('Comment not found');
    if (existing.deletedAt) return { deleted: true }; // idempotent

    const targetType: EngagementTargetType = existing.creatorPostId
      ? 'creator_post'
      : 'listing';
    const targetId = existing.creatorPostId ?? existing.listingId!;
    const ownerId = await this.targets.ownerOf(targetType, targetId).catch(
      () => null,
    );

    if (existing.authorId !== userId && ownerId !== userId) {
      throw new ForbiddenException('You can only delete your own comments');
    }

    // Conditional write inside the tx: only a row that is still live
    // flips to deleted, so a second concurrent delete matches 0 rows
    // and does NOT decrement the counter a second time.
    await withTransactionRetry(() =>
      this.prisma.$transaction(async (tx) => {
      const flipped = await tx.comment.updateMany({
        where: { id, deletedAt: null },
        // Freeing the pin slot keeps the ≤3 invariant on reuse.
        data: { deletedAt: new Date(), pinnedSlot: null },
      });
      if (flipped.count === 0) return;
      if (targetType === 'creator_post') {
        await tx.creatorPost.update({
          where: { id: targetId },
          data: { commentCount: { decrement: 1 } },
        });
      } else {
        await tx.listing.update({
          where: { id: targetId },
          data: { commentCount: { decrement: 1 } },
        });
      }
      }),
    );
    return { deleted: true };
  }

  /** POST /engagement/comments/:id/like — idempotent upsert + counter. */
  async like(userId: string, commentId: string) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { authorId: true, deletedAt: true },
    });
    if (!comment || comment.deletedAt) {
      throw new NotFoundException('Comment not found');
    }
    await this.targets.assertNotBlocked(userId, comment.authorId);

    // Create-first: a P2002 on (commentId, userId) means the like
    // already exists (repeat or concurrent request) — idempotent, and
    // the counter is only bumped when the row actually inserts.
    await withTransactionRetry(() =>
      this.prisma.$transaction(async (tx) => {
        try {
          await tx.commentLike.create({ data: { commentId, userId } });
        } catch (error) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002'
          ) {
            return;
          }
          throw error;
        }
        await tx.comment.update({
          where: { id: commentId },
          data: { likeCount: { increment: 1 } },
        });
        // Atomic with the like — the dedupe key makes it once-ever
        // per liker even across unlike/re-like cycles.
        await this.notifications.notify(
          {
            recipientId: comment.authorId,
            actorId: userId,
            type: 'COMMENT_LIKE',
            commentId,
            dedupeKey: NotificationsService.keys.commentLike(userId, commentId),
          },
          tx,
        );
      }),
    );
    return { liked: true };
  }

  /** DELETE /engagement/comments/:id/like — idempotent. */
  async unlike(userId: string, commentId: string) {
    await withTransactionRetry(() =>
      this.prisma.$transaction(async (tx) => {
        const deleted = await tx.commentLike.deleteMany({
          where: { commentId, userId },
        });
        if (deleted.count > 0) {
          await tx.comment.update({
            where: { id: commentId },
            data: { likeCount: { decrement: 1 } },
          });
        }
      }),
    );
    return { liked: false };
  }

  /**
   * POST /engagement/comments/:id/pin — content owner only, top-level
   * comments only. Claims the lowest free slot 1..3 inside a
   * transaction; the composite unique makes >3 pins impossible even
   * under concurrent requests.
   */
  async pin(userId: string, commentId: string) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: {
        parentId: true,
        deletedAt: true,
        pinnedSlot: true,
        creatorPostId: true,
        listingId: true,
      },
    });
    if (!comment || comment.deletedAt) {
      throw new NotFoundException('Comment not found');
    }
    if (comment.parentId !== null) {
      throw new BadRequestException('Only top-level comments can be pinned');
    }

    const targetType: EngagementTargetType = comment.creatorPostId
      ? 'creator_post'
      : 'listing';
    const targetId = comment.creatorPostId ?? comment.listingId!;
    const target = await this.targets.resolve(targetType, targetId);
    if (target.ownerId !== userId) {
      throw new ForbiddenException('Only the content owner can pin comments');
    }
    if (comment.pinnedSlot !== null) return { pinned: true }; // idempotent

    // Claim the lowest free slot; a unique-conflict on the slot means a
    // concurrent pin took it — re-read and retry. 409 is thrown ONLY
    // when a fresh read shows all three slots genuinely occupied.
    for (let attempt = 0; attempt < 8; attempt++) {
      const used = await this.prisma.comment.findMany({
        where: {
          ...this.targetWhere(targetType, targetId),
          pinnedSlot: { not: null },
        },
        select: { pinnedSlot: true },
      });
      const usedSlots = new Set(used.map((c) => c.pinnedSlot));
      const free = [1, 2, 3].find((s) => !usedSlots.has(s));
      if (!free) {
        throw new ConflictException(
          `You can pin at most ${MAX_PINNED} comments`,
        );
      }
      try {
        await this.prisma.comment.update({
          where: { id: commentId },
          data: { pinnedSlot: free },
        });
        return { pinned: true };
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          continue; // slot claimed concurrently — re-read and retry
        }
        throw error;
      }
    }
    // Slot claims kept colliding — a transient failure, NOT a full pin
    // set; the client can retry and may well succeed.
    throw new ServiceUnavailableException(
      'Could not claim a pin slot. Please try again',
    );
  }

  /** DELETE /engagement/comments/:id/pin — owner only; idempotent. */
  async unpin(userId: string, commentId: string) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { creatorPostId: true, listingId: true, pinnedSlot: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');

    const targetType: EngagementTargetType = comment.creatorPostId
      ? 'creator_post'
      : 'listing';
    const target = await this.targets.resolve(
      targetType,
      comment.creatorPostId ?? comment.listingId!,
    );
    if (target.ownerId !== userId) {
      throw new ForbiddenException('Only the content owner can unpin comments');
    }
    if (comment.pinnedSlot !== null) {
      await this.prisma.comment.update({
        where: { id: commentId },
        data: { pinnedSlot: null },
      });
    }
    return { pinned: false };
  }

  /** POST /engagement/comments/:id/report — one report per reporter. */
  async report(userId: string, commentId: string, dto: ReportCommentDto) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { id: true, authorId: true, deletedAt: true },
    });
    if (!comment || comment.deletedAt) {
      throw new NotFoundException('Comment not found');
    }
    if (comment.authorId === userId) {
      throw new BadRequestException('You cannot report your own comment');
    }
    try {
      await this.prisma.commentReport.upsert({
        where: { commentId_reporterId: { commentId, reporterId: userId } },
        update: { reason: dto.reason, description: dto.description ?? null },
        create: {
          commentId,
          reporterId: userId,
          reason: dto.reason,
          description: dto.description ?? null,
        },
      });
    } catch (error) {
      // Prisma upsert is not race-atomic — a concurrent first report by
      // the same reporter can collide on (commentId, reporterId). The
      // intended state then already exists; confirm and return success.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.commentReport.findUnique({
          where: {
            commentId_reporterId: { commentId, reporterId: userId },
          },
          select: { id: true },
        });
        if (existing) return { reported: true };
      }
      throw error;
    }
    return { reported: true };
  }

  private mapRow(row: CommentRow, viewerId: string | null, liked: boolean) {
    const deleted = row.deletedAt !== null;
    const name =
      row.author.displayName ||
      `${row.author.firstName} ${row.author.lastName}`.trim();
    return {
      id: row.id,
      parentId: row.parentId,
      body: deleted ? null : row.body,
      likeCount: row.likeCount,
      replyCount: row.replyCount,
      pinned: row.pinnedSlot !== null,
      edited: row.editedAt !== null,
      deleted,
      createdAt: row.createdAt,
      author: deleted
        ? null
        : {
            username: row.author.username,
            displayName: name,
            avatarUrl: row.author.avatarUrl,
          },
      viewer: viewerId ? { liked, isAuthor: row.authorId === viewerId } : null,
    };
  }
}
