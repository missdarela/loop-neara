import {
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
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { RequireVerifiedEmail } from '../auth/require-verified-email.decorator';
import { CreateListingDto } from './dto/create-listing.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { FeedQueryDto } from './dto/feed-query.dto';
import { SearchQueryDto } from './dto/search-query.dto';
import { ListingsService } from './listings.service';

const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

/** Common video containers; octet-stream tolerated for generic clients. */
const VIDEO_MIME =
  /^(video\/(mp4|quicktime|webm|x-matroska|mpeg|mp2t|3gpp|3gpp2|x-msvideo|x-m4v|ogg)|application\/octet-stream)$/;
const IMAGE_MIME = /^(image\/(jpeg|png|webp)|application\/octet-stream)$/;

/**
 * Listing routes. `GET /:slug` is public (published listings only);
 * every other route is JWT-guarded and resolves ownership through the
 * caller's store — a vendor can only ever touch their own listings.
 */
@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  /** Create a draft listing for the caller's store. 404 for non-vendors. */
  @Post()
  @UseGuards(JwtAuthGuard)
  @RequireVerifiedEmail()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateListingDto,
  ) {
    return { listing: await this.listingsService.create(user.id, dto) };
  }

  /**
   * Public Window Shop feed — anonymous-safe, no auth guard.
   * Declared before @Get(':slug') so "feed" isn't read as a slug.
   */
  @Get('feed')
  async feed(@Query() query: FeedQueryDto) {
    return this.listingsService.feed(query);
  }

  /**
   * Public keyword search — anonymous-safe, no auth guard. Same discovery
   * eligibility and cursor pagination as the feed, plus `q` matching on
   * title/description/store name. Declared before @Get(':slug') so
   * "search" isn't read as a slug.
   */
  @Get('search')
  async search(@Query() query: SearchQueryDto) {
    return this.listingsService.search(query);
  }

  /**
   * "More from this store" — eligible listings sharing the viewed
   * listing's store, excluding itself. Same discovery eligibility and
   * cursor pagination as the feed; anonymous-safe.
   */
  @Get(':slug/related')
  async related(@Param('slug') slug: string, @Query() query: FeedQueryDto) {
    return this.listingsService.related(slug, query);
  }

  /** Public listing detail — only PUBLISHED listings are visible. */
  @Get(':slug')
  async findBySlug(@Param('slug') slug: string) {
    return { listing: await this.listingsService.findBySlug(slug) };
  }

  /**
   * Owner-only update. `status` transitions live here:
   * `{"status":"PUBLISHED"}` runs the full publish gate,
   * `{"status":"ARCHIVED"}` unpublishes/removes from public view.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @RequireVerifiedEmail()
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateListingDto,
  ) {
    return { listing: await this.listingsService.update(user.id, id, dto) };
  }

  /** Soft delete — archives the listing; the row and media are kept. */
  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return { listing: await this.listingsService.archive(user.id, id) };
  }

  /**
   * Attach a video (multipart form-data, field "video").
   * Uploaded to loop-neara/listings/{listingId} on Cloudinary.
   */
  @Post(':id/videos')
  @UseGuards(JwtAuthGuard)
  @RequireVerifiedEmail()
  @UseInterceptors(
    FileInterceptor('video', { limits: { fileSize: MAX_VIDEO_BYTES } }),
  )
  async addVideo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_VIDEO_BYTES }),
          new FileTypeValidator({ fileType: VIDEO_MIME }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    return { video: await this.listingsService.addVideo(user.id, id, file) };
  }

  /**
   * Attach an optional photo (multipart form-data, field "image";
   * optional form field "altText").
   */
  @Post(':id/images')
  @UseGuards(JwtAuthGuard)
  @RequireVerifiedEmail()
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_BYTES } }),
  )
  async addImage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body('altText') altText: string | undefined,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_IMAGE_BYTES }),
          new FileTypeValidator({ fileType: IMAGE_MIME }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    return {
      image: await this.listingsService.addImage(user.id, id, file, altText),
    };
  }

  /**
   * Remove a video or image by id — deletes the Cloudinary asset and the
   * DB row. The last video of a PUBLISHED listing cannot be removed.
   */
  @Delete(':id/media/:mediaId')
  @UseGuards(JwtAuthGuard)
  async deleteMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('mediaId') mediaId: string,
  ) {
    return this.listingsService.deleteMedia(user.id, id, mediaId);
  }
}
