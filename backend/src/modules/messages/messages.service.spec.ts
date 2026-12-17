import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { VendorStatus } from '@prisma/client';
import { MessagesService } from './messages.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Unit tests for MessagesService — Batch 1 FYND messaging.
 *
 * Covers: conversation start/reuse, duplicate prevention, self-message
 * rejection, block enforcement, participant authorization, message
 * validation, read tracking, unread counts, reporting, blocking.
 */
describe('MessagesService', () => {
  let service: MessagesService;

  const SHOPPER = 'user-shopper';
  const VENDOR_USER = 'user-vendor';
  const OTHER_USER = 'user-other';
  const STORE_ID = 'store-1';
  const LISTING_ID = 'listing-1';
  const CONV_ID = 'conv-1';

  const mockPrisma = {
    conversation: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    conversationParticipant: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    message: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
    },
    messageReport: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    userBlock: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    user: { findUnique: jest.fn() },
    store: { findUnique: jest.fn() },
    listing: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };

  const activeStore = {
    id: STORE_ID,
    messagingEnabled: true,
    vendor: { userId: VENDOR_USER, status: VendorStatus.ACTIVE },
  };

  const listingWithStore = {
    id: LISTING_ID,
    storeId: STORE_ID,
    store: {
      id: STORE_ID,
      messagingEnabled: true,
      vendor: { userId: VENDOR_USER, status: VendorStatus.ACTIVE },
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
    jest.clearAllMocks();

    mockPrisma.$transaction.mockImplementation((arg: unknown) => {
      if (Array.isArray(arg)) return Promise.all(arg);
      return (arg as (tx: typeof mockPrisma) => Promise<unknown>)(mockPrisma);
    });
    mockPrisma.userBlock.findFirst.mockResolvedValue(null);
    mockPrisma.store.findUnique.mockResolvedValue(activeStore);
    mockPrisma.listing.findUnique.mockResolvedValue(listingWithStore);
    mockPrisma.conversationParticipant.findUnique.mockResolvedValue({
      id: 'part-1',
      lastReadAt: null,
    });
    mockPrisma.conversationParticipant.findFirst.mockResolvedValue({
      userId: VENDOR_USER,
    });
    mockPrisma.message.count.mockResolvedValue(0);
  });

  // ═══════════════════════════════════════════════════════════════
  // startConversation
  // ═══════════════════════════════════════════════════════════════

  describe('startConversation', () => {
    it('requires storeId or listingId', async () => {
      await expect(service.startConversation(SHOPPER, {})).rejects.toThrow(
        BadRequestException,
      );
    });

    it('creates a conversation with both participants', async () => {
      mockPrisma.conversation.findUnique.mockResolvedValue(null);
      mockPrisma.conversation.create.mockResolvedValue({ id: CONV_ID });
      mockPrisma.conversation.findUniqueOrThrow.mockResolvedValue({
        id: CONV_ID,
        createdAt: new Date(),
        lastMessageAt: null,
        store: null,
        listing: null,
        participants: [
          { userId: SHOPPER, joinedAt: new Date(), lastReadAt: null, user: { id: SHOPPER } },
          { userId: VENDOR_USER, joinedAt: new Date(), lastReadAt: null, user: { id: VENDOR_USER } },
        ],
      });

      const result = await service.startConversation(SHOPPER, {
        storeId: STORE_ID,
      });

      expect(mockPrisma.conversation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            participantKey: [SHOPPER, VENDOR_USER].sort().join(':'),
            storeId: STORE_ID,
            participants: {
              create: [{ userId: SHOPPER }, { userId: VENDOR_USER }],
            },
          }),
        }),
      );
      expect(result.conversation.id).toBe(CONV_ID);
    });

    it('reuses an existing conversation instead of duplicating', async () => {
      mockPrisma.conversation.findUnique.mockResolvedValue({ id: CONV_ID });
      mockPrisma.conversation.findUniqueOrThrow.mockResolvedValue({
        id: CONV_ID,
        createdAt: new Date(),
        lastMessageAt: null,
        store: null,
        listing: null,
        participants: [
          { userId: SHOPPER, joinedAt: new Date(), lastReadAt: null, user: { id: SHOPPER } },
          { userId: VENDOR_USER, joinedAt: new Date(), lastReadAt: null, user: { id: VENDOR_USER } },
        ],
      });

      await service.startConversation(SHOPPER, { storeId: STORE_ID });
      expect(mockPrisma.conversation.create).not.toHaveBeenCalled();
    });

    it('returns the existing conversation on a concurrent-create race (P2002)', async () => {
      const { Prisma } = jest.requireActual('@prisma/client');
      mockPrisma.conversation.findUnique
        .mockResolvedValueOnce(null) // pre-check: none
        .mockResolvedValueOnce({ id: CONV_ID }); // post-P2002 lookup
      mockPrisma.conversation.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      mockPrisma.conversation.findUniqueOrThrow.mockResolvedValue({
        id: CONV_ID,
        createdAt: new Date(),
        lastMessageAt: null,
        store: null,
        listing: null,
        participants: [
          { userId: SHOPPER, joinedAt: new Date(), lastReadAt: null, user: { id: SHOPPER } },
          { userId: VENDOR_USER, joinedAt: new Date(), lastReadAt: null, user: { id: VENDOR_USER } },
        ],
      });

      const result = await service.startConversation(SHOPPER, {
        storeId: STORE_ID,
      });
      expect(result.conversation.id).toBe(CONV_ID);
    });

    it('rejects messaging yourself', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({
        ...activeStore,
        vendor: { userId: SHOPPER, status: VendorStatus.ACTIVE },
      });
      await expect(
        service.startConversation(SHOPPER, { storeId: STORE_ID }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when either direction is blocked', async () => {
      mockPrisma.userBlock.findFirst.mockResolvedValue({ id: 'block-1' });
      await expect(
        service.startConversation(SHOPPER, { storeId: STORE_ID }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects when the store disabled messaging', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({
        ...activeStore,
        messagingEnabled: false,
      });
      await expect(
        service.startConversation(SHOPPER, { storeId: STORE_ID }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects a suspended vendor store', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({
        ...activeStore,
        vendor: { userId: VENDOR_USER, status: VendorStatus.SUSPENDED },
      });
      await expect(
        service.startConversation(SHOPPER, { storeId: STORE_ID }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects listingId that does not belong to storeId', async () => {
      mockPrisma.listing.findUnique.mockResolvedValue({
        ...listingWithStore,
        storeId: 'other-store',
      });
      await expect(
        service.startConversation(SHOPPER, {
          storeId: STORE_ID,
          listingId: LISTING_ID,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('preserves listing context on the conversation', async () => {
      mockPrisma.conversation.findUnique.mockResolvedValue(null);
      mockPrisma.conversation.create.mockResolvedValue({ id: CONV_ID });
      mockPrisma.conversation.findUniqueOrThrow.mockResolvedValue({
        id: CONV_ID,
        createdAt: new Date(),
        lastMessageAt: null,
        store: { id: STORE_ID, name: 'S', slug: 's', logoUrl: null, canMessage: true },
        listing: { id: LISTING_ID, title: 'L', slug: 'l' },
        participants: [
          { userId: SHOPPER, joinedAt: new Date(), lastReadAt: null, user: { id: SHOPPER } },
          { userId: VENDOR_USER, joinedAt: new Date(), lastReadAt: null, user: { id: VENDOR_USER } },
        ],
      });

      await service.startConversation(SHOPPER, {
        storeId: STORE_ID,
        listingId: LISTING_ID,
      });
      expect(mockPrisma.conversation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            storeId: STORE_ID,
            listingId: LISTING_ID,
          }),
        }),
      );
    });
  });

  // ═══════════════════════════════════════════════════════════════
  // listConversations / getConversation
  // ═══════════════════════════════════════════════════════════════

  describe('listConversations', () => {
    it('returns inbox items with other user, preview and unread count', async () => {
      const lastRead = new Date('2026-01-01');
      mockPrisma.conversationParticipant.findMany.mockResolvedValue([
        {
          lastReadAt: lastRead,
          conversation: {
            id: CONV_ID,
            createdAt: new Date('2025-12-01'),
            lastMessageAt: new Date('2026-01-02'),
            store: null,
            listing: null,
            participants: [
              { user: { id: SHOPPER } },
              { user: { id: VENDOR_USER, displayName: 'Vendor' } },
            ],
            messages: [
              {
                id: 'm1',
                content: 'hello',
                senderId: VENDOR_USER,
                createdAt: new Date('2026-01-02'),
                deletedAt: null,
              },
            ],
          },
        },
      ]);
      mockPrisma.message.count.mockResolvedValue(3);

      const result = await service.listConversations(SHOPPER);

      expect(result.conversations).toHaveLength(1);
      const conv = result.conversations[0];
      expect(conv.otherUser?.id).toBe(VENDOR_USER);
      expect(conv.lastMessage?.content).toBe('hello');
      expect(conv.unreadCount).toBe(3);
      // unread count only counts messages after lastReadAt from others
      expect(mockPrisma.message.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            conversationId: CONV_ID,
            senderId: { not: SHOPPER },
            createdAt: { gt: lastRead },
          }),
        }),
      );
    });

    it('counts all incoming messages when never read', async () => {
      mockPrisma.conversationParticipant.findMany.mockResolvedValue([
        {
          lastReadAt: null,
          conversation: {
            id: CONV_ID,
            createdAt: new Date(),
            lastMessageAt: null,
            store: null,
            listing: null,
            participants: [{ user: { id: VENDOR_USER } }],
            messages: [],
          },
        },
      ]);
      mockPrisma.message.count.mockResolvedValue(7);

      await service.listConversations(SHOPPER);
      const where = mockPrisma.message.count.mock.calls[0][0].where;
      expect(where.createdAt).toBeUndefined();
    });
  });

  describe('getConversation', () => {
    it('returns 404 for non-participants', async () => {
      mockPrisma.conversationParticipant.findUnique.mockResolvedValue(null);
      await expect(
        service.getConversation(OTHER_USER, CONV_ID),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns participants and other user for a member', async () => {
      mockPrisma.conversationParticipant.findUnique.mockResolvedValue({
        id: 'part-1',
        lastReadAt: null,
      });
      mockPrisma.conversation.findUniqueOrThrow.mockResolvedValue({
        id: CONV_ID,
        createdAt: new Date(),
        lastMessageAt: null,
        store: null,
        listing: null,
        participants: [
          {
            userId: SHOPPER,
            joinedAt: new Date(),
            lastReadAt: null,
            user: { id: SHOPPER },
          },
          {
            userId: VENDOR_USER,
            joinedAt: new Date(),
            lastReadAt: null,
            user: { id: VENDOR_USER },
          },
        ],
      });

      const result = await service.getConversation(SHOPPER, CONV_ID);
      expect(result.conversation.otherUser?.id).toBe(VENDOR_USER);
      expect(result.conversation.participants).toHaveLength(2);
    });
  });

  // ═══════════════════════════════════════════════════════════════
  // listMessages
  // ═══════════════════════════════════════════════════════════════

  describe('listMessages', () => {
    it('rejects non-participants', async () => {
      mockPrisma.conversationParticipant.findUnique.mockResolvedValue(null);
      await expect(
        service.listMessages(OTHER_USER, CONV_ID),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns messages oldest→newest with nextCursor', async () => {
      mockPrisma.message.findMany.mockResolvedValue([
        { id: 'm3', senderId: VENDOR_USER, content: 'c', messageType: 'TEXT', storeId: null, listingId: null, createdAt: new Date(3) },
        { id: 'm2', senderId: SHOPPER, content: 'b', messageType: 'TEXT', storeId: null, listingId: null, createdAt: new Date(2) },
        { id: 'm1', senderId: VENDOR_USER, content: 'a', messageType: 'TEXT', storeId: null, listingId: null, createdAt: new Date(1) },
        { id: 'm0', senderId: SHOPPER, content: 'z', messageType: 'TEXT', storeId: null, listingId: null, createdAt: new Date(0) },
      ]);

      const result = await service.listMessages(SHOPPER, CONV_ID, undefined, 3);
      expect(result.messages.map((m) => m.id)).toEqual(['m2', 'm3', 'm0'].slice(0, 0).concat(['m1', 'm2', 'm3']));
      expect(result.nextCursor).toBe('m1');
    });

    it('rejects an invalid cursor', async () => {
      mockPrisma.message.findFirst.mockResolvedValue(null);
      await expect(
        service.listMessages(SHOPPER, CONV_ID, 'bad-cursor'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ═══════════════════════════════════════════════════════════════
  // sendMessage
  // ═══════════════════════════════════════════════════════════════

  describe('sendMessage', () => {
    const sentMessage = {
      id: 'msg-1',
      senderId: SHOPPER,
      content: 'hi',
      messageType: 'TEXT',
      storeId: null,
      listingId: null,
      createdAt: new Date(),
    };

    beforeEach(() => {
      mockPrisma.message.create.mockResolvedValue(sentMessage);
      mockPrisma.conversation.update.mockResolvedValue({});
      mockPrisma.conversationParticipant.update.mockResolvedValue({});
    });

    it('creates the message and bumps lastMessageAt + lastReadAt', async () => {
      const result = await service.sendMessage(SHOPPER, CONV_ID, {
        content: 'hi',
      });
      expect(result.message.id).toBe('msg-1');
      expect(mockPrisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            conversationId: CONV_ID,
            senderId: SHOPPER,
            content: 'hi',
          }),
        }),
      );
      expect(mockPrisma.conversation.update).toHaveBeenCalled();
      expect(mockPrisma.conversationParticipant.update).toHaveBeenCalled();
    });

    it('rejects sending when blocked', async () => {
      mockPrisma.userBlock.findFirst.mockResolvedValue({ id: 'b1' });
      await expect(
        service.sendMessage(SHOPPER, CONV_ID, { content: 'hi' }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.message.create).not.toHaveBeenCalled();
    });

    it('rejects non-participants', async () => {
      mockPrisma.conversationParticipant.findUnique.mockResolvedValue(null);
      await expect(
        service.sendMessage(OTHER_USER, CONV_ID, { content: 'hi' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects context belonging to a non-participant store', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({
        vendor: { userId: OTHER_USER },
      });
      await expect(
        service.sendMessage(SHOPPER, CONV_ID, {
          content: 'hi',
          storeId: 'foreign-store',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('accepts context owned by a participant', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({
        vendor: { userId: VENDOR_USER },
      });
      await service.sendMessage(SHOPPER, CONV_ID, {
        content: 'hi',
        storeId: STORE_ID,
      });
      expect(mockPrisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ storeId: STORE_ID }),
        }),
      );
    });
  });

  // ═══════════════════════════════════════════════════════════════
  // markRead
  // ═══════════════════════════════════════════════════════════════

  describe('markRead', () => {
    it('updates lastReadAt for the caller only', async () => {
      const now = new Date();
      mockPrisma.conversationParticipant.update.mockResolvedValue({
        lastReadAt: now,
      });
      const result = await service.markRead(SHOPPER, CONV_ID);
      expect(result.lastReadAt).toEqual(now);
      expect(mockPrisma.conversationParticipant.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'part-1' },
          data: { lastReadAt: expect.any(Date) },
        }),
      );
    });
  });

  // ═══════════════════════════════════════════════════════════════
  // reportConversation
  // ═══════════════════════════════════════════════════════════════

  describe('reportConversation', () => {
    it('creates a report against the other participant', async () => {
      mockPrisma.messageReport.findFirst.mockResolvedValue(null);
      mockPrisma.messageReport.create.mockResolvedValue({
        id: 'rep-1',
        reason: 'SPAM',
        status: 'OPEN',
        createdAt: new Date(),
      });

      const result = await service.reportConversation(SHOPPER, CONV_ID, {
        reason: 'SPAM' as never,
        description: 'spammy',
      });

      expect(mockPrisma.messageReport.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            conversationId: CONV_ID,
            reporterId: SHOPPER,
            reportedUserId: VENDOR_USER,
            reason: 'SPAM',
          }),
        }),
      );
      expect(result.report.id).toBe('rep-1');
    });

    it('is idempotent while a report is OPEN', async () => {
      mockPrisma.messageReport.findFirst.mockResolvedValue({ id: 'rep-1' });
      await expect(
        service.reportConversation(SHOPPER, CONV_ID, {
          reason: 'SPAM' as never,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects non-participants', async () => {
      mockPrisma.conversationParticipant.findUnique.mockResolvedValue(null);
      await expect(
        service.reportConversation(OTHER_USER, CONV_ID, {
          reason: 'SPAM' as never,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ═══════════════════════════════════════════════════════════════
  // Blocking
  // ═══════════════════════════════════════════════════════════════

  describe('blocking', () => {
    it('blocks a user', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: VENDOR_USER });
      mockPrisma.userBlock.upsert.mockResolvedValue({
        id: 'b1',
        createdAt: new Date(),
      });
      const result = await service.blockUser(SHOPPER, {
        userId: VENDOR_USER,
      });
      expect(mockPrisma.userBlock.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            blockerId_blockedId: {
              blockerId: SHOPPER,
              blockedId: VENDOR_USER,
            },
          },
        }),
      );
      expect(result.block.id).toBe('b1');
    });

    it('rejects self-block', async () => {
      await expect(
        service.blockUser(SHOPPER, { userId: SHOPPER }),
      ).rejects.toThrow(BadRequestException);
    });

    it('unblocks idempotently', async () => {
      mockPrisma.userBlock.deleteMany.mockResolvedValue({ count: 1 });
      const result = await service.unblockUser(SHOPPER, VENDOR_USER);
      expect(result.unblocked).toBe(true);
      expect(mockPrisma.userBlock.deleteMany).toHaveBeenCalledWith({
        where: { blockerId: SHOPPER, blockedId: VENDOR_USER },
      });
    });

    it('lists blocked users', async () => {
      mockPrisma.userBlock.findMany.mockResolvedValue([
        {
          createdAt: new Date(),
          blocked: { id: VENDOR_USER, displayName: 'V' },
        },
      ]);
      const result = await service.listBlocks(SHOPPER);
      expect(result.blocks).toHaveLength(1);
      expect(result.blocks[0].user.id).toBe(VENDOR_USER);
    });
  });
});
