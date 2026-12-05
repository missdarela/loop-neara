import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { CreatorPostStatus } from '@prisma/client';
import { FeedService } from './feed.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ListingsService } from '../listings/listings.service';
import { decodeCursor } from '../listings/discovery/cursor';
import type { FeedCard } from '../listings/discovery/discovery.types';

/**
 * Unit tests for the unified Window Shop feed — mixed vendor/creator
 * merging, composite-cursor pagination, geo behaviour and the
 * authenticated following feed.
 */

function cardFixture(id: string, publishedAt: Date): FeedCard {
  return {
    id,
    slug: `listing-${id}`,
    title: `Listing ${id}`,
    type: 'PRODUCT',
    price: '100',
    currency: 'USD',
    negotiable: false,
    condition: 'NEW',
    servicePricingType: null,
    store: { name: 'Store', slug: 'store', logoUrl: null },
    category: { name: 'Cat', slug: 'cat' },
    location: null,
    video: { url: 'https://v/x.mp4', thumbnailUrl: null, durationSeconds: 60 },
    publishedAt,
  };
}

/** Creator post row shaped like the service's CREATOR_POST_SELECT. */
function creatorRowFixture(id: string, createdAt: Date, creatorId = 'creator-1') {
  return {
    id,
    caption: `Post ${id}`,
    locationLabel: 'Lagos',
    topics: ['fashion'],
    createdAt,
    media: [
      {
        type: 'IMAGE' as const,
        url: `https://img/${id}-0.jpg`,
        thumbnailUrl: null,
        durationSeconds: null,
        altText: null,
        sortOrder: 0,
      },
      {
        type: 'VIDEO' as const,
        url: `https://img/${id}-1.mp4`,
        thumbnailUrl: null,
        durationSeconds: 42,
        altText: null,
        sortOrder: 1,
      },
    ],
    creator: {
      username: 'alice',
      displayName: 'Alice',
      user: { avatarUrl: null },
    },
    // Not selected, but keeps the row self-descriptive for debugging.
    _creatorId: creatorId,
  };
}

