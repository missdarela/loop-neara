import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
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

function fileOf(mimetype: string): Express.Multer.File {
  return { mimetype, buffer: Buffer.from('x') } as Express.Multer.File;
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
      findUniqueOrThrow: jest.fn(),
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
