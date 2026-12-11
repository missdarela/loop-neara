import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreatorPostStatus, ListingStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { EngagementTargetType } from './dto/engagement.dto';

/** A resolved engagement target — content row + its owning user. */
export interface EngagementTarget {
  kind: EngagementTargetType;
  /** CreatorPost.id or Listing.id. */
  id: string;
  /** The user who owns the content (creator's userId / vendor's userId). */
  ownerId: string;
}

/**
 * Resolves the paired-FK engagement target. Only publicly-eligible
 * content can be engaged with:
 *  - CreatorPost: status PUBLISHED.
 *  - Listing: status PUBLISHED + store ACTIVE + vendor ACTIVE — the
 *    same gate as the public listing detail route.
 */
@Injectable()
export class EngagementTargets {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(
    targetType: EngagementTargetType,
    targetId: string,
  ): Promise<EngagementTarget> {
    if (targetType === 'creator_post') {
      const post = await this.prisma.creatorPost.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          status: true,
          creator: { select: { userId: true } },
        },
      });
      if (!post || post.status !== CreatorPostStatus.PUBLISHED) {
        throw new NotFoundException('Post not found');
      }
      return { kind: 'creator_post', id: post.id, ownerId: post.creator.userId };
    }

    const listing = await this.prisma.listing.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        status: true,
        store: {
          select: {
            status: true,
            vendor: { select: { status: true, userId: true } },
          },
        },
      },
    });
    if (
      !listing ||
      listing.status !== ListingStatus.PUBLISHED ||
      listing.store.status !== 'ACTIVE' ||
      listing.store.vendor.status !== 'ACTIVE'
    ) {
      throw new NotFoundException('Listing not found');
    }
    return { kind: 'listing', id: listing.id, ownerId: listing.store.vendor.userId };
  }

  /**
   * The content owner's userId without eligibility checks — used when
   * the target was already validated through a related row (e.g. the
   * comment being replied to).
   */
  async ownerOf(
    targetType: EngagementTargetType,
    targetId: string,
  ): Promise<string> {
    return (await this.resolve(targetType, targetId)).ownerId;
  }

  /**
   * Either-direction block check — mirrors messaging rules: a block in
   * either direction makes engagement unavailable between the pair.
   */
  async assertNotBlocked(userA: string, userB: string) {
    if (userA === userB) return;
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
      throw new ForbiddenException('This action is unavailable for this user');
    }
  }
}
