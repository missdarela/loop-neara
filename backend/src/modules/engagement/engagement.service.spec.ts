import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CommentsService } from './comments.service';
import { NotificationsService } from './notifications.service';
import { ReactionsService } from './reactions.service';
import { SavesService } from './saves.service';
import { EngagementTargets } from './engagement-targets';

/**
 * Unit tests for the engagement module — reactions (5 types, replace,
 * remove, dedupe), comments (create/reply/edit/delete/like/pin/report),
 * saves and notifications. Prisma is mocked; services are tested
 * through their public methods.
 */

function makePrisma() {
  return {
    reaction: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
      groupBy: jest.fn(),
    },
    comment: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    commentLike: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    commentReport: { upsert: jest.fn(), findUnique: jest.fn() },
    savedItem: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    notification: {
      create: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    listing: { findUnique: jest.fn(), update: jest.fn() },
    creatorPost: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    userBlock: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  };
}

/** Transaction mock that passes the same stub as tx. */
function txPassThrough(prisma: object) {
  (prisma as { $transaction: jest.Mock }).$transaction = jest.fn(
    async (fn: (tx: object) => unknown) => fn(prisma),
  );
}

const mockTargets = { resolve: jest.fn(), ownerOf: jest.fn(), assertNotBlocked: jest.fn() };
const mockNotifications = { notify: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
});

// ─── ReactionsService ──────────────────────────────────────────────────

