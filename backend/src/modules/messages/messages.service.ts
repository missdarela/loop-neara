import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MessageType, Prisma, ReportReason, VendorStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  BlockUserDto,
  CreateConversationDto,
  ReportConversationDto,
  SendMessageDto,
} from './dto/messages.dto';

const DEFAULT_MESSAGE_LIMIT = 30;
const MAX_MESSAGE_LIMIT = 50;

/** Public-safe user shape embedded in conversation payloads. */
const PARTICIPANT_USER_SELECT = {
  id: true,
  username: true,
  firstName: true,
  lastName: true,
  displayName: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

const CONTEXT_SELECT = {
  store: {
    select: { id: true, name: true, slug: true, logoUrl: true },
  },
  listing: {
    select: { id: true, title: true, slug: true },
  },
} satisfies Prisma.ConversationSelect;

/**
 * 1:1 messaging between User accounts. Conversations are user-scoped —
 * a shopper messaging the same vendor through different stores reuses a
 * single conversation (participantKey is the sorted user-id pair and is
 * DB-unique, so concurrent starts cannot duplicate).
 */
@Injectable()
export class MessagesService {
  constructor(private readonly prisma: PrismaService) {}

  // ═══════════════════════════════════════════════════════════════
  // Conversations
  // ═══════════════════════════════════════════════════════════════

  /**
   * POST /messages/conversations — start or retrieve the direct
   * conversation with a store's vendor user. The target is always
   * resolved server-side from storeId/listingId — never trusted from
   * the client.
   */
  async startConversation(userId: string, dto: CreateConversationDto) {
    if (!dto.storeId && !dto.listingId) {
      throw new BadRequestException('storeId or listingId is required');
    }

    const target = await this.resolveTargetUser(dto);
    if (target.userId === userId) {
      throw new BadRequestException('You cannot message yourself');
    }

    await this.assertNotBlocked(userId, target.userId);
    await this.assertMessagingAllowed(target.storeId);

    const participantKey = [userId, target.userId].sort().join(':');

    const existing = await this.prisma.conversation.findUnique({
      where: { participantKey },
      select: { id: true },
    });
    if (existing) {
      return this.getConversation(userId, existing.id);
    }

    try {
      const created = await this.prisma.conversation.create({
        data: {
          participantKey,
          storeId: target.storeId,
          listingId: target.listingId,
          participants: {
            create: [{ userId }, { userId: target.userId }],
          },
        },
        select: { id: true },
      });
      return this.getConversation(userId, created.id);
    } catch (error) {
      // P2002 on participantKey = a concurrent request won the race —
      // the conversation exists now, so return it.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const raced = await this.prisma.conversation.findUnique({
          where: { participantKey },
          select: { id: true },
        });
        if (raced) return this.getConversation(userId, raced.id);
      }
      throw error;
    }
  }

  /** GET /messages/conversations — the caller's inbox. */
  async listConversations(userId: string) {
    const memberships = await this.prisma.conversationParticipant.findMany({
      where: { userId },
      orderBy: { conversation: { lastMessageAt: 'desc' } },
      select: {
        lastReadAt: true,
        conversation: {
          select: {
            id: true,
            createdAt: true,
            lastMessageAt: true,
            ...CONTEXT_SELECT,
            participants: { select: { user: { select: PARTICIPANT_USER_SELECT } } },
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: {
                id: true,
                content: true,
                senderId: true,
                createdAt: true,
                deletedAt: true,
              },
            },
          },
        },
      },
    });

    const items = await Promise.all(
      memberships.map(async (m) => {
        const conv = m.conversation;
        const other = conv.participants.find((p) => p.user.id !== userId)?.user ?? null;
        const lastMessage = conv.messages[0] ?? null;
        const unreadCount = await this.prisma.message.count({
          where: {
            conversationId: conv.id,
            senderId: { not: userId },
            deletedAt: null,
            ...(m.lastReadAt ? { createdAt: { gt: m.lastReadAt } } : {}),
          },
        });
        return {
          id: conv.id,
          createdAt: conv.createdAt,
          lastMessageAt: conv.lastMessageAt,
          unreadCount,
          otherUser: other,
          store: conv.store,
          listing: conv.listing,
          lastMessage: lastMessage
            ? {
                id: lastMessage.id,
                content: lastMessage.deletedAt ? null : lastMessage.content,
                senderId: lastMessage.senderId,
                createdAt: lastMessage.createdAt,
                deleted: lastMessage.deletedAt !== null,
              }
            : null,
        };
      }),
    );

    // Conversations never messaged sort last; Prisma can't order by a
    // nullable relation field reliably across dialects, so sort here.
    items.sort((a, b) => {
      const at = a.lastMessageAt?.getTime() ?? a.createdAt.getTime();
      const bt = b.lastMessageAt?.getTime() ?? b.createdAt.getTime();
      return bt - at;
    });
    return { conversations: items };
  }

  /** GET /messages/conversations/:id — detail + participants. */
  async getConversation(userId: string, conversationId: string) {
    const membership = await this.requireParticipant(userId, conversationId);
    const conv = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: {
        id: true,
        createdAt: true,
        lastMessageAt: true,
        ...CONTEXT_SELECT,
        participants: {
          select: {
            userId: true,
            joinedAt: true,
            lastReadAt: true,
            user: { select: PARTICIPANT_USER_SELECT },
          },
        },
      },
    });
    const other = conv.participants.find((p) => p.userId !== userId) ?? null;
    return {
      conversation: {
        id: conv.id,
        createdAt: conv.createdAt,
        lastMessageAt: conv.lastMessageAt,
        store: conv.store,
        listing: conv.listing,
        participants: conv.participants.map((p) => ({
          userId: p.userId,
          joinedAt: p.joinedAt,
          lastReadAt: p.lastReadAt,
          user: p.user,
        })),
        otherUser: other?.user ?? null,
        myLastReadAt: membership.lastReadAt,
      },
    };
  }

  /**
   * GET /messages/conversations/:id/messages — cursor-paginated history,
   * oldest→newest within the page. `cursor` is the opaque nextCursor from
   * a previous page (messages older than it).
   */
  async listMessages(
    userId: string,
    conversationId: string,
    cursor?: string,
    limit?: number,
  ) {
    await this.requireParticipant(userId, conversationId);
    const take = Math.min(Math.max(limit ?? DEFAULT_MESSAGE_LIMIT, 1), MAX_MESSAGE_LIMIT);

    const cursorId = cursor ?? null;
    let cursorCreatedAt: Date | null = null;
    if (cursorId) {
      const cursorMessage = await this.prisma.message.findFirst({
        where: { id: cursorId, conversationId },
        select: { createdAt: true },
      });
      if (!cursorMessage) {
        throw new BadRequestException('Invalid messages cursor');
      }
      cursorCreatedAt = cursorMessage.createdAt;
    }

    const rows = await this.prisma.message.findMany({
      where: {
        conversationId,
        deletedAt: null,
        ...(cursorCreatedAt
          ? {
              OR: [
                { createdAt: { lt: cursorCreatedAt } },
                { createdAt: cursorCreatedAt, id: { lt: cursorId! } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      select: {
        id: true,
        senderId: true,
        content: true,
        messageType: true,
        storeId: true,
        listingId: true,
        createdAt: true,
      },
    });

    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;
    const oldest = page[page.length - 1];
    const nextCursor = hasMore && oldest ? oldest.id : null;

    return {
      messages: page.reverse().map((m) => ({
        id: m.id,
        senderId: m.senderId,
        content: m.content,
        messageType: m.messageType,
        storeId: m.storeId,
        listingId: m.listingId,
        createdAt: m.createdAt,
      })),
      nextCursor,
    };
  }

  /**
   * POST /messages/conversations/:id/messages — send a TEXT message.
   * Blocked relationships are read-only: if either participant blocked
   * the other, sending is refused.
   */
  async sendMessage(
    userId: string,
    conversationId: string,
    dto: SendMessageDto,
  ) {
    const membership = await this.requireParticipant(userId, conversationId);
    const otherUserId = await this.otherParticipantId(conversationId, userId);
    await this.assertNotBlocked(userId, otherUserId);

    // Optional context must reference a store/listing owned by one of
    // the participants — never arbitrary ids.
    if (dto.storeId || dto.listingId) {
      await this.assertContextOwnership(dto.storeId, dto.listingId, [
        userId,
        otherUserId,
      ]);
    }

    const [message] = await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          conversationId,
          senderId: userId,
          content: dto.content,
          messageType: MessageType.TEXT,
          storeId: dto.storeId ?? null,
          listingId: dto.listingId ?? null,
        },
        select: {
          id: true,
          senderId: true,
          content: true,
          messageType: true,
          storeId: true,
          listingId: true,
          createdAt: true,
        },
      }),
      this.prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date() },
      }),
      // Sending counts as reading everything up to now.
      this.prisma.conversationParticipant.update({
        where: { id: membership.id },
        data: { lastReadAt: new Date() },
      }),
    ]);

    return { message };
  }

  /** PATCH /messages/conversations/:id/read — mark read up to now. */
  async markRead(userId: string, conversationId: string) {
    const membership = await this.requireParticipant(userId, conversationId);
    const updated = await this.prisma.conversationParticipant.update({
      where: { id: membership.id },
      data: { lastReadAt: new Date() },
      select: { lastReadAt: true },
    });
    return { lastReadAt: updated.lastReadAt };
  }

  /**
   * POST /messages/conversations/:id/report — file a private report
   * against the other participant. Idempotent per reporter+conversation
   * while a report is still OPEN.
   */
  async reportConversation(
    userId: string,
    conversationId: string,
    dto: ReportConversationDto,
  ) {
    await this.requireParticipant(userId, conversationId);
    const reportedUserId = await this.otherParticipantId(conversationId, userId);

    const existing = await this.prisma.messageReport.findFirst({
      where: {
        conversationId,
        reporterId: userId,
        status: 'OPEN',
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('You have already reported this conversation');
    }

    const report = await this.prisma.messageReport.create({
      data: {
        conversationId,
        reporterId: userId,
        reportedUserId,
        reason: dto.reason as ReportReason,
        description: dto.description ?? null,
      },
      select: { id: true, reason: true, status: true, createdAt: true },
    });
    return { report };
  }

  // ═══════════════════════════════════════════════════════════════
  // Blocking
  // ═══════════════════════════════════════════════════════════════

  /** POST /messages/blocks — block a user (either direction blocks). */
  async blockUser(userId: string, dto: BlockUserDto) {
    if (dto.userId === userId) {
      throw new BadRequestException('You cannot block yourself');
    }
    const target = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true },
    });
    if (!target) throw new NotFoundException('User not found');

    const block = await this.prisma.userBlock.upsert({
      where: {
        blockerId_blockedId: { blockerId: userId, blockedId: dto.userId },
      },
      create: { blockerId: userId, blockedId: dto.userId },
      update: {},
      select: { id: true, createdAt: true },
    });
    return { block };
  }

  /** DELETE /messages/blocks/:userId — remove a block. Idempotent. */
  async unblockUser(userId: string, blockedId: string) {
    await this.prisma.userBlock.deleteMany({
      where: { blockerId: userId, blockedId },
    });
    return { unblocked: true };
  }

  /** GET /messages/blocks — users the caller has blocked. */
  async listBlocks(userId: string) {
    const blocks = await this.prisma.userBlock.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: 'desc' },
      select: {
        createdAt: true,
        blocked: { select: PARTICIPANT_USER_SELECT },
      },
    });
    return {
      blocks: blocks.map((b) => ({
        user: b.blocked,
        blockedAt: b.createdAt,
      })),
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // Helpers
  // ═══════════════════════════════════════════════════════════════

  /** Resolve the vendor user a conversation should target. */
  private async resolveTargetUser(dto: CreateConversationDto) {
    if (dto.listingId) {
      const listing = await this.prisma.listing.findUnique({
        where: { id: dto.listingId },
        select: {
          id: true,
          storeId: true,
          store: {
            select: {
              id: true,
              messagingEnabled: true,
              vendor: { select: { userId: true, status: true } },
            },
          },
        },
      });
      if (!listing) throw new NotFoundException('Listing not found');
      if (dto.storeId && listing.storeId !== dto.storeId) {
        throw new BadRequestException('listingId does not belong to storeId');
      }
      if (listing.store.vendor.status !== VendorStatus.ACTIVE) {
        throw new NotFoundException('Store not found');
      }
      return {
        userId: listing.store.vendor.userId,
        storeId: listing.store.id,
        listingId: listing.id,
        messagingEnabled: listing.store.messagingEnabled,
      };
    }

    const store = await this.prisma.store.findUnique({
      where: { id: dto.storeId! },
      select: {
        id: true,
        messagingEnabled: true,
        vendor: { select: { userId: true, status: true } },
      },
    });
    if (!store) throw new NotFoundException('Store not found');
    if (store.vendor.status !== VendorStatus.ACTIVE) {
      throw new NotFoundException('Store not found');
    }
    return {
      userId: store.vendor.userId,
      storeId: store.id,
      listingId: null,
      messagingEnabled: store.messagingEnabled,
    };
  }

  /** A store with messaging disabled cannot be messaged. */
  private async assertMessagingAllowed(storeId: string | null) {
    if (!storeId) return;
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { messagingEnabled: true },
    });
    if (store && !store.messagingEnabled) {
      throw new ForbiddenException('This store is not accepting messages');
    }
  }

  /** Either-direction block check. */
  private async assertNotBlocked(userA: string, userB: string) {
    const block = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
      select: { id: true },
    });
    if (block) {
      throw new ForbiddenException('Messaging is unavailable for this user');
    }
  }

  /** Verify the caller participates in the conversation. */
  private async requireParticipant(userId: string, conversationId: string) {
    const membership = await this.prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: { conversationId, userId },
      },
      select: { id: true, lastReadAt: true },
    });
    if (!membership) {
      throw new NotFoundException('Conversation not found');
    }
    return membership;
  }

  /** The other participant's user id in a 1:1 conversation. */
  private async otherParticipantId(
    conversationId: string,
    userId: string,
  ): Promise<string> {
    const other = await this.prisma.conversationParticipant.findFirst({
      where: { conversationId, userId: { not: userId } },
      select: { userId: true },
    });
    if (!other) throw new NotFoundException('Conversation not found');
    return other.userId;
  }

  /**
   * Optional message context must point at a store/listing owned by one
   * of the conversation participants — prevents attaching arbitrary or
   * unrelated context to a message.
   */
  private async assertContextOwnership(
    storeId: string | undefined,
    listingId: string | undefined,
    participantUserIds: string[],
  ) {
    if (storeId) {
      const store = await this.prisma.store.findUnique({
        where: { id: storeId },
        select: { vendor: { select: { userId: true } } },
      });
      if (
        !store ||
        !participantUserIds.includes(store.vendor.userId)
      ) {
        throw new BadRequestException('storeId is not valid for this conversation');
      }
    }
    if (listingId) {
      const listing = await this.prisma.listing.findUnique({
        where: { id: listingId },
        select: {
          store: { select: { vendor: { select: { userId: true } } } },
        },
      });
      if (
        !listing ||
        !participantUserIds.includes(listing.store.vendor.userId)
      ) {
        throw new BadRequestException('listingId is not valid for this conversation');
      }
    }
  }
}
