import { BadRequestException, Injectable } from '@nestjs/common';
import { CreatorPostStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ListingsService } from '../listings/listings.service';
import { encodeCursor, decodeCursor } from '../listings/discovery/cursor';
import { haversineKm } from '../listings/discovery/discovery-eligibility';
import type { GeoFilter } from '../listings/discovery/discovery.types';
import type { FeedQueryDto } from '../listings/dto/feed-query.dto';
import type { FeedItem, UnifiedFeedPage } from './feed.types';
import { topicTermsForSubtree } from './topic-category-map';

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

/** Public creator-post card projection — no internals, ever.
 *  The post's general area emits city/state only; coordinates are
 *  selected for matching but never mapped into the response. */
const CREATOR_POST_SELECT = {
  id: true,
  caption: true,
  locationLabel: true,
  topics: true,
  reactionCount: true,
  commentCount: true,
  createdAt: true,
  location: {
    select: {
      city: true,
      state: true,
      latitude: true,
      longitude: true,
    },
  },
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
      displayName: true,
      user: { select: { username: true, avatarUrl: true } },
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
    reactionCount: row.reactionCount,
    commentCount: row.commentCount,
    // General area only — coordinates are never exposed publicly.
    location: row.location
      ? { city: row.location.city, state: row.location.state }
      : null,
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
      username: row.creator.user.username ?? '',
      displayName: row.creator.displayName,
      avatarUrl: row.creator.user.avatarUrl,
    },
  };
}

/** Pure recency merge — newest first, id as tiebreak. */
function mergeNewest(a: FeedItem[], b: FeedItem[]): FeedItem[] {
  return [...a, ...b].sort(
    (x, y) =>
      y.publishedAt.getTime() - x.publishedAt.getTime() ||
      (x.id < y.id ? 1 : x.id > y.id ? -1 : 0),
  );
}

/**
 * Balanced interleave — alternates listing/creator items (each source
 * already newest-first) so neither content type can dominate a page.
 * When one source runs dry, the remainder of the other drains in order.
 */
function interleave(a: FeedItem[], b: FeedItem[]): FeedItem[] {
  const out: FeedItem[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length) out.push(a[i++]);
    if (j < b.length) out.push(b[j++]);
  }
  return out;
}

