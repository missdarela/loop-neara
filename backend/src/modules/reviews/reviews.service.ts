import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, VendorStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../engagement/notifications.service';
import {
  CreateReviewDto,
  CreateReviewReplyDto,
  ReportReviewDto,
  UpdateReviewDto,
  UpdateReviewReplyDto,
} from './dto/reviews.dto';

const DEFAULT_LIMIT = 10;
export type ReviewSort = 'newest' | 'highest';

/**
 * Store reviews — customer-submitted ratings. No purchase verification
 * exists on FYND yet, so any authenticated user may review a store once;
 * nothing here claims a verified purchase. One active review per
 * (storeId, customerId) is enforced by the unique index; vendors can
 * answer once per review but never create, edit, or delete customer
 * reviews.
 */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** POST /reviews — create the caller's review for a store. */
  async create(userId: string, dto: CreateReviewDto) {
    const store = await this.prisma.store.findUnique({
      where: { id: dto.storeId },
      select: {
        id: true,
        status: true,
        vendor: { select: { userId: true, status: true } },
      },
    });
    // Same visibility rule as the storefront — a suspended vendor's
    // store is unreachable, so it cannot accept reviews either.
    if (
      !store ||
      store.status !== 'ACTIVE' ||
      store.vendor.status !== VendorStatus.ACTIVE
    ) {
      throw new NotFoundException('Store not found');
    }
    if (store.vendor.userId === userId) {
      throw new ForbiddenException('You cannot review your own store');
    }

    const existing = await this.prisma.storeReview.findUnique({
      where: {
        storeId_customerId: { storeId: store.id, customerId: userId },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        'You already reviewed this store — edit your existing review instead',
      );
    }

    let review;
    try {
      // Review + REVIEW_RECEIVED notification commit atomically — a
      // failed notification write rolls the review back with it.
      review = await this.prisma.$transaction(async (tx) => {
        const created = await tx.storeReview.create({
          data: {
            storeId: store.id,
            customerId: userId,
            rating: dto.rating,
            title: dto.title ?? null,
            body: dto.body ?? null,
          },
          select: this.reviewSelect(),
        });
        await this.notifications.notify(
          {
            recipientId: store.vendor.userId,
            actorId: userId,
            type: 'REVIEW_RECEIVED',
            storeReviewId: created.id,
            dedupeKey: `review_received:${created.id}`,
          },
          tx,
        );
        return created;
      });
    } catch (error) {
      // The only unique write in the tx is the review insert — a P2002
      // here means twin requests raced the (storeId, customerId) index
      // and the first review won (notify() swallows its own dedupe).
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'You already reviewed this store — edit your existing review instead',
        );
      }
      throw error;
    }

    return { review: this.toPublicReview(review) };
  }

  /** GET /reviews/mine — the customer's own submitted reviews. */
  async listMine(userId: string) {
    const items = await this.prisma.storeReview.findMany({
      where: { customerId: userId },
      orderBy: { createdAt: 'desc' },
      select: {
        ...this.reviewSelect(),
        store: { select: { id: true, name: true, slug: true } },
      },
    });
    return {
      items: items.map((r) => ({ ...this.toPublicReview(r), store: r.store })),
    };
  }

  /**
   * PATCH /reviews/:id — the customer edits their own review. The prior
   * version is kept as a revision row for moderation/audit.
   */
  async update(userId: string, id: string, dto: UpdateReviewDto) {
    const review = await this.prisma.storeReview.findUnique({
      where: { id },
      select: {
        id: true,
        customerId: true,
        status: true,
        rating: true,
        title: true,
        body: true,
      },
    });
    if (!review || review.customerId !== userId) {
      throw new NotFoundException('Review not found');
    }
    if (review.status !== 'PUBLISHED') {
      throw new ConflictException(
        'Only a published review can be edited',
      );
    }

    // No-op edits — empty PATCHes and resubmitted identical values —
    // must not write a revision or flip the "edited" marker.
    const next = {
      rating: dto.rating !== undefined ? dto.rating : review.rating,
      title: dto.title !== undefined ? dto.title : review.title,
      body: dto.body !== undefined ? dto.body : review.body,
    };
    const changed =
      next.rating !== review.rating ||
      next.title !== review.title ||
      next.body !== review.body;
    if (!changed) {
      const current = await this.prisma.storeReview.findUnique({
        where: { id: review.id },
        select: this.reviewSelect(),
      });
      if (!current) throw new NotFoundException('Review not found');
      return { review: this.toPublicReview(current) };
    }

    let updated;
    try {
      updated = await this.prisma.$transaction(async (tx) => {
        await tx.storeReviewRevision.create({
          data: {
            reviewId: review.id,
            rating: review.rating,
            title: review.title,
            body: review.body,
          },
        });
        return tx.storeReview.update({
          where: { id: review.id },
          data: {
            ...(dto.rating !== undefined ? { rating: dto.rating } : {}),
            ...(dto.title !== undefined ? { title: dto.title } : {}),
            ...(dto.body !== undefined ? { body: dto.body } : {}),
          },
          select: this.reviewSelect(),
        });
      });
    } catch (error) {
      // Concurrent delete between the ownership read and the update —
      // the record is gone, surface the same 404 as a missing review.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Review not found');
      }
      throw error;
    }
    return { review: this.toPublicReview(updated) };
  }

  /** DELETE /reviews/:id — the customer removes their own review. */
  async remove(userId: string, id: string) {
    const review = await this.prisma.storeReview.findUnique({
      where: { id },
      select: { id: true, customerId: true },
    });
    if (!review || review.customerId !== userId) {
      throw new NotFoundException('Review not found');
    }
    // Hard delete — reply/revisions/reports cascade; the freed
    // (storeId, customerId) pair lets the customer review again later.
    try {
      await this.prisma.storeReview.delete({ where: { id: review.id } });
    } catch (error) {
      // Lost a delete/delete or delete/edit race — the row is already
      // gone either way, answer the same 404 as a missing review.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Review not found');
      }
      throw error;
    }
    return { deleted: true };
  }

  /**
   * GET /reviews/store/:slug — public newest/highest-rated PUBLISHED
   * reviews with the vendor's reply inline. Same visibility rule as the
   * store profile: suspended vendors' stores answer 404.
   */
  async listForStore(
    slug: string,
    opts: { cursor?: string; limit?: number; sort?: ReviewSort } = {},
  ) {
    const store = await this.findPublicStore(slug);
    const sort: ReviewSort = opts.sort === 'highest' ? 'highest' : 'newest';
    const take = Math.min(Math.max(opts.limit ?? DEFAULT_LIMIT, 1), 50);
    const decoded = opts.cursor ? this.decodeReviewCursor(opts.cursor) : null;
    if (opts.cursor && !decoded) return { items: [], nextCursor: null };

    const rows = await this.prisma.storeReview.findMany({
      where: {
        storeId: store.id,
        status: 'PUBLISHED',
        ...(decoded ? { OR: this.cursorPredicate(sort, decoded) } : {}),
      },
      orderBy:
        sort === 'highest'
          ? [{ rating: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]
          : [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      select: this.reviewSelect(),
    });

    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;
    const last = page[page.length - 1];
    return {
      items: page.map((r) => this.toPublicReview(r)),
      nextCursor:
        hasMore && last ? this.encodeReviewCursor(last) : null,
    };
  }

  /**
   * GET /reviews/store/:slug/summary — average, total and per-star
   * distribution computed live from eligible (PUBLISHED) reviews. A
   * store with no reviews reports total 0 and a null average — the UI
   * renders "No reviews yet", never an invented zero-star rating.
   */
  async summaryForStore(slug: string) {
    const store = await this.findPublicStore(slug);
    return { summary: await this.aggregate(store.id) };
  }

  /**
   * GET /reviews/vendor?storeId — reviews for one of the caller's
   * stores. Vendors see the same PUBLISHED surface shoppers see —
   * moderation-hidden reviews are never exposed here either.
   */
  async listForVendor(
    userId: string,
    storeId: string,
    cursor?: string,
    limit = DEFAULT_LIMIT,
  ) {
    const store = await this.findOwnedStore(userId, storeId);
    const take = Math.min(Math.max(limit, 1), 50);
    const decoded = cursor ? this.decodeReviewCursor(cursor) : null;
    if (cursor && !decoded) return { items: [], nextCursor: null };

    const rows = await this.prisma.storeReview.findMany({
      where: {
        storeId: store.id,
        status: 'PUBLISHED',
        ...(decoded
          ? { OR: this.cursorPredicate('newest', decoded) }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      select: this.reviewSelect(),
    });

    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;
    const last = page[page.length - 1];
    return {
      items: page.map((r) => this.toPublicReview(r)),
      nextCursor:
        hasMore && last ? this.encodeReviewCursor(last) : null,
    };
  }

  /** GET /reviews/vendor/summary?storeId — aggregate for an owned store. */
  async summaryForVendor(userId: string, storeId: string) {
    const store = await this.findOwnedStore(userId, storeId);
    return { summary: await this.aggregate(store.id) };
  }

  /** POST /reviews/:id/replies — one public reply per review, owner only. */
  async createReply(userId: string, reviewId: string, dto: CreateReviewReplyDto) {
    const review = await this.prisma.storeReview.findUnique({
      where: { id: reviewId },
      select: {
        id: true,
        status: true,
        store: {
          select: {
            status: true,
            vendor: {
              select: { id: true, userId: true, status: true },
            },
          },
        },
      },
    });
    if (!review) throw new NotFoundException('Review not found');
    if (review.store.vendor.userId !== userId) {
      throw new ForbiddenException(
        'Only the store that received the review can reply',
      );
    }
    if (review.store.vendor.status !== VendorStatus.ACTIVE) {
      throw new ForbiddenException(
        'Your vendor account is not active — you cannot reply to reviews',
      );
    }
    if (review.store.status !== 'ACTIVE') {
      throw new ConflictException(
        'Replies are not allowed while the store is inactive',
      );
    }
    if (review.status !== 'PUBLISHED') {
      throw new ConflictException(
        'Replies are only allowed on published reviews',
      );
    }

    try {
      const reply = await this.prisma.reviewReply.create({
        data: {
          reviewId: review.id,
          vendorId: review.store.vendor.id,
          body: dto.body,
        },
        select: { id: true, body: true, createdAt: true, updatedAt: true },
      });
      return { reply: this.toReply(reply) };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('This review already has a reply');
      }
      throw error;
    }
  }

  /** PATCH /review-replies/:id — the owning ACTIVE vendor edits their reply. */
  async updateReply(userId: string, id: string, dto: UpdateReviewReplyDto) {
    const reply = await this.findReplyWithOwner(id);
    if (reply.review.store.vendor.userId !== userId) {
      throw new ForbiddenException(
        'Only the store that wrote the reply can edit it',
      );
    }
    if (reply.review.store.vendor.status !== VendorStatus.ACTIVE) {
      throw new ForbiddenException(
        'Your vendor account is not active — you cannot manage replies',
      );
    }
    const updated = await this.prisma.reviewReply.update({
      where: { id },
      data: { body: dto.body },
      select: { id: true, body: true, createdAt: true, updatedAt: true },
    });
    return { reply: this.toReply(updated) };
  }

  /** DELETE /review-replies/:id — the owning ACTIVE vendor removes their reply. */
  async removeReply(userId: string, id: string) {
    const reply = await this.findReplyWithOwner(id);
    if (reply.review.store.vendor.userId !== userId) {
      throw new ForbiddenException(
        'Only the store that wrote the reply can delete it',
      );
    }
    if (reply.review.store.vendor.status !== VendorStatus.ACTIVE) {
      throw new ForbiddenException(
        'Your vendor account is not active — you cannot manage replies',
      );
    }
    try {
      await this.prisma.reviewReply.delete({ where: { id } });
    } catch (error) {
      // Concurrent reply deletes — the row is already gone.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Reply not found');
      }
      throw error;
    }
    return { deleted: true };
  }

  /** POST /reviews/:id/report */
  async reportReview(userId: string, reviewId: string, dto: ReportReviewDto) {
    const review = await this.prisma.storeReview.findUnique({
      where: { id: reviewId },
      select: { id: true, customerId: true, status: true },
    });
    if (!review || review.status !== 'PUBLISHED') {
      throw new NotFoundException('Review not found');
    }
    if (review.customerId === userId) {
      throw new BadRequestException('You cannot report your own review');
    }
    return this.createReport(userId, { reviewId: review.id }, dto);
  }

  /** POST /review-replies/:id/report */
  async reportReply(userId: string, replyId: string, dto: ReportReviewDto) {
    const reply = await this.prisma.reviewReply.findUnique({
      where: { id: replyId },
      select: {
        id: true,
        vendor: { select: { userId: true } },
        review: { select: { status: true } },
      },
    });
    // Invisible targets report as missing — a reply on a hidden or
    // removed review accepts no new reports.
    if (!reply || reply.review.status !== 'PUBLISHED') {
      throw new NotFoundException('Reply not found');
    }
    if (reply.vendor.userId === userId) {
      throw new BadRequestException('You cannot report your own reply');
    }
    return this.createReport(userId, { replyId: reply.id }, dto);
  }

  // ─── internals ─────────────────────────────────────────────────────

  private async aggregate(storeId: string) {
    const grouped = await this.prisma.storeReview.groupBy({
      by: ['rating'],
      where: { storeId, status: 'PUBLISHED' },
      _count: { _all: true },
      _sum: { rating: true },
    });

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let total = 0;
    let stars = 0;
    for (const row of grouped) {
      distribution[row.rating as keyof typeof distribution] = row._count._all;
      total += row._count._all;
      stars += row._sum.rating ?? 0;
    }
    return {
      average: total === 0 ? null : Math.round((stars / total) * 10) / 10,
      total,
      distribution,
    };
  }

  private async createReport(
    userId: string,
    target: { reviewId?: string; replyId?: string },
    dto: ReportReviewDto,
  ) {
    const existing = await this.prisma.reviewReport.findFirst({
      where: {
        reporterId: userId,
        status: 'OPEN',
        ...(target.reviewId
          ? { reviewId: target.reviewId }
          : { replyId: target.replyId }),
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('You already reported this content');
    }
    try {
      const report = await this.prisma.reviewReport.create({
        data: {
          ...target,
          reporterId: userId,
          reason: dto.reason,
          details: dto.details ?? null,
        },
        select: { id: true, reason: true, status: true, createdAt: true },
      });
      return { report };
    } catch (error) {
      // The (target, reporter) unique index is the final authority —
      // concurrent duplicate reports lose the race into the same 409
      // the pre-check produces.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('You already reported this content');
      }
      throw error;
    }
  }

  /** Public store resolution — same rule as the storefront profile. */
  private async findPublicStore(slug: string) {
    const store = await this.prisma.store.findFirst({
      where: {
        slug,
        status: 'ACTIVE',
        vendor: { status: VendorStatus.ACTIVE },
      },
      select: { id: true },
    });
    if (!store) throw new NotFoundException('Store not found');
    return store;
  }

  /** Store owned by the caller's vendor — 404 on missing-or-foreign. */
  private async findOwnedStore(userId: string, storeId: string) {
    const store = await this.prisma.store.findFirst({
      where: { id: storeId, vendor: { userId } },
      select: { id: true },
    });
    if (!store) throw new NotFoundException('Store not found');
    return store;
  }

  private async findReplyWithOwner(id: string) {
    const reply = await this.prisma.reviewReply.findUnique({
      where: { id },
      select: {
        id: true,
        review: {
          select: {
            store: {
              select: { vendor: { select: { userId: true, status: true } } },
            },
          },
        },
      },
    });
    if (!reply) throw new NotFoundException('Reply not found');
    return reply;
  }

  private reviewSelect() {
    return {
      id: true,
      rating: true,
      title: true,
      body: true,
      createdAt: true,
      updatedAt: true,
      customer: {
        select: {
          username: true,
          displayName: true,
          firstName: true,
          lastName: true,
          avatarUrl: true,
        },
      },
      reply: {
        select: { id: true, body: true, createdAt: true, updatedAt: true },
      },
    } satisfies Prisma.StoreReviewSelect;
  }

  /**
   * Review cursor — carries (rating, createdAt, id) so the same opaque
   * token serves both orderings; the predicate picks the fields the
   * active sort actually compares.
   */
  private encodeReviewCursor(row: {
    id: string;
    rating: number;
    createdAt: Date;
  }) {
    return Buffer.from(
      `${row.rating}:${row.createdAt.getTime()}:${row.id}`,
      'utf8',
    ).toString('base64url');
  }

  private decodeReviewCursor(cursor: string) {
    const [rating, ms, id] = Buffer.from(cursor, 'base64url')
      .toString('utf8')
      .split(':');
    const createdAt = new Date(Number(ms));
    if (
      !/^\d+$/.test(rating ?? '') ||
      Number.isNaN(createdAt.getTime()) ||
      !id
    ) {
      return null;
    }
    return { rating: Number(rating), createdAt, id };
  }

  private cursorPredicate(
    sort: ReviewSort,
    c: { rating: number; createdAt: Date; id: string },
  ): Prisma.StoreReviewWhereInput[] {
    return sort === 'highest'
      ? [
          { rating: { lt: c.rating } },
          {
            rating: c.rating,
            OR: [
              { createdAt: { lt: c.createdAt } },
              { createdAt: c.createdAt, id: { lt: c.id } },
            ],
          },
        ]
      : [
          { createdAt: { lt: c.createdAt } },
          { createdAt: c.createdAt, id: { lt: c.id } },
        ];
  }

  /**
   * Public shape — reviewer is a public name/handle, never the account
   * email or private internals. Ratings are customer-submitted: no
   * verification claim is emitted.
   */
  private toPublicReview(row: {
    id: string;
    rating: number;
    title: string | null;
    body: string | null;
    createdAt: Date;
    updatedAt: Date;
    customer: {
      username: string | null;
      displayName: string | null;
      firstName: string;
      lastName: string;
      avatarUrl: string | null;
    };
    reply: {
      id: string;
      body: string;
      createdAt: Date;
      updatedAt: Date;
    } | null;
  }) {
    return {
      id: row.id,
      rating: row.rating,
      title: row.title,
      body: row.body,
      createdAt: row.createdAt,
      edited: row.updatedAt.getTime() !== row.createdAt.getTime(),
      customer: {
        name:
          row.customer.displayName ||
          row.customer.username ||
          `${row.customer.firstName} ${row.customer.lastName}`.trim(),
        avatarUrl: row.customer.avatarUrl,
      },
      reply: row.reply ? this.toReply(row.reply) : null,
    };
  }

  /** Reply public shape — same field contract everywhere it surfaces. */
  private toReply(row: {
    id: string;
    body: string;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: row.id,
      body: row.body,
      createdAt: row.createdAt,
      edited: row.updatedAt.getTime() !== row.createdAt.getTime(),
    };
  }
}
