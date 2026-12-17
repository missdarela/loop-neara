import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AppealStatus,
  CreatorPostStatus,
  ListingStatus,
  ModerationActionType,
  ModerationTargetType,
  Prisma,
  ReportStatus,
  ReportTargetType,
  StoreStatus,
  StoreReviewStatus,
  VendorStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AppealDecisionDto,
  CreateAppealDto,
  EnforcementAction,
  ListActionsQueryDto,
  ListAppealsQueryDto,
  ListReportsQueryDto,
  ModerationActionDto,
  ReportDecisionDto,
  ReportKind,
  ReportSource,
  Severity,
} from './dto/moderation.dto';

const USER_SELECT = {
  id: true,
  username: true,
  displayName: true,
  email: true,
} satisfies Prisma.UserSelect;

/** Triage severity derived from the report reason (both enums share values). */
const SEVERITY_BY_REASON: Record<string, Severity> = {
  SPAM: 'MEDIUM',
  HARASSMENT: 'HIGH',
  INAPPROPRIATE: 'HIGH',
  OTHER: 'LOW',
  COPYRIGHT: 'HIGH',
  FAKE_SPAM: 'MEDIUM',
  PERSONAL_INFO: 'HIGH',
  IRRELEVANT: 'LOW',
  CONFLICT_OF_INTEREST: 'MEDIUM',
};

const severityOf = (reason: string): Severity =>
  SEVERITY_BY_REASON[reason] ?? 'LOW';

const snippet = (text: string | null | undefined, max = 140) => {
  if (!text) return '';
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
};

export interface QueueItem {
  kind: ReportKind;
  reportId: string;
  status: ReportStatus;
  reason: string;
  details: string | null;
  severity: Severity;
  createdAt: Date;
  targetType: ModerationTargetType;
  targetId: string;
  summary: string;
  reportedUserId: string | null;
  reporter: { id: string; username: string | null; displayName: string | null } | null;
  context?: Record<string, unknown>;
}

const REPORTER_SELECT = {
  id: true,
  username: true,
  displayName: true,
} satisfies Prisma.UserSelect;

/** actionType → allowed targetTypes for enforcement. */
const ACTION_TARGETS: Record<EnforcementAction, ModerationTargetType[]> = {
  CONTENT_ARCHIVED: ['LISTING', 'CREATOR_POST'],
  CONTENT_RESTORED: ['LISTING', 'CREATOR_POST'],
  REVIEW_HIDDEN: ['REVIEW'],
  REVIEW_RESTORED: ['REVIEW'],
  REVIEW_REMOVED: ['REVIEW'],
  COMMENT_REMOVED: ['COMMENT'],
  COMMENT_RESTORED: ['COMMENT'],
  STORE_SUSPENDED: ['STORE'],
  STORE_RESTORED: ['STORE'],
  // Vendor identity is the owning user's id — Vendor.userId is unique.
  VENDOR_SUSPENDED: ['USER'],
  VENDOR_RESTORED: ['USER'],
  USER_SUSPENDED: ['USER'],
  USER_UNSUSPENDED: ['USER'],
};

const SOURCE_FOR_KIND: Record<ReportKind, ReportSource> = {
  COMMENT: 'COMMENT',
  REVIEW: 'REVIEW',
  REVIEW_REPLY: 'REVIEW',
  CONVERSATION: 'MESSAGE',
  LISTING: 'CONTENT',
  STORE: 'CONTENT',
  CREATOR_POST: 'CONTENT',
  USER: 'CONTENT',
};

const KIND_FOR_CONTENT = {
  LISTING: 'LISTING',
  STORE: 'STORE',
  CREATOR_POST: 'CREATOR_POST',
  USER: 'USER',
} as const;

/**
 * Admin moderation — aggregates the four report tables into one queue,
 * records decisions and enforcement actions in ModerationAction (the
 * audit trail), and handles appeals. Every route is AdminGuard-protected.
 */