describe('FeedService', () => {
  let service: FeedService;

  const mockPrisma = {
    creatorFollow: { findMany: jest.fn() },
    creatorPost: { findMany: jest.fn() },
  };
  const mockListings = { feed: jest.fn() };

  const t0 = new Date('2026-01-03T10:00:00Z');
  const t1 = new Date('2026-01-02T10:00:00Z');
  const t2 = new Date('2026-01-01T10:00:00Z');
  const t3 = new Date('2025-12-31T10:00:00Z');

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FeedService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ListingsService, useValue: mockListings },
      ],
    }).compile();
    service = module.get<FeedService>(FeedService);

    jest.clearAllMocks();
  });

  describe('unifiedFeed — mixed merge', () => {
    it('merges listing and creator items newest-first', async () => {
      mockListings.feed.mockResolvedValue({
        items: [cardFixture('l-new', t0), cardFixture('l-old', t2)],
        nextCursor: 'listing-next',
      });
      mockPrisma.creatorPost.findMany.mockResolvedValue([
        creatorRowFixture('c-mid', t1),
      ]);

      const page = await service.unifiedFeed({});

      expect(page.items.map((i) => i.id)).toEqual([
        'l-new',
        'c-mid',
        'l-old',
      ]);
      expect(page.items.map((i) => i.kind)).toEqual([
        'listing',
        'creator',
        'listing',
      ]);
    });

    it('emits at most `limit` items', async () => {
      mockListings.feed.mockResolvedValue({
        items: [cardFixture('l1', t0), cardFixture('l2', t1), cardFixture('l3', t2)],
        nextCursor: null,
      });
      mockPrisma.creatorPost.findMany.mockResolvedValue([
        creatorRowFixture('c1', t0),
        creatorRowFixture('c2', t1),
        creatorRowFixture('c3', t2),
      ]);

      const page = await service.unifiedFeed({ limit: 2 });
      expect(page.items).toHaveLength(2);
    });

    it('maps creator rows to public post cards with ordered media and creator identity', async () => {
      mockListings.feed.mockResolvedValue({ items: [], nextCursor: null });
      mockPrisma.creatorPost.findMany.mockResolvedValue([
        creatorRowFixture('c1', t1),
      ]);

      const page = await service.unifiedFeed({});
      const post = page.items[0];

      expect(post.kind).toBe('creator');
      if (post.kind !== 'creator') return;
      expect(post.post.creator).toEqual({
        username: 'alice',
        displayName: 'Alice',
        avatarUrl: null,
      });
      expect(post.post.media).toHaveLength(2);
      expect(post.post.media.map((m) => m.sortOrder)).toEqual([0, 1]);
      expect(post.post.topics).toEqual(['fashion']);
      // No vendor internals on the creator projection.
      expect(post.post).not.toHaveProperty('store');
      expect(post.post).not.toHaveProperty('price');
    });
  });

  describe('unifiedFeed — geo (Nearby)', () => {
    it('returns listing-only results and skips the creator source entirely', async () => {
      mockListings.feed.mockResolvedValue({
        items: [cardFixture('l1', t0)],
        nextCursor: null,
      });

      const page = await service.unifiedFeed({
        lat: 6.5,
        lng: 3.37,
        radiusKm: 10,
      });

      expect(mockListings.feed).toHaveBeenCalledWith({
        limit: 10,
        cursor: undefined,
        lat: 6.5,
        lng: 3.37,
        radiusKm: 10,
      });
      expect(mockPrisma.creatorPost.findMany).not.toHaveBeenCalled();
      expect(page.items).toHaveLength(1);
      expect(page.items.every((i) => i.kind === 'listing')).toBe(true);
    });

    it('rejects partial geo params', async () => {
      await expect(service.unifiedFeed({ lat: 6.5 })).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.unifiedFeed({ lat: 6.5, lng: 3.37 })).rejects.toThrow(
        'lat, lng and radiusKm must be supplied together',
      );
    });
  });

  describe('unifiedFeed — cursor validation', () => {
    it('rejects a malformed composite cursor', async () => {
      await expect(
        service.unifiedFeed({ cursor: 'not-base64-json!' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects cursors whose inner source cursors are malformed', async () => {
      // Valid base64url JSON composite, but the inner cursors are garbage —
      // the source decoder treats them as invalid and rejects.
      const inner = Buffer.from('{"l":"!!!","c":"!!!"}', 'utf8').toString(
        'base64url',
      );
      await expect(service.unifiedFeed({ cursor: inner })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('unifiedFeed — pagination', () => {
    it('advances each source to the position of its last emitted item', async () => {
      // Source data: listings newest-first l1..l4, creators c1..c4.
      mockListings.feed.mockResolvedValue({
        items: [cardFixture('l1', t0), cardFixture('l2', t1)],
        nextCursor: 'listing-next-page',
      });
      mockPrisma.creatorPost.findMany.mockResolvedValue([
        creatorRowFixture('c1', t0),
        creatorRowFixture('c2', t1),
      ]);

      const page1 = await service.unifiedFeed({ limit: 2 });
      expect(page1.items.map((i) => i.id)).toEqual(['l1', 'c1']);

      // The composite cursor must carry (createdAt,id) cursors for BOTH
      // sources, positioned after each source's last emitted item.
      const decoded = JSON.parse(
        Buffer.from(page1.nextCursor!, 'base64url').toString('utf8'),
      ) as { l?: string; c?: string };
      expect(decoded.l).toBeDefined();
      expect(decoded.c).toBeDefined();

      const lCursor = decodeCursor(decoded.l!);
      const cCursor = decodeCursor(decoded.c!);
      // l1 is the last emitted listing → cursor sits at its timestamp.
      expect(lCursor!.id).toBe('l1');
      // c1 is the last emitted creator post.
      expect(cCursor!.id).toBe('c1');
    });

    it('emits a null cursor when both sources are exhausted', async () => {
      mockListings.feed.mockResolvedValue({ items: [], nextCursor: null });
      mockPrisma.creatorPost.findMany.mockResolvedValue([]);

      const page = await service.unifiedFeed({});
      expect(page.items).toHaveLength(0);
      expect(page.nextCursor).toBeNull();
    });

    it('keeps the surviving source cursor when one source is exhausted', async () => {
      // Listing source exhausted (empty page, no next cursor), creator
      // source still had a candidate it emitted.
      mockListings.feed.mockResolvedValue({ items: [], nextCursor: null });
      mockPrisma.creatorPost.findMany.mockResolvedValue([
        creatorRowFixture('c1', t0),
      ]);

      const page = await service.unifiedFeed({ limit: 1 });
      expect(page.items.map((i) => i.id)).toEqual(['c1']);
      // Listing side exhausted → no `l` cursor; creator side emitted its
      // last item → composite carries only the creator position.
      const decoded = JSON.parse(
        Buffer.from(page.nextCursor!, 'base64url').toString('utf8'),
      ) as { l?: string; c?: string };
      expect(decoded.l).toBeUndefined();
      expect(decoded.c).toBeDefined();
    });
  });

  describe('followingFeed', () => {
    it('returns an empty page for a user with no follows', async () => {
      mockPrisma.creatorFollow.findMany.mockResolvedValue([]);

      const page = await service.followingFeed('user-1', {});
      expect(page.items).toEqual([]);
      expect(page.nextCursor).toBeNull();
      expect(mockPrisma.creatorPost.findMany).not.toHaveBeenCalled();
      expect(mockListings.feed).not.toHaveBeenCalled();
    });

    it('queries published posts from followed creators only', async () => {
      mockPrisma.creatorFollow.findMany.mockResolvedValue([
        { creatorId: 'creator-a' },
        { creatorId: 'creator-b' },
      ]);
      mockPrisma.creatorPost.findMany.mockResolvedValue([
        creatorRowFixture('c1', t0, 'creator-a'),
        creatorRowFixture('c2', t1, 'creator-b'),
      ]);

      const page = await service.followingFeed('user-1', { limit: 10 });

      expect(mockPrisma.creatorPost.findMany).toHaveBeenCalledTimes(1);
      const where = mockPrisma.creatorPost.findMany.mock.calls[0][0].where;
      expect(where.status).toBe(CreatorPostStatus.PUBLISHED);
      expect(where.creatorId).toEqual({ in: ['creator-a', 'creator-b'] });
      expect(page.items.map((i) => i.kind)).toEqual(['creator', 'creator']);
      // Following feed is creator-only — no listing content.
      expect(mockListings.feed).not.toHaveBeenCalled();
    });

    it('paginates with limit+1 lookahead and emits a cursor when more exists', async () => {
      mockPrisma.creatorFollow.findMany.mockResolvedValue([
        { creatorId: 'creator-a' },
      ]);
      const rows = [
        creatorRowFixture('c1', t0),
        creatorRowFixture('c2', t1),
        creatorRowFixture('c3', t2),
      ];
      mockPrisma.creatorPost.findMany.mockResolvedValue(rows);

      const page = await service.followingFeed('user-1', { limit: 2 });

      expect(mockPrisma.creatorPost.findMany.mock.calls[0][0].take).toBe(3);
      expect(page.items.map((i) => i.id)).toEqual(['c1', 'c2']);
      const cursor = decodeCursor(page.nextCursor!);
      expect(cursor).not.toBeNull();
      expect(cursor!.id).toBe('c2');
    });

    it('returns a null cursor when the last page is reached', async () => {
      mockPrisma.creatorFollow.findMany.mockResolvedValue([
        { creatorId: 'creator-a' },
      ]);
      mockPrisma.creatorPost.findMany.mockResolvedValue([
        creatorRowFixture('c1', t0),
      ]);

      const page = await service.followingFeed('user-1', { limit: 10 });
      expect(page.nextCursor).toBeNull();
    });

    it('rejects a malformed cursor', async () => {
      mockPrisma.creatorFollow.findMany.mockResolvedValue([
        { creatorId: 'creator-a' },
      ]);
      await expect(
        service.followingFeed('user-1', { cursor: 'garbage!' }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
