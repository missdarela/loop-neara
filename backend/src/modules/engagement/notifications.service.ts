import { Injectable } from '@nestjs/common';
import {
  NotificationType,
  Prisma,
  ReactionType,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { decodeCursor, encodeCursor } from '../listings/discovery/cursor';
import type { EngagementTargetType } from './dto/engagement.dto';

const DEFAULT_LIMIT = 20;

/**
 * What a notification links to — computed server-side from live slugs
 * so shared links never rot when a store/listing slug changes.
 */
export interface NotificationTarget {
  kind: 'creator_post' | 'listing' | 'creator_profile' | 'store_review';
  url: string;
}

export interface NotifyInput {
  recipientId: string;
  actorId: string;
  type: NotificationType;
  reactionType?: ReactionType;
  /** Content the notification points at — exactly one per kind. */
  creatorPostId?: string;
  listingId?: string;
  commentId?: string;
  storeReviewId?: string;
  /**
   * Deterministic dedupe key — e.g. `reaction:{actor}:{post}`.
   * Globally unique; a conflict means "already notified" and is skipped.
   */
  dedupeKey: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Persist a notification. Self-actions never notify; a dedupe-key
   * conflict is treated as already-delivered and silently skipped so
   * repeated requests stay idempotent.
   *
   * Pass `tx` to write the notification inside the caller's
   * transaction — the notification then commits atomically with the
   * action that caused it (no post-commit loss window). On a dedupe
   * conflict the tx continues normally.
   */
  async notify(
    input: NotifyInput,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    if (input.actorId === input.recipientId) return;
    const db = tx ?? this.prisma;
    try {
      await db.notification.create({
        data: {
          recipientId: input.recipientId,
          actorId: input.actorId,
          type: input.type,
          reactionType: input.reactionType ?? null,
          creatorPostId: input.creatorPostId ?? null,
          listingId: input.listingId ?? null,
          commentId: input.commentId ?? null,
          storeReviewId: input.storeReviewId ?? null,
          dedupeKey: input.dedupeKey,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return; // duplicate delivery — dedupeKey already exists
      }
      if (tx) {
        // Inside a transaction: a swallowed error could mask an InnoDB
        // rollback (P2034 aborts the whole tx) — let it propagate so
        // the caller's retry sees a genuine failure.
        throw error;
      }
      // Post-commit delivery: never 500 the request over a notification.
      console.error('[notifications] delivery failed', error);
    }
  }

  /** Standard dedupe keys for each event kind. */
  static keys = {
    reaction: (actorId: string, targetType: EngagementTargetType, targetId: string) =>
      `reaction:${actorId}:${targetType}:${targetId}`,
    comment: (commentId: string) => `comment:${commentId}`,
    reply: (commentId: string) => `comment_reply:${commentId}`,
    commentLike: (actorId: string, commentId: string) =>
      `comment_like:${actorId}:${commentId}`,
    creatorFollow: (actorId: string, creatorId: string) =>
      `creator_follow:${actorId}:${creatorId}`,
  };

  /** GET /notifications — newest-first cursor page for the recipient. */
  async list(userId: string, cursor?: string, limit = DEFAULT_LIMIT) {
    const take = Math.min(Math.max(limit, 1), 50);
    const decoded = cursor ? decodeCursor(cursor) : null;
    if (cursor && !decoded) return { items: [], nextCursor: null };

    const rows = await this.prisma.notification.findMany({
      where: {
        recipientId: userId,
        ...(decoded
          ? {
              OR: [
                { createdAt: { lt: decoded.createdAt } },
                { createdAt: decoded.createdAt, id: { lt: decoded.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      select: {
        id: true,
        type: true,
        reactionType: true,
        readAt: true,
        createdAt: true,
        actor: {
          select: {
            username: true,
            displayName: true,
            firstName: true,
            lastName: true,
            avatarUrl: true,
            creatorProfile: { select: { id: true } },
          },
        },
        creatorPost: {
          select: {
            id: true,
            creator: { select: { user: { select: { username: true } } } },
          },
        },
        listing: { select: { slug: true } },
        storeReview: {
          select: { store: { select: { slug: true } } },
        },
        comment: {
          select: {
            id: true,
            creatorPostId: true,
            listingId: true,
            creatorPost: {
              select: {
                id: true,
                creator: { select: { user: { select: { username: true } } } },
              },
            },
            listing: { select: { slug: true } },
          },
        },
      },
    });

    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;
    const last = page[page.length - 1];

    return {
      items: page.map((row) => this.toNotification(row)),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt, id: last.id })
          : null,
    };
  }

  /** GET /notifications/unread-count — badge source. */
  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: { recipientId: userId, readAt: null },
    });
    return { unread: count };
  }

  /** POST /notifications/:id/read — recipient only; idempotent. */
  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { read: true };
  }

  /** POST /notifications/read-all — clears the badge. */
  async markAllRead(userId: string) {
    const { count } = await this.prisma.notification.updateMany({
      where: { recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: count };
  }

  /**
   * Maps a row to the client shape. `target` is null when the content
   * was deleted (SetNull) — the client shows an "unavailable" row
   * instead of a broken link.
   */
  private toNotification(row: {
    id: string;
    type: NotificationType;
    reactionType: ReactionType | null;
    readAt: Date | null;
    createdAt: Date;
    actor: {
      username: string | null;
      displayName: string | null;
      firstName: string;
      lastName: string;
      avatarUrl: string | null;
      creatorProfile: { id: string } | null;
    };
    creatorPost: {
      id: string;
      creator: { user: { username: string | null } };
    } | null;
    listing: { slug: string } | null;
    storeReview: { store: { slug: string } } | null;
    comment: {
      id: string;
      creatorPostId: string | null;
      listingId: string | null;
      creatorPost: {
        id: string;
        creator: { user: { username: string | null } };
      } | null;
      listing: { slug: string } | null;
    } | null;
  }) {
    const post = row.creatorPost ?? row.comment?.creatorPost ?? null;
    const listing = row.listing ?? row.comment?.listing ?? null;
    const actorName =
      row.actor.displayName ||
      `${row.actor.firstName} ${row.actor.lastName}`.trim();

    let target: NotificationTarget | null = null;
    if (row.type === 'REVIEW_RECEIVED') {
      // The vendor lands on their store's public page where the review
      // is visible.
      if (row.storeReview?.store.slug) {
        target = {
          kind: 'store_review',
          url: `/stores/${row.storeReview.store.slug}`,
        };
      }
    } else if (row.type === 'CREATOR_FOLLOW') {
      // The follower's own profile — only navigable when they're a creator.
      if (row.actor.creatorProfile && row.actor.username) {
        target = {
          kind: 'creator_profile',
          url: `/creators/${row.actor.username}`,
        };
      }
    } else if (post?.creator.user.username) {
      target = {
        kind: 'creator_post',
        url: `/creators/${post.creator.user.username}/posts/${post.id}`,
      };
    } else if (listing) {
      target = { kind: 'listing', url: `/listings/${listing.slug}` };
    }

    return {
      id: row.id,
      type: row.type,
      reactionType: row.reactionType,
      actor: {
        username: row.actor.username,
        displayName: actorName,
        avatarUrl: row.actor.avatarUrl,
      },
      target,
      readAt: row.readAt,
      createdAt: row.createdAt,
    };
  }
}
