import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ListingType, ServicePricingType } from '@prisma/client';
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
    listing: { create: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn() },
    video: { findMany: jest.fn() },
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
});
