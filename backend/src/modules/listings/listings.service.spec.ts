import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ListingMode,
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
    const testModule: TestingModule = await Test.createTestingModule({
      providers: [
        ListingsService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: CloudinaryService, useValue: mockCloudinaryService },
      ],
    }).compile();

    service = testModule.get<ListingsService>(ListingsService);
    prisma = testModule.get<PrismaService>(PrismaService);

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

    describe('listingMode (SALE/RENT)', () => {
      beforeEach(() => {
        mockPrismaService.category.findUnique.mockResolvedValue({
          id: mockCategoryId,
          type: 'PRODUCT',
          allowsRent: true,
          deprecated: false,
        });
        mockPrismaService.listing.create.mockResolvedValue({
          id: 'listing-123',
          title: 'Test Product',
        });
      });

      it('persists RENT when the category allows it', async () => {
        await service.create(mockUserId, {
          title: 'Test Product',
          type: ListingType.PRODUCT,
          categoryId: mockCategoryId,
          listingMode: ListingMode.RENT,
        });
        expect(mockPrismaService.listing.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ listingMode: ListingMode.RENT }),
          }),
        );
      });

      it('defaults to SALE when listingMode is omitted', async () => {
        await service.create(mockUserId, {
          title: 'Test Product',
          type: ListingType.PRODUCT,
          categoryId: mockCategoryId,
        });
        expect(mockPrismaService.listing.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ listingMode: ListingMode.SALE }),
          }),
        );
      });

      it('rejects RENT when the category does not allow it', async () => {
        mockPrismaService.category.findUnique.mockResolvedValue({
          id: mockCategoryId,
          type: 'PRODUCT',
          allowsRent: false,
          deprecated: false,
        });
        await expect(
          service.create(mockUserId, {
            title: 'Test Product',
            type: ListingType.PRODUCT,
            categoryId: mockCategoryId,
            listingMode: ListingMode.RENT,
          }),
        ).rejects.toThrow('This category does not support rental listings');
      });

      it('rejects RENT on SERVICE listings even when allowsRent is set', async () => {
        mockPrismaService.category.findUnique.mockResolvedValue({
          id: mockCategoryId,
          type: 'SERVICE',
          allowsRent: true,
          deprecated: false,
        });
        await expect(
          service.create(mockUserId, {
            title: 'Test Service',
            type: ListingType.SERVICE,
            categoryId: mockCategoryId,
            listingMode: ListingMode.RENT,
          }),
        ).rejects.toThrow('Service listings cannot be offered for rent');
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
      garmentCondition: null,
      offerType: 'READY_TO_WEAR',
      pricingType: 'FIXED_PRICE',
      attributes: null,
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

  describe('create — explicit storeId', () => {
    beforeEach(() => {
      mockPrismaService.category.findUnique.mockResolvedValue({
        id: mockCategoryId,
        type: 'PRODUCT',
      });
      mockPrismaService.listing.create.mockResolvedValue({ id: 'listing-1' });
    });

    const baseDto = {
      title: 'Test Product',
      type: ListingType.PRODUCT,
      categoryId: mockCategoryId,
    };

    it('creates under the explicitly selected owned ACTIVE store', async () => {
      mockPrismaService.store.findFirst.mockResolvedValue({
        id: 'store-b',
        status: 'ACTIVE',
      });

      await service.create(mockUserId, { ...baseDto, storeId: 'store-b' });

      expect(mockPrismaService.store.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'store-b', vendorId: mockVendorId },
        }),
      );
      expect(mockPrismaService.listing.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            store: { connect: { id: 'store-b' } },
          }),
        }),
      );
    });

    it('404s for a store owned by another vendor', async () => {
      mockPrismaService.store.findFirst.mockResolvedValue(null);

      await expect(
        service.create(mockUserId, { ...baseDto, storeId: 'foreign-store' }),
      ).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.listing.create).not.toHaveBeenCalled();
    });

    it('404s for a non-existent store', async () => {
      mockPrismaService.store.findFirst.mockResolvedValue(null);

      await expect(
        service.create(mockUserId, { ...baseDto, storeId: 'missing-store' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects an inactive (deactivated) store', async () => {
      mockPrismaService.store.findFirst.mockResolvedValue({
        id: 'store-b',
        status: 'INACTIVE',
      });

      await expect(
        service.create(mockUserId, { ...baseDto, storeId: 'store-b' }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.listing.create).not.toHaveBeenCalled();
    });

    it('rejects a suspended store', async () => {
      mockPrismaService.store.findFirst.mockResolvedValue({
        id: 'store-b',
        status: 'SUSPENDED',
      });

      await expect(
        service.create(mockUserId, { ...baseDto, storeId: 'store-b' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('falls back to the primary ACTIVE store when storeId is omitted', async () => {
      mockPrismaService.store.findFirst.mockResolvedValue({
        id: mockStoreId,
        status: 'ACTIVE',
      });

      await service.create(mockUserId, baseDto);

      expect(mockPrismaService.store.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { vendorId: mockVendorId, status: 'ACTIVE' },
        }),
      );
      expect(mockPrismaService.listing.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            store: { connect: { id: mockStoreId } },
          }),
        }),
      );
    });
  });

  describe('update — published listing invariants', () => {
    const publishedListing = {
      id: 'listing-1',
      title: 'T',
      description: 'Valid description',
      type: ListingType.PRODUCT,
      condition: 'NEW',
      garmentCondition: null,
      offerType: 'READY_TO_WEAR',
      pricingType: 'FIXED_PRICE',
      attributes: null,
      servicePricingType: null,
      status: ListingStatus.PUBLISHED,
      categoryId: mockCategoryId,
      locationId: 'loc-1',
      mediaMode: 'VIDEO',
      location: { latitude: 6.5, longitude: 3.37 },
      store: {
        status: 'ACTIVE',
        contactEmailVerified: true,
        contactPhoneVerified: false,
      },
    };

    const publishedService = {
      ...publishedListing,
      type: ListingType.SERVICE,
      condition: null,
      servicePricingType: ServicePricingType.FIXED,
    };

    beforeEach(() => {
      mockPrismaService.listing.findFirst.mockResolvedValue(publishedListing);
      mockPrismaService.category.findUnique.mockResolvedValue({
        id: mockCategoryId,
        type: 'PRODUCT',
      });
      mockPrismaService.video.findMany.mockResolvedValue([
        { durationSeconds: 60 },
      ]);
      mockPrismaService.image.count.mockResolvedValue(0);
      mockPrismaService.$transaction.mockImplementation(
        (promises: Promise<unknown>[]) => Promise.all(promises),
      );
      mockPrismaService.listing.update.mockResolvedValue(publishedListing);
    });

    it('rejects clearing the description on a published product', async () => {
      await expect(
        service.update(mockUserId, 'listing-1', { description: '' }),
      ).rejects.toThrow('must have a description');
      expect(mockPrismaService.listing.update).not.toHaveBeenCalled();
    });

    it('rejects a whitespace-only description', async () => {
      await expect(
        service.update(mockUserId, 'listing-1', { description: '   ' }),
      ).rejects.toThrow('must have a description');
    });

    it('rejects nulling the required condition on a published product', async () => {
      await expect(
        service.update(mockUserId, 'listing-1', { condition: null }),
      ).rejects.toThrow('must have a condition');
    });

    it('allows a valid condition change on a published product', async () => {
      await service.update(mockUserId, 'listing-1', {
        condition: 'USED_LIKE_NEW' as never,
      });
      expect(mockPrismaService.listing.update).toHaveBeenCalled();
    });

    it('rejects nulling servicePricingType on a published service', async () => {
      mockPrismaService.listing.findFirst.mockResolvedValue(publishedService);
      mockPrismaService.category.findUnique.mockResolvedValue({
        id: mockCategoryId,
        type: 'SERVICE',
      });

      await expect(
        service.update(mockUserId, 'listing-1', { servicePricingType: null }),
      ).rejects.toThrow('servicePricingType');
    });

    it('allows a valid servicePricingType change on a published service', async () => {
      mockPrismaService.listing.findFirst.mockResolvedValue(publishedService);
      mockPrismaService.category.findUnique.mockResolvedValue({
        id: mockCategoryId,
        type: 'SERVICE',
      });

      await service.update(mockUserId, 'listing-1', {
        servicePricingType: ServicePricingType.STARTING_FROM,
      });
      expect(mockPrismaService.listing.update).toHaveBeenCalled();
    });

    it('rejects removing the location from a published listing', async () => {
      await expect(
        service.update(mockUserId, 'listing-1', { location: null }),
      ).rejects.toThrow('location with coordinates');
      expect(mockPrismaService.listing.update).not.toHaveBeenCalled();
    });

    it('rejects a location replacement without coordinates', async () => {
      await expect(
        service.update(mockUserId, 'listing-1', {
          location: { city: 'Lagos' } as never,
        }),
      ).rejects.toThrow('location with coordinates');
    });

    it('allows a location replacement that carries valid coordinates', async () => {
      await service.update(mockUserId, 'listing-1', {
        location: { city: 'Abuja', latitude: 9.06, longitude: 7.49 } as never,
      });
      expect(mockPrismaService.listing.update).toHaveBeenCalled();
    });

    it('allows ordinary field edits while the merged state stays valid', async () => {
      await service.update(mockUserId, 'listing-1', {
        title: 'New title',
        description: 'Updated but still valid',
        price: 1500,
      });
      expect(mockPrismaService.listing.update).toHaveBeenCalled();
    });

    it('still permits unpublishing (status changes skip the gate)', async () => {
      await service.update(mockUserId, 'listing-1', {
        status: ListingStatus.ARCHIVED,
      });
      expect(mockPrismaService.listing.update).toHaveBeenCalled();
    });

    it('lets incomplete drafts save freely (no publish gate)', async () => {
      mockPrismaService.listing.findFirst.mockResolvedValue({
        ...publishedListing,
        status: ListingStatus.DRAFT,
      });
      // location: null disconnects the row — orphan cleanup is best-effort.
      mockPrismaService.location.delete.mockResolvedValue({});

      // Clearing description + location is legal while the row is a draft —
      // the invariants only bind once the listing is (or becomes) PUBLISHED.
      await service.update(mockUserId, 'listing-1', {
        description: '',
        location: null,
      });
      expect(mockPrismaService.listing.update).toHaveBeenCalled();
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

  describe('related — "More from this store"', () => {
    const feedRow = (id: string, mediaMode: 'VIDEO' | 'IMAGE' = 'VIDEO') => ({
      id,
      slug: `slug-${id}`,
      title: `Listing ${id}`,
      type: 'PRODUCT' as const,
      mediaMode,
      price: null,
      currency: 'NGN',
      negotiable: false,
      condition: 'NEW' as const,
      servicePricingType: null,
      discoveryRadiusKm: null,
      reactionCount: 0,
      commentCount: 0,
      createdAt: new Date('2026-01-05T10:00:00Z'),
      store: {
        name: 'Same Store',
        slug: 'same-store',
        logoUrl: null,
        locationVisibility: 'GENERAL' as const,
      },
      category: { name: 'Phones', slug: 'phones' },
      location: {
        city: 'Lagos',
        neighbourhood: null,
        latitude: null,
        longitude: null,
      },
      videos:
        mediaMode === 'VIDEO'
          ? [{ url: `https://v/${id}.mp4`, thumbnailUrl: null, durationSeconds: 30 }]
          : [],
      images:
        mediaMode === 'IMAGE'
          ? [
              { url: `https://i/${id}-0.jpg`, altText: null },
              { url: `https://i/${id}-1.jpg`, altText: null },
            ]
          : [],
    });

    it('scopes the query to the viewed listing’s store and excludes it', async () => {
      mockPrismaService.listing.findFirst.mockResolvedValue({
        id: 'lst-current',
        storeId: 'store-1',
      });
      mockPrismaService.listing.findMany.mockResolvedValue([feedRow('lst-a')]);

      const page = await service.related('current-slug', { limit: 4 });

      expect(mockPrismaService.listing.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            slug: 'current-slug',
            status: 'PUBLISHED',
            store: { status: 'ACTIVE', vendor: { status: 'ACTIVE' } },
          }),
        }),
      );
      const call = mockPrismaService.listing.findMany.mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([{ storeId: 'store-1' }, { id: { not: 'lst-current' } }]),
      );
      expect(page.items).toHaveLength(1);
      expect(page.items[0].store.slug).toBe('same-store');
    });

    it('returns cards for both VIDEO and IMAGE listings', async () => {
      mockPrismaService.listing.findFirst.mockResolvedValue({
        id: 'lst-current',
        storeId: 'store-1',
      });
      mockPrismaService.listing.findMany.mockResolvedValue([
        feedRow('lst-video'),
        feedRow('lst-image', 'IMAGE'),
      ]);

      const page = await service.related('current-slug', { limit: 4 });
      expect(page.items.map((i) => i.mediaMode)).toEqual(['VIDEO', 'IMAGE']);
      expect(page.items[0].video?.url).toContain('lst-video');
      expect(page.items[1].images).toHaveLength(2);
    });

    it('returns an empty page when the store has no other eligible listings', async () => {
      mockPrismaService.listing.findFirst.mockResolvedValue({
        id: 'lst-current',
        storeId: 'store-1',
      });
      mockPrismaService.listing.findMany.mockResolvedValue([]);

      const page = await service.related('current-slug', { limit: 4 });
      expect(page.items).toEqual([]);
      expect(page.nextCursor).toBeNull();
    });

    it('404s when the viewed listing is missing or not public', async () => {
      mockPrismaService.listing.findFirst.mockResolvedValue(null);
      await expect(service.related('gone', { limit: 4 })).rejects.toThrow(
        'Listing not found',
      );
      expect(mockPrismaService.listing.findMany).not.toHaveBeenCalled();
    });
  });

  describe('search — keyword matching', () => {
    it('matches q case-insensitively against title, description, store and category name', async () => {
      mockPrismaService.listing.findMany.mockResolvedValue([]);

      await service.search({ q: 'clo', limit: 5 } as never);

      const where = mockPrismaService.listing.findMany.mock.calls[0][0].where;
      expect(where.AND).toEqual(
        expect.arrayContaining([
          {
            OR: expect.arrayContaining([
              { title: { contains: 'clo' } },
              { description: { contains: 'clo' } },
              { store: { name: { contains: 'clo' } } },
              {
                category: {
                  OR: expect.arrayContaining([
                    { name: { contains: 'clo' } },
                    { parent: { name: { contains: 'clo' } } },
                    { parent: { parent: { name: { contains: 'clo' } } } },
                  ]),
                },
              },
            ]),
          },
        ]),
      );
    });

    it('adds no keyword clause when q is absent', async () => {
      mockPrismaService.listing.findMany.mockResolvedValue([]);

      await service.search({ limit: 5 } as never);

      const where = mockPrismaService.listing.findMany.mock.calls[0][0].where;
      const clauses = where.AND.flatMap(
        (c: { OR?: unknown[] }) => c.OR ?? [],
      );
      expect(
        clauses.some(
          (c) =>
            typeof c === 'object' &&
            c !== null &&
            'title' in (c as Record<string, unknown>),
        ),
      ).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // D2 regression suite — PATCH must REJECT RENT→SERVICE, never silently coerce
  // ─────────────────────────────────────────────────────────────────────────
  describe('update — RENT-to-SERVICE must be rejected (D2)', () => {
    // A PRODUCT listing currently listed as RENT (condition=null for a draft
    // so the condition-allowed check doesn't fire before we reach listingMode).
    const rentListing = {
      id: 'listing-rent',
      title: 'Rental product',
      description: 'Valid desc',
      type: ListingType.PRODUCT,
      condition: null,
      servicePricingType: null,
      status: ListingStatus.DRAFT,
      listingMode: ListingMode.RENT,
      categoryId: mockCategoryId,
      locationId: null,
      location: null,
      store: {
        status: 'ACTIVE',
        contactEmailVerified: true,
        contactPhoneVerified: false,
      },
    };

    beforeEach(() => {
      mockPrismaService.listing.findFirst.mockResolvedValue(rentListing);
      // The current category is a rentable PRODUCT leaf.
      mockPrismaService.category.findUnique.mockResolvedValue({
        id: mockCategoryId,
        type: 'PRODUCT',
        allowsRent: true,
        deprecated: false,
      });
      mockPrismaService.listing.update.mockResolvedValue({
        ...rentListing,
        listingMode: ListingMode.SALE,
      });
    });

    it('rejects RENT when type is changed to SERVICE and listingMode=RENT is explicit', async () => {
      await expect(
        service.update(mockUserId, 'listing-rent', {
          type: ListingType.SERVICE,
          listingMode: ListingMode.RENT,
        }),
      ).rejects.toThrow('Service listings cannot be offered for rent');
      expect(mockPrismaService.listing.update).not.toHaveBeenCalled();
    });

    it('rejects RENT when type is changed to SERVICE and listingMode is omitted (inherits current RENT)', async () => {
      // dto carries no listingMode — service must inherit current.listingMode=RENT
      // and reject the SERVICE+RENT combination rather than silently coercing.
      await expect(
        service.update(mockUserId, 'listing-rent', {
          type: ListingType.SERVICE,
        }),
      ).rejects.toThrow('Service listings cannot be offered for rent');
      expect(mockPrismaService.listing.update).not.toHaveBeenCalled();
    });

    it('accepts SERVICE+SALE when both are provided explicitly', async () => {
      // User explicitly clears the RENT mode before switching type.
      const result = await service.update(mockUserId, 'listing-rent', {
        type: ListingType.SERVICE,
        listingMode: ListingMode.SALE,
      });
      expect(mockPrismaService.listing.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ listingMode: ListingMode.SALE }),
        }),
      );
      expect(result).toBeDefined();
    });

    it('accepts retaining PRODUCT+RENT when category is still rentable and mode unchanged', async () => {
      // Only the description changes — listingMode block is NOT entered
      // (dto has no listingMode, type, or categoryId).
      await service.update(mockUserId, 'listing-rent', {
        description: 'Updated description',
      });
      // listingMode should NOT appear in the update payload (unchanged).
      const updateCall = mockPrismaService.listing.update.mock.calls[0][0];
      expect(updateCall.data).not.toHaveProperty('listingMode');
    });

    it('rejects switching to a non-rentable category while mode is RENT', async () => {
      // Provide a new non-rentable category — assertValidCategory returns it
      // with allowsRent=false, then assertListingMode rejects PRODUCT+RENT+false.
      mockPrismaService.category.findUnique.mockResolvedValue({
        id: 'non-rent-cat',
        type: 'PRODUCT',
        allowsRent: false,
        deprecated: false,
      });

      await expect(
        service.update(mockUserId, 'listing-rent', {
          categoryId: 'non-rent-cat',
        }),
      ).rejects.toThrow('This category does not support rental listings');
      expect(mockPrismaService.listing.update).not.toHaveBeenCalled();
    });
  });
});
