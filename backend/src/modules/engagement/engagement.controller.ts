import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { CommentsService } from './comments.service';
import { ReactionsService } from './reactions.service';
import { SavesService } from './saves.service';
import {
  CreateCommentDto,
  EngagementStateDto,
  ENGAGEMENT_TARGETS,
  SetReactionDto,
  TargetDto,
  ReportCommentDto,
  UpdateCommentDto,
  type EngagementTargetType,
} from './dto/engagement.dto';

function parseTarget(
  targetType: string | undefined,
  targetId: string | undefined,
): { targetType: EngagementTargetType; targetId: string } {
  if (
    !targetType ||
    !(ENGAGEMENT_TARGETS as readonly string[]).includes(targetType) ||
    !targetId
  ) {
    throw new BadRequestException(
      'targetType (creator_post|listing) and targetId are required',
    );
  }
  return { targetType: targetType as EngagementTargetType, targetId };
}

/**
 * FYND engagement — reactions, comments, saves and the saved
 * collection. Writer routes are JWT-guarded; the read endpoints
 * (summary, comment threads) are anonymous-safe and personalise via
 * OptionalJwtAuthGuard when a token is present.
 *
 *   PUT    /engagement/reactions            set/replace reaction
 *   DELETE /engagement/reactions            remove reaction
 *   GET    /engagement/summary              counts + viewer state (public)
 *   POST   /engagement/state                batch viewer state for cards
 *   GET    /engagement/comments             top-level thread (public)
 *   GET    /engagement/comments/:id/replies reply thread (public)
 *   POST   /engagement/comments             create comment/reply
 *   PATCH  /engagement/comments/:id         edit own
 *   DELETE /engagement/comments/:id         delete own / owner's
 *   POST/DELETE /engagement/comments/:id/like   comment like
 *   POST/DELETE /engagement/comments/:id/pin    owner pin (max 3)
 *   POST   /engagement/comments/:id/report  report comment
 *   POST   /engagement/saves                save item
 *   DELETE /engagement/saves                unsave item
 *   GET    /engagement/saves                saved collection (auth)
 */
@Controller('engagement')
export class EngagementController {
  constructor(
    private readonly reactions: ReactionsService,
    private readonly comments: CommentsService,
    private readonly saves: SavesService,
  ) {}

  // ─── reactions ──────────────────────────────────────────────────────

  @Put('reactions')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async setReaction(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SetReactionDto,
  ) {
    return this.reactions.set(user.id, dto.targetType, dto.targetId, dto.type);
  }

  @Delete('reactions')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async removeReaction(
    @CurrentUser() user: AuthenticatedUser,
    @Query('targetType') targetType?: string,
    @Query('targetId') targetId?: string,
  ) {
    const t = parseTarget(targetType, targetId);
    return this.reactions.remove(user.id, t.targetType, t.targetId);
  }

  @Get('summary')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async summary(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query('targetType') targetType?: string,
    @Query('targetId') targetId?: string,
  ) {
    const t = parseTarget(targetType, targetId);
    return this.reactions.summary(user?.id ?? null, t.targetType, t.targetId);
  }

  @Post('state')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async viewerState(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: EngagementStateDto,
  ) {
    return this.reactions.viewerState(
      user.id,
      dto.creatorPostIds ?? [],
      dto.listingIds ?? [],
    );
  }

  // ─── comments ───────────────────────────────────────────────────────

  @Get('comments')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async listComments(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query('targetType') targetType?: string,
    @Query('targetId') targetId?: string,
    @Query('sort') sort?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const t = parseTarget(targetType, targetId);
    const n = limit ? Number(limit) : undefined;
    return this.comments.list(
      user?.id ?? null,
      t.targetType,
      t.targetId,
      sort === 'newest' ? 'newest' : 'top',
      cursor,
      n !== undefined && Number.isFinite(n) ? n : undefined,
    );
  }

  @Get('comments/:id/replies')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async listReplies(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('id') id: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const n = limit ? Number(limit) : undefined;
    return this.comments.replies(
      user?.id ?? null,
      id,
      cursor,
      n !== undefined && Number.isFinite(n) ? n : undefined,
    );
  }

  @Post('comments')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async createComment(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCommentDto,
  ) {
    return this.comments.create(user.id, dto);
  }

  @Patch('comments/:id')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async updateComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateCommentDto,
  ) {
    return this.comments.update(user.id, id, dto);
  }

  @Delete('comments/:id')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async deleteComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.comments.remove(user.id, id);
  }

  @Post('comments/:id/like')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async likeComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.comments.like(user.id, id);
  }

  @Delete('comments/:id/like')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async unlikeComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.comments.unlike(user.id, id);
  }

  @Post('comments/:id/pin')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async pinComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.comments.pin(user.id, id);
  }

  @Delete('comments/:id/pin')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async unpinComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.comments.unpin(user.id, id);
  }

  @Post('comments/:id/report')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async reportComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReportCommentDto,
  ) {
    return this.comments.report(user.id, id, dto);
  }

  // ─── saves ──────────────────────────────────────────────────────────

  @Post('saves')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async save(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TargetDto,
  ) {
    return this.saves.save(user.id, dto.targetType, dto.targetId);
  }

  @Delete('saves')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async unsave(
    @CurrentUser() user: AuthenticatedUser,
    @Query('targetType') targetType?: string,
    @Query('targetId') targetId?: string,
  ) {
    const t = parseTarget(targetType, targetId);
    return this.saves.unsave(user.id, t.targetType, t.targetId);
  }

  @Get('saves')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async listSaves(
    @CurrentUser() user: AuthenticatedUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const n = limit ? Number(limit) : undefined;
    return this.saves.list(
      user.id,
      cursor,
      n !== undefined && Number.isFinite(n) ? n : undefined,
    );
  }
}
