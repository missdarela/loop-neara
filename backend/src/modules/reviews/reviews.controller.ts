import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { ReviewsService } from './reviews.service';
import {
  CreateReviewDto,
  CreateReviewReplyDto,
  ReportReviewDto,
  StoreReviewsQueryDto,
  UpdateReviewDto,
  UpdateReviewReplyDto,
  VendorReviewsQueryDto,
} from './dto/reviews.dto';

/**
 * Store reviews — customer-submitted ratings (no purchase verification
 * exists on FYND; nothing here claims one).
 *
 *   POST   /reviews                      create the caller's review
 *   GET    /reviews/mine                 my submitted reviews
 *   PATCH  /reviews/:id                  edit my review (revision kept)
 *   DELETE /reviews/:id                  delete my review
 *   GET    /reviews/store/:slug          public list (?sort=newest|highest)
 *   GET    /reviews/store/:slug/summary  public rating aggregate
 *
 *   GET    /reviews/vendor               reviews for an owned store
 *   GET    /reviews/vendor/summary       aggregate for an owned store
 *
 *   POST   /reviews/:id/replies          owning vendor's public reply
 *   PATCH  /review-replies/:id           vendor edits their reply
 *   DELETE /review-replies/:id           vendor deletes their reply
 *   POST   /reviews/:id/report           report a review
 *   POST   /review-replies/:id/report    report a reply
 *
 * Store reads are anonymous-safe; every write needs a JWT. Ownership is
 * enforced server-side — the client only ever supplies content fields.
 */
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  // ─── customer reviews ──────────────────────────────────────────────

  @Post()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  createReview(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviews.create(user.id, dto);
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  myReviews(@CurrentUser() user: AuthenticatedUser) {
    return this.reviews.listMine(user.id);
  }

  @Get('vendor')
  @UseGuards(JwtAuthGuard)
  vendorReviews(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: VendorReviewsQueryDto,
  ) {
    return this.reviews.listForVendor(
      user.id,
      query.storeId,
      query.cursor,
      query.limit,
    );
  }

  @Get('vendor/summary')
  @UseGuards(JwtAuthGuard)
  vendorSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: VendorReviewsQueryDto,
  ) {
    return this.reviews.summaryForVendor(user.id, query.storeId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  updateReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviews.update(user.id, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  deleteReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.reviews.remove(user.id, id);
  }

  @Get('store/:slug')
  storeReviews(
    @Param('slug') slug: string,
    @Query() query: StoreReviewsQueryDto,
  ) {
    return this.reviews.listForStore(slug, {
      cursor: query.cursor,
      limit: query.limit,
      sort: query.sort,
    });
  }

  @Get('store/:slug/summary')
  storeReviewSummary(@Param('slug') slug: string) {
    return this.reviews.summaryForStore(slug);
  }

  // ─── vendor replies ────────────────────────────────────────────────

  @Post(':id/replies')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  createReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') reviewId: string,
    @Body() dto: CreateReviewReplyDto,
  ) {
    return this.reviews.createReply(user.id, reviewId, dto);
  }

  // ─── reports ───────────────────────────────────────────────────────

  @Post(':id/report')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  reportReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') reviewId: string,
    @Body() dto: ReportReviewDto,
  ) {
    return this.reviews.reportReview(user.id, reviewId, dto);
  }
}

/**
 * Reply management lives under its own collection so /reviews/:id stays
 * customer-review-shaped.
 */
@Controller('review-replies')
export class ReviewRepliesController {
  constructor(private readonly reviews: ReviewsService) {}

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  updateReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateReviewReplyDto,
  ) {
    return this.reviews.updateReply(user.id, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  deleteReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.reviews.removeReply(user.id, id);
  }

  @Post(':id/report')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  reportReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') replyId: string,
    @Body() dto: ReportReviewDto,
  ) {
    return this.reviews.reportReply(user.id, replyId, dto);
  }
}
