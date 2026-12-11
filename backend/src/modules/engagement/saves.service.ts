import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { decodeCursor, encodeCursor } from '../listings/discovery/cursor';
import { EngagementTargets } from './engagement-targets';
import type { EngagementTargetType } from './dto/engagement.dto';

const DEFAULT_LIMIT = 20;

@Injectable()
export class SavesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: EngagementTargets,
  ) {}

  /**
   * POST /engagement/saves — bookmark a post or listing. Idempotent:
   * re-saving the same item just returns saved:true.
   */
  async save(userId: string, targetType: EngagementTargetType, targetId: string) {
    await this.targets.resolve(targetType, targetId);
    const unique =
      targetType === 'creator_post'
        ? { userId_creatorPostId: { userId, creatorPostId: targetId } }
        : { userId_listingId: { userId, listingId: targetId } };
    try {
      await this.prisma.savedItem.upsert({
        where: unique,
        update: {},
        create: {
          userId,
          ...(targetType === 'creator_post'
            ? { creatorPostId: targetId }
            : { listingId: targetId }),
        },
      });
    } catch (error) {
      // Prisma upsert is not race-atomic — a concurrent first save can
      // collide on the (userId, target) unique. The intended state then
      // already exists; confirm it before returning success.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.savedItem.findUnique({
          where: unique,
          select: { id: true },
        });
        if (existing) return { saved: true };
      }
      throw error;
    }
    return { saved: true };
  }

  /** DELETE /engagement/saves — remove a bookmark. Idempotent. */
  async unsave(
    userId: string,
    targetType: EngagementTargetType,
    targetId: string,
  ) {
    await this.prisma.savedItem.deleteMany({
      where: {
        userId,
        ...(targetType === 'creator_post'
          ? { creatorPostId: targetId }
          : { listingId: targetId }),
      },
    });
    return { saved: false };
  }

  /**
   * GET /engagement/saves — the caller's private saved collection,
   * newest-save first. Each item carries enough of the original content
   * to render a card; deleted/archived content comes back with
   * `available: false` and a tombstone instead of a broken link.
   */
  async list(userId: string, cursor?: string, limit = DEFAULT_LIMIT) {
    const take = Math.min(Math.max(limit, 1), 50);
    const decoded = cursor ? decodeCursor(cursor) : null;
    if (cursor && !decoded) return { items: [], nextCursor: null };

    const rows = await this.prisma.savedItem.findMany({
      where: {
        userId,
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
        createdAt: true,
        creatorPost: {
          select: {
            id: true,
            status: true,
            caption: true,
            creator: {
              select: {
                displayName: true,
                user: { select: { username: true, avatarUrl: true } },
              },
            },
            media: {
              select: {
                type: true,
                url: true,
                thumbnailUrl: true,
                sortOrder: true,
              },
              orderBy: { sortOrder: 'asc' as const },
              take: 1,
            },
          },
        },
        listing: {
          select: {
            id: true,
            slug: true,
            status: true,
            title: true,
            price: true,
            currency: true,
            negotiable: true,
            mediaMode: true,
            store: { select: { name: true, slug: true } },
            videos: {
              select: { url: true, thumbnailUrl: true },
              orderBy: { sortOrder: 'asc' as const },
              take: 1,
            },
            images: {
              select: { url: true, altText: true },
              orderBy: { sortOrder: 'asc' as const },
              take: 1,
            },
          },
        },
      },
    });

    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;
    const last = page[page.length - 1];

    return {
      items: page.map((row) => this.toSavedCard(row)),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt, id: last.id })
          : null,
    };
  }

  private toSavedCard(row: {
    id: string;
    createdAt: Date;
    creatorPost: {
      id: string;
      status: string;
      caption: string | null;
      creator: {
        displayName: string;
        user: { username: string | null; avatarUrl: string | null };
      };
      media: { type: string; url: string; thumbnailUrl: string | null }[];
    } | null;
    listing: {
      id: string;
      slug: string;
      status: string;
      title: string;
      price: unknown;
      currency: string;
      negotiable: boolean;
      mediaMode: string | null;
      store: { name: string; slug: string };
      videos: { url: string; thumbnailUrl: string | null }[];
      images: { url: string; altText: string | null }[];
    } | null;
  }) {
    if (row.creatorPost) {
      const post = row.creatorPost;
      const username = post.creator.user.username;
      const cover = post.media[0];
      const available =
        post.status === 'PUBLISHED' && username !== null;
      return {
        kind: 'creator_post' as const,
        targetId: post.id,
        savedAt: row.createdAt,
        available,
        url:
          available && username
            ? `/creators/${username}/posts/${post.id}`
            : null,
        title: post.caption ?? `Post by ${post.creator.displayName}`,
        subtitle: post.creator.displayName,
        thumbnail:
          cover?.type === 'IMAGE'
            ? cover.url
            : (cover?.thumbnailUrl ?? cover?.url ?? null),
        isVideo: cover?.type === 'VIDEO',
      };
    }
    if (row.listing) {
      const listing = row.listing;
      const available = listing.status === 'PUBLISHED';
      const cover =
        listing.mediaMode === 'IMAGE' ? listing.images[0] : undefined;
      const video = listing.videos[0];
      return {
        kind: 'listing' as const,
        targetId: listing.id,
        savedAt: row.createdAt,
        available,
        url: available ? `/listings/${listing.slug}` : null,
        title: listing.title,
        subtitle: listing.store.name,
        thumbnail:
          cover?.url ?? video?.thumbnailUrl ?? video?.url ?? null,
        isVideo: listing.mediaMode !== 'IMAGE' && !!video,
        price: listing.price,
        currency: listing.currency,
        negotiable: listing.negotiable,
      };
    }
    // Both FKs null — shouldn't happen, but never break the collection.
    return {
      kind: 'unknown' as const,
      targetId: null,
      savedAt: row.createdAt,
      available: false,
      url: null,
      title: 'Saved item',
      subtitle: null,
      thumbnail: null,
      isVideo: false,
    };
  }
}
