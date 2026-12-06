import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  ListingStatus,
  ListingType,
  ServicePricingType,
  VendorStatus,
} from '@prisma/client';
import { ListingsService } from './listings.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';

/**
 * Unit tests for ListingsService validation logic.
 * Focuses on the conditional field validation for PRODUCT/SERVICE listings.
 */
describe('ListingsService', () => {
  let service: ListingsService;
  let prisma: PrismaService;

  const mockPrismaService = {
    vendor: { findUnique: jest.fn() },
    store: { findFirst: jest.fn() },
    category: { findUnique: jest.fn() },
    listing: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    location: { delete: jest.fn() },
    video: { findMany: jest.fn(), update: jest.fn() },
    image: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const mockCloudinaryService = {
    uploadVideo: jest.fn(),
    uploadImage: jest.fn(),
    deleteMedia: jest.fn(),
  };

  const mockUserId = 'user-123';
  const mockVendorId = 'vendor-123';
  const mockStoreId = 'store-123';
  const mockCategoryId = 'category-123';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ListingsService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: CloudinaryService, useValue: mockCloudinaryService },
      ],
    }).compile();

    service = module.get<ListingsService>(ListingsService);
    prisma = module.get<PrismaService>(PrismaService);

    // Reset all mocks
    jest.clearAllMocks();

    // Default mock setup: user is a vendor with a store
    mockPrismaService.vendor.findUnique.mockResolvedValue({ id: mockVendorId });
    mockPrismaService.store.findFirst.mockResolvedValue({ id: mockStoreId });
    mockPrismaService.listing.findUnique.mockResolvedValue(null); // No slug collision
  });

  describe('create', () => {
    describe('PRODUCT listings', () => {
      beforeEach(() => {
        mockPrismaService.category.findUnique.mockResolvedValue({
          id: mockCategoryId,
          type: 'PRODUCT',
        });
      });

      it('should create a valid PRODUCT listing with condition', async () => {
        const mockListing = {
          id: 'listing-123',
          title: 'Test Product',
          type: ListingType.PRODUCT,
          condition: 'NEW',
          servicePricingType: null,
        };
        mockPrismaService.listing.create.mockResolvedValue(mockListing);

        const result = await service.create(mockUserId, {
          title: 'Test Product',
          type: ListingType.PRODUCT,
          categoryId: mockCategoryId,
          condition: 'NEW',
        });

        expect(result).toEqual(mockListing);
        expect(mockPrismaService.listing.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              type: ListingType.PRODUCT,
              condition: 'NEW',
              servicePricingType: null,
            }),
          }),
        );
      });

      it('should create PRODUCT listing without condition (allowed for drafts)', async () => {
        const mockListing = {
          id: 'listing-123',
          title: 'Test Product',
          type: ListingType.PRODUCT,
          condition: null,
          servicePricingType: null,
        };
        mockPrismaService.listing.create.mockResolvedValue(mockListing);

        const result = await service.create(mockUserId, {
          title: 'Test Product',
          type: ListingType.PRODUCT,
          categoryId: mockCategoryId,
        });

        expect(result).toEqual(mockListing);
        expect(mockPrismaService.listing.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              type: ListingType.PRODUCT,
              condition: null,
            }),
          }),
        );
      });

      it('should reject PRODUCT listing with servicePricingType', async () => {
        await expect(
          service.create(mockUserId, {
            title: 'Test Product',
            type: ListingType.PRODUCT,
            categoryId: mockCategoryId,
            servicePricingType: ServicePricingType.FIXED,
          }),
        ).rejects.toThrow(BadRequestException);

        await expect(
          service.create(mockUserId, {
            title: 'Test Product',
            type: ListingType.PRODUCT,
            categoryId: mockCategoryId,
            servicePricingType: ServicePricingType.FIXED,
          }),
        ).rejects.toThrow('servicePricingType is only valid for SERVICE listings');
      });
    });

    describe('SERVICE listings', () => {
      beforeEach(() => {
        mockPrismaService.category.findUnique.mockResolvedValue({
          id: mockCategoryId,
          type: 'SERVICE',
        });
      });

      it('should create a valid SERVICE listing with servicePricingType FIXED', async () => {
        const mockListing = {
          id: 'listing-123',
          title: 'Test Service',
          type: ListingType.SERVICE,
          condition: null,
          servicePricingType: ServicePricingType.FIXED,
        };
        mockPrismaService.listing.create.mockResolvedValue(mockListing);

        const result = await service.create(mockUserId, {
          title: 'Test Service',
          type: ListingType.SERVICE,
          categoryId: mockCategoryId,
          servicePricingType: ServicePricingType.FIXED,
        });

        expect(result).toEqual(mockListing);
        expect(mockPrismaService.listing.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              type: ListingType.SERVICE,
              condition: null,
              servicePricingType: ServicePricingType.FIXED,
            }),
          }),
        );
      });

      it('should create a valid SERVICE listing with servicePricingType STARTING_FROM', async () => {
        const mockListing = {
          id: 'listing-123',
          title: 'Test Service',
          type: ListingType.SERVICE,
          condition: null,
          servicePricingType: ServicePricingType.STARTING_FROM,
        };
        mockPrismaService.listing.create.mockResolvedValue(mockListing);

        const result = await service.create(mockUserId, {
          title: 'Test Service',
          type: ListingType.SERVICE,
          categoryId: mockCategoryId,
          servicePricingType: ServicePricingType.STARTING_FROM,
        });

        expect(result).toEqual(mockListing);
        expect(mockPrismaService.listing.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              servicePricingType: ServicePricingType.STARTING_FROM,
            }),
          }),
        );
      });

      it('should create SERVICE listing without servicePricingType (allowed for drafts)', async () => {
        const mockListing = {
          id: 'listing-123',
          title: 'Test Service',
          type: ListingType.SERVICE,
          condition: null,
          servicePricingType: null,
        };
        mockPrismaService.listing.create.mockResolvedValue(mockListing);

        const result = await service.create(mockUserId, {
          title: 'Test Service',
          type: ListingType.SERVICE,
          categoryId: mockCategoryId,
        });

        expect(result).toEqual(mockListing);
      });

      it('should reject SERVICE listing with condition', async () => {
        await expect(
          service.create(mockUserId, {
            title: 'Test Service',
            type: ListingType.SERVICE,
            categoryId: mockCategoryId,
            condition: 'NEW',
          }),
        ).rejects.toThrow(BadRequestException);

        await expect(
          service.create(mockUserId, {
            title: 'Test Service',
            type: ListingType.SERVICE,
            categoryId: mockCategoryId,
            condition: 'NEW',
          }),
        ).rejects.toThrow('condition is only valid for PRODUCT listings');
      });
    });
  });

  describe('validation helpers', () => {
    it('assertConditionAllowed should reject condition on SERVICE', () => {
      // Access private method via any cast for testing
      const assertConditionAllowed = (service as any).assertConditionAllowed.bind(service);

      expect(() => assertConditionAllowed(ListingType.SERVICE, 'NEW')).toThrow(
        BadRequestException,
      );
      expect(() => assertConditionAllowed(ListingType.SERVICE, 'USED')).toThrow(
        'condition is only valid for PRODUCT listings',
      );

      // Should not throw for PRODUCT
      expect(() => assertConditionAllowed(ListingType.PRODUCT, 'NEW')).not.toThrow();
      expect(() => assertConditionAllowed(ListingType.PRODUCT, null)).not.toThrow();
    });

    it('assertServicePricingTypeAllowed should reject servicePricingType on PRODUCT', () => {
      const assertServicePricingTypeAllowed = (service as any).assertServicePricingTypeAllowed.bind(service);

      expect(() =>
        assertServicePricingTypeAllowed(ListingType.PRODUCT, ServicePricingType.FIXED),
      ).toThrow(BadRequestException);
      expect(() =>
        assertServicePricingTypeAllowed(ListingType.PRODUCT, ServicePricingType.STARTING_FROM),
      ).toThrow('servicePricingType is only valid for SERVICE listings');

      // Should not throw for SERVICE
      expect(() =>
        assertServicePricingTypeAllowed(ListingType.SERVICE, ServicePricingType.FIXED),
      ).not.toThrow();
      expect(() =>
        assertServicePricingTypeAllowed(ListingType.SERVICE, null),
      ).not.toThrow();
    });

    it('assertConditionRequired should require condition for PRODUCT', () => {
      const assertConditionRequired = (service as any).assertConditionRequired.bind(service);

      expect(() => assertConditionRequired(ListingType.PRODUCT, null)).toThrow(
        BadRequestException,
      );
      expect(() => assertConditionRequired(ListingType.PRODUCT, null)).toThrow(
        'PRODUCT listings must have a condition to be published',
      );

      // Should not throw when condition is provided
      expect(() => assertConditionRequired(ListingType.PRODUCT, 'NEW')).not.toThrow();
      expect(() => assertConditionRequired(ListingType.PRODUCT, 'USED')).not.toThrow();

      // Should not require condition for SERVICE
      expect(() => assertConditionRequired(ListingType.SERVICE, null)).not.toThrow();
    });

    it('assertServicePricingTypeRequired should require servicePricingType for SERVICE', () => {
      const assertServicePricingTypeRequired = (service as any).assertServicePricingTypeRequired.bind(service);

      expect(() => assertServicePricingTypeRequired(ListingType.SERVICE, null)).toThrow(
        BadRequestException,
      );
      expect(() => assertServicePricingTypeRequired(ListingType.SERVICE, null)).toThrow(
        'SERVICE listings must have a servicePricingType to be published',
      );

      // Should not throw when servicePricingType is provided
      expect(() =>
        assertServicePricingTypeRequired(ListingType.SERVICE, ServicePricingType.FIXED),
      ).not.toThrow();
      expect(() =>
        assertServicePricingTypeRequired(ListingType.SERVICE, ServicePricingType.STARTING_FROM),
      ).not.toThrow();

      // Should not require servicePricingType for PRODUCT
      expect(() => assertServicePricingTypeRequired(ListingType.PRODUCT, null)).not.toThrow();
    });

    it('assertServicePricingTypeRequired should reject invalid servicePricingType values', () => {
      const assertServicePricingTypeRequired = (service as any).assertServicePricingTypeRequired.bind(service);

      expect(() =>
        assertServicePricingTypeRequired(ListingType.SERVICE, 'INVALID_TYPE'),
      ).toThrow(BadRequestException);
      expect(() =>
        assertServicePricingTypeRequired(ListingType.SERVICE, 'INVALID_TYPE'),
      ).toThrow('servicePricingType must be FIXED or STARTING_FROM');
    });
  });

  describe('update — vendor status publish guard', () => {
    const publishableListing = {
      id: 'listing-1',
      title: 'T',
      description: 'Valid description',
      type: ListingType.PRODUCT,
      condition: 'NEW',
      servicePricingType: null,
      status: ListingStatus.DRAFT,
      categoryId: mockCategoryId,
      locationId: 'loc-1',
      location: { latitude: 6.5, longitude: 3.37 },
      store: {
        status: 'ACTIVE',
        contactEmailVerified: true,
        contactPhoneVerified: false,
      },
    };

    beforeEach(() => {
      mockPrismaService.listing.findFirst.mockResolvedValue(publishableListing);
      mockPrismaService.category.findUnique.mockResolvedValue({
        id: mockCategoryId,
        type: 'PRODUCT',
      });
      mockPrismaService.video.findMany.mockResolvedValue([
        { durationSeconds: 60 },
      ]);
      mockPrismaService.$transaction.mockImplementation(
        (promises: Promise<unknown>[]) => Promise.all(promises),
      );
      mockPrismaService.listing.update.mockResolvedValue({
        ...publishableListing,
        status: ListingStatus.PUBLISHED,
      });
    });

    it('blocks a SUSPENDED vendor from publishing', async () => {
      // First vendor.findUnique resolves the vendor id (findOwnedListing);
      // second is assertVendorActive → SUSPENDED.
      mockPrismaService.vendor.findUnique
        .mockResolvedValueOnce({ id: mockVendorId })
        .mockResolvedValueOnce({ status: VendorStatus.SUSPENDED });

      await expect(
        service.update(mockUserId, 'listing-1', {
          status: ListingStatus.PUBLISHED,
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrismaService.listing.update).not.toHaveBeenCalled();
    });

    it('blocks a PENDING_VERIFICATION vendor from publishing', async () => {
      mockPrismaService.vendor.findUnique
        .mockResolvedValueOnce({ id: mockVendorId })
        .mockResolvedValueOnce({ status: VendorStatus.PENDING_VERIFICATION });

      await expect(
        service.update(mockUserId, 'listing-1', {
          status: ListingStatus.PUBLISHED,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows an ACTIVE vendor to publish', async () => {
      mockPrismaService.vendor.findUnique
        .mockResolvedValueOnce({ id: mockVendorId })
        .mockResolvedValueOnce({ status: VendorStatus.ACTIVE });

      const result = await service.update(mockUserId, 'listing-1', {
        status: ListingStatus.PUBLISHED,
      });

      expect(mockPrismaService.listing.update).toHaveBeenCalled();
      expect(result.status).toBe(ListingStatus.PUBLISHED);
    });

    it('blocks publishing when no contact method is verified', async () => {
      mockPrismaService.vendor.findUnique
        .mockResolvedValueOnce({ id: mockVendorId })
        .mockResolvedValueOnce({ status: VendorStatus.ACTIVE });
      mockPrismaService.listing.findFirst.mockResolvedValue({
        ...publishableListing,
        store: {
          status: 'ACTIVE',
          contactEmailVerified: false,
          contactPhoneVerified: false,
        },
      });

      const promise = service.update(mockUserId, 'listing-1', {
        status: ListingStatus.PUBLISHED,
      });
      await expect(promise).rejects.toThrow(BadRequestException);
      await expect(promise).rejects.toThrow(
        'Verify a contact email or phone number',
      );
    });

    it('allows publishing when only the phone contact is verified', async () => {
      mockPrismaService.vendor.findUnique
        .mockResolvedValueOnce({ id: mockVendorId })
        .mockResolvedValueOnce({ status: VendorStatus.ACTIVE });
      mockPrismaService.listing.findFirst.mockResolvedValue({
        ...publishableListing,
        store: {
          status: 'ACTIVE',
          contactEmailVerified: false,
          contactPhoneVerified: true,
        },
      });

      const result = await service.update(mockUserId, 'listing-1', {
        status: ListingStatus.PUBLISHED,
      });
      expect(result).toBeDefined();
    });

    it('blocks publishing into a deactivated store', async () => {
      mockPrismaService.vendor.findUnique
        .mockResolvedValueOnce({ id: mockVendorId })
        .mockResolvedValueOnce({ status: VendorStatus.ACTIVE });
      mockPrismaService.listing.findFirst.mockResolvedValue({
        ...publishableListing,
        store: { status: 'INACTIVE' },
      });

      await expect(
        service.update(mockUserId, 'listing-1', {
          status: ListingStatus.PUBLISHED,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.listing.update).not.toHaveBeenCalled();
    });

    it('does not check vendor status for non-publish updates', async () => {
      // Only findVendorId call happens; no status check.
      const result = await service.update(mockUserId, 'listing-1', {
        description: 'Updated text',
      });
      expect(mockPrismaService.listing.update).toHaveBeenCalled();
      expect(result).toBeDefined();
    });
  });

  describe('feed — price-sort cursors', () => {
    const encode = (payload: object) =>
      Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');

    beforeEach(() => {
      mockPrismaService.listing.findMany.mockResolvedValue([]);
    });

    it('advances within the NULL-price group instead of re-matching every NULL row', async () => {
      const t = new Date('2026-01-01T00:00:00Z');
      const cursor = encode({ s: 'pa', p: null, t: t.getTime(), id: 'x1' });

      await service.feed({ sort: 'price_asc', cursor });

      const call = mockPrismaService.listing.findMany.mock.calls[0][0];
      const cursorWhere = call.where.AND[call.where.AND.length - 1];
      // Must narrow the NULL group by the (createdAt,id) tiebreak —
      // a bare { price: null } would stall pagination on repeats.
      expect(cursorWhere).toEqual({
        AND: [
          { price: null },
          {
            OR: [
              { createdAt: { lt: t } },
              { createdAt: t, id: { lt: 'x1' } },
            ],
          },
        ],
      });
    });

    it('treats NULL prices as after every priced row under a priced cursor', async () => {
      const t = new Date('2026-01-01T00:00:00Z');
      const cursor = encode({ s: 'pd', p: 500, t: t.getTime(), id: 'x1' });

      await service.feed({ sort: 'price_desc', cursor });

      const call = mockPrismaService.listing.findMany.mock.calls[0][0];
      const cursorWhere = call.where.AND[call.where.AND.length - 1];
      expect(cursorWhere).toEqual({
        OR: [
          { price: null },
          { price: { lt: 500 } },
          {
            AND: [
              { price: 500 },
              {
                OR: [
                  { createdAt: { lt: t } },
                  { createdAt: t, id: { lt: 'x1' } },
                ],
              },
            ],
          },
        ],
      });
    });

    it('orders price sorts NULLs-last so the cursor semantics hold both directions', async () => {
      await service.feed({ sort: 'price_asc' });

      const call = mockPrismaService.listing.findMany.mock.calls[0][0];
      expect(call.orderBy).toEqual([
        { price: { sort: 'asc', nulls: 'last' } },
        { createdAt: 'desc' },
        { id: 'desc' },
      ]);
    });

    it('rejects a malformed price-sort cursor', async () => {
      await expect(
        service.feed({ sort: 'price_asc', cursor: 'not-a-cursor' }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
