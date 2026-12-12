import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CreatorMediaType, CreatorPostStatus, Prisma } from '@prisma/client';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { CloudinaryFolder } from '../../cloudinary/cloudinary.constants';
import { PrismaService } from '../../prisma/prisma.service';
import {
  decodeCursor,
  encodeCursor,
} from '../listings/discovery/cursor';
import {
  CreateCreatorPostDto,
  CreatorPostLocationDto,
  UpdateCreatorPostDto,
} from './dto/creator.dto';

/** Media rules enforced at publish time (and partially at upload time). */
const MAX_MEDIA_PER_POST = 10;
const MAX_IMAGES_PER_POST = 10;

/**
 * Server-side size cap for image uploads — mirrors the client rule in
 * src/lib/creator-media.ts (10 MB). The transport-level multer cap is
 * 100 MB to accommodate videos; image size is enforced per-kind here,
 * after the MIME-derived media type is known.
 */
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * Owner-facing post shape — includes DRAFT/ARCHIVED posts and media
 * internals needed by the studio (publicId stays server-side only in
 * selects that feed the API; it is stripped before returning).
 */
const POST_SELECT = {
  id: true,
  caption: true,
  locationLabel: true,
  topics: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  // Structured area — emitted to the owner so the composer can show
  // the picked place; public feed selects emit city/state only.
  location: {
    select: {
      city: true,
      state: true,
      country: true,
      latitude: true,
      longitude: true,
    },
  },
  media: {
    select: {
      id: true,
      type: true,
      url: true,
      thumbnailUrl: true,
      durationSeconds: true,
      altText: true,
      sortOrder: true,
    },
    orderBy: { sortOrder: 'asc' as const },
  },
} satisfies Prisma.CreatorPostSelect;

type PostRow = Prisma.CreatorPostGetPayload<{ select: typeof POST_SELECT }>;

function toApiPost(row: PostRow) {
  return {
    ...row,
    topics: Array.isArray(row.topics) ? row.topics : [],
    media: row.media.map((m) => ({
      id: m.id,
      type: m.type,
      url: m.url,
      thumbnailUrl: m.thumbnailUrl,
      durationSeconds: m.durationSeconds,
      altText: m.altText,
      sortOrder: m.sortOrder,
    })),
  };
}

@Injectable()
export class CreatorPostsService {
  private readonly logger = new Logger(CreatorPostsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  // ─── CRUD ────────────────────────────────────────────────────────────

  /** POST /creators/me/posts — create a DRAFT post for the caller. */
  async create(userId: string, dto: CreateCreatorPostDto) {
    const profile = await this.requireProfile(userId);
    const post = await this.prisma.creatorPost.create({
      data: {
        creator: { connect: { id: profile.id } },
        caption: dto.caption ?? null,
        locationLabel: dto.locationLabel ?? null,
        ...(dto.location
          ? { location: { create: this.locationData(dto.location) } }
          : {}),
        topics: dto.topics ?? [],
        status: CreatorPostStatus.DRAFT,
      },
      select: POST_SELECT,
    });
    return { post: toApiPost(post) };
  }

  /**
   * GET /creators/me/posts — the caller's posts, newest first,
   * cursor-paginated on (createdAt, id) like the public surfaces.
   * `status` narrows to one lifecycle bucket; `counts` returns the
   * per-status totals so the studio can render stat cards without
   * walking every page.
   */
  async listMine(
    userId: string,
    opts: { cursor?: string; limit?: number; status?: CreatorPostStatus } = {},
  ) {
    const profile = await this.requireProfile(userId);
    const limit = opts.limit ?? 24;

    const decoded = opts.cursor ? decodeCursor(opts.cursor) : null;
    if (opts.cursor && !decoded) {
      throw new BadRequestException('Invalid cursor');
    }

    const where: Prisma.CreatorPostWhereInput = {
      creatorId: profile.id,
      ...(opts.status ? { status: opts.status } : {}),
      ...(decoded
        ? {
            OR: [
              { createdAt: { lt: decoded.createdAt } },
              { createdAt: decoded.createdAt, id: { lt: decoded.id } },
            ],
          }
        : {}),
    };

    const [rows, grouped] = await Promise.all([
      this.prisma.creatorPost.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        select: POST_SELECT,
      }),
      this.prisma.creatorPost.groupBy({
        by: ['status'],
        where: { creatorId: profile.id },
        _count: { _all: true },
      }),
    ]);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    const byStatus = new Map(grouped.map((g) => [g.status, g._count._all]));