describe('ReactionsService', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: ReactionsService;

  beforeEach(() => {
    prisma = makePrisma();
    txPassThrough(prisma);
    service = new ReactionsService(
      prisma as unknown as PrismaService,
      mockTargets as unknown as EngagementTargets,
      mockNotifications as unknown as NotificationsService,
    );
    mockTargets.resolve.mockResolvedValue({ id: 'post-1', ownerId: 'creator-owner-1' });
    mockTargets.assertNotBlocked.mockResolvedValue(undefined);
    prisma.reaction.findFirst.mockResolvedValue(null);
    prisma.savedItem.findFirst.mockResolvedValue(null);
    prisma.reaction.groupBy.mockResolvedValue([]);
    prisma.creatorPost.findUnique.mockResolvedValue({ commentCount: 0 });
  });

  it('creates each of the five reaction types on a creator post', async () => {
    prisma.reaction.findUnique.mockResolvedValue(null);
    prisma.reaction.create.mockResolvedValue({});
    for (const type of ['LOVE', 'BUYING', 'FIRE', 'SLAY', 'PERFECT'] as const) {
      await service.set('user-1', 'creator_post', 'post-1', type);
    }
    expect(prisma.reaction.create).toHaveBeenCalledTimes(5);
    expect(mockNotifications.notify).toHaveBeenCalledTimes(5);
  });

  it('creates a reaction on a listing', async () => {
    mockTargets.resolve.mockResolvedValue({ id: 'listing-1', ownerId: 'owner-1' });
    prisma.reaction.findUnique.mockResolvedValue(null);
    prisma.reaction.create.mockResolvedValue({});
    await service.set('user-1', 'listing', 'listing-1', 'BUYING');
    expect(prisma.reaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ listingId: 'listing-1', type: 'BUYING' }),
      }),
    );
    expect(prisma.listing.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { reactionCount: { increment: 1 } } }),
    );
  });

  it('replaces the existing reaction without touching the count', async () => {
    // Create-first: a P2002 on the (userId, target) unique means the
    // row already exists — the service falls back to update.
    prisma.reaction.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    prisma.reaction.update.mockResolvedValue({});
    await service.set('user-1', 'creator_post', 'post-1', 'FIRE');
    expect(prisma.reaction.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { type: 'FIRE' } }),
    );
    expect(prisma.creatorPost.update).not.toHaveBeenCalled();
    // Type replacement must not notify again.
    expect(mockNotifications.notify).not.toHaveBeenCalled();
  });

  it('removes a reaction and decrements the counter', async () => {
    prisma.reaction.deleteMany.mockResolvedValue({ count: 1 });
    await service.remove('user-1', 'creator_post', 'post-1');
    expect(prisma.creatorPost.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { reactionCount: { increment: -1 } } }),
    );
  });

  it('does not decrement when no reaction existed', async () => {
    prisma.reaction.deleteMany.mockResolvedValue({ count: 0 });
    await service.remove('user-1', 'creator_post', 'post-1');
    expect(prisma.creatorPost.update).not.toHaveBeenCalled();
  });

  it('rejects engagement with a blocked pair', async () => {
    mockTargets.assertNotBlocked.mockRejectedValue(new ForbiddenException());
    await expect(
      service.set('user-1', 'creator_post', 'post-1', 'LOVE'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('summary returns counts and viewer state', async () => {
    prisma.reaction.groupBy.mockResolvedValue([
      { type: 'LOVE', _count: { _all: 3 } },
      { type: 'FIRE', _count: { _all: 1 } },
    ]);
    prisma.reaction.findFirst.mockResolvedValue({ type: 'LOVE' });
    prisma.savedItem.findFirst.mockResolvedValue({ id: 's-1' });
    prisma.creatorPost.findUnique.mockResolvedValue({ commentCount: 7 });
    const res = await service.summary('user-1', 'creator_post', 'post-1');
    expect(res).toEqual({
      total: 4,
      byType: { LOVE: 3, FIRE: 1 },
      commentCount: 7,
      viewer: { reaction: 'LOVE', saved: true },
    });
  });

  it('anonymous summary has no viewer state', async () => {
    const res = await service.summary(null, 'creator_post', 'post-1');
    expect(res.viewer).toBeNull();
  });
});

// ─── CommentsService ───────────────────────────────────────────────────

describe('CommentsService', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: CommentsService;

  const baseComment = {
    id: 'c-1',
    body: 'Nice!',
    authorId: 'user-1',
    creatorPostId: 'post-1',
    listingId: null,
    parentId: null,
    likeCount: 0,
    replyCount: 0,
    pinnedSlot: null,
    editedAt: null,
    deletedAt: null,
    createdAt: new Date(),
    author: {
      username: 'alice',
      displayName: 'Alice',
      firstName: 'Alice',
      lastName: 'A',
      avatarUrl: null,
    },
  };

  beforeEach(() => {
    prisma = makePrisma();
    txPassThrough(prisma);
    service = new CommentsService(
      prisma as unknown as PrismaService,
      mockTargets as unknown as EngagementTargets,
      mockNotifications as unknown as NotificationsService,
    );
    mockTargets.resolve.mockResolvedValue({ id: 'post-1', ownerId: 'creator-owner-1' });
    mockTargets.assertNotBlocked.mockResolvedValue(undefined);
  });

  it('creates a top-level comment and bumps commentCount', async () => {
    prisma.comment.create.mockResolvedValue(baseComment);
    const res = await service.create('user-1', {
      targetType: 'creator_post',
      targetId: 'post-1',
      body: 'Nice!',
    });
    expect(res.comment.body).toBe('Nice!');
    expect(prisma.creatorPost.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { commentCount: { increment: 1 } } }),
    );
    expect(mockNotifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'COMMENT', recipientId: 'creator-owner-1' }),
      expect.anything(), // tx client — notification is atomic with the write
    );
  });

  it('rejects commenting when the pair is blocked — no comment row', async () => {
    mockTargets.assertNotBlocked.mockRejectedValue(
      new ForbiddenException('This action is unavailable for this user'),
    );
    await expect(
      service.create('user-1', {
        targetType: 'creator_post',
        targetId: 'post-1',
        body: 'Nice!',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.comment.create).not.toHaveBeenCalled();
  });

  it('creates a reply, bumps replyCount, notifies parent author', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      id: 'c-parent',
      parentId: null,
      deletedAt: null,
      authorId: 'other-user',
      creatorPostId: 'post-1',
      listingId: null,
    });
    prisma.comment.create.mockResolvedValue({
      ...baseComment,
      id: 'c-reply',
      parentId: 'c-parent',
    });
    await service.create('user-1', {
      targetType: 'creator_post',
      targetId: 'post-1',
      body: 'thanks!',
      parentId: 'c-parent',
    });
    expect(prisma.comment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'c-parent' },
        data: { replyCount: { increment: 1 } },
      }),
    );
    expect(mockNotifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'COMMENT_REPLY',
        recipientId: 'other-user',
      }),
      expect.anything(),
    );
  });

  it('rejects replies to deleted comments', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      id: 'c-parent',
      parentId: null,
      deletedAt: new Date(),
      authorId: 'other-user',
      creatorPostId: 'post-1',
      listingId: null,
    });
    await expect(
      service.create('user-1', {
        targetType: 'creator_post',
        targetId: 'post-1',
        body: 'x',
        parentId: 'c-parent',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects replies to replies (one level only)', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      id: 'c-reply',
      parentId: 'c-parent',
      deletedAt: null,
      authorId: 'other-user',
      creatorPostId: 'post-1',
      listingId: null,
    });
    await expect(
      service.create('user-1', {
        targetType: 'creator_post',
        targetId: 'post-1',
        body: 'x',
        parentId: 'c-reply',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects replies to a comment on a different target', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      id: 'c-other',
      parentId: null,
      deletedAt: null,
      authorId: 'other-user',
      creatorPostId: 'post-2',
      listingId: null,
    });
    await expect(
      service.create('user-1', {
        targetType: 'creator_post',
        targetId: 'post-1',
        body: 'x',
        parentId: 'c-other',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('lets the author edit their comment', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      authorId: 'user-1',
      deletedAt: null,
    });
    prisma.comment.update.mockResolvedValue({ ...baseComment, editedAt: new Date() });
    const res = await service.update('user-1', 'c-1', { body: 'edited' });
    expect(res.comment.edited).toBe(true);
  });

  it('blocks editing someone else\'s comment', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      authorId: 'someone-else',
      deletedAt: null,
    });
    await expect(
      service.update('user-1', 'c-1', { body: 'x' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('soft-deletes own comment and decrements commentCount', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      authorId: 'user-1',
      deletedAt: null,
      pinnedSlot: 1,
      creatorPostId: 'post-1',
      listingId: null,
    });
    mockTargets.ownerOf.mockResolvedValue('creator-owner-1');
    prisma.comment.updateMany.mockResolvedValue({ count: 1 });
    await service.remove('user-1', 'c-1');
    // Conditional update — the row only flips when still live, so a
    // concurrent delete can never double-decrement the counter.
    expect(prisma.comment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'c-1', deletedAt: null },
        data: expect.objectContaining({ deletedAt: expect.any(Date), pinnedSlot: null }),
      }),
    );
    expect(prisma.creatorPost.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { commentCount: { decrement: 1 } } }),
    );
  });

  it('concurrent/repeat delete does not double-decrement commentCount', async () => {
    // Regression for the audit race: the second delete finds the row
    // already deleted → updateMany matches 0 rows → no decrement.
    prisma.comment.findUnique.mockResolvedValue({
      authorId: 'user-1',
      deletedAt: null,
      pinnedSlot: null,
      creatorPostId: 'post-1',
      listingId: null,
    });
    mockTargets.ownerOf.mockResolvedValue('creator-owner-1');
    prisma.comment.updateMany.mockResolvedValue({ count: 0 });
    const res = await service.remove('user-1', 'c-1');
    expect(res.deleted).toBe(true);
    expect(prisma.creatorPost.update).not.toHaveBeenCalled();
  });

  it('lets the content owner delete someone else\'s comment', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      authorId: 'someone-else',
      deletedAt: null,
      pinnedSlot: null,
      creatorPostId: 'post-1',
      listingId: null,
    });
    mockTargets.ownerOf.mockResolvedValue('creator-owner-1');
    prisma.comment.updateMany.mockResolvedValue({ count: 1 });
    const res = await service.remove('creator-owner-1', 'c-1');
    expect(res.deleted).toBe(true);
  });

  it('rejects deletion by a random user', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      authorId: 'someone-else',
      deletedAt: null,
      pinnedSlot: null,
      creatorPostId: 'post-1',
      listingId: null,
    });
    mockTargets.ownerOf.mockResolvedValue('creator-owner-1');
    await expect(service.remove('random-user', 'c-1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('likes a comment once — repeat like is idempotent', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      authorId: 'other-user',
      deletedAt: null,
    });
    prisma.commentLike.findUnique.mockResolvedValue(null);
    await service.like('user-1', 'c-1');
    expect(prisma.commentLike.create).toHaveBeenCalledTimes(1);
    expect(prisma.comment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { likeCount: { increment: 1 } } }),
    );

    // Repeat/concurrent like: create hits the (commentId, userId)
    // unique → P2002 → idempotent return, no counter bump, no re-notify.
    jest.clearAllMocks();
    prisma.comment.findUnique.mockResolvedValue({
      authorId: 'other-user',
      deletedAt: null,
    });
    prisma.commentLike.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const res = await service.like('user-1', 'c-1');
    expect(res.liked).toBe(true);
    expect(prisma.comment.update).not.toHaveBeenCalled();
    expect(mockNotifications.notify).not.toHaveBeenCalled();
  });

  it('unlike decrements only when a like existed', async () => {
    prisma.commentLike.deleteMany.mockResolvedValue({ count: 0 });
    await service.unlike('user-1', 'c-1');
    expect(prisma.comment.update).not.toHaveBeenCalled();
  });

  it('content owner pins a comment into the lowest free slot', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      parentId: null,
      deletedAt: null,
      pinnedSlot: null,
      creatorPostId: 'post-1',
      listingId: null,
    });
    mockTargets.resolve.mockResolvedValue({ id: 'post-1', ownerId: 'creator-owner-1' });
    prisma.comment.findMany.mockResolvedValue([{ pinnedSlot: 1 }]);
    prisma.comment.update.mockResolvedValue({});
    const res = await service.pin('creator-owner-1', 'c-1');
    expect(res.pinned).toBe(true);
    expect(prisma.comment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { pinnedSlot: 2 } }),
    );
  });

  it('rejects a fourth pin — max three', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      parentId: null,
      deletedAt: null,
      pinnedSlot: null,
      creatorPostId: 'post-1',
      listingId: null,
    });
    mockTargets.resolve.mockResolvedValue({ id: 'post-1', ownerId: 'creator-owner-1' });
    prisma.comment.findMany.mockResolvedValue([
      { pinnedSlot: 1 },
      { pinnedSlot: 2 },
      { pinnedSlot: 3 },
    ]);
    await expect(service.pin('creator-owner-1', 'c-1')).rejects.toThrow(
      ConflictException,
    );
  });

  it('rejects pinning a reply', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      parentId: 'c-parent',
      deletedAt: null,
      pinnedSlot: null,
      creatorPostId: 'post-1',
      listingId: null,
    });
    await expect(service.pin('creator-owner-1', 'c-1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects pinning by a non-owner', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      parentId: null,
      deletedAt: null,
      pinnedSlot: null,
      creatorPostId: 'post-1',
      listingId: null,
    });
    mockTargets.resolve.mockResolvedValue({ id: 'post-1', ownerId: 'creator-owner-1' });
    await expect(service.pin('random-user', 'c-1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('retries pin on a slot race (P2002) then succeeds', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      parentId: null,
      deletedAt: null,
      pinnedSlot: null,
      creatorPostId: 'post-1',
      listingId: null,
    });
    mockTargets.resolve.mockResolvedValue({ id: 'post-1', ownerId: 'creator-owner-1' });
    prisma.comment.findMany
      .mockResolvedValueOnce([{ pinnedSlot: 1 }])
      .mockResolvedValueOnce([{ pinnedSlot: 1 }, { pinnedSlot: 2 }]);
    prisma.comment.update
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: '6',
        }),
      )
      .mockResolvedValueOnce({});
    const res = await service.pin('creator-owner-1', 'c-1');
    expect(res.pinned).toBe(true);
    expect(prisma.comment.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { pinnedSlot: 3 } }),
    );
  });

  it('reports a comment idempotently (upsert)', async () => {
    prisma.comment.findUnique.mockResolvedValue({ id: 'c-1', deletedAt: null });
    await service.report('user-2', 'c-1', { reason: 'SPAM' });
    expect(prisma.commentReport.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          commentId_reporterId: { commentId: 'c-1', reporterId: 'user-2' },
        },
      }),
    );
  });

  it('lists top-level comments with pinned first on page 1', async () => {
    prisma.comment.findMany
      .mockResolvedValueOnce([{ ...baseComment, id: 'pinned-1', pinnedSlot: 1 }])
      .mockResolvedValueOnce([baseComment]);
    prisma.commentLike.findMany.mockResolvedValue([]);
    const res = await service.list(null, 'creator_post', 'post-1', 'top');
    expect(res.comments[0].id).toBe('pinned-1');
    expect(res.comments[0].pinned).toBe(true);
    expect(res.comments[1].id).toBe('c-1');
  });

  it('maps deleted comments to placeholders', async () => {
    prisma.comment.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { ...baseComment, deletedAt: new Date(), body: 'gone' },
      ]);
    prisma.commentLike.findMany.mockResolvedValue([]);
    const res = await service.list(null, 'creator_post', 'post-1', 'newest');
    expect(res.comments[0].deleted).toBe(true);
    expect(res.comments[0].body).toBeNull();
    expect(res.comments[0].author).toBeNull();
  });
});

