import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, VideoPostStatus, VendorStatus } from '@prisma/client';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { CloudinaryFolder } from '../../cloudinary/cloudinary.constants';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateVideoPostDto } from './dto/create-video-post.dto';
import { UpdateVideoPostDto } from './dto/update-video-post.dto';

/** Mirrored from listings — single source enforced via Cloudinary metadata. */
const MIN_VIDEO_SECONDS = 30;
const MAX_VIDEO_SECONDS = 180;

/**
 * Public-safe shape returned by all VideoPost endpoints.
 * Never exposes videoPublicId, store internals, or vendor contact data.
 */
const VIDEO_POST_SELECT = {
  id: true,
  storeId: true,
  listingId: true,
  videoUrl: true,
  thumbnailUrl: true,
  durationSeconds: true,
  caption: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  store: { select: { name: true, slug: true, logoUrl: true } },
  listing: {
    select: { id: true, title: true, slug: true },
  },
} satisfies Prisma.VideoPostSelect;

@Injectable()
export class VideoPostsService {
  private readonly logger = new Logger(VideoPostsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /**
   * POST /video-posts — create a DRAFT post for the caller's store.
   * The caller must be a vendor with a store (any status — publish
   * later requires ACTIVE status).
   */
  async create(userId: string, dto: CreateVideoPostDto) {
    const store = await this.findVendorStore(userId);

    if (dto.listingId) {
      await this.assertListingOwnership(dto.listingId, store.id);
    }

    return this.prisma.videoPost.create({
      data: {
        store: { connect: { id: store.id } },
        listing: dto.listingId ? { connect: { id: dto.listingId } } : undefined,
        caption: dto.caption ?? null,
        status: VideoPostStatus.DRAFT,
      },
      select: VIDEO_POST_SELECT,
    });
  }

  /**
   * PATCH /video-posts/:id — update mutable fields on a DRAFT post.
   * Editing a PUBLISHED or ARCHIVED post is refused; archive first.
   */
  async update(userId: string, postId: string, dto: UpdateVideoPostDto) {
    const post = await this.findOwnedPost(userId, postId);

    if (post.status !== VideoPostStatus.DRAFT) {
      throw new BadRequestException(
        'Only DRAFT posts can be edited. Archive the post first.',
      );
    }

    const store = await this.findVendorStore(userId);

    if (dto.listingId !== undefined && dto.listingId !== null) {
      await this.assertListingOwnership(dto.listingId, store.id);
    }

    const data: Prisma.VideoPostUpdateInput = {};
    if (dto.caption !== undefined) data.caption = dto.caption;
    if (dto.listingId !== undefined) {
      data.listing =
        dto.listingId === null
          ? { disconnect: true }
          : { connect: { id: dto.listingId } };
    }

    return this.prisma.videoPost.update({
      where: { id: post.id },
      data,
      select: VIDEO_POST_SELECT,
    });
  }

  /**
   * POST /video-posts/:id/video — upload the video for a DRAFT post.
   * Enforces: 30s–3min, ≤100 MB (the controller enforces the size limit
   * via Multer), accepted MIME types, and single-video-per-post.
   * Duration comes from Cloudinary — never trusted from the client.
   */
  async uploadVideo(userId: string, postId: string, file: Express.Multer.File) {
    const post = await this.findOwnedPost(userId, postId);

    if (post.status !== VideoPostStatus.DRAFT) {
      throw new BadRequestException(
        'Only DRAFT posts accept a video upload. Archive the post first.',
      );
    }

    if (post.videoPublicId) {
      await this.deleteAssetQuietly(post.videoPublicId);
    }

    const uploaded = await this.cloudinary.uploadVideo(
      file.buffer,
      `${CloudinaryFolder.VideoPosts}/${post.id}`,
    );

    const durationSeconds =
      typeof uploaded.duration === 'number'
        ? Math.round(uploaded.duration)
        : null;

    if (durationSeconds != null) {
      if (durationSeconds < MIN_VIDEO_SECONDS) {
        await this.deleteAssetQuietly(uploaded.public_id);
        throw new BadRequestException(
          `Video must be at least ${MIN_VIDEO_SECONDS} seconds.`,
        );
      }
      if (durationSeconds > MAX_VIDEO_SECONDS) {
        await this.deleteAssetQuietly(uploaded.public_id);
        throw new BadRequestException(
          `Video must be ${MAX_VIDEO_SECONDS / 60} minutes or less.`,
        );
      }
    }

    const videoUrl = uploaded.secure_url;

    try {
      return await this.prisma.videoPost.update({
        where: { id: post.id },
        data: {
          videoUrl,
          videoPublicId: uploaded.public_id,
          thumbnailUrl: this.videoThumbnail(videoUrl),
          durationSeconds,
        },
        select: VIDEO_POST_SELECT,
      });
    } catch (error) {
      await this.deleteAssetQuietly(uploaded.public_id);
      throw error;
    }
  }

  /**
   * POST /video-posts/:id/publish — transition DRAFT → PUBLISHED.
   * Requires: video uploaded, vendor status ACTIVE.
   */
  async publish(userId: string, postId: string) {
    const post = await this.findOwnedPost(userId, postId);

    if (post.status === VideoPostStatus.PUBLISHED) {
      return this.prisma.videoPost.findUniqueOrThrow({
        where: { id: post.id },
        select: VIDEO_POST_SELECT,
      });
    }
    if (post.status === VideoPostStatus.ARCHIVED) {
      throw new BadRequestException(
        'Archived posts cannot be published. Create a new post.',
      );
    }

    if (!post.videoUrl) {
      throw new BadRequestException(
        'Upload a video before publishing.',
      );
    }

    await this.assertVendorActive(userId);

    if (post.store.status !== 'ACTIVE') {
      throw new BadRequestException(
        'This store is deactivated — reactivate it to publish',
      );
    }

    // Same contact-verification gate as listings: an unverified store
    // must not put content into public discovery.
    if (
      !post.store.contactEmailVerified &&
      !post.store.contactPhoneVerified
    ) {
      throw new BadRequestException(
        'Verify a contact email or phone number before publishing',
      );
    }

    return this.prisma.videoPost.update({
      where: { id: post.id },
      data: { status: VideoPostStatus.PUBLISHED },
      select: VIDEO_POST_SELECT,
    });
  }

  /**
   * POST /video-posts/:id/archive — transition any status → ARCHIVED.
   * Removes the post from public discovery immediately.
   */
  async archive(userId: string, postId: string) {
    const post = await this.findOwnedPost(userId, postId);

    return this.prisma.videoPost.update({
      where: { id: post.id },
      data: { status: VideoPostStatus.ARCHIVED },
      select: VIDEO_POST_SELECT,
    });
  }

  /**
   * DELETE /video-posts/:id — permanently delete the post and its
   * Cloudinary asset. Irreversible.
   */
  async remove(userId: string, postId: string) {
    const post = await this.findOwnedPost(userId, postId);

    if (post.videoPublicId) {
      await this.deleteAssetQuietly(post.videoPublicId);
    }

    await this.prisma.videoPost.delete({ where: { id: post.id } });
    return { deleted: { id: post.id } };
  }

  // ---------- helpers ----------

  /**
   * Resolve the caller's vendor + primary store. Any vendor status is
   * accepted here — the ACTIVE check is deferred to publish().
   */
  private async findVendorStore(userId: string) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!vendor) {
      throw new NotFoundException(
        'No vendor account — complete vendor onboarding first',
      );
    }
    const store = await this.prisma.store.findFirst({
      where: { vendorId: vendor.id },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!store) {
      throw new NotFoundException('Vendor has no store');
    }
    return store;
  }