    return {
      posts: page.map(toApiPost),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt, id: last.id })
          : null,
      counts: {
        drafts: byStatus.get(CreatorPostStatus.DRAFT) ?? 0,
        published: byStatus.get(CreatorPostStatus.PUBLISHED) ?? 0,
        archived: byStatus.get(CreatorPostStatus.ARCHIVED) ?? 0,
      },
    };
  }

  /** GET /creators/me/posts/:id — one owned post. */
  async getMine(userId: string, postId: string) {
    const post = await this.findOwnedPost(userId, postId);
    const full = await this.prisma.creatorPost.findUniqueOrThrow({
      where: { id: post.id },
      select: POST_SELECT,
    });
    return { post: toApiPost(full) };
  }

  /**
   * PATCH /creators/me/posts/:id — caption/location/topics edits.
   * Allowed on DRAFT and PUBLISHED; ARCHIVED posts are frozen.
   */
  async update(userId: string, postId: string, dto: UpdateCreatorPostDto) {
    const post = await this.findOwnedPost(userId, postId);
    if (post.status === CreatorPostStatus.ARCHIVED) {
      throw new BadRequestException('Archived posts cannot be edited');
    }

    const data: Prisma.CreatorPostUpdateInput = {};
    if (dto.caption !== undefined) data.caption = dto.caption;
    if (dto.locationLabel !== undefined) data.locationLabel = dto.locationLabel;
    if (dto.topics !== undefined) data.topics = dto.topics;

    let orphanLocationId: string | null = null;
    if (dto.location !== undefined) {
      if (dto.location === null) {
        data.location = { disconnect: true };
        orphanLocationId = post.locationId;
      } else if (post.locationId) {
        data.location = { update: this.locationData(dto.location) };
      } else {
        data.location = { create: this.locationData(dto.location) };
      }
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No updatable fields provided');
    }

    const updated = await this.prisma.creatorPost.update({
      where: { id: post.id },
      data,
      select: POST_SELECT,
    });

    // Deleting a disconnected location is best-effort cleanup — the
    // post no longer references it and it is unique to this post.
    if (orphanLocationId) {
      await this.prisma.location
        .delete({ where: { id: orphanLocationId } })
        .catch(() => undefined);
    }

    return { post: toApiPost(updated) };
  }

  // ─── media ───────────────────────────────────────────────────────────

  /**
   * POST /creators/me/posts/:id/media — attach one image or video to a
   * DRAFT post. Type is derived from the uploaded MIME type; the client
   * never declares it. Enforces: ≤1 video, ≤10 media total.
   */
  async addMedia(userId: string, postId: string, file: Express.Multer.File) {
    const post = await this.findOwnedPost(userId, postId);
    if (post.status !== CreatorPostStatus.DRAFT) {
      throw new BadRequestException(
        'Only DRAFT posts accept media changes. Archive the post first.',
      );
    }

    const type = mediaTypeFromMime(file.mimetype);
    if (!type) {
      throw new BadRequestException(
        'Unsupported media type — upload a JPEG/PNG/WebP image or a video file',
      );
    }
    if (type === CreatorMediaType.IMAGE && file.size > MAX_IMAGE_BYTES) {
      throw new BadRequestException(
        'Images must be 10 MB or smaller — choose a smaller file',
      );
    }

    const existing = await this.prisma.creatorPostMedia.findMany({
      where: { postId: post.id },
      select: { type: true },
    });
    if (existing.length >= MAX_MEDIA_PER_POST) {
      throw new BadRequestException(
        `A post can have at most ${MAX_MEDIA_PER_POST} media items`,
      );
    }
    if (type === CreatorMediaType.VIDEO) {
      if (existing.some((m) => m.type === CreatorMediaType.VIDEO)) {
        throw new BadRequestException('A post can contain only one video');
      }
      // A video post is standalone — images are not allowed alongside it.
      if (existing.some((m) => m.type === CreatorMediaType.IMAGE)) {
        throw new BadRequestException(
          'A video post cannot contain images — remove the images first',
        );
      }
    } else if (existing.some((m) => m.type === CreatorMediaType.VIDEO)) {
      throw new BadRequestException(
        'A video post cannot contain images — remove the video first',
      );
    } else if (
      existing.filter((m) => m.type === CreatorMediaType.IMAGE).length >=
      MAX_IMAGES_PER_POST
    ) {
      throw new BadRequestException(
        `A post can have at most ${MAX_IMAGES_PER_POST} images`,
      );
    }

    const folder = `${CloudinaryFolder.CreatorPosts}/${post.id}`;
    const uploaded =
      type === CreatorMediaType.VIDEO
        ? await this.cloudinary.uploadVideo(file.buffer, folder)
        : await this.cloudinary.uploadImage(file.buffer, folder);

    const durationSeconds =
      typeof uploaded.duration === 'number'
        ? Math.round(uploaded.duration)
        : null;

    try {
      const media = await this.prisma.creatorPostMedia.create({
        data: {
          postId: post.id,
          type,
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
          thumbnailUrl:
            type === CreatorMediaType.VIDEO
              ? this.videoThumbnail(uploaded.secure_url)
              : null,
          durationSeconds,
          sortOrder: existing.length,
        },
        select: {
          id: true,
          type: true,
          url: true,
          thumbnailUrl: true,
          durationSeconds: true,
          altText: true,
          sortOrder: true,
        },
      });
      return { media };
    } catch (error) {
      await this.deleteAssetQuietly(uploaded.public_id, type);
      throw error;
    }
  }

  /** DELETE /creators/me/posts/:id/media/:mediaId — remove one item (DRAFT). */
  async removeMedia(userId: string, postId: string, mediaId: string) {
    const post = await this.findOwnedPost(userId, postId);
    if (post.status !== CreatorPostStatus.DRAFT) {
      throw new BadRequestException(
        'Only DRAFT posts accept media changes. Archive the post first.',
      );
    }
    const media = await this.prisma.creatorPostMedia.findFirst({
      where: { id: mediaId, postId: post.id },
      select: { id: true, type: true, publicId: true },
    });
    if (!media) {
      throw new NotFoundException('Media not found');
    }

    await this.prisma.creatorPostMedia.delete({ where: { id: media.id } });
    await this.deleteAssetQuietly(media.publicId, media.type);
    return { deleted: { id: media.id } };
  }

  /**
   * POST /creators/me/posts/:id/media/reorder — persist carousel/mixed
   * ordering. `mediaIds` must be exactly the post's current media set.
   */
  async reorderMedia(
    userId: string,
    postId: string,
    mediaIds: string[],
  ) {
    const post = await this.findOwnedPost(userId, postId);
    if (post.status !== CreatorPostStatus.DRAFT) {
      throw new BadRequestException(
        'Only DRAFT posts accept media changes. Archive the post first.',
      );
    }

    const existing = await this.prisma.creatorPostMedia.findMany({
      where: { postId: post.id },
      select: { id: true },
    });
    const existingIds = new Set(existing.map((m) => m.id));
    const givenIds = new Set(mediaIds);
    const sameSet =
      existingIds.size === givenIds.size &&
      [...existingIds].every((id) => givenIds.has(id));
    if (!sameSet) {
      throw new BadRequestException(
        'mediaIds must contain exactly the post’s current media ids',
      );
    }

    await this.prisma.$transaction(
      mediaIds.map((id, index) =>
        this.prisma.creatorPostMedia.update({
          where: { id },
          data: { sortOrder: index },
        }),
      ),
    );

    const full = await this.prisma.creatorPost.findUniqueOrThrow({
      where: { id: post.id },
      select: POST_SELECT,
    });
    return { post: toApiPost(full) };
  }

  // ─── lifecycle ───────────────────────────────────────────────────────

  /**
   * POST /creators/me/posts/:id/publish — DRAFT → PUBLISHED.
   * Validates the media composition rules; idempotent when already live.
   */
  async publish(userId: string, postId: string) {
    const post = await this.findOwnedPost(userId, postId);
    if (post.status === CreatorPostStatus.PUBLISHED) {
      const full = await this.prisma.creatorPost.findUniqueOrThrow({
        where: { id: post.id },
        select: POST_SELECT,
      });
      return { post: toApiPost(full) };
    }
    if (post.status === CreatorPostStatus.ARCHIVED) {
      throw new BadRequestException(
        'Archived posts cannot be published. Create a new post.',
      );
    }

    const media = await this.prisma.creatorPostMedia.findMany({
      where: { postId: post.id },
      select: { type: true },
    });
    this.assertPublishableMedia(media.map((m) => m.type));

    const updated = await this.prisma.creatorPost.update({
      where: { id: post.id },
      data: { status: CreatorPostStatus.PUBLISHED },
      select: POST_SELECT,
    });
    return { post: toApiPost(updated) };
  }

  /** POST /creators/me/posts/:id/archive — any status → ARCHIVED. */
  async archive(userId: string, postId: string) {
    const post = await this.findOwnedPost(userId, postId);
    const updated = await this.prisma.creatorPost.update({
      where: { id: post.id },
      data: { status: CreatorPostStatus.ARCHIVED },
      select: POST_SELECT,
    });
    return { post: toApiPost(updated) };
  }

  /** DELETE /creators/me/posts/:id — hard delete + Cloudinary cleanup. */
  async remove(userId: string, postId: string) {
    const post = await this.findOwnedPost(userId, postId);
    const media = await this.prisma.creatorPostMedia.findMany({
      where: { postId: post.id },
      select: { type: true, publicId: true },
    });
    for (const m of media) {
      await this.deleteAssetQuietly(m.publicId, m.type);
    }
    await this.prisma.creatorPost.delete({ where: { id: post.id } });
    return { deleted: { id: post.id } };
  }

  // ─── helpers ─────────────────────────────────────────────────────────

  private async requireProfile(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException(
        'No creator profile — activate creator first',
      );
    }
    return profile;
  }

  /**
   * Resolve a post owned by the caller's creator profile. 404 whether it
   * doesn't exist or belongs to someone else — intentionally indistinct.
   */
  private async findOwnedPost(userId: string, postId: string) {
    const profile = await this.requireProfile(userId);
    const post = await this.prisma.creatorPost.findFirst({
      where: { id: postId, creatorId: profile.id },
      select: { id: true, status: true, locationId: true },
    });
    if (!post) {
      throw new NotFoundException('Post not found');
    }
    return post;
  }

  /**
   * Publish gate — the composition rules for every creator post format:
   *  - at least one media item
   *  - one standalone video (no video carousels, no mixed posts)
   *  - image-only posts: 1 image (single) or 2–10 (carousel)
   * Mixed media is rejected at publish even though legacy posts from
   * before this rule may still exist — they stay renderable but the
   * combination is no longer creatable (addMedia blocks it too).
   */
  private assertPublishableMedia(types: CreatorMediaType[]) {
    if (types.length === 0) {
      throw new BadRequestException('Add at least one media item');
    }
    if (types.length > MAX_MEDIA_PER_POST) {
      throw new BadRequestException(
        `A post can have at most ${MAX_MEDIA_PER_POST} media items`,
      );
    }
    const videos = types.filter((t) => t === CreatorMediaType.VIDEO).length;
    const images = types.length - videos;
    if (videos > 1) {
      throw new BadRequestException('A post can contain only one video');
    }
    if (videos === 1 && images > 0) {
      throw new BadRequestException(
        'A video post cannot contain images — publish a standalone video or an image post',
      );
    }
  }

  /**
   * Map the creator-post location DTO to a Location row payload.
   * Only general place fields — never an address line, postcode or
   * neighbourhood; a post location is an area, not an address.
   */
  private locationData(loc: CreatorPostLocationDto) {
    return {
      city: loc.city ?? null,
      state: loc.state ?? null,
      country: loc.country ?? null,
      latitude: loc.latitude,
      longitude: loc.longitude,
    };
  }

  private videoThumbnail(videoUrl: string): string | null {
    return videoUrl.match(/\.[a-zA-Z0-9]+$/)
      ? videoUrl.replace(/\.[a-zA-Z0-9]+$/, '.jpg')
      : null;
  }

  private async deleteAssetQuietly(
    publicId: string,
    type: CreatorMediaType,
  ): Promise<void> {
    try {
      await this.cloudinary.deleteMedia(
        publicId,
        type === CreatorMediaType.VIDEO ? 'video' : 'image',
      );
    } catch (error) {
      this.logger.warn(
        `Failed to delete Cloudinary asset ${publicId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}

/** Derive the media kind from the uploaded MIME type — never trusted input. */
export function mediaTypeFromMime(
  mime: string,
): CreatorMediaType | null {
  if (/^image\/(jpeg|png|webp)/.test(mime)) return CreatorMediaType.IMAGE;
  if (/^video\//.test(mime)) return CreatorMediaType.VIDEO;
  return null;
}