@Injectable()
export class FeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listingsService: ListingsService,
  ) {}

  /**
   * GET /feed — unified Window Shop + Nearby discovery.
   *
   * Merges vendor listing cards and creator post cards into one stream.
   * Pagination is a composite cursor: each source keeps its own
   * (createdAt,id) position, so pages never duplicate or skip across
   * the merge boundary.
   *
   * Area modes (mutually exclusive, both rejected when mixed):
   *  - lat/lng/radiusKm — listings match via the existing radius gate;
   *    creator posts match when they carry a structured location
   *    within radius. Posts without a location are excluded.
   *  - states=Name,Name — listings match Location.state; creator
   *    posts match their location's state. Posts without a location
   *    are excluded.
   *
   * Other filters: categoryId applies to listings via the category
   * subtree and to creator posts via topic match; type restricts the
   * stream to listings (PRODUCT/SERVICE are listing-only concepts).
   *
   * Ordering: `recommended` (default) interleaves sources so no single
   * content type dominates; `newest` is a pure recency merge.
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
    const geo: GeoFilter | undefined =
      geoGiven.length === 3
        ? {
            latitude: query.lat!,
            longitude: query.lng!,
            radiusKm: query.radiusKm!,
          }
        : undefined;

    const states = (query.states ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (geo && states.length > 0) {
      throw new BadRequestException(
        'states cannot be combined with lat/lng/radiusKm',
      );
    }

    if (
      query.sort !== undefined &&
      query.sort !== 'recommended' &&
      query.sort !== 'newest'
    ) {
      throw new BadRequestException(
        'The unified feed supports sort=recommended or sort=newest; ' +
          'price/nearest sorting applies to listing feeds only',
      );
    }

    const composite = decodeComposite(query.cursor);
    if (query.cursor && composite === null) {
      throw new BadRequestException('Invalid feed cursor');
    }
    const listingCursor = composite?.l;
    const creatorCursor = composite?.c;

    // type=PRODUCT/SERVICE is a listing-only concept — creator posts
    // can't carry it, so the stream degenerates to listings.
    const creatorEligible = query.type === undefined;

    // Resolve the category filter once: listings match the subtree;
    // creator posts match topics containing the subtree's slug/name
    // terms OR an approved mapped topic (see topic-category-map.ts —
    // curated matches only, no substring or semantic inference).
    let categoryTerms: string[] | null = null;
    if (query.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: query.categoryId },
        select: {
          name: true,
          slug: true,
          children: {
            select: {
              name: true,
              slug: true,
              children: { select: { name: true, slug: true } },
            },
          },
        },
      });
      if (category) {
        const nodes = [
          category,
          ...category.children,
          ...category.children.flatMap((c) => c.children),
        ];
        const terms = new Set<string>();
        const subtreeSlugs = new Set<string>();
        for (const n of nodes) {
          terms.add(n.slug);
          terms.add(n.name);
          subtreeSlugs.add(n.slug);
        }
        for (const term of topicTermsForSubtree(subtreeSlugs)) {
          terms.add(term);
        }
        categoryTerms = [...terms];
      } else {
        categoryTerms = [''];
      }
    }

    // Fetch limit+1 candidates from each source, merge, emit `limit`.
    const [listingPage, creatorRows] = await Promise.all([
      this.listingsService.feed({
        limit: limit + 1,
        cursor: listingCursor,
        categoryId: query.categoryId,
        type: query.type,
        lat: query.lat,
        lng: query.lng,
        radiusKm: query.radiusKm,
        states: query.states,
      }),
      creatorEligible
        ? this.fetchCreatorCandidates(
            limit + 1,
            creatorCursor,
            geo,
            states,
            categoryTerms,
          )
        : Promise.resolve([] as CreatorPostRow[]),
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

    const items =
      query.sort === 'newest'
        ? mergeNewest(listingItems, creatorItems).slice(0, limit)
        : interleave(listingItems, creatorItems).slice(0, limit);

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
        // Global handle is required to render the card — never emit a
        // post whose account lacks a username (data-invariant guard).
        creator: { user: { username: { not: null } } },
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
   *
   * Area filters: `geo` applies a bounding-box pre-filter then an exact
   * haversine gate on the post's structured location; `states` matches
   * location.state exactly. Both modes exclude posts without a
   * location — a post with no place can never be "nearby".
   * `categoryTerms` (slug/name of the selected category) matches
   * against the post's free-form topics.
   */
  private async fetchCreatorCandidates(
    take: number,
    cursor: string | undefined,
    geo: GeoFilter | undefined,
    states: string[],
    categoryTerms: string[] | null,
  ) {
    const decoded = cursor ? decodeCursor(cursor) : null;
    if (cursor && !decoded) {
      throw new BadRequestException('Invalid feed cursor');
    }

    const locationWhere: Prisma.CreatorPostWhereInput[] = [];
    if (geo) {
      // Same bounding-box pre-filter as listing discovery; the exact
      // distance check runs post-fetch below.
      const latDelta = geo.radiusKm / 111;
      const lngDelta =
        geo.radiusKm /
        (111 * Math.cos((geo.latitude * Math.PI) / 180) || 1e-9);
      locationWhere.push({
        location: {
          latitude: {
            gte: geo.latitude - latDelta,
            lte: geo.latitude + latDelta,
          },
          longitude: {
            gte: geo.longitude - lngDelta,
            lte: geo.longitude + lngDelta,
          },
        },
      });
    }
    if (states.length > 0) {
      locationWhere.push({ location: { state: { in: states } } });
    }

    const rows = await this.prisma.creatorPost.findMany({
      where: {
        status: CreatorPostStatus.PUBLISHED,
        creator: { user: { username: { not: null } } },
        AND: [
          ...locationWhere,
          // Category → topic match (creator posts carry free-form
          // topics, not category ids). MySQL collation is
          // case-insensitive so 'Food' matches 'food'.
          ...(categoryTerms
            ? [
                {
                  OR: categoryTerms.map((term) => ({
                    topics: { array_contains: term },
                  })),
                },
              ]
            : []),
        ],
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

    if (!geo) return rows;

    // Exact radius gate — the bounding box is a pre-filter only.
    return rows.filter((row) => {
      const loc = row.location;
      if (!loc?.latitude || !loc?.longitude) return false;
      return (
        haversineKm(
          geo.latitude,
          geo.longitude,
          Number(loc.latitude),
          Number(loc.longitude),
        ) <= geo.radiusKm
      );
    });
  }
}