// ─── SavesService ──────────────────────────────────────────────────────

describe('SavesService', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: SavesService;

  beforeEach(() => {
    prisma = makePrisma();
    txPassThrough(prisma);
    service = new SavesService(
      prisma as unknown as PrismaService,
      mockTargets as unknown as EngagementTargets,
    );
    mockTargets.resolve.mockResolvedValue({ id: 'listing-1', ownerId: 'owner-1' });
  });

  it('saves a listing idempotently (upsert)', async () => {
    const res = await service.save('user-1', 'listing', 'listing-1');
    expect(res.saved).toBe(true);
    expect(prisma.savedItem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_listingId: { userId: 'user-1', listingId: 'listing-1' },
        },
      }),
    );
  });

  it('saves a creator post', async () => {
    mockTargets.resolve.mockResolvedValue({ id: 'post-1', ownerId: 'c' });
    await service.save('user-1', 'creator_post', 'post-1');
    expect(prisma.savedItem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ creatorPostId: 'post-1' }),
      }),
    );
  });

  it('unsave is idempotent', async () => {
    prisma.savedItem.deleteMany.mockResolvedValue({ count: 0 });
    const res = await service.unsave('user-1', 'listing', 'listing-1');
    expect(res.saved).toBe(false);
  });
});

// ─── NotificationsService ──────────────────────────────────────────────

