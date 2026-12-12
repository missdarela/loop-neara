import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CreatorMediaType, CreatorPostStatus } from '@prisma/client';
import {
  CreatorPostsService,
  mediaTypeFromMime,
} from './creator-posts.service';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Media composition rules — the confirmed product contract:
 *   allowed: one standalone video | one image | 2–10 image carousel
 *   denied : video+images mixed, multiple videos, video carousels, GIFs
 *
 * Legacy posts created before these rules must keep rendering — the
 * gates only block NEW writes (addMedia) and NEW publishes.
 */

const draftPost = { id: 'post-1', status: CreatorPostStatus.DRAFT, locationId: null };
const publishedPost = {
  id: 'post-1',
  status: CreatorPostStatus.PUBLISHED,
  locationId: null,
};

function fileOf(mimetype: string, size = 1024): Express.Multer.File {
  return {
    mimetype,
    size,
    buffer: Buffer.from('x'),
  } as Express.Multer.File;
}

describe('mediaTypeFromMime', () => {
  it('accepts JPEG/PNG/WebP images', () => {
    for (const m of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(mediaTypeFromMime(m)).toBe(CreatorMediaType.IMAGE);
    }
  });

  it('accepts video', () => {
    expect(mediaTypeFromMime('video/mp4')).toBe(CreatorMediaType.VIDEO);
    expect(mediaTypeFromMime('video/quicktime')).toBe(CreatorMediaType.VIDEO);
  });

  it('rejects GIF and other non-media types', () => {
    expect(mediaTypeFromMime('image/gif')).toBeNull();
    expect(mediaTypeFromMime('image/svg+xml')).toBeNull();
    expect(mediaTypeFromMime('application/pdf')).toBeNull();
  });
});

