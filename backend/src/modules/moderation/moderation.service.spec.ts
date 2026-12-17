import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ModerationService } from './moderation.service';

const tx = {
  commentReport: { update: jest.fn() },
  reviewReport: { update: jest.fn() },
  messageReport: { update: jest.fn() },
  contentReport: { update: jest.fn(), findUnique: jest.fn() },
  moderationAction: { create: jest.fn() },
  moderationAppeal: { update: jest.fn(), findUnique: jest.fn() },
  listing: { findUnique: jest.fn(), update: jest.fn() },
  creatorPost: { findUnique: jest.fn(), update: jest.fn() },
  storeReview: { findUnique: jest.fn(), update: jest.fn() },
  comment: { findUnique: jest.fn(), update: jest.fn() },
  store: { findUnique: jest.fn(), update: jest.fn() },
  vendor: { findUnique: jest.fn(), update: jest.fn() },
  user: { findUnique: jest.fn(), update: jest.fn() },
};

const prisma = {
  ...tx,
  $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  commentReport: { ...tx.commentReport, findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  reviewReport: { ...tx.reviewReport, findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  messageReport: { ...tx.messageReport, findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  contentReport: {
    ...tx.contentReport,
    findMany: jest.fn(),
    count: jest.fn(),
  },
  moderationAction: {
    ...tx.moderationAction,
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
  },
  moderationAppeal: {
    ...tx.moderationAppeal,
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    count: jest.fn(),
  },
  listing: { ...tx.listing, findMany: jest.fn() },
  creatorPost: { ...tx.creatorPost, findMany: jest.fn() },
  store: { ...tx.store, findMany: jest.fn() },
  user: { ...tx.user, findMany: jest.fn() },
};

const service = new ModerationService(prisma as never);

beforeEach(() => jest.clearAllMocks());

describe('listReports', () => {
  it('returns an empty merged queue when no reports exist', async () => {
    for (const m of [
      prisma.commentReport,
      prisma.reviewReport,
      prisma.messageReport,
      prisma.contentReport,
    ]) {
      m.findMany.mockResolvedValue([]);
    }
    const res = await service.listReports({});
    expect(res.items).toEqual([]);
    expect(res.total).toBe(0);
  });

  it('maps comment reports into queue items with severity', async () => {
    prisma.commentReport.findMany.mockResolvedValue([
      {
        id: 'cr-1',
        commentId: 'c-1',
        reason: 'HARASSMENT',
        description: 'abusive',
        status: 'OPEN',
        createdAt: new Date('2026-01-01'),
        reporter: { id: 'u-1', username: 'rep', displayName: 'Rep' },
        comment: {
          id: 'c-1',
          body: 'bad comment',
          deletedAt: null,
          authorId: 'author-1',
          creatorPostId: null,
          listingId: 'l-1',
        },
      },
    ]);
    prisma.reviewReport.findMany.mockResolvedValue([]);
    prisma.messageReport.findMany.mockResolvedValue([]);
    prisma.contentReport.findMany.mockResolvedValue([]);

    const res = await service.listReports({ type: 'COMMENT' });
    expect(res.items).toHaveLength(1);
    expect(res.items[0].severity).toBe('HIGH');
    expect(res.items[0].reportedUserId).toBe('author-1');
    // Other sources must not be queried when type=COMMENT.
    expect(prisma.reviewReport.findMany).not.toHaveBeenCalled();
  });
});

describe('decideReport', () => {
  it('resolves a comment report and writes an audit action', async () => {
    prisma.commentReport.findUnique.mockResolvedValue({
      id: 'cr-1',
      commentId: 'c-1',
    });
    tx.commentReport.update.mockResolvedValue({ id: 'cr-1', status: 'RESOLVED' });
    tx.moderationAction.create.mockResolvedValue({ id: 'ma-1' });

    const res = await service.decideReport('admin-1', 'COMMENT', 'cr-1', 'RESOLVED', {});
    expect(tx.commentReport.update).toHaveBeenCalledWith({
      where: { id: 'cr-1' },
      data: { status: 'RESOLVED' },
    });
    expect(tx.moderationAction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          moderatorId: 'admin-1',
          actionType: 'REPORT_RESOLVED',
          targetType: 'COMMENT',
          targetId: 'c-1',
          sourceReportId: 'cr-1',
        }),
      }),
    );
    expect(res.action.id).toBe('ma-1');
  });

  it('404s an unknown report', async () => {
    prisma.commentReport.findUnique.mockResolvedValue(null);
    await expect(
      service.decideReport('admin-1', 'COMMENT', 'nope', 'RESOLVED', {}),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('applyAction', () => {
  it('suspends a user and records previousState', async () => {
    tx.user.findUnique.mockResolvedValue({ suspendedAt: null, deletedAt: null });
    tx.user.update.mockResolvedValue({});
    tx.moderationAction.create.mockResolvedValue({ id: 'ma-2' });

    const res = await service.applyAction('admin-1', {
      actionType: 'USER_SUSPENDED',
      targetType: 'USER',
      targetId: 'user-9',
      reason: 'Repeated harassment',
    });
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ suspendedAt: expect.any(Date) }),
      }),
    );
    expect(res.previousState).toBe('ACTIVE');
    expect(tx.moderationAction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ actionType: 'USER_SUSPENDED' }),
      }),
    );
  });

  it('rejects an action/target mismatch', async () => {
    await expect(
      service.applyAction('admin-1', {
        actionType: 'USER_SUSPENDED',
        targetType: 'LISTING',
        targetId: 'l-1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('archives a published listing', async () => {
    tx.listing.findUnique.mockResolvedValue({ status: 'PUBLISHED' });
    tx.listing.update.mockResolvedValue({});
    tx.moderationAction.create.mockResolvedValue({ id: 'ma-3' });

    const res = await service.applyAction('admin-1', {
      actionType: 'CONTENT_ARCHIVED',
      targetType: 'LISTING',
      targetId: 'l-1',
    });
    expect(tx.listing.update).toHaveBeenCalledWith({
      where: { id: 'l-1' },
      data: { status: 'ARCHIVED' },
    });
    expect(res.previousState).toBe('PUBLISHED');
  });

  it('hides a published review', async () => {
    tx.storeReview.findUnique.mockResolvedValue({ status: 'PUBLISHED' });
    tx.storeReview.update.mockResolvedValue({});
    tx.moderationAction.create.mockResolvedValue({ id: 'ma-4' });

    await service.applyAction('admin-1', {
      actionType: 'REVIEW_HIDDEN',
      targetType: 'REVIEW',
      targetId: 'rev-1',
    });
    expect(tx.storeReview.update).toHaveBeenCalledWith({
      where: { id: 'rev-1' },
      data: { status: 'HIDDEN' },
    });
  });
});

describe('appeals', () => {
  it('lets a suspended user file a general appeal', async () => {
    prisma.user.findUnique.mockResolvedValue({ suspendedAt: new Date() });
    prisma.moderationAppeal.findFirst.mockResolvedValue(null);
    prisma.moderationAppeal.create.mockResolvedValue({
      id: 'ap-1',
      status: 'PENDING',
      createdAt: new Date(),
    });

    const res = await service.createAppeal('user-9', { reason: 'I was wronged' });
    expect(res.appeal.id).toBe('ap-1');
    expect(prisma.moderationAppeal.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'user-9', actionId: null }),
      }),
    );
  });

  it('rejects a general appeal from an unsuspended user', async () => {
    prisma.user.findUnique.mockResolvedValue({ suspendedAt: null });
    await expect(
      service.createAppeal('user-9', { reason: 'please' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('403s an appeal against another user\'s action', async () => {
    prisma.moderationAction.findUnique.mockResolvedValue({
      id: 'ma-1',
      targetType: 'USER',
      targetId: 'someone-else',
    });
    await expect(
      service.createAppeal('user-9', { actionId: 'ma-1', reason: 'not mine' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('granted appeal reverses a user suspension', async () => {
    prisma.moderationAppeal.findUnique.mockResolvedValue({
      id: 'ap-1',
      userId: 'user-9',
      status: 'PENDING',
      action: {
        id: 'ma-1',
        actionType: 'USER_SUSPENDED',
        targetType: 'USER',
        targetId: 'user-9',
        previousState: 'ACTIVE',
      },
    });
    tx.moderationAppeal.update.mockResolvedValue({ id: 'ap-1', status: 'GRANTED' });
    tx.user.update.mockResolvedValue({});
    tx.moderationAction.create.mockResolvedValue({ id: 'ma-9' });

    await service.decideAppeal('admin-1', 'ap-1', { decision: 'GRANTED' });
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { suspendedAt: null, suspensionReason: null },
      }),
    );
    expect(tx.moderationAction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ actionType: 'USER_UNSUSPENDED' }),
      }),
    );
  });

  it('granted general appeal lifts an active suspension', async () => {
    prisma.moderationAppeal.findUnique.mockResolvedValue({
      id: 'ap-2',
      userId: 'user-9',
      status: 'PENDING',
      action: null,
    });
    prisma.user.findUnique.mockResolvedValue({ suspendedAt: new Date() });
    tx.moderationAppeal.update.mockResolvedValue({ id: 'ap-2', status: 'GRANTED' });
    tx.user.update.mockResolvedValue({});
    tx.moderationAction.create.mockResolvedValue({ id: 'ma-10' });

    await service.decideAppeal('admin-1', 'ap-2', { decision: 'GRANTED' });
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { suspendedAt: null, suspensionReason: null },
      }),
    );
    expect(tx.moderationAction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ actionType: 'USER_UNSUSPENDED' }),
      }),
    );
  });

  it('granted general appeal is a no-op when the user is not suspended', async () => {
    prisma.moderationAppeal.findUnique.mockResolvedValue({
      id: 'ap-3',
      userId: 'user-9',
      status: 'PENDING',
      action: null,
    });
    prisma.user.findUnique.mockResolvedValue({ suspendedAt: null });
    tx.moderationAppeal.update.mockResolvedValue({ id: 'ap-3', status: 'GRANTED' });

    await service.decideAppeal('admin-1', 'ap-3', { decision: 'GRANTED' });
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.moderationAction.create).not.toHaveBeenCalled();
  });

  it('409s deciding an already-decided appeal', async () => {
    prisma.moderationAppeal.findUnique.mockResolvedValue({
      id: 'ap-1',
      status: 'DENIED',
      action: null,
    });
    await expect(
      service.decideAppeal('admin-1', 'ap-1', { decision: 'GRANTED' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
