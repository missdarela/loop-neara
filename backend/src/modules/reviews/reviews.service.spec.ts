import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../engagement/notifications.service';
import { ReviewsService } from './reviews.service';

/**
 * Store reviews — the trust contract for customer-submitted ratings:
 *
 * - Any authenticated user may review a store exactly once (unique
 *   (storeId, customerId) + service check).
 * - Nobody can review their own store; ownership checks gate every
 *   write; reviewers can edit/delete only their own reviews.
 * - Vendors reply once per review and can edit/delete their own reply —
 *   never the customer's review.
 * - Public aggregates count only PUBLISHED reviews.
 */

const reviewRow = {
  id: 'review-1',
  customerId: 'customer-1',
  status: 'PUBLISHED',
  rating: 4,
  title: 'Good',
  body: 'Nice store',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

/** Full reviewSelect() shape — what Prisma returns on create/update. */
const publicRow = (over: object = {}) => ({
  ...reviewRow,
  customer: {
    username: 'alice',
    displayName: null,
    firstName: 'Alice',
    lastName: 'A',
    avatarUrl: null,
  },
  reply: null,
  ...over,
});

function makePrisma() {
  const prisma = {
    vendor: { findUnique: jest.fn() },
    store: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
    storeReview: {
      create: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      groupBy: jest.fn(),
      update: jest.fn(),
    },
    storeReviewRevision: { create: jest.fn() },
    reviewReply: {
      create: jest.fn(),
      delete: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    reviewReport: { create: jest.fn(), findFirst: jest.fn() },
    // The tx client delegates to the same jest fns as the outer mock,
    // so assertions see calls made inside $transaction too.
    $transaction: jest.fn((fn: (tx: unknown) => unknown) =>
      fn({
        storeReviewRevision: {
          create: jest.fn().mockResolvedValue({}),
        },
        storeReview: {
          create: (...args: unknown[]) => prisma.storeReview.create(...args),
          update: jest.fn().mockResolvedValue(publicRow()),
        },
        notification: { create: jest.fn() },
      }),
    ),
  };
  return prisma;
}

describe('ReviewsService', () => {
  let service: ReviewsService;
  let prisma: ReturnType<typeof makePrisma>;
  const notify = jest.fn();

  beforeEach(async () => {
    prisma = makePrisma();
    const nest: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { notify } },
      ],
    }).compile();
    service = nest.get(ReviewsService);
    jest.clearAllMocks();
  });

  const createDto = {
    storeId: 'store-1',
    rating: 5,
    title: 'Excellent',
    body: 'Great service',
  };

  const activeStore = {
    id: 'store-1',
    status: 'ACTIVE',
    vendor: { userId: 'vendor-user-1', status: 'ACTIVE' },
  };

  describe('create', () => {
    it('creates a review and notifies the store owner', async () => {
      prisma.store.findUnique.mockResolvedValue(activeStore);
      prisma.storeReview.findUnique.mockResolvedValue(null);
      prisma.storeReview.create.mockResolvedValue(publicRow());

      await service.create('customer-1', createDto);

      expect(prisma.storeReview.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            storeId: 'store-1',
            customerId: 'customer-1',
            rating: 5,
          }),
        }),
      );
      expect(notify).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'REVIEW_RECEIVED',
          recipientId: 'vendor-user-1',
          actorId: 'customer-1',
          dedupeKey: 'review_received:review-1',
        }),
        // The transaction client — notification commits atomically
        // with the review.
        expect.anything(),
      );
    });

    it('propagates a notification write failure — the tx rolls back', async () => {
      prisma.store.findUnique.mockResolvedValue(activeStore);
      prisma.storeReview.findUnique.mockResolvedValue(null);
      prisma.storeReview.create.mockResolvedValue(publicRow());
      notify.mockRejectedValueOnce(new Error('notification store down'));

      await expect(service.create('customer-1', createDto)).rejects.toThrow(
        'notification store down',
      );
    });

    it('404s a store whose vendor is suspended — REV-01', async () => {
      prisma.store.findUnique.mockResolvedValue({
        ...activeStore,
        vendor: { userId: 'vendor-user-9', status: 'SUSPENDED' },
      });
      await expect(service.create('c', createDto)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.storeReview.create).not.toHaveBeenCalled();
    });

    it('404s a nonexistent or inactive store', async () => {
      prisma.store.findUnique.mockResolvedValue(null);
      await expect(service.create('c', createDto)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      prisma.store.findUnique.mockResolvedValue({
        ...activeStore,
        status: 'INACTIVE',
      });
      await expect(service.create('c', createDto)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('403s when the owner reviews their own store', async () => {
      prisma.store.findUnique.mockResolvedValue(activeStore);
      await expect(
        service.create('vendor-user-1', createDto),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.storeReview.create).not.toHaveBeenCalled();
    });

    it('409s a second review for the same store — check and race', async () => {
      prisma.store.findUnique.mockResolvedValue(activeStore);
      prisma.storeReview.findUnique.mockResolvedValue({ id: 'r-9' });
      await expect(service.create('c', createDto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.storeReview.create).not.toHaveBeenCalled();

      // Unique-index race → same 409.
      prisma.storeReview.findUnique.mockResolvedValue(null);
      prisma.storeReview.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: '0',
        }),
      );
      await expect(service.create('c', createDto)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe('update', () => {
    it('404s for a non-owner — no existence leak', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        ...reviewRow,
        customerId: 'other',
      });
      await expect(
        service.update('customer-1', 'review-1', { rating: 1 }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('409s on a non-published review', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        ...reviewRow,
        status: 'HIDDEN',
      });
      await expect(
        service.update('customer-1', 'review-1', { rating: 1 }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('keeps a revision of the previous state on edit', async () => {
      prisma.storeReview.findUnique.mockResolvedValue(reviewRow);
      const revisionCreate = jest.fn().mockResolvedValue({});
      const reviewUpdate = jest.fn().mockResolvedValue(publicRow());
      prisma.$transaction.mockImplementation(
        (fn: (tx: unknown) => unknown) =>
          fn({
            storeReviewRevision: { create: revisionCreate },
            storeReview: { update: reviewUpdate },
          }),
      );
      await service.update('customer-1', 'review-1', {
        rating: 2,
        title: null,
      });
      expect(revisionCreate).toHaveBeenCalledWith({
        data: {
          reviewId: 'review-1',
          rating: 4,
          title: 'Good',
          body: 'Nice store',
        },
      });
      expect(reviewUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ data: { rating: 2, title: null } }),
      );
    });

    it('writes no revision for a no-op edit — REV-03', async () => {
      // Reads alternate: ownership row, then public shape for the reply.
      prisma.storeReview.findUnique
        .mockResolvedValueOnce(reviewRow)
        .mockResolvedValueOnce(publicRow())
        .mockResolvedValueOnce(reviewRow)
        .mockResolvedValue(publicRow());
      prisma.storeReviewRevision.create.mockResolvedValue({});
      prisma.storeReview.update.mockResolvedValue(publicRow());

      // Empty PATCH.
      const r1 = await service.update('customer-1', 'review-1', {});
      expect(r1.review.id).toBe('review-1');

      // Identical values resubmitted.
      const r2 = await service.update('customer-1', 'review-1', {
        rating: 4,
        title: 'Good',
        body: 'Nice store',
      });
      expect(r2.review.id).toBe('review-1');

      expect(prisma.storeReviewRevision.create).not.toHaveBeenCalled();
      expect(prisma.storeReview.update).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('404s when the review is deleted mid-edit — RACE-01', async () => {
      prisma.storeReview.findUnique
        .mockResolvedValueOnce(reviewRow)
        .mockResolvedValueOnce(reviewRow);
      (prisma.$transaction as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('gone', {
          code: 'P2025',
          clientVersion: '0',
        }),
      );
      await expect(
        service.update('customer-1', 'review-1', { rating: 2 }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('delete', () => {
    it('deletes the owner’s review', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        id: 'review-1',
        customerId: 'customer-1',
      });
      await service.remove('customer-1', 'review-1');
      expect(prisma.storeReview.delete).toHaveBeenCalledWith({
        where: { id: 'review-1' },
      });
    });

    it('404s a non-owner delete', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        id: 'review-1',
        customerId: 'other',
      });
      await expect(
        service.remove('customer-1', 'review-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.storeReview.delete).not.toHaveBeenCalled();
    });

    it('404s when the row is already gone — RACE-01', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        id: 'review-1',
        customerId: 'customer-1',
      });
      prisma.storeReview.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('gone', {
          code: 'P2025',
          clientVersion: '0',
        }),
      );
      await expect(
        service.remove('customer-1', 'review-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('public list', () => {
    const publicStore = { id: 'store-1' };
    const row = publicRow;

    it('serves only PUBLISHED reviews, newest first by default', async () => {
      prisma.store.findFirst.mockResolvedValue(publicStore);
      prisma.storeReview.findMany.mockResolvedValue([row()]);
      const res = await service.listForStore('my-store', {});
      expect(prisma.storeReview.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            storeId: 'store-1',
            status: 'PUBLISHED',
          }),
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
      );
      expect(res.items[0].customer.name).toBe('alice');
      expect(res.items[0]).not.toHaveProperty('verifiedTransaction');
      expect(res.items[0]).not.toHaveProperty('transactionSource');
    });

    it('sort=highest orders by rating desc', async () => {
      prisma.store.findFirst.mockResolvedValue(publicStore);
      prisma.storeReview.findMany.mockResolvedValue([]);
      await service.listForStore('my-store', { sort: 'highest' });
      expect(prisma.storeReview.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [
            { rating: 'desc' },
            { createdAt: 'desc' },
            { id: 'desc' },
          ],
        }),
      );
    });

    it('paginates: extra row produces a nextCursor', async () => {
      prisma.store.findFirst.mockResolvedValue(publicStore);
      prisma.storeReview.findMany.mockResolvedValue([
        row({ id: 'r1' }),
        row({ id: 'r2' }),
      ]);
      const res = await service.listForStore('my-store', { limit: 1 });
      expect(res.items).toHaveLength(1);
      expect(res.nextCursor).toBeTruthy();
      // The cursor is opaque but decodable internally — fetch page 2.
      prisma.storeReview.findMany.mockResolvedValue([row({ id: 'r2' })]);
      const page2 = await service.listForStore('my-store', {
        limit: 1,
        cursor: res.nextCursor!,
      });
      const where = prisma.storeReview.findMany.mock.calls[1][0].where;
      expect(where.OR).toBeTruthy();
      expect(page2.items[0].id).toBe('r2');
    });

    it('a malformed cursor returns an empty page, not a crash', async () => {
      prisma.store.findFirst.mockResolvedValue(publicStore);
      const res = await service.listForStore('my-store', {
        cursor: '!!!not-a-cursor',
      });
      expect(res.items).toEqual([]);
      expect(res.nextCursor).toBeNull();
    });

    it('404s a suspended vendor’s store', async () => {
      prisma.store.findFirst.mockResolvedValue(null);
      await expect(service.listForStore('gone', {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('vendor list + summary', () => {
    it('404s reviews for a store the vendor does not own', async () => {
      prisma.store.findFirst.mockResolvedValue(null);
      await expect(
        service.listForVendor('vendor-user-1', 'foreign-store'),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        service.summaryForVendor('vendor-user-1', 'foreign-store'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('summary', () => {
    it('computes average and distribution from published reviews', async () => {
      prisma.store.findFirst.mockResolvedValue({ id: 'store-1' });
      prisma.storeReview.groupBy.mockResolvedValue([
        { rating: 5, _count: { _all: 3 }, _sum: { rating: 15 } },
        { rating: 1, _count: { _all: 1 }, _sum: { rating: 1 } },
      ]);
      const { summary } = await service.summaryForStore('my-store');
      expect(summary.total).toBe(4);
      expect(summary.average).toBe(4);
      expect(summary.distribution[5]).toBe(3);
      expect(summary.distribution[1]).toBe(1);
      expect(summary.distribution[4]).toBe(0);
      expect(prisma.storeReview.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { storeId: 'store-1', status: 'PUBLISHED' },
        }),
      );
    });

    it('reports a null average when there are no reviews', async () => {
      prisma.store.findFirst.mockResolvedValue({ id: 'store-1' });
      prisma.storeReview.groupBy.mockResolvedValue([]);
      const { summary } = await service.summaryForStore('my-store');
      expect(summary).toEqual({
        average: null,
        total: 0,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      });
    });
  });

  describe('replies', () => {
    const reviewWithStore = {
      id: 'review-1',
      status: 'PUBLISHED',
      store: {
        status: 'ACTIVE',
        vendor: { id: 'vendor-1', userId: 'vendor-user-1', status: 'ACTIVE' },
      },
    };
    const replyWithOwner = {
      id: 'reply-1',
      review: {
        store: { vendor: { userId: 'vendor-user-1', status: 'ACTIVE' } },
      },
    };

    it('lets the owning vendor reply', async () => {
      prisma.storeReview.findUnique.mockResolvedValue(reviewWithStore);
      prisma.reviewReply.create.mockResolvedValue({
        id: 'reply-1',
        body: 'Thank you!',
        createdAt: new Date('2026-01-02T00:00:00Z'),
        updatedAt: new Date('2026-01-02T00:00:00Z'),
      });
      const res = await service.createReply('vendor-user-1', 'review-1', {
        body: 'Thank you!',
      });
      expect(res.reply.id).toBe('reply-1');
      expect(prisma.reviewReply.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ vendorId: 'vendor-1' }),
        }),
      );
    });

    it('403s when a different vendor tries to reply', async () => {
      prisma.storeReview.findUnique.mockResolvedValue(reviewWithStore);
      await expect(
        service.createReply('other-vendor', 'review-1', { body: 'hi' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('403s when the owning vendor is suspended', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        ...reviewWithStore,
        store: {
          status: 'ACTIVE',
          vendor: {
            id: 'vendor-1',
            userId: 'vendor-user-1',
            status: 'SUSPENDED',
          },
        },
      });
      await expect(
        service.createReply('vendor-user-1', 'review-1', { body: 'hi' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('409s a reply on an inactive store — REPLY-02', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        ...reviewWithStore,
        store: { ...reviewWithStore.store, status: 'INACTIVE' },
      });
      await expect(
        service.createReply('vendor-user-1', 'review-1', { body: 'hi' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('409s a reply on a hidden review', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        ...reviewWithStore,
        status: 'HIDDEN',
      });
      await expect(
        service.createReply('vendor-user-1', 'review-1', { body: 'hi' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('409s a second reply via the unique index', async () => {
      prisma.storeReview.findUnique.mockResolvedValue(reviewWithStore);
      prisma.reviewReply.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: '0',
        }),
      );
      await expect(
        service.createReply('vendor-user-1', 'review-1', { body: 'hi' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('updateReply 403s for a non-owner', async () => {
      prisma.reviewReply.findUnique.mockResolvedValue(replyWithOwner);
      await expect(
        service.updateReply('other', 'reply-1', { body: 'edited' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('updateReply 403s while the owning vendor is suspended — REPLY-01', async () => {
      prisma.reviewReply.findUnique.mockResolvedValue({
        id: 'reply-1',
        review: {
          store: {
            vendor: { userId: 'vendor-user-1', status: 'SUSPENDED' },
          },
        },
      });
      await expect(
        service.updateReply('vendor-user-1', 'reply-1', { body: 'edited' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.reviewReply.update).not.toHaveBeenCalled();
    });

    it('removeReply deletes for the owner, 403s others', async () => {
      prisma.reviewReply.findUnique.mockResolvedValue(replyWithOwner);
      await service.removeReply('vendor-user-1', 'reply-1');
      expect(prisma.reviewReply.delete).toHaveBeenCalledWith({
        where: { id: 'reply-1' },
      });

      prisma.reviewReply.findUnique.mockResolvedValue(replyWithOwner);
      await expect(
        service.removeReply('other', 'reply-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('removeReply 403s while the owning vendor is suspended — REPLY-01', async () => {
      prisma.reviewReply.findUnique.mockResolvedValue({
        id: 'reply-1',
        review: {
          store: {
            vendor: { userId: 'vendor-user-1', status: 'SUSPENDED' },
          },
        },
      });
      await expect(
        service.removeReply('vendor-user-1', 'reply-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.reviewReply.delete).not.toHaveBeenCalled();
    });
  });

  describe('reports', () => {
    it('400s a self-report on a review', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        id: 'review-1',
        customerId: 'customer-1',
        status: 'PUBLISHED',
      });
      await expect(
        service.reportReview('customer-1', 'review-1', {
          reason: 'FAKE_SPAM',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('409s a duplicate open report from the same reporter', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        id: 'review-1',
        customerId: 'other',
        status: 'PUBLISHED',
      });
      prisma.reviewReport.findFirst.mockResolvedValue({ id: 'rep-1' });
      await expect(
        service.reportReview('customer-1', 'review-1', {
          reason: 'FAKE_SPAM',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('creates a report on someone else’s review', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        id: 'review-1',
        customerId: 'other',
        status: 'PUBLISHED',
      });
      prisma.reviewReport.findFirst.mockResolvedValue(null);
      prisma.reviewReport.create.mockResolvedValue({ id: 'rep-1' });
      const res = await service.reportReview('customer-1', 'review-1', {
        reason: 'HARASSMENT',
        details: 'abusive',
      });
      expect(res.report.id).toBe('rep-1');
      expect(prisma.reviewReport.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            reviewId: 'review-1',
            reporterId: 'customer-1',
            reason: 'HARASSMENT',
          }),
        }),
      );
    });

    it('409s when the unique index rejects a raced duplicate — RPT-01', async () => {
      prisma.storeReview.findUnique.mockResolvedValue({
        id: 'review-1',
        customerId: 'other',
        status: 'PUBLISHED',
      });
      prisma.reviewReport.findFirst.mockResolvedValue(null);
      prisma.reviewReport.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: '0',
        }),
      );
      await expect(
        service.reportReview('customer-1', 'review-1', {
          reason: 'FAKE_SPAM',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('reports a reply on a published review', async () => {
      prisma.reviewReply.findUnique.mockResolvedValue({
        id: 'reply-1',
        vendor: { userId: 'vendor-user-1' },
        review: { status: 'PUBLISHED' },
      });
      prisma.reviewReport.findFirst.mockResolvedValue(null);
      prisma.reviewReport.create.mockResolvedValue({ id: 'rep-1' });
      const res = await service.reportReply('customer-1', 'reply-1', {
        reason: 'HARASSMENT',
      });
      expect(res.report.id).toBe('rep-1');
      expect(prisma.reviewReport.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ replyId: 'reply-1' }),
        }),
      );
    });

    it.each(['HIDDEN', 'REMOVED'] as const)(
      '404s a reply report when the review is %s — RPT-02',
      async (status) => {
        prisma.reviewReply.findUnique.mockResolvedValue({
          id: 'reply-1',
          vendor: { userId: 'vendor-user-1' },
          review: { status },
        });
        await expect(
          service.reportReply('customer-1', 'reply-1', {
            reason: 'HARASSMENT',
          }),
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(prisma.reviewReport.create).not.toHaveBeenCalled();
      },
    );

    it('400s a self-report on a reply', async () => {
      prisma.reviewReply.findUnique.mockResolvedValue({
        id: 'reply-1',
        vendor: { userId: 'vendor-user-1' },
        review: { status: 'PUBLISHED' },
      });
      await expect(
        service.reportReply('vendor-user-1', 'reply-1', {
          reason: 'HARASSMENT',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
