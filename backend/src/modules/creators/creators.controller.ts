import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  FileTypeValidator,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { CreatorPostStatus } from '@prisma/client';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { RequireVerifiedEmail } from '../auth/require-verified-email.decorator';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { CreatorsService } from './creators.service';
import { CreatorPostsService } from './creator-posts.service';
import { FeedService } from './feed.service';
import {
  ActivateCreatorDto,
  CreateCreatorPostDto,
  CreatorSearchDto,
  ReorderCreatorMediaDto,
  UpdateCreatorPostDto,
  UpdateCreatorProfileDto,
} from './dto/creator.dto';
import { FeedQueryDto } from '../listings/dto/feed-query.dto';

const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB — covers videos; images are far smaller

/** Same accepted set as the listing upload routes (image or video). */
const CREATOR_MEDIA_MIME =
  /^(video\/(mp4|quicktime|webm|x-matroska|mpeg|mp2t|3gpp|3gpp2|x-msvideo|x-m4v|ogg)|image\/(jpeg|png|webp)|application\/octet-stream)$/;

/**
 * Creator routes — profile, follows and the unified discovery feed.
 *
 * Public (anonymous-safe):
 *   GET  /creators/:username          Public creator profile
 *   GET  /creators/:username/followers Follower list
 *   GET  /feed                        Unified Window Shop feed
 *
 * Authenticated:
 *   POST   /creators/activate         Create creator profile
 *   GET    /creators/me               Own profile + counts
 *   PATCH  /creators/me               Update profile
 *   GET    /creators/me/following     Creators the caller follows
 *   GET    /creators/:username/follow-status  Follow state for a profile
 *   POST   /creators/:username/follow / DELETE …/follow
 *   GET    /feed/following            Feed of followed creators' posts
 *   POST/PATCH/DELETE /creators/me/posts…  Post management
 */
@Controller()
export class CreatorsController {
  constructor(
    private readonly creators: CreatorsService,
    private readonly posts: CreatorPostsService,
    private readonly feed: FeedService,
  ) {}

  // ─── unified feed (public) ───────────────────────────────────────────

  /** Declared before /creators routes — root-level path, no conflict. */
  @Get('feed')
  async unifiedFeed(@Query() query: FeedQueryDto) {
    return this.feed.unifiedFeed(query);
  }

  @Get('feed/following')
  @UseGuards(JwtAuthGuard)
  async followingFeed(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: FeedQueryDto,
  ) {
    return this.feed.followingFeed(user.id, query);
  }

  // ─── activation & own profile ────────────────────────────────────────

  @Post('creators/activate')
  @UseGuards(JwtAuthGuard)
  @RequireVerifiedEmail()
  async activate(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ActivateCreatorDto,
  ) {
    return this.creators.activate(user.id, dto);
  }

