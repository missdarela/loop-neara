import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  BusinessType,
  LocationVisibility,
  OnboardingDraftStatus,
  StoreStatus,
  VendorStatus,
} from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { VendorsService } from './vendors.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { MailService } from '../../mail/mail.service';

/**
 * Unit tests for VendorsService — Phase 1 vendor foundation.
 *
 * Covers: multi-store management (A), atomic onboarding (B),
 * onboarding draft (C), business types & categories (D),
 * slug history (E), location privacy & coverage (F),
 * contact verification & fulfilment (G).
 */
describe('VendorsService', () => {
  let service: VendorsService;

  const USER_ID = 'user-1';
  const VENDOR_ID = 'vendor-1';
  const STORE_ID = 'store-1';
  const CATEGORY_ID = 'cat-1';

  const baseStore = {
    id: STORE_ID,
    vendorId: VENDOR_ID,
    name: 'My Store',
    slug: 'my-store',
    description: null,
    logoUrl: null,
    logoPublicId: null,
    coverUrl: null,
    coverPublicId: null,
    contactEmail: 'store@example.com',
    contactPhone: null,
    contactEmailVerified: true,
    contactPhoneVerified: false,
    deliveryAvailable: false,
    pickupAvailable: false,
    status: StoreStatus.ACTIVE,
    locationVisibility: LocationVisibility.GENERAL,
    category: null,
    secondaryCategories: [],
    businessTypes: [],
    serviceCoverage: null,
    location: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockPrisma = {
    vendor: { findUnique: jest.fn(), create: jest.fn() },
    store: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    storeBusinessType: { deleteMany: jest.fn(), createMany: jest.fn() },
    storeSecondaryCategory: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    storeSlugHistory: { create: jest.fn(), findUnique: jest.fn() },
    serviceCoverage: { upsert: jest.fn() },
    contactVerificationToken: {
      deleteMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    onboardingDraft: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    category: { findUnique: jest.fn(), findMany: jest.fn() },
    location: { delete: jest.fn() },
    user: { update: jest.fn() },
    $transaction: jest.fn(),
  };

  const mockCloudinary = {
    uploadImage: jest.fn(),
    deleteMedia: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VendorsService,
        {
          // No Resend key in tests → dev fallback returns raw tokens,
          // matching the pre-existing dev behaviour the suite asserts.
          provide: MailService,
          useValue: {
            emailConfigured: false,
            sendVerificationEmail: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: { get: jest.fn((_key: string, fallback?: unknown) => fallback) },
        },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CloudinaryService, useValue: mockCloudinary },
      ],
    }).compile();

    service = module.get<VendorsService>(VendorsService);
    jest.clearAllMocks();

    // Default: user is an ACTIVE vendor with one store
    mockPrisma.vendor.findUnique.mockResolvedValue({
      id: VENDOR_ID,
      status: VendorStatus.ACTIVE,
      createdAt: new Date(),
      updatedAt: new Date(),
      stores: [baseStore],
    });
    mockPrisma.store.findFirst.mockResolvedValue(baseStore);
    mockPrisma.store.findMany.mockResolvedValue([baseStore]);
    // Interactive transactions execute the callback with the same mock as tx
    mockPrisma.$transaction.mockImplementation(
      (fn: (tx: typeof mockPrisma) => Promise<unknown>) => fn(mockPrisma),
    );
  });

  // ═══════════════════════════ profile ═══════════════════════════

  describe('getMyVendor', () => {
    it('returns the vendor with all stores and store alias', async () => {
      const profile = await service.getMyVendor(USER_ID);
      expect(profile.id).toBe(VENDOR_ID);
      expect(profile.stores).toHaveLength(1);
      expect(profile.store).toEqual(baseStore);
    });

    it('throws 404 for non-vendors', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue(null);
      await expect(service.getMyVendor(USER_ID)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ═══════════════════════ becomeVendor (B) ══════════════════════

  describe('becomeVendor', () => {
    it('creates vendor + store + intent update inside one transaction', async () => {
      // First call (duplicate check) → null; later calls (getMyVendor) → vendor
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          id: VENDOR_ID,
          status: VendorStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          stores: [baseStore],
        });
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue(null);
      mockPrisma.vendor.create.mockResolvedValue({ id: VENDOR_ID });
      mockPrisma.user.update.mockResolvedValue({});

      await service.becomeVendor(USER_ID, { storeName: 'New Shop' });

      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrisma.vendor.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            user: { connect: { id: USER_ID } },
          }),
        }),
      );
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: USER_ID },
        data: { primaryIntent: 'SELLER' },
      });
    });

    it('rejects when the user is already a vendor', async () => {
      await expect(
        service.becomeVendor(USER_ID, { storeName: 'X' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  // ═════════════════════ multi-store (A) ═════════════════════════

  describe('getMyStores / getMyStore', () => {
    it('returns all stores scoped to the caller vendor', async () => {
      const stores = await service.getMyStores(USER_ID);
      expect(stores).toHaveLength(1);
      expect(mockPrisma.store.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { vendorId: VENDOR_ID } }),
      );
    });

    it('returns a specific owned store', async () => {
      const store = await service.getMyStore(USER_ID, STORE_ID);
      expect(store.id).toBe(STORE_ID);
      expect(mockPrisma.store.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: STORE_ID, vendorId: VENDOR_ID },
        }),
      );
    });

    it('throws 404 for a store owned by another vendor', async () => {
      mockPrisma.store.findFirst.mockResolvedValue(null);
      await expect(
        service.getMyStore(USER_ID, 'other-store'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createStore', () => {
    it('creates an additional store with business types and secondary categories', async () => {
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue(null);
      mockPrisma.category.findUnique.mockResolvedValue({ id: CATEGORY_ID });
      mockPrisma.category.findMany.mockResolvedValue([{ id: 'cat-2' }]);
      mockPrisma.store.create.mockResolvedValue({ ...baseStore, id: 'store-2' });

      await service.createStore(USER_ID, {
        storeName: 'Second Shop',
        primaryCategoryId: CATEGORY_ID,
        secondaryCategoryIds: ['cat-2'],
        businessTypes: [BusinessType.ONLINE],
      });

      expect(mockPrisma.store.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            vendor: { connect: { id: VENDOR_ID } },
            name: 'Second Shop',
            slug: 'second-shop',
          }),
        }),
      );
      expect(mockPrisma.storeBusinessType.createMany).toHaveBeenCalledWith({
        data: [{ storeId: 'store-2', type: BusinessType.ONLINE }],
        skipDuplicates: true,
      });
      expect(mockPrisma.storeSecondaryCategory.createMany).toHaveBeenCalled();
    });

    it('rejects invalid primary category', async () => {
      mockPrisma.category.findUnique.mockResolvedValue(null);
      await expect(
        service.createStore(USER_ID, {
          storeName: 'X',
          primaryCategoryId: 'bad-cat',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ═════════════════ slug & URL history (E) ══════════════════════

  describe('updateStore — slug handling', () => {
    it('writes old slug to history on rename', async () => {
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue(null);
      mockPrisma.store.update.mockResolvedValue(baseStore);
      mockPrisma.storeSlugHistory.create.mockResolvedValue({});

      await service.updateStore(USER_ID, STORE_ID, { name: 'Renamed Shop' });

      expect(mockPrisma.store.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ slug: 'renamed-shop' }),
        }),
      );
      expect(mockPrisma.storeSlugHistory.create).toHaveBeenCalledWith({
        data: { storeId: STORE_ID, slug: 'my-store' },
      });
    });

    it('writes old slug to history on explicit slug change', async () => {
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue(null);
      mockPrisma.store.update.mockResolvedValue(baseStore);

      await service.updateStore(USER_ID, STORE_ID, { slug: 'custom-slug' });

      expect(mockPrisma.storeSlugHistory.create).toHaveBeenCalledWith({
        data: { storeId: STORE_ID, slug: 'my-store' },
      });
    });

    it('rejects a slug reserved in history', async () => {
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue({ id: 'h1' });

      await expect(
        service.updateStore(USER_ID, STORE_ID, { slug: 'old-taken-slug' }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects a slug taken by another store', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({ id: 'store-other' });

      await expect(
        service.updateStore(USER_ID, STORE_ID, { slug: 'taken-slug' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('updateStore — contact verification reset (G)', () => {
    it('resets contactEmailVerified when the email changes', async () => {
      mockPrisma.store.update.mockResolvedValue(baseStore);

      await service.updateStore(USER_ID, STORE_ID, {
        contactEmail: 'new@example.com',
      });

      expect(mockPrisma.store.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ contactEmailVerified: false }),
        }),
      );
    });

    it('keeps verification when the email is unchanged', async () => {
      mockPrisma.store.update.mockResolvedValue(baseStore);

      await service.updateStore(USER_ID, STORE_ID, {
        contactEmail: 'store@example.com',
      });

      const call = mockPrisma.store.update.mock.calls[0][0];
      expect(call.data.contactEmailVerified).toBeUndefined();
    });
  });

  describe('updateStore — business types & categories (D)', () => {
    it('replaces business types on update', async () => {
      await service.updateStore(USER_ID, STORE_ID, {
        businessTypes: [BusinessType.PHYSICAL, BusinessType.ONLINE],
      });
      expect(mockPrisma.storeBusinessType.deleteMany).toHaveBeenCalledWith({
        where: { storeId: STORE_ID },
      });
      expect(mockPrisma.storeBusinessType.createMany).toHaveBeenCalledWith({
        data: [
          { storeId: STORE_ID, type: BusinessType.PHYSICAL },
          { storeId: STORE_ID, type: BusinessType.ONLINE },
        ],
        skipDuplicates: true,
      });
    });

    it('filters primary category out of secondary list', async () => {
      const storeWithCat = {
        ...baseStore,
        category: { id: CATEGORY_ID, name: 'C', slug: 'c' },
      };
      mockPrisma.store.findFirst.mockResolvedValue(storeWithCat);
      mockPrisma.category.findMany.mockResolvedValue([{ id: 'cat-2' }]);

      await service.updateStore(USER_ID, STORE_ID, {
        secondaryCategoryIds: [CATEGORY_ID, 'cat-2'],
      });

      expect(mockPrisma.storeSecondaryCategory.createMany).toHaveBeenCalledWith({
        data: [{ storeId: STORE_ID, categoryId: 'cat-2' }],
        skipDuplicates: true,
      });
    });
  });

  describe('deactivateStore', () => {
    it('sets the store status to INACTIVE', async () => {
      mockPrisma.store.update.mockResolvedValue(baseStore);
      const result = await service.deactivateStore(USER_ID, STORE_ID);
      expect(result.deactivated).toBe(true);
      expect(mockPrisma.store.update).toHaveBeenCalledWith({
        where: { id: STORE_ID },
        data: { status: StoreStatus.INACTIVE },
      });
    });

    it('is idempotent for already-inactive stores', async () => {
      mockPrisma.store.findFirst.mockResolvedValue({
        ...baseStore,
        status: StoreStatus.INACTIVE,
      });
      await service.deactivateStore(USER_ID, STORE_ID);
      expect(mockPrisma.store.update).not.toHaveBeenCalled();
    });
  });

  describe('reactivateStore', () => {
    it('sets an INACTIVE store back to ACTIVE', async () => {
      mockPrisma.store.findFirst.mockResolvedValue({
        ...baseStore,
        status: StoreStatus.INACTIVE,
      });
      mockPrisma.store.update.mockResolvedValue(baseStore);
      const result = await service.reactivateStore(USER_ID, STORE_ID);
      expect(result.reactivated).toBe(true);
      expect(mockPrisma.store.update).toHaveBeenCalledWith({
        where: { id: STORE_ID },
        data: { status: StoreStatus.ACTIVE },
      });
    });

    it('is idempotent for already-active stores', async () => {
      const result = await service.reactivateStore(USER_ID, STORE_ID);
      expect(result.reactivated).toBe(true);
      expect(mockPrisma.store.update).not.toHaveBeenCalled();
    });

    it('rejects suspended stores', async () => {
      mockPrisma.store.findFirst.mockResolvedValue({
        ...baseStore,
        status: StoreStatus.SUSPENDED,
      });
      await expect(
        service.reactivateStore(USER_ID, STORE_ID),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mockPrisma.store.update).not.toHaveBeenCalled();
    });

    it('throws 404 for a store owned by another vendor', async () => {
      mockPrisma.store.findFirst.mockResolvedValue(null);
      await expect(
        service.reactivateStore(USER_ID, STORE_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ═══════════════════ service coverage (F) ══════════════════════

  describe('setServiceCoverage', () => {
    it('upserts radius and named areas', async () => {
      mockPrisma.serviceCoverage.upsert.mockResolvedValue({});
      await service.setServiceCoverage(USER_ID, STORE_ID, {
        radiusKm: 15,
        namedAreas: ['Lagos', 'Lekki'],
      });
      expect(mockPrisma.serviceCoverage.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            radiusKm: 15,
            namedAreas: ['Lagos', 'Lekki'],
          }),
        }),
      );
    });
  });

  // ═══════════════ contact verification (G) ══════════════════════

  describe('contact verification', () => {
    it('issues a token for a contact method that exists', async () => {
      mockPrisma.contactVerificationToken.create.mockResolvedValue({});
      const result = await service.requestContactVerification(
        USER_ID,
        STORE_ID,
        { type: 'EMAIL' },
      );
      expect(result.token).toHaveLength(64);
      expect(mockPrisma.contactVerificationToken.deleteMany).toHaveBeenCalled();
      expect(mockPrisma.contactVerificationToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ type: 'EMAIL' }),
        }),
      );
    });

    it('rejects verification request for missing contact method', async () => {
      mockPrisma.store.findFirst.mockResolvedValue({
        ...baseStore,
        contactPhone: null,
      });
      await expect(
        service.requestContactVerification(USER_ID, STORE_ID, {
          type: 'PHONE',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('confirms a valid token and sets the verified flag', async () => {
      mockPrisma.contactVerificationToken.findFirst.mockResolvedValue({
        id: 'tok-1',
        type: 'EMAIL',
        token: 'abc',
        expiresAt: new Date(Date.now() + 60_000),
      });
      mockPrisma.contactVerificationToken.update.mockResolvedValue({});
      mockPrisma.store.update.mockResolvedValue(baseStore);

      await service.confirmContactVerification(USER_ID, STORE_ID, {
        token: 'abc',
      });

      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockPrisma.store.update).toHaveBeenCalledWith({
        where: { id: STORE_ID },
        data: { contactEmailVerified: true },
      });
    });

    it('rejects an invalid token', async () => {
      mockPrisma.contactVerificationToken.findFirst.mockResolvedValue(null);
      await expect(
        service.confirmContactVerification(USER_ID, STORE_ID, {
          token: 'wrong',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects an expired token', async () => {
      mockPrisma.contactVerificationToken.findFirst.mockResolvedValue({
        id: 'tok-1',
        type: 'EMAIL',
        token: 'abc',
        expiresAt: new Date(Date.now() - 60_000),
      });
      await expect(
        service.confirmContactVerification(USER_ID, STORE_ID, {
          token: 'abc',
        }),
      ).rejects.toThrow('expired');
    });

    it('rejects an already-used token (query requires verifiedAt: null)', async () => {
      // A consumed token has verifiedAt set; the lookup filters it out
      // so it can never be replayed.
      mockPrisma.contactVerificationToken.findFirst.mockResolvedValue(null);
      await expect(
        service.confirmContactVerification(USER_ID, STORE_ID, {
          token: 'abc',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(
        mockPrisma.contactVerificationToken.findFirst,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ verifiedAt: null }),
        }),
      );
    });

    it('verifying PHONE sets contactPhoneVerified, not contactEmailVerified', async () => {
      mockPrisma.contactVerificationToken.findFirst.mockResolvedValue({
        id: 'tok-2',
        type: 'PHONE',
        token: 'xyz',
        expiresAt: new Date(Date.now() + 60_000),
      });
      mockPrisma.contactVerificationToken.update.mockResolvedValue({});
      mockPrisma.store.update.mockResolvedValue(baseStore);

      await service.confirmContactVerification(USER_ID, STORE_ID, {
        token: 'xyz',
      });

      expect(mockPrisma.store.update).toHaveBeenCalledWith({
        where: { id: STORE_ID },
        data: { contactPhoneVerified: true },
      });
    });

    it('changing the email deletes pending EMAIL verification tokens', async () => {
      mockPrisma.store.update.mockResolvedValue(baseStore);

      await service.updateStore(USER_ID, STORE_ID, {
        contactEmail: 'new@example.com',
      });

      expect(
        mockPrisma.contactVerificationToken.deleteMany,
      ).toHaveBeenCalledWith({
        where: { storeId: STORE_ID, type: 'EMAIL', verifiedAt: null },
      });
      expect(
        mockPrisma.contactVerificationToken.deleteMany,
      ).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ type: 'PHONE' }),
        }),
      );
    });
  });

  // ═══════════════════ onboarding draft (C) ══════════════════════

  describe('saveDraft', () => {
    it('upserts draft fields', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue(null);
      mockPrisma.onboardingDraft.upsert.mockResolvedValue({ id: 'd1' });
      const draft = await service.saveDraft(USER_ID, {
        storeName: 'Draft Store',
        currentStep: 2,
      });
      expect(mockPrisma.onboardingDraft.upsert).toHaveBeenCalled();
      expect(draft).toEqual({ id: 'd1' });
    });

    it('rejects saving to a completed draft', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        status: OnboardingDraftStatus.COMPLETED,
      });
      await expect(
        service.saveDraft(USER_ID, { storeName: 'X' }),
      ).rejects.toThrow(ConflictException);
    });

    it('persists primary and secondary category ids on the draft', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue(null);
      mockPrisma.onboardingDraft.upsert.mockResolvedValue({ id: 'd1' });
      mockPrisma.category.findUnique.mockResolvedValue({ id: CATEGORY_ID });
      mockPrisma.category.findMany.mockResolvedValue([{ id: 'cat-2' }]);

      await service.saveDraft(USER_ID, {
        primaryCategoryId: CATEGORY_ID,
        secondaryCategoryIds: ['cat-2'],
      });

      expect(mockPrisma.onboardingDraft.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            primaryCategoryId: CATEGORY_ID,
            secondaryCategoryIds: ['cat-2'],
          }),
        }),
      );
    });

    it('rejects an unknown primary category id', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue(null);
      mockPrisma.category.findUnique.mockResolvedValue(null);

      await expect(
        service.saveDraft(USER_ID, { primaryCategoryId: 'bad-cat' }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.onboardingDraft.upsert).not.toHaveBeenCalled();
    });

    it('rejects unknown secondary category ids', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue(null);
      mockPrisma.category.findMany.mockResolvedValue([]);

      await expect(
        service.saveDraft(USER_ID, { secondaryCategoryIds: ['bad-cat'] }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.onboardingDraft.upsert).not.toHaveBeenCalled();
    });
  });

  describe('completeDraft', () => {
    const validDraft = {
      id: 'draft-1',
      userId: USER_ID,
      status: OnboardingDraftStatus.IN_PROGRESS,
      storeName: 'Draft Store',
      slug: null,
      description: 'Desc',
      businessTypes: [BusinessType.ONLINE],
      primaryCategoryId: CATEGORY_ID,
      secondaryCategoryIds: ['cat-2'],
      logoUrl: null,
      logoPublicId: null,
      coverUrl: null,
      coverPublicId: null,
      locationData: null,
      locationVisibility: LocationVisibility.GENERAL,
      contactEmail: 'd@example.com',
      contactPhone: null,
      // Drafts can never hold a genuinely verified contact — verification
      // is store-scoped and only exists post-creation.
      contactEmailVerified: false,
      contactPhoneVerified: false,
      deliveryAvailable: true,
      pickupAvailable: false,
      coverageRadiusKm: null,
      coverageNamedAreas: null,
    };

    beforeEach(() => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue(validDraft);
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue(null);
      mockPrisma.category.findUnique.mockResolvedValue({ id: CATEGORY_ID });
      mockPrisma.category.findMany.mockResolvedValue([{ id: 'cat-2' }]);
      mockPrisma.vendor.create.mockResolvedValue({
        stores: [{ id: 'new-store' }],
      });
      mockPrisma.user.update.mockResolvedValue({});
      mockPrisma.onboardingDraft.update.mockResolvedValue({});
    });

    it('requires termsAccepted', async () => {
      await expect(
        service.completeDraft(USER_ID, { termsAccepted: false }),
      ).rejects.toThrow(BadRequestException);
    });

    it('requires a store name', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        storeName: null,
      });
      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
    });

    it('requires a primary category', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        primaryCategoryId: null,
      });
      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('requires at least one contact method', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        contactEmail: null,
        contactPhone: null,
      });
      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
    });

    it('completes onboarding with no verified contact and creates an unverified store', async () => {
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          id: VENDOR_ID,
          status: VendorStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          stores: [baseStore],
        });

      await service.completeDraft(USER_ID, { termsAccepted: true });

      expect(mockPrisma.vendor.create).toHaveBeenCalled();
      const createData = mockPrisma.vendor.create.mock.calls[0][0].data
        .stores.create;
      // Supplied contacts are NOT verified — flags must be unset/false.
      expect(createData.contactEmailVerified ?? false).toBe(false);
      expect(createData.contactPhoneVerified ?? false).toBe(false);
    });

    it('an existing vendor is not blocked by the unverified draft on retry', async () => {
      // vendor.findUnique resolves a vendor → completeDraft returns the
      // existing profile without ever touching verification flags.
      const profile = await service.completeDraft(USER_ID, {
        termsAccepted: true,
      });
      expect(profile.id).toBe(VENDOR_ID);
      expect(mockPrisma.vendor.create).not.toHaveBeenCalled();
    });

    it('atomically creates vendor + store and marks draft completed', async () => {
      // First call (existing-vendor check) → null; getMyVendor call → vendor
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          id: VENDOR_ID,
          status: VendorStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          stores: [baseStore],
        });

      await service.completeDraft(USER_ID, { termsAccepted: true });

      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockPrisma.vendor.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            user: { connect: { id: USER_ID } },
          }),
        }),
      );
      expect(mockPrisma.onboardingDraft.update).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        data: {
          status: OnboardingDraftStatus.COMPLETED,
          completedAt: expect.any(Date),
        },
      });
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: USER_ID },
        data: { primaryIntent: 'SELLER' },
      });
    });

    it('persists primary and secondary category relationships on the new store', async () => {
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          id: VENDOR_ID,
          status: VendorStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          stores: [baseStore],
        });

      await service.completeDraft(USER_ID, { termsAccepted: true });

      // Primary category connected on the store
      expect(mockPrisma.vendor.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            stores: expect.objectContaining({
              create: expect.objectContaining({
                category: { connect: { id: CATEGORY_ID } },
              }),
            }),
          }),
        }),
      );
      // Secondary categories written, primary filtered out
      expect(mockPrisma.storeSecondaryCategory.createMany).toHaveBeenCalledWith({
        data: [{ storeId: 'new-store', categoryId: 'cat-2' }],
        skipDuplicates: true,
      });
    });

    it('rejects completion when a secondary category id does not exist', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);
      mockPrisma.category.findMany.mockResolvedValue([]);

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('uses an explicit draft slug for the new store', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        slug: 'custom-store-url',
      });
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          id: VENDOR_ID,
          status: VendorStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          stores: [baseStore],
        });

      await service.completeDraft(USER_ID, { termsAccepted: true });

      expect(mockPrisma.vendor.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            stores: expect.objectContaining({
              create: expect.objectContaining({ slug: 'custom-store-url' }),
            }),
          }),
        }),
      );
    });

    it('rejects an explicit draft slug that is already taken', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        slug: 'taken-slug',
      });
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);
      mockPrisma.store.findUnique.mockResolvedValue({ id: 'other-store' });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(ConflictException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects an explicit draft slug reserved in slug history', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        slug: 'old-slug',
      });
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue({ id: 'h1' });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(ConflictException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a malformed explicit draft slug', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        slug: 'Bad Slug!',
      });
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('is idempotent — returns existing vendor on repeat submit', async () => {
      // vendor.findUnique resolves to a vendor → completeDraft returns early
      const profile = await service.completeDraft(USER_ID, {
        termsAccepted: true,
      });
      expect(profile.id).toBe(VENDOR_ID);
      // vendor.create NOT called inside tx for this path
      expect(mockPrisma.vendor.create).not.toHaveBeenCalled();
    });

    // ── Draft location runtime validation ────────────────────────────

    it('accepts valid location data including neighbourhood', async () => {
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          id: VENDOR_ID,
          status: VendorStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          stores: [baseStore],
        });
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        locationData: {
          addressLine: '12 Test St',
          city: 'Lagos',
          neighbourhood: 'Ikeja',
          state: 'Lagos',
          country: 'NG',
          postalCode: '100001',
          latitude: 6.5244,
          longitude: 3.3792,
        },
      });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).resolves.not.toThrow();
      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it('rejects locationData with an out-of-range latitude', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        locationData: { city: 'Lagos', latitude: 95, longitude: 3.37 },
      });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects locationData with an out-of-range longitude', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        locationData: { city: 'Lagos', latitude: 6.5, longitude: 200 },
      });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects locationData where coordinates are strings instead of numbers', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        locationData: { city: 'Lagos', latitude: '6.52', longitude: '3.37' },
      });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects locationData that is not an object', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        locationData: 'invalid-string',
      });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('accepts locationData with only optional city (all other fields absent)', async () => {
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          id: VENDOR_ID,
          status: VendorStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          stores: [baseStore],
        });
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        locationData: { city: 'Lagos' },
      });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).resolves.not.toThrow();
    });

    it('does not call $transaction when locationData is invalid — no partial store created', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        locationData: { latitude: 999, longitude: -999 },
      });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
      // The database transaction must never have been entered.
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
      expect(mockPrisma.vendor.create).not.toHaveBeenCalled();
    });

    it('rejects an invalid locationVisibility string with 400 before entering the transaction', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValueOnce(null);
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        locationVisibility: 'INVALID_VALUE' as never,
      });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
      expect(mockPrisma.vendor.create).not.toHaveBeenCalled();
    });

    it('defaults locationVisibility to GENERAL when the column is null', async () => {
      mockPrisma.vendor.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          id: VENDOR_ID,
          status: VendorStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
          stores: [baseStore],
        });
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        ...validDraft,
        locationVisibility: null as never,
      });

      await expect(
        service.completeDraft(USER_ID, { termsAccepted: true }),
      ).resolves.not.toThrow();
      // Store must have been created with GENERAL visibility.
      expect(mockPrisma.vendor.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            stores: expect.objectContaining({
              create: expect.objectContaining({
                locationVisibility: LocationVisibility.GENERAL,
              }),
            }),
          }),
        }),
      );
    });
  });

  describe('abandonDraft', () => {
    it('marks an in-progress draft as abandoned', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        status: OnboardingDraftStatus.IN_PROGRESS,
        logoPublicId: null,
        coverPublicId: null,
      });
      await service.abandonDraft(USER_ID);
      expect(mockPrisma.onboardingDraft.update).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        data: { status: OnboardingDraftStatus.ABANDONED },
      });
    });

    it('rejects abandoning a completed draft', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        status: OnboardingDraftStatus.COMPLETED,
        logoPublicId: null,
        coverPublicId: null,
      });
      await expect(service.abandonDraft(USER_ID)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ═══════════════════ slug redirect (E) ═════════════════════════

  describe('getDraftStatus', () => {
    it('returns null draft when the user has no onboarding draft', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue(null);
      mockPrisma.vendor.findUnique.mockResolvedValue(null);

      const result = await service.getDraftStatus(USER_ID);

      expect(result).toEqual({ draft: null, hasVendor: false });
      expect(mockPrisma.onboardingDraft.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER_ID } }),
      );
    });

    it('returns status and currentStep for an IN_PROGRESS draft', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        status: OnboardingDraftStatus.IN_PROGRESS,
        currentStep: 3,
      });
      mockPrisma.vendor.findUnique.mockResolvedValue(null);

      const result = await service.getDraftStatus(USER_ID);

      expect(result).toEqual({
        draft: { status: 'IN_PROGRESS', currentStep: 3 },
        hasVendor: false,
      });
    });

    it('returns COMPLETED and ABANDONED drafts without filtering', async () => {
      for (const status of [
        OnboardingDraftStatus.COMPLETED,
        OnboardingDraftStatus.ABANDONED,
      ]) {
        mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
          status,
          currentStep: 1,
        });
        mockPrisma.vendor.findUnique.mockResolvedValue(null);
        const result = await service.getDraftStatus(USER_ID);
        expect(result.draft?.status).toBe(status);
      }
    });

    it('reports hasVendor when the user already has a vendor profile', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue({
        status: OnboardingDraftStatus.IN_PROGRESS,
        currentStep: 2,
      });
      mockPrisma.vendor.findUnique.mockResolvedValue({ id: VENDOR_ID });

      const result = await service.getDraftStatus(USER_ID);

      expect(result.hasVendor).toBe(true);
      expect(mockPrisma.vendor.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER_ID } }),
      );
    });

    it('never creates or modifies a draft (no upsert/update)', async () => {
      mockPrisma.onboardingDraft.findUnique.mockResolvedValue(null);
      mockPrisma.vendor.findUnique.mockResolvedValue(null);

      await service.getDraftStatus(USER_ID);

      expect(mockPrisma.onboardingDraft.upsert).not.toHaveBeenCalled();
      expect(mockPrisma.onboardingDraft.update).not.toHaveBeenCalled();
    });
  });

  describe('checkSlugAvailability', () => {
    it('reports invalid for malformed slugs without hitting the database', async () => {
      const result = await service.checkSlugAvailability('Bad Slug!');
      expect(result).toEqual({ available: false, reason: 'invalid' });
      expect(mockPrisma.store.findUnique).not.toHaveBeenCalled();
    });

    it('reports invalid for slugs over 70 characters', async () => {
      const result = await service.checkSlugAvailability('a'.repeat(71));
      expect(result).toEqual({ available: false, reason: 'invalid' });
    });

    it('reports taken when a store owns the slug', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({ id: 's1' });
      const result = await service.checkSlugAvailability('my-store');
      expect(result).toEqual({ available: false, reason: 'taken' });
    });

    it('reports taken when the slug is reserved in history', async () => {
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue({ id: 'h1' });
      const result = await service.checkSlugAvailability('old-slug');
      expect(result).toEqual({ available: false, reason: 'taken' });
    });

    it('reports available for a free slug and normalizes case', async () => {
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue(null);
      const result = await service.checkSlugAvailability('  My-Cool-Store ');
      expect(result).toEqual({ available: true, reason: 'available' });
      expect(mockPrisma.store.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { slug: 'my-cool-store' },
        }),
      );
    });
  });

  describe('resolveSlugRedirect', () => {
    it('returns the current slug for a historic slug', async () => {
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue({
        store: { slug: 'new-slug' },
      });
      const result = await service.resolveSlugRedirect('old-slug');
      expect(result).toBe('new-slug');
    });

    it('returns null when the slug has no history', async () => {
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue(null);
      const result = await service.resolveSlugRedirect('never-existed');
      expect(result).toBeNull();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // D3 regression suite — store category assignment must reject deprecated IDs
  // ─────────────────────────────────────────────────────────────────────────
  describe('store category assignment — deprecated categories rejected (D3)', () => {
    // createStore — deprecated primary
    it('createStore rejects a deprecated primary category', async () => {
      mockPrisma.category.findUnique.mockResolvedValue({
        id: 'dep-cat',
        deprecated: true,
      });

      await expect(
        service.createStore(USER_ID, {
          storeName: 'My Shop',
          primaryCategoryId: 'dep-cat',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(mockPrisma.store.create).not.toHaveBeenCalled();
    });

    // createStore — deprecated secondary
    it('createStore rejects a deprecated secondary category', async () => {
      // Primary is valid; one secondary is deprecated.
      mockPrisma.category.findUnique.mockResolvedValue({
        id: CATEGORY_ID,
        deprecated: false,
      });
      mockPrisma.category.findMany.mockResolvedValue([
        { id: 'dep-sec-cat', deprecated: true },
      ]);

      await expect(
        service.createStore(USER_ID, {
          storeName: 'My Shop',
          primaryCategoryId: CATEGORY_ID,
          secondaryCategoryIds: ['dep-sec-cat'],
        }),
      ).rejects.toThrow(BadRequestException);

      expect(mockPrisma.store.create).not.toHaveBeenCalled();
    });

    // updateStore — deprecated primary
    it('updateStore rejects a deprecated primary category', async () => {
      mockPrisma.category.findUnique.mockResolvedValue({
        id: 'dep-cat',
        deprecated: true,
      });

      await expect(
        service.updateStore(USER_ID, STORE_ID, {
          primaryCategoryId: 'dep-cat',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(mockPrisma.store.update).not.toHaveBeenCalled();
    });

    // updateStore — deprecated secondary (fires inside the transaction)
    it('updateStore rejects a deprecated secondary category', async () => {
      mockPrisma.category.findMany.mockResolvedValue([
        { id: 'dep-sec-cat', deprecated: true },
      ]);

      await expect(
        service.updateStore(USER_ID, STORE_ID, {
          secondaryCategoryIds: ['dep-sec-cat'],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    // Active categories must continue to work normally
    it('createStore accepts valid non-deprecated categories', async () => {
      mockPrisma.store.findUnique.mockResolvedValue(null);
      mockPrisma.storeSlugHistory.findUnique.mockResolvedValue(null);
      mockPrisma.category.findUnique.mockResolvedValue({
        id: CATEGORY_ID,
        deprecated: false,
      });
      mockPrisma.category.findMany.mockResolvedValue([
        { id: 'cat-2', deprecated: false },
      ]);
      mockPrisma.store.create.mockResolvedValue({ ...baseStore, id: 'store-new' });

      await expect(
        service.createStore(USER_ID, {
          storeName: 'Valid Shop',
          primaryCategoryId: CATEGORY_ID,
          secondaryCategoryIds: ['cat-2'],
        }),
      ).resolves.toBeDefined();

      expect(mockPrisma.store.create).toHaveBeenCalled();
    });

    // Historical store records (category assigned before deprecation) remain readable.
    it('getMyStore returns a store that holds a now-deprecated category (historical reference)', async () => {
      const storeWithDeprecatedCat = {
        ...baseStore,
        category: { id: 'dep-hist-cat', name: 'Old Category', deprecated: true },
      };
      mockPrisma.store.findFirst.mockResolvedValue(storeWithDeprecatedCat);

      // getMyStore does not call assertCategoryExists — only mutations do.
      const result = await service.getMyStore(USER_ID, STORE_ID);
      expect(result).toBeDefined();
      expect(mockPrisma.store.findFirst).toHaveBeenCalled();
    });
  });
});