describe('NotificationsService', () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: NotificationsService;

  beforeEach(() => {
    prisma = makePrisma();
    txPassThrough(prisma);
    service = new NotificationsService(prisma as unknown as PrismaService);
  });

  it('never notifies the actor about their own action', async () => {
    await service.notify({
      recipientId: 'user-1',
      actorId: 'user-1',
      type: 'REACTION',
      dedupeKey: 'k1',
    });
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  it('swallows duplicate dedupe keys (P2002) — no double notify', async () => {
    prisma.notification.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: '6',
      }),
    );
    await expect(
      service.notify({
        recipientId: 'owner-1',
        actorId: 'user-1',
        type: 'REACTION',
        dedupeKey: 'reaction:user-1:listing:listing-1',
      }),
    ).resolves.toBeUndefined();
  });

  it('unreadCount only counts unread', async () => {
    prisma.notification.count.mockResolvedValue(4);
    const res = await service.unreadCount('user-1');
    expect(res.unread).toBe(4);
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { recipientId: 'user-1', readAt: null },
    });
  });

  it('markRead is recipient-scoped', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 1 });
    await service.markRead('user-1', 'n-1');
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { id: 'n-1', recipientId: 'user-1', readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });

  it('markAllRead clears the badge', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 3 });
    const res = await service.markAllRead('user-1');
    expect(res.updated).toBe(3);
  });

  it('maps a follow notification to the actor\'s creator profile', async () => {
    prisma.notification.findMany.mockResolvedValue([
      {
        id: 'n-1',
        type: 'CREATOR_FOLLOW',
        reactionType: null,
        readAt: null,
        createdAt: new Date(),
        actor: {
          username: 'fan1',
          displayName: 'Fan',
          firstName: 'Fan',
          lastName: 'One',
          avatarUrl: null,
          creatorProfile: { id: 'cp-1' },
        },
        creatorPost: null,
        listing: null,
        comment: null,
      },
    ]);
    const res = await service.list('user-1');
    expect(res.items[0].target).toEqual({
      kind: 'creator_profile',
      url: '/creators/fan1',
    });
  });

  it('maps a comment notification to the post permalink and null for deleted targets', async () => {
    prisma.notification.findMany.mockResolvedValue([
      {
        id: 'n-2',
        type: 'COMMENT',
        reactionType: null,
        readAt: null,
        createdAt: new Date(),
        actor: {
          username: 'bob',
          displayName: null,
          firstName: 'Bob',
          lastName: 'B',
          avatarUrl: null,
          creatorProfile: null,
        },
        creatorPost: null,
        listing: null,
        comment: {
          id: 'c-1',
          creatorPostId: 'p-1',
          listingId: null,
          creatorPost: { id: 'p-1', creator: { user: { username: 'alice' } } },
          listing: null,
        },
      },
      {
        id: 'n-3',
        type: 'REACTION',
        reactionType: 'LOVE',
        readAt: null,
        createdAt: new Date(),
        actor: {
          username: 'bob',
          displayName: null,
          firstName: 'Bob',
          lastName: 'B',
          avatarUrl: null,
          creatorProfile: null,
        },
        creatorPost: null, // deleted → SetNull
        listing: null,
        comment: null,
      },
    ]);
    const res = await service.list('user-1');
    expect(res.items[0].target).toEqual({
      kind: 'creator_post',
      url: '/creators/alice/posts/p-1',
    });
    expect(res.items[1].target).toBeNull(); // deleted content — safe
  });
});

// ─── module wiring ─────────────────────────────────────────────────────

describe('Engagement module wiring', () => {
  it('all providers compile in a testing module', async () => {
    const prisma = makePrisma();
    const testingModule: TestingModule = await Test.createTestingModule({
      providers: [
        ReactionsService,
        CommentsService,
        SavesService,
        NotificationsService,
        EngagementTargets,
        {
          provide: PrismaService,
          useValue: prisma as unknown as PrismaService,
        },
      ],
    }).compile();
    expect(testingModule.get(ReactionsService)).toBeDefined();
    expect(testingModule.get(CommentsService)).toBeDefined();
    expect(testingModule.get(SavesService)).toBeDefined();
    expect(testingModule.get(NotificationsService)).toBeDefined();
  });
});
