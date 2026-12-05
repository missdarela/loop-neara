import { BadRequestException, Injectable } from '@nestjs/common';
import { CreatorPostStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ListingsService } from '../listings/listings.service';
import { encodeCursor, decodeCursor } from '../listings/discovery/cursor';
import type { FeedQueryDto } from '../listings/dto/feed-query.dto';
import type { FeedItem, UnifiedFeedPage } from './feed.types';

/** Default page size — same contract as the listing feed. */
const DEFAULT_FEED_LIMIT = 10;

/**
 * Composite cursor for the merged feed: a base64url JSON object holding
 * each source's own (createdAt,id) cursor. Either side may be absent —
 * geo-filtered feeds skip the creator source entirely.
 */
interface CompositeCursor {
  l?: string;
  c?: string;
}

function encodeComposite(c: CompositeCursor): string | null {
  if (!c.l && !c.c) return null;
  return Buffer.from(JSON.stringify(c), 'utf8').toString('base64url');
}

function decodeComposite(raw?: string): CompositeCursor | null {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as CompositeCursor;
    if (typeof parsed !== 'object' || parsed === null) return null;
    return {
      l: typeof parsed.l === 'string' ? parsed.l : undefined,
      c: typeof parsed.c === 'string' ? parsed.c : undefined,
    };
  } catch {
    return null;
  }
}

/** Public creator-post card projection — no internals, ever. */
const CREATOR_POST_SELECT = {
  id: true,
  caption: true,
  locationLabel: true,
  topics: true,
  createdAt: true,
  media: {
    select: {
      type: true,
      url: true,
      thumbnailUrl: true,
      durationSeconds: true,
      altText: true,
      sortOrder: true,
    },
    orderBy: { sortOrder: 'asc' as const },
  },
  creator: {
    select: {
      username: true,
      displayName: true,
      user: { select: { avatarUrl: true } },
    },
  },
} satisfies Prisma.CreatorPostSelect;

type CreatorPostRow = Prisma.CreatorPostGetPayload<{
  select: typeof CREATOR_POST_SELECT;
}>;

function toCreatorFeedPost(row: CreatorPostRow) {
  return {
    id: row.id,
    caption: row.caption,
    locationLabel: row.locationLabel,
    topics: Array.isArray(row.topics) ? (row.topics as string[]) : [],
    media: row.media.map((m) => ({
      type: m.type as 'VIDEO' | 'IMAGE',
      url: m.url,
      thumbnailUrl: m.thumbnailUrl,
      durationSeconds: m.durationSeconds,
      altText: m.altText,
      sortOrder: m.sortOrder,
    })),
    creator: {
      username: row.creator.username,
      displayName: row.creator.displayName,
      avatarUrl: row.creator.user.avatarUrl,
    },
  };
}