  /**
   * Guard for publish: the vendor must be ACTIVE. Suspended and
   * pending vendors cannot put new content into public discovery.
   */
  private async assertVendorActive(userId: string): Promise<void> {
    const vendor = await this.prisma.vendor.findUnique({
      where: { userId },
      select: { status: true },
    });
    if (!vendor || vendor.status !== VendorStatus.ACTIVE) {
      throw new ForbiddenException(
        'Only active vendors may publish video posts.',
      );
    }
  }

  /**
   * Resolve a VideoPost owned by the caller. Returns 404 whether it
   * does not exist or belongs to another store — intentionally indistinct.
   */
  private async findOwnedPost(userId: string, postId: string) {
    const store = await this.findVendorStore(userId);
    const post = await this.prisma.videoPost.findFirst({
      where: { id: postId, storeId: store.id },
      select: {
        id: true,
        status: true,
        videoUrl: true,
        videoPublicId: true,
        durationSeconds: true,
        store: {
          select: {
            status: true,
            contactEmailVerified: true,
            contactPhoneVerified: true,
          },
        },
      },
    });
    if (!post) {
      throw new NotFoundException('Video post not found');
    }
    return post;
  }

  /**
   * Verify that `listingId` belongs to `storeId` so a vendor cannot
   * cross-link to another vendor's listing.
   */
  private async assertListingOwnership(
    listingId: string,
    storeId: string,
  ): Promise<void> {
    const listing = await this.prisma.listing.findFirst({
      where: { id: listingId, storeId },
      select: { id: true },
    });
    if (!listing) {
      throw new BadRequestException(
        'listingId does not reference a listing owned by your store',
      );
    }
  }

  /** Cloudinary serves a poster frame when the video extension is .jpg. */
  private videoThumbnail(videoUrl: string): string | null {
    return videoUrl.match(/\.[a-zA-Z0-9]+$/)
      ? videoUrl.replace(/\.[a-zA-Z0-9]+$/, '.jpg')
      : null;
  }

  /** Best-effort Cloudinary cleanup — never fails the request. */
  private async deleteAssetQuietly(publicId: string): Promise<void> {
    try {
      await this.cloudinary.deleteMedia(publicId, 'video');
    } catch (error) {
      this.logger.warn(
        `Failed to delete Cloudinary asset ${publicId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
