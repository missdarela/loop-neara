import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CreatorPostStatus,
  ListingStatus,
  Prisma,
  ReportTargetType,
  StoreStatus,
  VendorStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateContentReportDto } from './dto/reports.dto';

const REPORT_SELECT = {
  id: true,
  targetType: true,
  targetId: true,
  reason: true,
  status: true,
  createdAt: true,
} satisfies Prisma.ContentReportSelect;

/**
 * Generic content reporting — listings, stores, creator posts and user
 * profiles. Mirrors the guarantees of the dedicated report endpoints:
 * the target must be publicly visible, self-reports are rejected, and
 * one report per reporter per target is enforced by the DB unique index.
 */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateContentReportDto) {
    const target = await this.resolveTarget(dto.targetType, dto.targetId);
    if (target.ownerId === userId) {
      throw new BadRequestException('You cannot report your own content');
    }
    // USER targets may be referenced by username on public surfaces —
    // always store/report against the canonical id so the unique index
    // and the moderation queue see one identity per target.
    const targetId = target.canonicalId;

    const existing = await this.prisma.contentReport.findUnique({
      where: {
        reporterId_targetType_targetId: {
          reporterId: userId,
          targetType: dto.targetType,
          targetId,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('You already reported this');
    }

    try {
      const report = await this.prisma.contentReport.create({
        data: {
          reporterId: userId,
          targetType: dto.targetType,
          targetId,
          reason: dto.reason,
          details: dto.details ?? null,
        },
        select: REPORT_SELECT,
      });
      return { report };
    } catch (error) {
      // The unique index is the final authority — a concurrent duplicate
      // loses the race into the same 409 the pre-check produces.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('You already reported this');
      }
      throw error;
    }
  }

  /**
   * Resolve the report target and its owner. Only publicly visible
   * content is reportable — hidden/draft/deleted targets answer 404 so
   * reporting can't be used to probe private state.
   */
  private async resolveTarget(targetType: ReportTargetType, targetId: string) {
    switch (targetType) {
      case ReportTargetType.LISTING: {
        const listing = await this.prisma.listing.findUnique({
          where: { id: targetId },
          select: {
            id: true,
            status: true,
            store: {
              select: {
                status: true,
                vendor: { select: { userId: true, status: true } },
              },
            },
          },
        });
        if (
          !listing ||
          listing.status !== ListingStatus.PUBLISHED ||
          listing.store.status !== StoreStatus.ACTIVE ||
          listing.store.vendor.status !== VendorStatus.ACTIVE
        ) {
          throw new NotFoundException('Listing not found');
        }
        return { ownerId: listing.store.vendor.userId, canonicalId: listing.id };
      }
      case ReportTargetType.STORE: {
        const store = await this.prisma.store.findUnique({
          where: { id: targetId },
          select: {
            id: true,
            status: true,
            vendor: { select: { userId: true, status: true } },
          },
        });
        if (
          !store ||
          store.status !== StoreStatus.ACTIVE ||
          store.vendor.status !== VendorStatus.ACTIVE
        ) {
          throw new NotFoundException('Store not found');
        }
        return { ownerId: store.vendor.userId, canonicalId: store.id };
      }
      case ReportTargetType.CREATOR_POST: {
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
        return { ownerId: post.creator.userId, canonicalId: post.id };
      }
      case ReportTargetType.USER: {
        // Public surfaces expose usernames, not user ids — accept either.
        const user = await this.prisma.user.findFirst({
          where: {
            OR: [{ id: targetId }, { username: targetId }],
          },
          select: { id: true, deletedAt: true, suspendedAt: true },
        });
        if (!user || user.deletedAt) {
          throw new NotFoundException('User not found');
        }
        return { ownerId: user.id, canonicalId: user.id };
      }
    }
  }
}