@Injectable()
export class FeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listingsService: ListingsService,
  ) {}

  /**
   * GET /feed — unified Window Shop discovery.
   *
   * Merges vendor listing cards and creator post cards into one
   * deterministic newest-first stream. Pagination is a composite cursor:
   * each source keeps its own (createdAt,id) position, so pages never
   * duplicate or skip across the merge boundary.
   *
   * Geo params (lat/lng/radiusKm) apply to listings only — creator posts
   * carry a general location label, not coordinates, so they are excluded
   * from geo-filtered feeds rather than silently mismatched.
   */
  async unifiedFeed(query: FeedQueryDto): Promise<UnifiedFeedPage> {
    const limit = query.limit ?? DEFAULT_FEED_LIMIT;

    // Same all-or-nothing geo contract as the listing feed.
    const geoParams = [query.lat, query.lng, query.radiusKm];
    const geoGiven = geoParams.filter((p) => p !== undefined);
    if (geoGiven.length > 0 && geoGiven.length < 3) {
      throw new BadRequestException(
        'lat, lng and radiusKm must be supplied together',
      );
    }
    const hasGeo = geoGiven.length === 3;

    const composite = decodeComposite(query.cursor);
    if (query.cursor && composite === null) {
      throw new BadRequestException('Invalid feed cursor');
    }
    const listingCursor = composite?.l;
    const creatorCursor = composite?.c;

    // Geo-filtered feeds are listing-only — creator posts have no
    // coordinates to match against, so including them would be dishonest.
    if (hasGeo) {
      const page = await this.listingsService.feed({
        limit,
        cursor: listingCursor,
        lat: query.lat,
        lng: query.lng,
        radiusKm: query.radiusKm,
      });
      return {
        items: page.items.map((card) => ({
          kind: 'listing' as const,
          id: card.id,
          publishedAt: card.publishedAt,
          card,
        })),
        nextCursor: page.nextCursor,
      };
    }

    // Fetch limit+1 candidates from each source, merge-sort, emit `limit`.
    const [listingPage, creatorRows] = await Promise.all([
      this.listingsService.feed({ limit: limit + 1, cursor: listingCursor }),
      this.fetchCreatorCandidates(limit + 1, creatorCursor),
    ]);

    const listingItems: FeedItem[] = listingPage.items.map((card) => ({
      kind: 'listing',
      id: card.id,
      publishedAt: card.publishedAt,
      card,
    }));
    const creatorItems: FeedItem[] = creatorRows.map((row) => ({
      kind: 'creator',
      id: row.id,
      publishedAt: row.createdAt,
      post: toCreatorFeedPost(row),
    }));

    const merged = [...listingItems, ...creatorItems].sort(
      (a, b) =>
        b.publishedAt.getTime() - a.publishedAt.getTime() ||
        (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
    );
    const items = merged.slice(0, limit);

    // Resume cursor per source = position of its last EMITTED item.
    // Sources that emitted nothing keep their incoming cursor so their
    // unconsumed candidates are re-fetched on the next page.
    const lastListing = [...items].reverse().find((i) => i.kind === 'listing');
    const lastCreator = [...items].reverse().find((i) => i.kind === 'creator');

    const listingHasMore = listingPage.items.length > limit ||
      listingPage.nextCursor !== null;
    const creatorHasMore = creatorRows.length > limit;

    const nextListingCursor =
      lastListing?.kind === 'listing'
        ? encodeCursor({
            createdAt: lastListing.publishedAt,
            id: lastListing.id,
          })
        : listingHasMore
          ? listingCursor
          : null;

    const nextCreatorCursor =
      lastCreator?.kind === 'creator'
        ? encodeCursor({
            createdAt: lastCreator.publishedAt,
            id: lastCreator.id,
          })
        : creatorHasMore
          ? creatorCursor
          : null;

    return {
      items,
      nextCursor: encodeComposite({
        l: nextListingCursor ?? undefined,
        c: nextCreatorCursor ?? undefined,
      }),
    };
  }

  /**
   * GET /feed/following — creator posts from creators the caller follows.
   * Store-follow does not exist, so this view is creator-content only.
   */
  async followingFeed(
    userId: string,
    query: FeedQueryDto,
  ): Promise<UnifiedFeedPage> {
    const limit = query.limit ?? DEFAULT_FEED_LIMIT;
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    if (query.cursor && !cursor) {
      throw new BadRequestException('Invalid feed cursor');
    }

    const follows = await this.prisma.creatorFollow.findMany({
      where: { followerId: userId },
      select: { creatorId: true },
    });
    const creatorIds = follows.map((f) => f.creatorId);
    if (creatorIds.length === 0) {
      return { items: [], nextCursor: null };
    }

    const rows = await this.prisma.creatorPost.findMany({
      where: {
        status: CreatorPostStatus.PUBLISHED,
        creatorId: { in: creatorIds },
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: CREATOR_POST_SELECT,
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];

    return {
      items: page.map((row) => ({
        kind: 'creator' as const,
        id: row.id,
        publishedAt: row.createdAt,
        post: toCreatorFeedPost(row),
      })),
      nextCursor:
        hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  /**
   * Fetch up to `take` published creator posts after `cursor`
   * (createdAt,id desc). Returns the raw rows — caller maps them.
   */
  private async fetchCreatorCandidates(take: number, cursor?: string) {
    const decoded = cursor ? decodeCursor(cursor) : null;
    if (cursor && !decoded) {
      throw new BadRequestException('Invalid feed cursor');
    }
    return this.prisma.creatorPost.findMany({
      where: {
        status: CreatorPostStatus.PUBLISHED,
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
      take,
      select: CREATOR_POST_SELECT,
    });
  }
}