  @Get('creators/me')
  @UseGuards(JwtAuthGuard)
  async myProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.creators.getMyProfile(user.id);
  }

  @Patch('creators/me')
  @UseGuards(JwtAuthGuard)
  @RequireVerifiedEmail()
  async updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateCreatorProfileDto,
  ) {
    return this.creators.updateMyProfile(user.id, dto);
  }

  @Get('creators/me/following')
  @UseGuards(JwtAuthGuard)
  async myFollowing(@CurrentUser() user: AuthenticatedUser) {
    return this.creators.listMyFollowing(user.id);
  }

  // ─── public profile & follows ────────────────────────────────────────

  /**
   * GET /creators/search — public creator discovery by display name or
   * username. Declared before :username so "search" isn't read as one.
   */
  @Get('creators/search')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async searchCreators(@Query() query: CreatorSearchDto) {
    return this.creators.searchCreators(query);
  }

  @Get('creators/:username')
  @UseGuards(OptionalJwtAuthGuard)
  async publicProfile(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('username') username: string,
  ) {
    // Anonymous-safe — an absent token yields safe defaults; when a
    // token is present the viewer's isFollowing/isOwner are accurate.
    return this.creators.getPublicProfile(username, user?.id);
  }

  @Get('creators/:username/follow-status')
  @UseGuards(JwtAuthGuard)
  async followStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('username') username: string,
  ) {
    return this.creators.getFollowStatus(user.id, username);
  }

  @Get('creators/:username/followers')
  async followers(
    @Param('username') username: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const n = limit ? Number(limit) : undefined;
    return this.creators.listFollowers(
      username,
      cursor,
      n !== undefined && Number.isFinite(n) ? Math.min(Math.max(n, 1), 100) : 50,
    );
  }

  @Post('creators/:username/follow')
  @UseGuards(JwtAuthGuard)
  async follow(
    @CurrentUser() user: AuthenticatedUser,
    @Param('username') username: string,
  ) {
    return this.creators.follow(user.id, username);
  }

  @Delete('creators/:username/follow')
  @UseGuards(JwtAuthGuard)
  async unfollow(
    @CurrentUser() user: AuthenticatedUser,
    @Param('username') username: string,
  ) {
    return this.creators.unfollow(user.id, username);
  }

  // ─── own posts ───────────────────────────────────────────────────────

  @Post('creators/me/posts')
  @UseGuards(JwtAuthGuard)
  @RequireVerifiedEmail()
  async createPost(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCreatorPostDto,
  ) {
    return this.posts.create(user.id, dto);
  }

  @Get('creators/me/posts')
  @UseGuards(JwtAuthGuard)
  async listPosts(
    @CurrentUser() user: AuthenticatedUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: CreatorPostStatus,
  ) {
    if (
      status !== undefined &&
      !Object.values(CreatorPostStatus).includes(status)
    ) {
      throw new BadRequestException(
        'status must be one of DRAFT, PUBLISHED, ARCHIVED',
      );
    }
    const n = limit ? Number(limit) : undefined;
    return this.posts.listMine(user.id, {
      cursor,
      limit:
        n !== undefined && Number.isFinite(n)
          ? Math.min(Math.max(n, 1), 50)
          : 24,
      status,
    });
  }

  @Get('creators/me/posts/:id')
  @UseGuards(JwtAuthGuard)
  async getPost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.posts.getMine(user.id, id);
  }

  @Patch('creators/me/posts/:id')
  @UseGuards(JwtAuthGuard)
  async updatePost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateCreatorPostDto,
  ) {
    return this.posts.update(user.id, id, dto);
  }

  /**
   * Attach one image or video (multipart form-data, field "media").
   * The media kind is derived server-side from the MIME type — the
   * client never declares VIDEO vs IMAGE. DRAFT posts only.
   */
  @Post('creators/me/posts/:id/media')
  @UseGuards(JwtAuthGuard)
  @RequireVerifiedEmail()
  @UseInterceptors(
    FileInterceptor('media', { limits: { fileSize: MAX_VIDEO_BYTES } }),
  )
  async addMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_VIDEO_BYTES }),
          new FileTypeValidator({ fileType: CREATOR_MEDIA_MIME }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    return this.posts.addMedia(user.id, id, file);
  }

  /** Persist carousel/mixed-media ordering (DRAFT posts only). */
  @Post('creators/me/posts/:id/media/reorder')
  @UseGuards(JwtAuthGuard)
  async reorderMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReorderCreatorMediaDto,
  ) {
    return this.posts.reorderMedia(user.id, id, dto.mediaIds);
  }

  @Delete('creators/me/posts/:id/media/:mediaId')
  @UseGuards(JwtAuthGuard)
  async removeMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('mediaId') mediaId: string,
  ) {
    return this.posts.removeMedia(user.id, id, mediaId);
  }

  @Post('creators/me/posts/:id/publish')
  @UseGuards(JwtAuthGuard)
  @RequireVerifiedEmail()
  async publishPost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.posts.publish(user.id, id);
  }

  @Post('creators/me/posts/:id/archive')
  @UseGuards(JwtAuthGuard)
  async archivePost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.posts.archive(user.id, id);
  }

  @Delete('creators/me/posts/:id')
  @UseGuards(JwtAuthGuard)
  async deletePost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.posts.remove(user.id, id);
  }

  /**
   * Public single post — canonical share/notification target:
   * /creators/:username/posts/:postId. Declared before the gallery
   * route is safe either way (distinct path depth).
   */
  @Get('creators/:username/posts/:postId')
  async publicPost(
    @Param('username') username: string,
    @Param('postId') postId: string,
  ) {
    return this.creators.getPublicPost(username, postId);
  }

  /**
   * Public creator post gallery — declared AFTER the creators/me/*
   * routes so "me" is never captured as a :username param.
   */
  @Get('creators/:username/posts')
  async publicPosts(
    @Param('username') username: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const n = limit ? Number(limit) : undefined;
    return this.creators.listPublicPosts(
      username,
      cursor,
      n !== undefined && Number.isFinite(n) ? Math.min(Math.max(n, 1), 50) : 12,
    );
  }
}
