import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { VideoPostStatus, VendorStatus } from '@prisma/client';
import { VideoPostsService } from './video-posts.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';

/**
 * Unit tests for VideoPostsService.
 *
 * Covers: CRUD lifecycle, authorization, cross-store ownership,
 * video upload constraints, Cloudinary failure handling, and the
 * suspended-vendor publish guard.
 */
describe('VideoPostsService', () => {
  let service: VideoPostsService;

  const USER_ID = 'user-1';
  const VENDOR_ID = 'vendor-1';
  const STORE_ID = 'store-1';
  const POST_ID = 'post-1';
  const OTHER_STORE_ID = 'store-2';

  const mockDraftPost = {
    id: POST_ID,
    status: VideoPostStatus.DRAFT,
    videoUrl: null,
    videoPublicId: null,
    durationSeconds: null,
    store: {
      status: 'ACTIVE',
      contactEmailVerified: true,
      contactPhoneVerified: false,
    },
  };

  const mockDraftPostWithVideo = {
    ...mockDraftPost,
    videoUrl: 'https://res.cloudinary.com/x/video.mp4',
    videoPublicId: 'loop-neara/video-posts/post-1/vid',
    durationSeconds: 60,
  };

  const mockPublishedPost = {
    ...mockDraftPostWithVideo,
    status: VideoPostStatus.PUBLISHED,
  };

  const mockPrisma = {
    vendor: { findUnique: jest.fn() },
    store: { findFirst: jest.fn() },
    listing: { findFirst: jest.fn() },
    videoPost: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const mockCloudinary = {
    uploadVideo: jest.fn(),
    deleteMedia: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VideoPostsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CloudinaryService, useValue: mockCloudinary },
      ],
    }).compile();

    service = module.get<VideoPostsService>(VideoPostsService);
    jest.clearAllMocks();

    mockPrisma.vendor.findUnique.mockResolvedValue({
      id: VENDOR_ID,
      status: VendorStatus.ACTIVE,
    });
    mockPrisma.store.findFirst.mockResolvedValue({ id: STORE_ID });
    mockPrisma.videoPost.findFirst.mockResolvedValue(mockDraftPost);
    mockPrisma.videoPost.update.mockResolvedValue(mockDraftPostWithVideo);
  });

  // ─── create ────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('creates a DRAFT post for the caller store', async () => {
      const created = { id: POST_ID, status: VideoPostStatus.DRAFT };
      mockPrisma.videoPost.create.mockResolvedValue(created);

      const result = await service.create(USER_ID, { caption: 'Hello' });

      expect(mockPrisma.videoPost.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: VideoPostStatus.DRAFT,
          }),
        }),
      );
      expect(result).toEqual(created);
    });

    it('throws 404 when the caller is not a vendor', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue(null);
      await expect(service.create(USER_ID, {})).rejects.toThrow(NotFoundException);
    });

    it('throws 404 when the vendor has no store', async () => {
      mockPrisma.store.findFirst.mockResolvedValue(null);
      await expect(service.create(USER_ID, {})).rejects.toThrow(NotFoundException);
    });

    it('rejects listingId that belongs to another store', async () => {
      mockPrisma.listing.findFirst.mockResolvedValue(null); // not found in this store
      await expect(
        service.create(USER_ID, { listingId: 'listing-other' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('accepts listingId owned by the same store', async () => {
      mockPrisma.listing.findFirst.mockResolvedValue({ id: 'listing-1' });
      mockPrisma.videoPost.create.mockResolvedValue({ id: POST_ID });
      await expect(
        service.create(USER_ID, { listingId: 'listing-1' }),
      ).resolves.toBeDefined();
    });
  });

  // ─── update ────────────────────────────────────────────────────────────────

  describe('update', () => {
    it('updates caption on a DRAFT post', async () => {
      const updated = { id: POST_ID, caption: 'New caption' };
      mockPrisma.videoPost.update.mockResolvedValue(updated);

      const result = await service.update(USER_ID, POST_ID, {
        caption: 'New caption',
      });
      expect(result).toEqual(updated);
    });

    it('refuses to update a PUBLISHED post', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockPublishedPost);
      await expect(
        service.update(USER_ID, POST_ID, { caption: 'x' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('refuses to update an ARCHIVED post', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue({
        ...mockDraftPost,
        status: VideoPostStatus.ARCHIVED,
      });
      await expect(
        service.update(USER_ID, POST_ID, { caption: 'x' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws 404 when post belongs to a different store', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(null);
      await expect(
        service.update(USER_ID, POST_ID, {}),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── uploadVideo ───────────────────────────────────────────────────────────

  describe('uploadVideo', () => {
    const makeFile = (size = 1024): Express.Multer.File =>
      ({
        buffer: Buffer.alloc(size),
        mimetype: 'video/mp4',
        originalname: 'test.mp4',
        size,
      } as Express.Multer.File);

    beforeEach(() => {
      mockCloudinary.uploadVideo.mockResolvedValue({
        secure_url: 'https://res.cloudinary.com/x/video.mp4',
        public_id: 'loop-neara/video-posts/post-1/vid',
        duration: 60,
      });
      mockPrisma.videoPost.update.mockResolvedValue({ id: POST_ID });
    });

    it('uploads the video and updates the post', async () => {
      const result = await service.uploadVideo(USER_ID, POST_ID, makeFile());
      expect(mockCloudinary.uploadVideo).toHaveBeenCalledTimes(1);
      expect(mockPrisma.videoPost.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            videoUrl: expect.stringContaining('cloudinary'),
            durationSeconds: 60,
          }),
        }),
      );
      expect(result).toBeDefined();
    });

    it('rejects a video shorter than 30 seconds and deletes the asset', async () => {
      mockCloudinary.uploadVideo.mockResolvedValue({
        secure_url: 'https://x/v.mp4',
        public_id: 'pub-short',
        duration: 15,
      });
      await expect(
        service.uploadVideo(USER_ID, POST_ID, makeFile()),
      ).rejects.toThrow(BadRequestException);
      expect(mockCloudinary.deleteMedia).toHaveBeenCalledWith('pub-short', 'video');
    });

    it('rejects a video longer than 3 minutes and deletes the asset', async () => {
      mockCloudinary.uploadVideo.mockResolvedValue({
        secure_url: 'https://x/v.mp4',
        public_id: 'pub-long',
        duration: 200,
      });
      await expect(
        service.uploadVideo(USER_ID, POST_ID, makeFile()),
      ).rejects.toThrow(BadRequestException);
      expect(mockCloudinary.deleteMedia).toHaveBeenCalledWith('pub-long', 'video');
    });

    it('refuses upload on a non-DRAFT post', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockPublishedPost);
      await expect(
        service.uploadVideo(USER_ID, POST_ID, makeFile()),
      ).rejects.toThrow(BadRequestException);
      expect(mockCloudinary.uploadVideo).not.toHaveBeenCalled();
    });

    it('deletes the previous asset before re-uploading', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockDraftPostWithVideo);
      await service.uploadVideo(USER_ID, POST_ID, makeFile());
      expect(mockCloudinary.deleteMedia).toHaveBeenCalledWith(
        mockDraftPostWithVideo.videoPublicId,
        'video',
      );
    });

    it('cleans up the new asset when the DB write fails', async () => {
      mockPrisma.videoPost.update.mockRejectedValue(new Error('DB error'));
      await expect(
        service.uploadVideo(USER_ID, POST_ID, makeFile()),
      ).rejects.toThrow('DB error');
      expect(mockCloudinary.deleteMedia).toHaveBeenCalledWith(
        'loop-neara/video-posts/post-1/vid',
        'video',
      );
    });

    it('continues gracefully when Cloudinary upload itself fails', async () => {
      mockCloudinary.uploadVideo.mockRejectedValue(new Error('Cloudinary down'));
      await expect(
        service.uploadVideo(USER_ID, POST_ID, makeFile()),
      ).rejects.toThrow('Cloudinary down');
    });
  });

  // ─── publish ───────────────────────────────────────────────────────────────

  describe('publish', () => {
    it('publishes a DRAFT post with a video when the vendor is ACTIVE', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockDraftPostWithVideo);
      mockPrisma.videoPost.update.mockResolvedValue({
        ...mockDraftPostWithVideo,
        status: VideoPostStatus.PUBLISHED,
      });

      const result = await service.publish(USER_ID, POST_ID);
      expect(result.status).toBe(VideoPostStatus.PUBLISHED);
    });

    it('refuses to publish without a video', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockDraftPost);
      await expect(service.publish(USER_ID, POST_ID)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('refuses to publish when the vendor is SUSPENDED', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockDraftPostWithVideo);
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce({ id: VENDOR_ID, status: VendorStatus.ACTIVE }) // findVendorStore
        .mockResolvedValueOnce({ status: VendorStatus.SUSPENDED }); // assertVendorActive
      await expect(service.publish(USER_ID, POST_ID)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('refuses to publish when the vendor is PENDING_VERIFICATION', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockDraftPostWithVideo);
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce({ id: VENDOR_ID, status: VendorStatus.ACTIVE })
        .mockResolvedValueOnce({ status: VendorStatus.PENDING_VERIFICATION });
      await expect(service.publish(USER_ID, POST_ID)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('refuses to publish when no contact method is verified', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue({
        ...mockDraftPostWithVideo,
        store: {
          status: 'ACTIVE',
          contactEmailVerified: false,
          contactPhoneVerified: false,
        },
      });
      const promise = service.publish(USER_ID, POST_ID);
      await expect(promise).rejects.toThrow(BadRequestException);
      await expect(promise).rejects.toThrow(
        'Verify a contact email or phone number',
      );
      expect(mockPrisma.videoPost.update).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: VideoPostStatus.PUBLISHED },
        }),
      );
    });

    it('is idempotent for already-PUBLISHED posts', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockPublishedPost);
      mockPrisma.videoPost.findUniqueOrThrow.mockResolvedValue(mockPublishedPost);
      const result = await service.publish(USER_ID, POST_ID);
      expect(mockPrisma.videoPost.update).not.toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it('refuses to re-publish an ARCHIVED post', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue({
        ...mockPublishedPost,
        status: VideoPostStatus.ARCHIVED,
      });
      await expect(service.publish(USER_ID, POST_ID)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ─── archive ───────────────────────────────────────────────────────────────

  describe('archive', () => {
    it('archives a DRAFT post', async () => {
      mockPrisma.videoPost.update.mockResolvedValue({
        ...mockDraftPost,
        status: VideoPostStatus.ARCHIVED,
      });
      const result = await service.archive(USER_ID, POST_ID);
      expect(result.status).toBe(VideoPostStatus.ARCHIVED);
    });

    it('archives a PUBLISHED post', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockPublishedPost);
      mockPrisma.videoPost.update.mockResolvedValue({
        ...mockPublishedPost,
        status: VideoPostStatus.ARCHIVED,
      });
      const result = await service.archive(USER_ID, POST_ID);
      expect(result.status).toBe(VideoPostStatus.ARCHIVED);
    });

    it('throws 404 when post belongs to a different store', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(null);
      await expect(service.archive(USER_ID, POST_ID)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ─── remove ────────────────────────────────────────────────────────────────

  describe('remove', () => {
    it('deletes the post and its Cloudinary asset', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockDraftPostWithVideo);
      mockPrisma.videoPost.delete.mockResolvedValue({ id: POST_ID });

      const result = await service.remove(USER_ID, POST_ID);

      expect(mockCloudinary.deleteMedia).toHaveBeenCalledWith(
        mockDraftPostWithVideo.videoPublicId,
        'video',
      );
      expect(mockPrisma.videoPost.delete).toHaveBeenCalledWith({
        where: { id: POST_ID },
      });
      expect(result).toEqual({ deleted: { id: POST_ID } });
    });

    it('deletes the post even when there is no Cloudinary asset', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockDraftPost);
      mockPrisma.videoPost.delete.mockResolvedValue({ id: POST_ID });

      await service.remove(USER_ID, POST_ID);
      expect(mockCloudinary.deleteMedia).not.toHaveBeenCalled();
    });

    it('continues even when Cloudinary deletion fails', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(mockDraftPostWithVideo);
      mockCloudinary.deleteMedia.mockRejectedValue(new Error('CDN error'));
      mockPrisma.videoPost.delete.mockResolvedValue({ id: POST_ID });

      const result = await service.remove(USER_ID, POST_ID);
      expect(result).toEqual({ deleted: { id: POST_ID } });
    });

    it('throws 404 for a cross-store delete attempt', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(null);
      await expect(service.remove(USER_ID, POST_ID)).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrisma.videoPost.delete).not.toHaveBeenCalled();
    });
  });

  // ─── cross-store ownership ─────────────────────────────────────────────────

  describe('cross-store ownership', () => {
    it('all mutating ops return 404 for posts in a different store', async () => {
      mockPrisma.videoPost.findFirst.mockResolvedValue(null);

      await expect(service.update(USER_ID, POST_ID, {})).rejects.toThrow(NotFoundException);
      await expect(service.publish(USER_ID, POST_ID)).rejects.toThrow(NotFoundException);
      await expect(service.archive(USER_ID, POST_ID)).rejects.toThrow(NotFoundException);
      await expect(service.remove(USER_ID, POST_ID)).rejects.toThrow(NotFoundException);
    });
  });
});