@Injectable()
export class ModerationService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── report queue ──────────────────────────────────────────────────

  async listReports(query: ListReportsQueryDto) {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const status = query.status;
    const want = (k: ReportKind) => !query.type || query.type === k;
    const items: QueueItem[] = [];

    if (want('COMMENT')) items.push(...(await this.commentReportItems(status)));
    if (want('REVIEW')) items.push(...(await this.reviewReportItems(status, false)));
    if (want('REVIEW_REPLY'))
      items.push(...(await this.reviewReportItems(status, true)));
    if (want('CONVERSATION'))
      items.push(...(await this.messageReportItems(status)));
    for (const t of Object.values(ReportTargetType)) {
      if (want(KIND_FOR_CONTENT[t])) {
        items.push(...(await this.contentReportItems(status, t)));
      }
    }

    const filtered = query.severity
      ? items.filter((i) => i.severity === query.severity)
      : items;
    filtered.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const page = filtered.slice(offset, offset + limit);
    return {
      items: page,
      total: filtered.length,
      nextOffset: offset + limit < filtered.length ? offset + limit : null,
    };
  }

  private async commentReportItems(status?: ReportStatus): Promise<QueueItem[]> {
    const rows = await this.prisma.commentReport.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        reporter: { select: REPORTER_SELECT },
        comment: {
          select: {
            id: true,
            body: true,
            deletedAt: true,
            authorId: true,
            creatorPostId: true,
            listingId: true,
          },
        },
      },
    });
    return rows.map((r) => ({
      kind: 'COMMENT',
      reportId: r.id,
      status: r.status,
      reason: r.reason,
      details: r.description,
      severity: severityOf(r.reason),
      createdAt: r.createdAt,
      targetType: 'COMMENT',
      targetId: r.commentId,
      summary: snippet(r.comment.body),
      reportedUserId: r.comment.authorId,
      reporter: r.reporter,
      context: {
        commentDeleted: r.comment.deletedAt !== null,
        onPost: r.comment.creatorPostId !== null,
        onListing: r.comment.listingId !== null,
      },
    }));
  }

  private async reviewReportItems(
    status: ReportStatus | undefined,
    isReply: boolean,
  ): Promise<QueueItem[]> {
    const rows = await this.prisma.reviewReport.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(isReply ? { replyId: { not: null } } : { reviewId: { not: null } }),
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        reporter: { select: REPORTER_SELECT },
        review: {
          select: {
            id: true,
            rating: true,
            title: true,
            body: true,
            status: true,
            customerId: true,
            store: { select: { id: true, name: true, slug: true } },
          },
        },
        reply: {
          select: {
            id: true,
            body: true,
            vendor: {
              select: {
                userId: true,
                user: { select: { id: true, username: true, displayName: true } },
              },
            },
            review: {
              select: {
                id: true,
                status: true,
                store: { select: { id: true, name: true, slug: true } },
              },
            },
          },
        },
      },
    });
    return rows.map((r) => {
      if (isReply && r.reply) {
        return {
          kind: 'REVIEW_REPLY' as const,
          reportId: r.id,
          status: r.status,
          reason: r.reason,
          details: r.details,
          severity: severityOf(r.reason),
          createdAt: r.createdAt,
          targetType: 'REVIEW_REPLY' as const,
          targetId: r.replyId!,
          summary: snippet(r.reply.body),
          reportedUserId: r.reply.vendor.userId,
          reporter: r.reporter,
          context: { store: r.reply.review.store },
        };
      }
      const review = r.review!;
      return {
        kind: 'REVIEW' as const,
        reportId: r.id,
        status: r.status,
        reason: r.reason,
        details: r.details,
        severity: severityOf(r.reason),
        createdAt: r.createdAt,
        targetType: 'REVIEW' as const,
        targetId: r.reviewId!,
        summary: snippet(review.title || review.body),
        reportedUserId: review.customerId,
        reporter: r.reporter,
        context: { rating: review.rating, store: review.store },
      };
    });
  }

  private async messageReportItems(status?: ReportStatus): Promise<QueueItem[]> {
    const rows = await this.prisma.messageReport.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        reporter: { select: REPORTER_SELECT },
        reportedUser: { select: { id: true, username: true, displayName: true } },
        conversation: { select: { id: true } },
      },
    });
    return rows.map((r) => ({
      kind: 'CONVERSATION',
      reportId: r.id,
      status: r.status,
      reason: r.reason,
      details: r.description,
      severity: severityOf(r.reason),
      createdAt: r.createdAt,
      targetType: 'CONVERSATION',
      targetId: r.conversationId,
      summary: `Conversation with ${r.reportedUser.displayName ?? r.reportedUser.username ?? 'user'}`,
      reportedUserId: r.reportedUserId,
      reporter: r.reporter,
      context: { reportedUser: r.reportedUser },
    }));
  }

  private async contentReportItems(
    status: ReportStatus | undefined,
    targetType: ReportTargetType,
  ): Promise<QueueItem[]> {
    const rows = await this.prisma.contentReport.findMany({
      where: { ...(status ? { status } : {}), targetType },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { reporter: { select: REPORTER_SELECT } },
    });
    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.targetId);
    const [summaries, owners] = await this.resolveContentTargets(targetType, ids);

    return rows.map((r) => ({
      kind: KIND_FOR_CONTENT[targetType],
      reportId: r.id,
      status: r.status,
      reason: r.reason,
      details: r.details,
      severity: severityOf(r.reason),
      createdAt: r.createdAt,
      targetType,
      targetId: r.targetId,
      summary: summaries.get(r.targetId) ?? '(content unavailable)',
      reportedUserId: owners.get(r.targetId) ?? null,
      reporter: r.reporter,
    }));
  }

  /** Batch-resolve display summary + owner userId for content targets. */
  private async resolveContentTargets(
    targetType: ReportTargetType,
    ids: string[],
  ): Promise<[Map<string, string>, Map<string, string>]> {
    const summaries = new Map<string, string>();
    const owners = new Map<string, string>();
    switch (targetType) {
      case ReportTargetType.LISTING: {
        const rows = await this.prisma.listing.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            title: true,
            store: { select: { vendor: { select: { userId: true } } } },
          },
        });
        for (const r of rows) {
          summaries.set(r.id, r.title);
          owners.set(r.id, r.store.vendor.userId);
        }
        break;
      }
      case ReportTargetType.STORE: {
        const rows = await this.prisma.store.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true, vendor: { select: { userId: true } } },
        });
        for (const r of rows) {
          summaries.set(r.id, r.name);
          owners.set(r.id, r.vendor.userId);
        }
        break;
      }
      case ReportTargetType.CREATOR_POST: {
        const rows = await this.prisma.creatorPost.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            caption: true,
            creator: { select: { userId: true } },
          },
        });
        for (const r of rows) {
          summaries.set(r.id, snippet(r.caption, 80) || 'Creator post');
          owners.set(r.id, r.creator.userId);
        }
        break;
      }
      case ReportTargetType.USER: {
        const rows = await this.prisma.user.findMany({
          where: { id: { in: ids } },
          select: { id: true, username: true, displayName: true },
        });
        for (const r of rows) {
          summaries.set(
            r.id,
            `${r.displayName ?? r.username ?? 'User'} (@${r.username ?? 'unknown'})`,
          );
          owners.set(r.id, r.id);
        }
        break;
      }
    }
    return [summaries, owners];
  }

  // ─── report detail ─────────────────────────────────────────────────

  async getReportDetail(kind: ReportKind, id: string) {
    switch (kind) {
      case 'COMMENT':
        return this.commentReportDetail(id);
      case 'REVIEW':
      case 'REVIEW_REPLY':
        return this.reviewReportDetail(id, kind === 'REVIEW_REPLY');
      case 'CONVERSATION':
        return this.messageReportDetail(id);
      default:
        return this.contentReportDetail(kind as ReportTargetType, id);
    }
  }

  /**
   * Content-kind detail — `id` is the ContentReport id; the kind fixes
   * the expected targetType so a mismatched report answers 404.
   */
  private async contentReportDetail(targetType: ReportTargetType, id: string) {
    const report = await this.prisma.contentReport.findUnique({
      where: { id },
      include: { reporter: { select: USER_SELECT } },
    });
    if (!report || report.targetType !== targetType) {
      throw new NotFoundException('Report not found');
    }
    const target = await this.resolveContentDetail(targetType, report.targetId);
    return {
      kind: KIND_FOR_CONTENT[targetType] as ReportKind,
      report: {
        id: report.id,
        reason: report.reason,
        details: report.details,
        status: report.status,
        createdAt: report.createdAt,
        reporter: report.reporter,
      },
      target,
      ...(await this.targetStats(targetType, report.targetId)),
    };
  }

  /** Full target snapshot for the moderation detail view. */
  private async resolveContentDetail(
    targetType: ReportTargetType,
    targetId: string,
  ) {
    switch (targetType) {
      case ReportTargetType.LISTING: {
        const row = await this.prisma.listing.findUnique({
          where: { id: targetId },
          select: {
            id: true,
            title: true,
            description: true,
            status: true,
            price: true,
            currency: true,
            type: true,
            listingMode: true,
            createdAt: true,
            store: {
              select: {
                id: true,
                name: true,
                slug: true,
                status: true,
                vendor: {
                  select: {
                    status: true,
                    user: { select: USER_SELECT },
                  },
                },
              },
            },
          },
        });
        if (!row) return { type: 'LISTING', id: targetId, missing: true };
        return {
          type: 'LISTING',
          id: row.id,
          title: row.title,
          description: row.description,
          status: row.status,
          price: row.price?.toString() ?? null,
          currency: row.currency,
          listingType: row.type,
          listingMode: row.listingMode,
          createdAt: row.createdAt,
          store: row.store,
          owner: row.store.vendor.user,
        };
      }
      case ReportTargetType.STORE: {
        const row = await this.prisma.store.findUnique({
          where: { id: targetId },
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            status: true,
            createdAt: true,
            vendor: {
              select: {
                status: true,
                user: { select: USER_SELECT },
              },
            },
          },
        });
        if (!row) return { type: 'STORE', id: targetId, missing: true };
        return {
          type: 'STORE',
          id: row.id,
          name: row.name,
          slug: row.slug,
          description: row.description,
          status: row.status,
          createdAt: row.createdAt,
          vendorStatus: row.vendor.status,
          owner: row.vendor.user,
        };
      }
      case ReportTargetType.CREATOR_POST: {
        const row = await this.prisma.creatorPost.findUnique({
          where: { id: targetId },
          select: {
            id: true,
            caption: true,
            status: true,
            createdAt: true,
            creator: {
              select: {
                userId: true,
                displayName: true,
                user: { select: USER_SELECT },
              },
            },
          },
        });
        if (!row) return { type: 'CREATOR_POST', id: targetId, missing: true };
        return {
          type: 'CREATOR_POST',
          id: row.id,
          caption: row.caption,
          status: row.status,
          createdAt: row.createdAt,
          creator: { displayName: row.creator.displayName, user: row.creator.user },
          owner: row.creator.user,
        };
      }
      case ReportTargetType.USER: {
        const row = await this.prisma.user.findUnique({
          where: { id: targetId },
          select: {
            ...USER_SELECT,
            createdAt: true,
            suspendedAt: true,
            suspensionReason: true,
            deletedAt: true,
          },
        });
        if (!row) return { type: 'USER', id: targetId, missing: true };
        return {
          type: 'USER',
          id: row.id,
          username: row.username,
          displayName: row.displayName,
          email: row.email,
          createdAt: row.createdAt,
          suspendedAt: row.suspendedAt,
          suspensionReason: row.suspensionReason,
          deleted: row.deletedAt !== null,
        };
      }
    }
  }

  private async commentReportDetail(id: string) {
    const report = await this.prisma.commentReport.findUnique({
      where: { id },
      include: {
        reporter: { select: USER_SELECT },
        comment: {
          select: {
            id: true,
            body: true,
            deletedAt: true,
            editedAt: true,
            createdAt: true,
            authorId: true,
            author: { select: USER_SELECT },
            creatorPostId: true,
            listingId: true,
            parentId: true,
          },
        },
      },
    });
    if (!report) throw new NotFoundException('Report not found');
    return {
      kind: 'COMMENT' as const,
      report: {
        id: report.id,
        reason: report.reason,
        details: report.description,
        status: report.status,
        createdAt: report.createdAt,
        reporter: report.reporter,
      },
      target: {
        type: 'COMMENT',
        id: report.commentId,
        body: report.comment.body,
        deleted: report.comment.deletedAt !== null,
        edited: report.comment.editedAt !== null,
        createdAt: report.comment.createdAt,
        author: report.comment.author,
        onCreatorPost: report.comment.creatorPostId,
        onListing: report.comment.listingId,
        parentId: report.comment.parentId,
      },
      ...(await this.targetStats('COMMENT', report.commentId)),
    };
  }

  private async reviewReportDetail(id: string, isReply: boolean) {
    const report = await this.prisma.reviewReport.findMany({
      where: { id },
      include: {
        reporter: { select: USER_SELECT },
        review: {
          select: {
            id: true,
            rating: true,
            title: true,
            body: true,
            status: true,
            createdAt: true,
            customerId: true,
            customer: { select: USER_SELECT },
            store: { select: { id: true, name: true, slug: true } },
          },
        },
        reply: {
          select: {
            id: true,
            body: true,
            createdAt: true,
            vendor: {
              select: {
                userId: true,
                user: { select: USER_SELECT },
              },
            },
            review: {
              select: {
                id: true,
                status: true,
                store: { select: { id: true, name: true, slug: true } },
              },
            },
          },
        },
      },
    });
    const row = report[0];
    if (!row) throw new NotFoundException('Report not found');
    if (isReply && !row.reply) throw new NotFoundException('Report not found');
    if (!isReply && !row.review) throw new NotFoundException('Report not found');

    return {
      kind: (isReply ? 'REVIEW_REPLY' : 'REVIEW') as ReportKind,
      report: {
        id: row.id,
        reason: row.reason,
        details: row.details,
        status: row.status,
        createdAt: row.createdAt,
        reporter: row.reporter,
      },
      target: isReply
        ? {
            type: 'REVIEW_REPLY',
            id: row.reply!.id,
            body: row.reply!.body,
            createdAt: row.reply!.createdAt,
            author: row.reply!.vendor.user,
            reviewId: row.reply!.review.id,
            reviewStatus: row.reply!.review.status,
            store: row.reply!.review.store,
          }
        : {
            type: 'REVIEW',
            id: row.review!.id,
            rating: row.review!.rating,
            title: row.review!.title,
            body: row.review!.body,
            status: row.review!.status,
            createdAt: row.review!.createdAt,
            author: row.review!.customer,
            store: row.review!.store,
          },
      ...(await this.targetStats(
        isReply ? 'REVIEW_REPLY' : 'REVIEW',
        isReply ? row.replyId! : row.reviewId!,
      )),
    };
  }

  private async messageReportDetail(id: string) {
    const report = await this.prisma.messageReport.findUnique({
      where: { id },
      include: {
        reporter: { select: USER_SELECT },
        reportedUser: { select: USER_SELECT },
        conversation: {
          select: {
            id: true,
            createdAt: true,
            participants: {
              select: {
                userId: true,
                user: { select: { id: true, username: true, displayName: true } },
              },
            },
          },
        },
      },
    });
    if (!report) throw new NotFoundException('Report not found');
    // Evidence: the most recent messages in the reported conversation.
    const messages = await this.prisma.message.findMany({
      where: { conversationId: report.conversationId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        content: true,
        createdAt: true,
        sender: { select: { id: true, username: true, displayName: true } },
      },
    });
    return {
      kind: 'CONVERSATION' as const,
      report: {
        id: report.id,
        reason: report.reason,
        details: report.description,
        status: report.status,
        createdAt: report.createdAt,
        reporter: report.reporter,
      },
      target: {
        type: 'CONVERSATION',
        id: report.conversationId,
        createdAt: report.conversation.createdAt,
        participants: report.conversation.participants.map((p) => ({
          userId: p.userId,
          user: p.user,
        })),
        reportedUser: report.reportedUser,
        recentMessages: messages.reverse().map((m) => ({
          id: m.id,
          content: m.content,
          createdAt: m.createdAt,
          sender: m.sender,
        })),
      },
      ...(await this.targetStats('CONVERSATION', report.conversationId)),
    };
  }

  /** Report counts for the same target — repeat-offender signal. */
  private async targetStats(targetType: string, targetId: string) {
    const [total, open] = await Promise.all([
      this.countReportsFor(targetType, targetId, undefined),
      this.countReportsFor(targetType, targetId, ReportStatus.OPEN),
    ]);
    return { reportStats: { totalReports: total, openReports: open } };
  }

  private async countReportsFor(
    targetType: string,
    targetId: string,
    status?: ReportStatus,
  ): Promise<number> {
    const where = status ? { status } : {};
    switch (targetType) {
      case 'COMMENT':
        return this.prisma.commentReport.count({
          where: { commentId: targetId, ...where },
        });
      case 'REVIEW':
      case 'REVIEW_REPLY':
        return this.prisma.reviewReport.count({
          where: {
            ...(targetType === 'REVIEW'
              ? { reviewId: targetId }
              : { replyId: targetId }),
            ...where,
          },
        });
      case 'CONVERSATION':
        return this.prisma.messageReport.count({
          where: { conversationId: targetId, ...where },
        });
      default:
        return this.prisma.contentReport.count({
          where: { targetType: targetType as ReportTargetType, targetId, ...where },
        });
    }
  }

  // ─── decisions ─────────────────────────────────────────────────────

  /** Resolve or dismiss a report; writes a ModerationAction audit row. */
  async decideReport(
    moderatorId: string,
    kind: ReportKind,
    id: string,
    decision: 'RESOLVED' | 'DISMISSED',
    dto: ReportDecisionDto,
  ) {
    const status =
      decision === 'RESOLVED' ? ReportStatus.RESOLVED : ReportStatus.DISMISSED;
    const actionType =
      decision === 'RESOLVED'
        ? ModerationActionType.REPORT_RESOLVED
        : ModerationActionType.REPORT_DISMISSED;

    const existing = await this.findReport(kind, id);
    if (!existing) throw new NotFoundException('Report not found');
    const target = this.reportTargetRef(kind, existing as never);

    return this.prisma.$transaction(async (tx) => {
      const updated = await this.updateReportStatus(tx, kind, id, status);
      const action = await tx.moderationAction.create({
        data: {
          moderatorId,
          actionType,
          targetType: target.type,
          targetId: target.id,
          sourceReportType: SOURCE_FOR_KIND[kind],
          sourceReportId: id,
          notes: dto.note ?? null,
        },
      });
      return { report: updated, action };
    });
  }

  /** Flag a report for escalation without changing its status. */
  async escalateReport(
    moderatorId: string,
    kind: ReportKind,
    id: string,
    dto: ReportDecisionDto,
  ) {
    const found = await this.findReport(kind, id);
    if (!found) throw new NotFoundException('Report not found');
    const target = this.reportTargetRef(kind, found);
    const action = await this.prisma.moderationAction.create({
      data: {
        moderatorId,
        actionType: ModerationActionType.REPORT_ESCALATED,
        targetType: target.type,
        targetId: target.id,
        sourceReportType: SOURCE_FOR_KIND[kind],
        sourceReportId: id,
        notes: dto.note ?? null,
      },
    });
    return { escalated: true, action };
  }

  // ─── enforcement actions ───────────────────────────────────────────

  async applyAction(moderatorId: string, dto: ModerationActionDto) {
    const allowed = ACTION_TARGETS[dto.actionType];
    if (!allowed.includes(dto.targetType)) {
      throw new BadRequestException(
        `${dto.actionType} cannot be applied to ${dto.targetType}`,
      );
    }
    if (dto.actionType === 'CONTENT_RESTORED') {
      // Manual restore requires an explicit safe state — never guess.
      throw new BadRequestException(
        'CONTENT_RESTORED is only written by the appeals flow',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const previousState = await this.enforce(tx, dto);
      const action = await tx.moderationAction.create({
        data: {
          moderatorId,
          actionType: dto.actionType as ModerationActionType,
          targetType: dto.targetType,
          targetId: dto.targetId,
          sourceReportType: dto.sourceReportType ?? null,
          sourceReportId: dto.sourceReportId ?? null,
          previousState,
          reason: dto.reason ?? null,
          notes: dto.notes ?? null,
        },
      });
      if (dto.resolveReport && dto.sourceReportType && dto.sourceReportId) {
        await this.markReportResolved(tx, dto.sourceReportType, dto.sourceReportId);
      }
      return { action, previousState };
    });
  }

  /** Apply the state change; returns the prior state for the audit row. */
  private async enforce(
    tx: Prisma.TransactionClient,
    dto: ModerationActionDto,
  ): Promise<string | null> {
    const { actionType, targetType, targetId } = dto;
    switch (actionType) {
      case 'CONTENT_ARCHIVED': {
        if (targetType === 'LISTING') {
          const row = await tx.listing.findUnique({
            where: { id: targetId },
            select: { status: true },
          });
          if (!row) throw new NotFoundException('Listing not found');
          await tx.listing.update({
            where: { id: targetId },
            data: { status: ListingStatus.ARCHIVED },
          });
          return row.status;
        }
        const row = await tx.creatorPost.findUnique({
          where: { id: targetId },
          select: { status: true },
        });
        if (!row) throw new NotFoundException('Creator post not found');
        await tx.creatorPost.update({
          where: { id: targetId },
          data: { status: CreatorPostStatus.ARCHIVED },
        });
        return row.status;
      }
      case 'REVIEW_HIDDEN':
      case 'REVIEW_REMOVED': {
        const row = await tx.storeReview.findUnique({
          where: { id: targetId },
          select: { status: true },
        });
        if (!row) throw new NotFoundException('Review not found');
        await tx.storeReview.update({
          where: { id: targetId },
          data: {
            status:
              actionType === 'REVIEW_HIDDEN'
                ? StoreReviewStatus.HIDDEN
                : StoreReviewStatus.REMOVED,
          },
        });
        return row.status;
      }
      case 'REVIEW_RESTORED': {
        const row = await tx.storeReview.findUnique({
          where: { id: targetId },
          select: { status: true },
        });
        if (!row) throw new NotFoundException('Review not found');
        if (row.status === StoreReviewStatus.REMOVED) {
          throw new BadRequestException('Removed reviews cannot be restored');
        }
        await tx.storeReview.update({
          where: { id: targetId },
          data: { status: StoreReviewStatus.PUBLISHED },
        });
        return row.status;
      }
      case 'COMMENT_REMOVED': {
        const row = await tx.comment.findUnique({
          where: { id: targetId },
          select: { deletedAt: true },
        });
        if (!row) throw new NotFoundException('Comment not found');
        await tx.comment.update({
          where: { id: targetId },
          data: { deletedAt: new Date() },
        });
        return row.deletedAt ? 'DELETED' : 'VISIBLE';
      }
      case 'COMMENT_RESTORED': {
        const row = await tx.comment.findUnique({
          where: { id: targetId },
          select: { deletedAt: true },
        });
        if (!row) throw new NotFoundException('Comment not found');
        await tx.comment.update({
          where: { id: targetId },
          data: { deletedAt: null },
        });
        return row.deletedAt ? 'DELETED' : 'VISIBLE';
      }
      case 'STORE_SUSPENDED':
      case 'STORE_RESTORED': {
        const row = await tx.store.findUnique({
          where: { id: targetId },
          select: { status: true },
        });
        if (!row) throw new NotFoundException('Store not found');
        if (actionType === 'STORE_RESTORED' && row.status !== StoreStatus.SUSPENDED) {
          throw new BadRequestException('Store is not suspended');
        }
        await tx.store.update({
          where: { id: targetId },
          data: {
            status:
              actionType === 'STORE_SUSPENDED'
                ? StoreStatus.SUSPENDED
                : StoreStatus.ACTIVE,
          },
        });
        return row.status;
      }
      case 'VENDOR_SUSPENDED':
      case 'VENDOR_RESTORED': {
        const row = await tx.vendor.findUnique({
          where: { userId: targetId },
          select: { status: true },
        });
        if (!row) throw new NotFoundException('Vendor not found');
        if (
          actionType === 'VENDOR_RESTORED' &&
          row.status !== VendorStatus.SUSPENDED
        ) {
          throw new BadRequestException('Vendor is not suspended');
        }
        await tx.vendor.update({
          where: { userId: targetId },
          data: {
            status:
              actionType === 'VENDOR_SUSPENDED'
                ? VendorStatus.SUSPENDED
                : VendorStatus.ACTIVE,
          },
        });
        return row.status;
      }
      case 'USER_SUSPENDED':
      case 'USER_UNSUSPENDED': {
        const row = await tx.user.findUnique({
          where: { id: targetId },
          select: { suspendedAt: true, deletedAt: true },
        });
        if (!row || row.deletedAt) throw new NotFoundException('User not found');
        if (actionType === 'USER_UNSUSPENDED' && !row.suspendedAt) {
          throw new BadRequestException('User is not suspended');
        }
        await tx.user.update({
          where: { id: targetId },
          data:
            actionType === 'USER_SUSPENDED'
              ? {
                  suspendedAt: new Date(),
                  suspensionReason: dto.reason?.slice(0, 500) ?? null,
                }
              : { suspendedAt: null, suspensionReason: null },
        });
        return row.suspendedAt ? 'SUSPENDED' : 'ACTIVE';
      }
      default:
        throw new BadRequestException(`Unsupported action ${actionType}`);
    }
  }

  // ─── audit log ─────────────────────────────────────────────────────

  async listActions(query: ListActionsQueryDto) {
    const limit = query.limit ?? 50;
    const rows = await this.prisma.moderationAction.findMany({
      where: {
        ...(query.targetType ? { targetType: query.targetType } : {}),
        ...(query.targetId ? { targetId: query.targetId } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: {
        moderator: { select: { id: true, username: true, displayName: true } },
      },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page,
      nextCursor: hasMore ? page[page.length - 1].id : null,
    };
  }

  // ─── appeals ───────────────────────────────────────────────────────

  async createAppeal(userId: string, dto: CreateAppealDto) {
    let actionId: string | null = null;
    if (dto.actionId) {
      const action = await this.prisma.moderationAction.findUnique({
        where: { id: dto.actionId },
        select: { id: true, targetType: true, targetId: true },
      });
      if (!action) throw new NotFoundException('Moderation action not found');
      // Appeals attach to actions against the appellant's own account —
      // content-level appeals go through the content's owner report flow.
      if (action.targetType !== 'USER' || action.targetId !== userId) {
        throw new ForbiddenException('You cannot appeal this action');
      }
      actionId = action.id;
    } else {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { suspendedAt: true },
      });
      if (!user?.suspendedAt) {
        throw new BadRequestException(
          'Only suspended accounts can file a general appeal',
        );
      }
    }

    const pending = await this.prisma.moderationAppeal.findFirst({
      where: { userId, actionId, status: AppealStatus.PENDING },
      select: { id: true },
    });
    if (pending) {
      throw new ConflictException('You already have a pending appeal');
    }

    const appeal = await this.prisma.moderationAppeal.create({
      data: { userId, actionId, reason: dto.reason },
      select: { id: true, status: true, createdAt: true },
    });
    return { appeal };
  }

  /** The caller's own appeals — status only, no moderator internals. */
  async listMyAppeals(userId: string) {
    const items = await this.prisma.moderationAppeal.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        reason: true,
        status: true,
        decisionNote: true,
        decidedAt: true,
        createdAt: true,
      },
    });
    return { items };
  }

  async listAppeals(query: ListAppealsQueryDto) {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const [items, total] = await Promise.all([
      this.prisma.moderationAppeal.findMany({
        where: query.status ? { status: query.status } : {},
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit,
        include: {
          user: { select: { id: true, username: true, displayName: true } },
          action: {
            select: {
              id: true,
              actionType: true,
              targetType: true,
              targetId: true,
              reason: true,
              createdAt: true,
            },
          },
        },
      }),
      this.prisma.moderationAppeal.count({
        where: query.status ? { status: query.status } : {},
      }),
    ]);
    return {
      items,
      total,
      nextOffset: offset + limit < total ? offset + limit : null,
    };
  }

  async decideAppeal(
    moderatorId: string,
    id: string,
    dto: AppealDecisionDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const appeal = await tx.moderationAppeal.findUnique({
        where: { id },
        include: { action: true },
      });
      if (!appeal) throw new NotFoundException('Appeal not found');
      if (appeal.status !== AppealStatus.PENDING) {
        throw new ConflictException('Appeal already decided');
      }

      const status =
        dto.decision === 'GRANTED' ? AppealStatus.GRANTED : AppealStatus.DENIED;
      const updated = await tx.moderationAppeal.update({
        where: { id },
        data: {
          status,
          decisionNote: dto.note ?? null,
          decidedById: moderatorId,
          decidedAt: new Date(),
        },
      });

      // A granted appeal reverses the linked enforcement action. A
      // general appeal (no linked action) still lifts an active account
      // suspension — that is the only sanction it can refer to.
      if (status === AppealStatus.GRANTED) {
        if (appeal.action) {
          await this.reverseAction(tx, appeal.action, moderatorId, appeal.id);
        } else {
          await this.reverseGeneralSuspension(
            tx,
            appeal.userId,
            moderatorId,
            appeal.id,
          );
        }
      }
      return { appeal: updated };
    });
  }

  /**
   * Granted general appeal — lift the appellant's suspension if one is
   * active, and audit the reversal like any other enforcement change.
   */
  private async reverseGeneralSuspension(
    tx: Prisma.TransactionClient,
    userId: string,
    moderatorId: string,
    appealId: string,
  ) {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { suspendedAt: true },
    });
    if (!user?.suspendedAt) return;
    await tx.user.update({
      where: { id: userId },
      data: { suspendedAt: null, suspensionReason: null },
    });
    await tx.moderationAction.create({
      data: {
        moderatorId,
        actionType: 'USER_UNSUSPENDED',
        targetType: 'USER',
        targetId: userId,
        notes: `General appeal ${appealId} granted — suspension lifted`,
      },
    });
  }

  /**
   * Reverse a moderation action for a granted appeal. Uses the stored
   * previousState where the action captured one; writes an inverse
   * ModerationAction so the reversal is itself audited.
   */
  private async reverseAction(
    tx: Prisma.TransactionClient,
    action: {
      id: string;
      actionType: ModerationActionType;
      targetType: ModerationTargetType;
      targetId: string;
      previousState: string | null;
    },
    moderatorId: string,
    appealId: string,
  ) {
    const inverse = INVERSE_ACTION[action.actionType];
    if (!inverse) return; // REPORT_* and CONTENT_RESTORED have no inverse here

    const prev = action.previousState;
    switch (inverse) {
      case 'USER_UNSUSPENDED':
        await tx.user.update({
          where: { id: action.targetId },
          data: { suspendedAt: null, suspensionReason: null },
        });
        break;
      case 'USER_SUSPENDED':
        await tx.user.update({
          where: { id: action.targetId },
          data: { suspendedAt: new Date(), suspensionReason: 'Appeal reversal' },
        });
        break;
      case 'STORE_RESTORED':
        await tx.store.update({
          where: { id: action.targetId },
          data: { status: StoreStatus.ACTIVE },
        });
        break;
      case 'STORE_SUSPENDED':
        await tx.store.update({
          where: { id: action.targetId },
          data: { status: StoreStatus.SUSPENDED },
        });
        break;
      case 'VENDOR_RESTORED':
        await tx.vendor.update({
          where: { userId: action.targetId },
          data: { status: VendorStatus.ACTIVE },
        });
        break;
      case 'VENDOR_SUSPENDED':
        await tx.vendor.update({
          where: { userId: action.targetId },
          data: { status: VendorStatus.SUSPENDED },
        });
        break;
      case 'CONTENT_RESTORED':
        if (action.targetType === 'LISTING') {
          await tx.listing.update({
            where: { id: action.targetId },
            data: {
              status:
                prev === 'DRAFT'
                  ? ListingStatus.DRAFT
                  : ListingStatus.PUBLISHED,
            },
          });
        } else {
          await tx.creatorPost.update({
            where: { id: action.targetId },
            data: {
              status:
                prev === 'DRAFT'
                  ? CreatorPostStatus.DRAFT
                  : CreatorPostStatus.PUBLISHED,
            },
          });
        }
        break;
      case 'CONTENT_ARCHIVED':
        if (action.targetType === 'LISTING') {
          await tx.listing.update({
            where: { id: action.targetId },
            data: { status: ListingStatus.ARCHIVED },
          });
        } else {
          await tx.creatorPost.update({
            where: { id: action.targetId },
            data: { status: CreatorPostStatus.ARCHIVED },
          });
        }
        break;
      case 'REVIEW_RESTORED':
        await tx.storeReview.update({
          where: { id: action.targetId },
          data: { status: StoreReviewStatus.PUBLISHED },
        });
        break;
      case 'REVIEW_HIDDEN':
      case 'REVIEW_REMOVED':
        await tx.storeReview.update({
          where: { id: action.targetId },
          data: { status: StoreReviewStatus.HIDDEN },
        });
        break;
      case 'COMMENT_RESTORED':
        await tx.comment.update({
          where: { id: action.targetId },
          data: { deletedAt: null },
        });
        break;
      case 'COMMENT_REMOVED':
        await tx.comment.update({
          where: { id: action.targetId },
          data: { deletedAt: new Date() },
        });
        break;
      default:
        return;
    }

    await tx.moderationAction.create({
      data: {
        moderatorId,
        actionType: inverse,
        targetType: action.targetType,
        targetId: action.targetId,
        previousState: prev,
        notes: `Reversal of action ${action.id} — appeal ${appealId} granted`,
      },
    });
  }

  // ─── internals ─────────────────────────────────────────────────────

  private async findReport(kind: ReportKind, id: string) {
    switch (kind) {
      case 'COMMENT':
        return this.prisma.commentReport.findUnique({ where: { id } });
      case 'REVIEW':
      case 'REVIEW_REPLY':
        return this.prisma.reviewReport.findUnique({ where: { id } });
      case 'CONVERSATION':
        return this.prisma.messageReport.findUnique({ where: { id } });
      default:
        return this.prisma.contentReport.findUnique({ where: { id } });
    }
  }

  private reportTargetRef(
    kind: ReportKind,
    report: { targetId?: string; commentId?: string; reviewId?: string | null; replyId?: string | null; conversationId?: string },
  ): { type: ModerationTargetType; id: string } {
    switch (kind) {
      case 'COMMENT':
        return { type: 'COMMENT', id: report.commentId! };
      case 'REVIEW':
        return { type: 'REVIEW', id: report.reviewId! };
      case 'REVIEW_REPLY':
        return { type: 'REVIEW_REPLY', id: report.replyId! };
      case 'CONVERSATION':
        return { type: 'CONVERSATION', id: report.conversationId! };
      default:
        return { type: kind as ModerationTargetType, id: report.targetId! };
    }
  }

  private async updateReportStatus(
    tx: Prisma.TransactionClient,
    kind: ReportKind,
    id: string,
    status: ReportStatus,
  ) {
    const data = { status };
    switch (kind) {
      case 'COMMENT':
        return tx.commentReport.update({ where: { id }, data });
      case 'REVIEW':
      case 'REVIEW_REPLY':
        return tx.reviewReport.update({ where: { id }, data });
      case 'CONVERSATION':
        return tx.messageReport.update({ where: { id }, data });
      default:
        return tx.contentReport.update({ where: { id }, data });
    }
  }

  private async markReportResolved(
    tx: Prisma.TransactionClient,
    source: ReportSource,
    id: string,
  ) {
    const data = { status: ReportStatus.RESOLVED };
    switch (source) {
      case 'COMMENT':
        return tx.commentReport.update({ where: { id }, data });
      case 'REVIEW':
        return tx.reviewReport.update({ where: { id }, data });
      case 'MESSAGE':
        return tx.messageReport.update({ where: { id }, data });
      case 'CONTENT':
        return tx.contentReport.update({ where: { id }, data });
    }
  }
}

const INVERSE_ACTION: Partial<Record<ModerationActionType, ModerationActionType>> = {
  USER_SUSPENDED: 'USER_UNSUSPENDED',
  USER_UNSUSPENDED: 'USER_SUSPENDED',
  STORE_SUSPENDED: 'STORE_RESTORED',
  STORE_RESTORED: 'STORE_SUSPENDED',
  VENDOR_SUSPENDED: 'VENDOR_RESTORED',
  VENDOR_RESTORED: 'VENDOR_SUSPENDED',
  CONTENT_ARCHIVED: 'CONTENT_RESTORED',
  CONTENT_RESTORED: 'CONTENT_ARCHIVED',
  REVIEW_HIDDEN: 'REVIEW_RESTORED',
  REVIEW_RESTORED: 'REVIEW_HIDDEN',
  REVIEW_REMOVED: 'REVIEW_RESTORED',
  COMMENT_REMOVED: 'COMMENT_RESTORED',
  COMMENT_RESTORED: 'COMMENT_REMOVED',
};