describe('CreatorPostsService — media rules', () => {
  let service: CreatorPostsService;

  const mockPrisma = {
    creatorProfile: { findUnique: jest.fn() },
    creatorPost: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      groupBy: jest.fn(),
      update: jest.fn(),
    },
    creatorPostMedia: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    location: { delete: jest.fn() },
  };
  const mockCloudinary = {
    uploadImage: jest.fn(),
    uploadVideo: jest.fn(),
  };

  const asDraft = (mediaTypes: CreatorMediaType[] = []) => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue({ id: 'prof-1' });
    mockPrisma.creatorPost.findFirst.mockResolvedValue(draftPost);
    mockPrisma.creatorPostMedia.findMany.mockResolvedValue(
      mediaTypes.map((type) => ({ type })),
    );
  };

  beforeEach(async () => {
    const testModule: TestingModule = await Test.createTestingModule({
      providers: [
        CreatorPostsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CloudinaryService, useValue: mockCloudinary },
      ],
    }).compile();
    service = testModule.get<CreatorPostsService>(CreatorPostsService);
    jest.clearAllMocks();
  });

  describe('addMedia', () => {
    it('rejects adding an image to a post that already has a video', async () => {
      asDraft([CreatorMediaType.VIDEO]);
      await expect(
        service.addMedia('u1', 'post-1', fileOf('image/png')),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.creatorPostMedia.create).not.toHaveBeenCalled();
    });

    it('rejects adding a video to a post that already has images', async () => {
      asDraft([CreatorMediaType.IMAGE]);
      await expect(
        service.addMedia('u1', 'post-1', fileOf('video/mp4')),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.creatorPostMedia.create).not.toHaveBeenCalled();
    });

    it('rejects a second video', async () => {
      asDraft([CreatorMediaType.VIDEO]);
      await expect(
        service.addMedia('u1', 'post-1', fileOf('video/mp4')),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects GIF uploads', async () => {
      asDraft([]);
      await expect(
        service.addMedia('u1', 'post-1', fileOf('image/gif')),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects an image over the 10 MB server-side cap', async () => {
      asDraft([]);
      const big = 10 * 1024 * 1024 + 1;
      await expect(
        service.addMedia('u1', 'post-1', fileOf('image/png', big)),
      ).rejects.toThrow(BadRequestException);
      expect(mockCloudinary.uploadImage).not.toHaveBeenCalled();
      expect(mockPrisma.creatorPostMedia.create).not.toHaveBeenCalled();
    });

    it('accepts an image under the 10 MB cap', async () => {
      asDraft([]);
      mockCloudinary.uploadImage.mockResolvedValue({
        secure_url: 'https://res.cloudinary.com/x/i.png',
        public_id: 'p/i',
      });
      mockPrisma.creatorPostMedia.create.mockResolvedValue({
        id: 'm1',
        type: 'IMAGE',
        url: 'https://res.cloudinary.com/x/i.png',
        thumbnailUrl: null,
        durationSeconds: null,
        altText: null,
        sortOrder: 0,
      });
      const res = await service.addMedia(
        'u1',
        'post-1',
        fileOf('image/png', 9 * 1024 * 1024),
      );
      expect(res.media.type).toBe('IMAGE');
    });

    it('accepts the first video on an empty draft', async () => {
      asDraft([]);
      mockCloudinary.uploadVideo.mockResolvedValue({
        secure_url: 'https://res.cloudinary.com/x/v.mp4',
        public_id: 'p/v',
        duration: 12.4,
      });
      mockPrisma.creatorPostMedia.create.mockResolvedValue({
        id: 'm1',
        type: 'VIDEO',
        url: 'https://res.cloudinary.com/x/v.mp4',
        thumbnailUrl: null,
        durationSeconds: 12,
        altText: null,
        sortOrder: 0,
      });
      const res = await service.addMedia('u1', 'post-1', fileOf('video/mp4'));
      expect(res.media.type).toBe('VIDEO');
    });
  });

  describe('publish gate', () => {
    const asPublishable = (mediaTypes: CreatorMediaType[]) => {
      mockPrisma.creatorProfile.findUnique.mockResolvedValue({ id: 'prof-1' });
      mockPrisma.creatorPost.findFirst.mockResolvedValue(draftPost);
      mockPrisma.creatorPostMedia.findMany.mockResolvedValue(
        mediaTypes.map((type) => ({ type })),
      );
      const fullPost = {
        ...publishedPost,
        caption: null,
        locationLabel: null,
        topics: [],
        location: null,
        media: [],
      };
      mockPrisma.creatorPost.update.mockResolvedValue(fullPost);
      mockPrisma.creatorPost.findUniqueOrThrow.mockResolvedValue(fullPost);
    };

    it('publishes a standalone video post', async () => {
      asPublishable([CreatorMediaType.VIDEO]);
      await expect(service.publish('u1', 'post-1')).resolves.toBeTruthy();
    });

    it('publishes a single image and an image carousel', async () => {
      asPublishable([CreatorMediaType.IMAGE]);
      await expect(service.publish('u1', 'post-1')).resolves.toBeTruthy();

      asPublishable(Array(10).fill(CreatorMediaType.IMAGE));
      await expect(service.publish('u1', 'post-1')).resolves.toBeTruthy();
    });

    it('rejects a mixed video+images post', async () => {
      asPublishable([CreatorMediaType.VIDEO, CreatorMediaType.IMAGE]);
      await expect(service.publish('u1', 'post-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrisma.creatorPost.update).not.toHaveBeenCalled();
    });

    it('rejects multiple videos (a video carousel)', async () => {
      asPublishable([CreatorMediaType.VIDEO, CreatorMediaType.VIDEO]);
      await expect(service.publish('u1', 'post-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects an empty post', async () => {
      asPublishable([]);
      await expect(service.publish('u1', 'post-1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });
});

describe('CreatorPostsService — listMine pagination', () => {
  let service: CreatorPostsService;

  const mockPrisma = {
    creatorProfile: { findUnique: jest.fn() },
    creatorPost: {
      findMany: jest.fn(),
      groupBy: jest.fn(),
    },
  };
  const mockCloudinary = {
    uploadImage: jest.fn(),
    uploadVideo: jest.fn(),
  };

  const postRow = (id: string, status: CreatorPostStatus, createdAt: Date) => ({
    id,
    caption: `post ${id}`,
    locationLabel: null,
    topics: [],
    status,
    createdAt,
    updatedAt: createdAt,
    location: null,
    media: [],
  });

  beforeEach(async () => {
    const testModule: TestingModule = await Test.createTestingModule({
      providers: [
        CreatorPostsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CloudinaryService, useValue: mockCloudinary },
      ],
    }).compile();
    service = testModule.get<CreatorPostsService>(CreatorPostsService);
    jest.clearAllMocks();
    mockPrisma.creatorProfile.findUnique.mockResolvedValue({ id: 'prof-1' });
    mockPrisma.creatorPost.groupBy.mockResolvedValue([
      { status: CreatorPostStatus.DRAFT, _count: { _all: 2 } },
      { status: CreatorPostStatus.PUBLISHED, _count: { _all: 5 } },
    ]);
  });

  it('first page — bounded take, per-status counts, nextCursor when more exist', async () => {
    const t = (s: number) => new Date(`2026-04-0${s}T00:00:00Z`);
    mockPrisma.creatorPost.findMany.mockResolvedValue([
      postRow('p1', CreatorPostStatus.PUBLISHED, t(3)),
      postRow('p2', CreatorPostStatus.DRAFT, t(2)),
      postRow('p3', CreatorPostStatus.PUBLISHED, t(1)),
    ]);
    const res = await service.listMine('u1', { limit: 2 });
    expect(res.posts).toHaveLength(2);
    expect(res.nextCursor).toBeTruthy();
    expect(res.counts).toEqual({ drafts: 2, published: 5, archived: 0 });
    const call = mockPrisma.creatorPost.findMany.mock.calls[0][0];
    expect(call.take).toBe(3);
    expect(call.where.creatorId).toBe('prof-1');
    // Counts come from a groupBy on the full owned set — not the page.
    expect(mockPrisma.creatorPost.groupBy).toHaveBeenCalledTimes(1);
  });

  it('next page — cursor where-fragment applies, empty tail returns null cursor', async () => {
    const t = (s: number) => new Date(`2026-04-0${s}T00:00:00Z`);
    mockPrisma.creatorPost.findMany.mockResolvedValue([
      postRow('p1', CreatorPostStatus.PUBLISHED, t(3)),
      postRow('p2', CreatorPostStatus.DRAFT, t(2)),
      postRow('p3', CreatorPostStatus.PUBLISHED, t(1)),
    ]);
    const page1 = await service.listMine('u1', { limit: 2 });
    mockPrisma.creatorPost.findMany.mockResolvedValue([
      postRow('p3', CreatorPostStatus.PUBLISHED, t(1)),
    ]);
    const page2 = await service.listMine('u1', {
      limit: 2,
      cursor: page1.nextCursor!,
    });
    const where = mockPrisma.creatorPost.findMany.mock.calls[1][0].where;
    expect(where.OR).toBeDefined();
    expect(page2.posts.map((p) => p.id)).toEqual(['p3']);
    expect(page2.nextCursor).toBeNull();
    const ids = new Set([...page1.posts, ...page2.posts].map((p) => p.id));
    expect(ids.size).toBe(3);
  });

  it('empty result — creator with no posts', async () => {
    mockPrisma.creatorPost.findMany.mockResolvedValue([]);
    mockPrisma.creatorPost.groupBy.mockResolvedValue([]);
    const res = await service.listMine('u1', { limit: 24 });
    expect(res).toEqual({
      posts: [],
      nextCursor: null,
      counts: { drafts: 0, published: 0, archived: 0 },
    });
  });

  it('rejects a malformed cursor', async () => {
    await expect(
      service.listMine('u1', { cursor: 'not-a-cursor' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPrisma.creatorPost.findMany).not.toHaveBeenCalled();
  });

  it('status filter narrows the where clause', async () => {
    mockPrisma.creatorPost.findMany.mockResolvedValue([]);
    await service.listMine('u1', { status: CreatorPostStatus.DRAFT });
    expect(mockPrisma.creatorPost.findMany.mock.calls[0][0].where.status).toBe(
      CreatorPostStatus.DRAFT,
    );
  });

  it('404s when the caller has no creator profile — ownership gate first', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue(null);
    await expect(service.listMine('u1', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(mockPrisma.creatorPost.findMany).not.toHaveBeenCalled();
  });
});
