import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BusinessType,
  LocationVisibility,
  OnboardingDraftStatus,
  Prisma,
  StoreStatus,
  VendorStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { CloudinaryFolder } from '../../cloudinary/cloudinary.constants';
import { MailService } from '../../mail/mail.service';
import { PrismaService } from '../../prisma/prisma.service';
import { BecomeVendorDto, StoreLocationDto } from './dto/become-vendor.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { CreateStoreDto, SetServiceCoverageDto } from './dto/create-store.dto';
import { UpdateStoreV2Dto } from './dto/update-store-v2.dto';
import {
  DraftLocationDto,
  SaveDraftDto,
  CompleteDraftDto,
  RequestVerificationDto,
  ConfirmVerificationDto,
} from './dto/onboarding-draft.dto';

/** Verification token lifetime: 30 minutes. */
const VERIFICATION_TOKEN_TTL_MS = 30 * 60 * 1000;

/** Fields always safe to return to the owning vendor. */
const OWNED_STORE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  logoUrl: true,
  logoPublicId: true,
  coverUrl: true,
  coverPublicId: true,
  contactEmail: true,
  contactPhone: true,
  contactEmailVerified: true,
  contactPhoneVerified: true,
  contactPhoneVisible: true,
  contactWhatsappVisible: true,
  contactEmailVisible: true,
  messagingEnabled: true,
  deliveryAvailable: true,
  pickupAvailable: true,
  status: true,
  locationVisibility: true,
  category: { select: { id: true, name: true, slug: true } },
  secondaryCategories: {
    select: { category: { select: { id: true, name: true, slug: true } } },
  },
  businessTypes: { select: { type: true } },
  serviceCoverage: { select: { radiusKm: true, namedAreas: true } },
  location: {
    select: {
      id: true,
      addressLine: true,
      city: true,
      state: true,
      country: true,
      postalCode: true,
      latitude: true,
      longitude: true,
    },
  },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.StoreSelect;

const VENDOR_SELECT = {
  id: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  stores: { select: OWNED_STORE_SELECT, orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.VendorSelect;

export type OwnedStoreProfile = Prisma.StoreGetPayload<{ select: typeof OWNED_STORE_SELECT }>;

export interface VendorProfile {
  id: string;
  status: VendorStatus;
  /** All stores owned by this vendor. */
  stores: OwnedStoreProfile[];
  /** Convenience alias: first (primary) store. Null if no stores yet. */
  store: OwnedStoreProfile | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class VendorsService {
  private readonly logger = new Logger(VendorsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  // ═══════════════════════════════════════════════════════════════
  // Vendor profile
  // ═══════════════════════════════════════════════════════════════

  /** GET /vendors/me — the vendor record + all stores. 404 for non-vendors. */
  async getMyVendor(userId: string): Promise<VendorProfile> {
    const vendor = await this.prisma.vendor.findUnique({
      where: { userId },
      select: VENDOR_SELECT,
    });
    if (!vendor) {
      throw new NotFoundException(
        'No vendor account. Complete vendor onboarding first',
      );
    }
    return this.mapVendor(vendor);
  }

  // ═══════════════════════════════════════════════════════════════
  // Become a vendor (backward-compatible single-step onboarding)
  // ═══════════════════════════════════════════════════════════════

  /**
   * POST /vendors — atomically create the Vendor record + first Store.
   * Wrapped in a Prisma interactive transaction so a Store slug conflict
   * or any other error rolls back the Vendor creation too.
   * `Vendor.userId @unique` enforces one vendor per user.
   */
  async becomeVendor(userId: string, dto: BecomeVendorDto): Promise<VendorProfile> {
    const existing = await this.prisma.vendor.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('This account is already a vendor');
    }

    await this.assertCategoryExists(dto.categoryId);
    const slug = await this.generateUniqueSlug(this.slugify(dto.storeName), null);

    try {
      await this.prisma.$transaction(async (tx) => {
        const storeData: Prisma.StoreCreateWithoutVendorInput = {
          name: dto.storeName,
          slug,
          description: dto.description ?? null,
          contactEmail: dto.contactEmail ?? null,
          contactPhone: dto.contactPhone ?? null,
        };
        if (dto.categoryId) {
          storeData.category = { connect: { id: dto.categoryId } };
        }
        if (dto.location) {
          storeData.location = { create: this.locationData(dto.location) };
        }

        await tx.vendor.create({
          data: {
            user: { connect: { id: userId } },
            stores: { create: storeData },
          },
        });
        // Flip intent in the same transaction so it's consistent.
        await tx.user.update({
          where: { id: userId },
          data: { primaryIntent: 'SELLER' },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const target = ((error.meta?.target as string[]) ?? []).join(',');
        if (target.includes('userId')) {
          throw new ConflictException('This account is already a vendor');
        }
        throw new ConflictException('A store with this name already exists');
      }
      throw error;
    }

    return this.getMyVendor(userId);
  }

  // ═══════════════════════════════════════════════════════════════
  // Multi-store management (Task A)
  // ═══════════════════════════════════════════════════════════════

  /** GET /vendors/me/stores — all stores for the calling vendor. */
  async getMyStores(userId: string): Promise<OwnedStoreProfile[]> {
    const vendorId = await this.requireVendorId(userId);
    return this.prisma.store.findMany({
      where: { vendorId },
      orderBy: { createdAt: 'asc' },
      select: OWNED_STORE_SELECT,
    });
  }

  /** GET /vendors/me/stores/:storeId — a specific store owned by the caller. */
  async getMyStore(userId: string, storeId: string): Promise<OwnedStoreProfile> {
    return this.requireOwnedStore(userId, storeId);
  }

  /** POST /vendors/me/stores — create an additional store for an existing vendor. */
  async createStore(
    userId: string,
    dto: CreateStoreDto,
  ): Promise<OwnedStoreProfile> {
    const vendorId = await this.requireVendorId(userId);

    await this.assertCategoryExists(dto.primaryCategoryId);
    if (dto.secondaryCategoryIds?.length) {
      await this.assertCategoriesExist(dto.secondaryCategoryIds);
    }

    const slug = await this.generateUniqueSlug(this.slugify(dto.storeName), null);

    const storeData: Prisma.StoreCreateInput = {
      vendor: { connect: { id: vendorId } },
      name: dto.storeName,
      slug,
      description: dto.description ?? null,
      contactEmail: dto.contactEmail ?? null,
      contactPhone: dto.contactPhone ?? null,
      deliveryAvailable: dto.deliveryAvailable ?? false,
      pickupAvailable: dto.pickupAvailable ?? false,
      locationVisibility: dto.locationVisibility ?? LocationVisibility.GENERAL,
    };

    if (dto.primaryCategoryId) {
      storeData.category = { connect: { id: dto.primaryCategoryId } };
    }
    if (dto.location) {
      storeData.location = { create: this.locationData(dto.location) };
    }

    try {
      // Store + all associations land atomically — no half-created store.
      const storeId = await this.prisma.$transaction(async (tx) => {
        const created = await tx.store.create({
          data: storeData,
          select: { id: true },
        });

        if (dto.businessTypes?.length) {
          await this.syncBusinessTypes(created.id, dto.businessTypes, tx);
        }
        if (dto.secondaryCategoryIds?.length) {
          await this.syncSecondaryCategories(
            created.id,
            dto.primaryCategoryId ?? null,
            dto.secondaryCategoryIds,
            tx,
          );
        }
        return created.id;
      });

      return this.requireOwnedStore(userId, storeId);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A store with this name already exists');
      }
      throw error;
    }
  }

  /**
   * PATCH /vendors/me/stores/:storeId — update a specific store.
   * Name change auto-generates a new slug and records the old slug in
   * StoreSlugHistory. Explicit slug changes also record history.
   */
  async updateStore(
    userId: string,
    storeId: string,
    dto: UpdateStoreV2Dto,
  ): Promise<OwnedStoreProfile> {
    const store = await this.requireOwnedStore(userId, storeId);

    const data: Prisma.StoreUpdateInput = {};
    let orphanLocationId: string | null = null;
    let oldSlug: string | null = null;

    // ── Name / slug ──
    if (dto.name !== undefined && dto.name !== store.name) {
      data.name = dto.name;
      const newSlug = await this.generateUniqueSlug(this.slugify(dto.name), store.id);
      if (newSlug !== store.slug) {
        oldSlug = store.slug;
        data.slug = newSlug;
      }
    }
    if (dto.slug !== undefined && dto.slug !== store.slug) {
      await this.assertSlugAvailable(dto.slug, store.id);
      oldSlug = oldSlug ?? store.slug;
      data.slug = dto.slug;
    }

    if (dto.description !== undefined) data.description = dto.description;
    if (dto.contactEmail !== undefined) {
      data.contactEmail = dto.contactEmail;
      // Contact change invalidates verification
      if (dto.contactEmail !== store.contactEmail) {
        data.contactEmailVerified = false;
      }
    }
    if (dto.contactPhone !== undefined) {
      data.contactPhone = dto.contactPhone;
      if (dto.contactPhone !== store.contactPhone) {
        data.contactPhoneVerified = false;
      }
    }
    if (dto.deliveryAvailable !== undefined) data.deliveryAvailable = dto.deliveryAvailable;
    if (dto.pickupAvailable !== undefined) data.pickupAvailable = dto.pickupAvailable;
    if (dto.locationVisibility !== undefined) data.locationVisibility = dto.locationVisibility;
    if (dto.contactPhoneVisible !== undefined) data.contactPhoneVisible = dto.contactPhoneVisible;
    if (dto.contactWhatsappVisible !== undefined) data.contactWhatsappVisible = dto.contactWhatsappVisible;
    if (dto.contactEmailVisible !== undefined) data.contactEmailVisible = dto.contactEmailVisible;
    if (dto.messagingEnabled !== undefined) data.messagingEnabled = dto.messagingEnabled;

    // ── Primary category ──
    if (dto.primaryCategoryId !== undefined) {
      if (dto.primaryCategoryId !== null) {
        await this.assertCategoryExists(dto.primaryCategoryId);
      }
      data.category = dto.primaryCategoryId
        ? { connect: { id: dto.primaryCategoryId } }
        : { disconnect: true };
    }

    // ── Location ──
    if (dto.location !== undefined) {
      if (dto.location === null) {
        data.location = { disconnect: true };
        orphanLocationId = store.location?.id ?? null;
      } else if (store.location) {
        data.location = { update: this.locationData(dto.location) };
      } else {
        data.location = { create: this.locationData(dto.location) };
      }
    }

    if (Object.keys(data).length === 0 && !dto.businessTypes && !dto.secondaryCategoryIds) {
      throw new BadRequestException('No updatable fields provided');
    }

    const emailChanged = data.contactEmailVerified === false;
    const phoneChanged = data.contactPhoneVerified === false;

    // One transaction: the store write, the slug-history entry and the
    // pending-token invalidation either all land or none do — an old URL
    // can never end up unreserved, and a token issued for the old contact
    // can never verify the new one.
    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        try {
          await tx.store.update({ where: { id: storeId }, data });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (error.code === 'P2002') throw new ConflictException('Slug already taken');
            if (error.code === 'P2025') throw new NotFoundException('Store not found');
          }
          throw error;
        }
      }

      if (oldSlug) {
        try {
          await tx.storeSlugHistory.create({
            data: { storeId, slug: oldSlug },
          });
        } catch (error) {
          // P2002 = slug already recorded → still reserved; other errors
          // must abort the transaction so the reservation can't be lost.
          if (
            !(
              error instanceof Prisma.PrismaClientKnownRequestError &&
              error.code === 'P2002'
            )
          ) {
            throw error;
          }
        }
      }

      if (emailChanged) {
        await tx.contactVerificationToken.deleteMany({
          where: { storeId, type: 'EMAIL', verifiedAt: null },
        });
      }
      if (phoneChanged) {
        await tx.contactVerificationToken.deleteMany({
          where: { storeId, type: 'PHONE', verifiedAt: null },
        });
      }

      if (dto.businessTypes !== undefined) {
        await this.syncBusinessTypes(storeId, dto.businessTypes, tx);
      }

      if (dto.secondaryCategoryIds !== undefined) {
        const primaryId = dto.primaryCategoryId ?? store.category?.id ?? null;
        await this.syncSecondaryCategories(
          storeId,
          primaryId,
          dto.secondaryCategoryIds,
          tx,
        );
      }
    });

    // ── Orphan cleanup ──
    if (orphanLocationId) {
      await this.prisma.location
        .delete({ where: { id: orphanLocationId } })
        .catch(() => undefined);
    }

    return this.requireOwnedStore(userId, storeId);
  }

  /**
   * PATCH /vendors/me — backward-compatible update of the first store.
   * Delegates to updateStore with the original UpdateStoreDto shape.
   */
  async updateMyStore(userId: string, dto: UpdateStoreDto): Promise<VendorProfile> {
    const store = await this.firstStore(userId);
    await this.updateStore(userId, store.id, {
      name: dto.name,
      description: dto.description,
      primaryCategoryId: dto.categoryId,
      contactEmail: dto.contactEmail,
      contactPhone: dto.contactPhone,
      location: dto.location,
    });
    return this.getMyVendor(userId);
  }

  /** DELETE /vendors/me/stores/:storeId — deactivate (soft-delete) a store. */
  async deactivateStore(userId: string, storeId: string): Promise<{ deactivated: boolean }> {
    const store = await this.requireOwnedStore(userId, storeId);
    if (store.status === StoreStatus.INACTIVE) {
      return { deactivated: true }; // idempotent
    }
    await this.prisma.store.update({
      where: { id: storeId },
      data: { status: StoreStatus.INACTIVE },
    });
    return { deactivated: true };
  }

  /** POST /vendors/me/stores/:storeId/reactivate — restore a deactivated store. */
  async reactivateStore(userId: string, storeId: string): Promise<{ reactivated: boolean }> {
    const store = await this.requireOwnedStore(userId, storeId);
    if (store.status === StoreStatus.ACTIVE) {
      return { reactivated: true }; // idempotent
    }
    if (store.status === StoreStatus.SUSPENDED) {
      throw new BadRequestException(
        'This store is suspended and cannot be reactivated',
      );
    }
    await this.prisma.store.update({
      where: { id: storeId },
      data: { status: StoreStatus.ACTIVE },
    });
    return { reactivated: true };
  }

  // ═══════════════════════════════════════════════════════════════
  // Store logo / cover images
  // ═══════════════════════════════════════════════════════════════

  /** POST /vendors/me/stores/:storeId/logo — Cloudinary logo upload. */
  async updateStoreLogo(
    userId: string,
    storeId: string,
    file: Express.Multer.File,
  ): Promise<OwnedStoreProfile> {
    const store = await this.requireOwnedStore(userId, storeId);
    const uploaded = await this.cloudinary.uploadImage(file.buffer, CloudinaryFolder.Stores);

    try {
      await this.prisma.store.update({
        where: { id: storeId },
        data: { logoUrl: uploaded.secure_url, logoPublicId: uploaded.public_id },
      });
    } catch (err) {
      await this.deleteAssetQuietly(uploaded.public_id);
      throw err;
    }
    if (store.logoPublicId) await this.deleteAssetQuietly(store.logoPublicId);
    return this.requireOwnedStore(userId, storeId);
  }

  /**
   * POST /vendors/me/store/logo — backward-compatible logo upload on the
   * first store (original single-store endpoint).
   */
  async updateStoreLogoLegacy(userId: string, file: Express.Multer.File): Promise<VendorProfile> {
    const store = await this.firstStore(userId);
    await this.updateStoreLogo(userId, store.id, file);
    return this.getMyVendor(userId);
  }

  /** POST /vendors/me/stores/:storeId/cover — Cloudinary cover upload. */
  async updateStoreCover(
    userId: string,
    storeId: string,
    file: Express.Multer.File,
  ): Promise<OwnedStoreProfile> {
    const store = await this.requireOwnedStore(userId, storeId);
    const uploaded = await this.cloudinary.uploadImage(file.buffer, CloudinaryFolder.Stores);

    try {
      await this.prisma.store.update({
        where: { id: storeId },
        data: { coverUrl: uploaded.secure_url, coverPublicId: uploaded.public_id },
      });
    } catch (err) {
      await this.deleteAssetQuietly(uploaded.public_id);
      throw err;
    }
    if (store.coverPublicId) await this.deleteAssetQuietly(store.coverPublicId);
    return this.requireOwnedStore(userId, storeId);
  }

  // ═══════════════════════════════════════════════════════════════
  // Service coverage (Task F)
  // ═══════════════════════════════════════════════════════════════

  /** PUT /vendors/me/stores/:storeId/coverage — upsert service coverage. */
  async setServiceCoverage(
    userId: string,
    storeId: string,
    dto: SetServiceCoverageDto,
  ): Promise<OwnedStoreProfile> {
    await this.requireOwnedStore(userId, storeId);
    // Prisma requires Prisma.DbNull to store a SQL NULL in a nullable JSON column.
    const namedAreas =
      dto.namedAreas !== undefined && dto.namedAreas !== null
        ? dto.namedAreas
        : Prisma.DbNull;
    await this.prisma.serviceCoverage.upsert({
      where: { storeId },
      create: { storeId, radiusKm: dto.radiusKm ?? null, namedAreas },
      update: { radiusKm: dto.radiusKm ?? null, namedAreas },
    });
    return this.requireOwnedStore(userId, storeId);
  }

  // ═══════════════════════════════════════════════════════════════
  // Contact verification (Task G — state model; delivery in later phase)
  // ═══════════════════════════════════════════════════════════════

  /**
   * POST /vendors/me/stores/:storeId/verify/request
   * Generates a single-use token (256-bit, 30-min TTL) for the given
   * contact type. Only the SHA-256 hash is persisted — the raw token
   * exists solely in the delivery channel (email) or the dev response.
   *
   * EMAIL: delivered via Resend when RESEND_API_KEY is configured.
   *   Delivery failure deletes the pending record and throws — no
   *   unusable token is left behind and the vendor can safely retry.
   *   Without a key: production throws ServiceUnavailable; development
   *   returns the raw token so the flow remains testable.
   * PHONE: no SMS provider yet — same dev/prod split as before.
   */
  async requestContactVerification(
    userId: string,
    storeId: string,
    dto: RequestVerificationDto,
  ): Promise<{ token: string | null; expiresAt: Date }> {
    const store = await this.requireOwnedStore(userId, storeId);

    if (dto.type === 'EMAIL' && !store.contactEmail) {
      throw new BadRequestException('Store has no contact email set');
    }
    if (dto.type === 'PHONE' && !store.contactPhone) {
      throw new BadRequestException('Store has no contact phone set');
    }

    // Invalidate any existing unused token for this type.
    await this.prisma.contactVerificationToken.deleteMany({
      where: { storeId, type: dto.type, verifiedAt: null },
    });

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashVerificationToken(token);
    const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

    await this.prisma.contactVerificationToken.create({
      data: { storeId, type: dto.type, token: tokenHash, expiresAt },
    });

    const isDev = process.env.NODE_ENV !== 'production';

    if (dto.type === 'EMAIL') {
      if (this.mail.emailConfigured) {
        const frontendUrl = this.config.get<string>('frontendUrl', 'http://localhost:3000');
        const verifyUrl =
          `${frontendUrl}/verify-contact` +
          `?storeId=${encodeURIComponent(storeId)}` +
          `&token=${encodeURIComponent(token)}`;
        try {
          await this.mail.sendVerificationEmail({
            to: store.contactEmail!,
            storeName: store.name,
            verifyUrl,
            expiresInMinutes: VERIFICATION_TOKEN_TTL_MS / 60000,
          });
        } catch (error) {
          // Roll back the pending record — a token that was never
          // delivered must not linger as an unusable verification.
          await this.prisma.contactVerificationToken.deleteMany({
            where: { storeId, type: 'EMAIL', verifiedAt: null },
          });
          if (error instanceof BadGatewayException || error instanceof ServiceUnavailableException) {
            throw error;
          }
          this.logger.error(
            `Verification email failed for store ${storeId}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
          throw new BadGatewayException(
            'Could not send the verification email. Please try again.',
          );
        }
        return { token: null, expiresAt };
      }
      if (!isDev) {
        await this.prisma.contactVerificationToken.deleteMany({
          where: { storeId, type: 'EMAIL', verifiedAt: null },
        });
        throw new ServiceUnavailableException(
          'Email verification is not configured on this server',
        );
      }
      // Dev fallback without a provider — return the raw token.
      this.logger.log(
        `[DEV] Contact verification token for store ${storeId} type EMAIL: ${token}`,
      );
      return { token, expiresAt };
    }

    // PHONE — no SMS provider yet; dev returns the token, production
    // returns null (unchanged pre-existing behaviour).
    if (isDev) {
      this.logger.log(
        `[DEV] Contact verification token for store ${storeId} type PHONE: ${token}`,
      );
    }
    return { token: isDev ? token : null, expiresAt };
  }

  /**
   * POST /vendors/me/stores/:storeId/verify/confirm
   * Validates the token and marks the contact method as verified.
   */
  async confirmContactVerification(
    userId: string,
    storeId: string,
    dto: ConfirmVerificationDto,
  ): Promise<OwnedStoreProfile> {
    await this.requireOwnedStore(userId, storeId);

    const record = await this.prisma.contactVerificationToken.findFirst({
      where: {
        storeId,
        token: this.hashVerificationToken(dto.token.trim()),
        verifiedAt: null,
      },
    });

    if (!record) throw new BadRequestException('Invalid or expired verification token');
    if (record.expiresAt < new Date()) {
      throw new BadRequestException('Verification token has expired');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.contactVerificationToken.update({
        where: { id: record.id },
        data: { verifiedAt: new Date() },
      });
      const updateField =
        record.type === 'EMAIL'
          ? { contactEmailVerified: true }
          : { contactPhoneVerified: true };
      await tx.store.update({ where: { id: storeId }, data: updateField });
    });

    return this.requireOwnedStore(userId, storeId);
  }

  /**
   * Verification tokens are stored as SHA-256 hashes — a database leak
   * never exposes usable tokens. The raw token only travels through the
   * delivery channel (email) or the dev-only API response.
   */
  private hashVerificationToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  // ═══════════════════════════════════════════════════════════════
  // Onboarding draft (Task C)
  // ═══════════════════════════════════════════════════════════════

  /** GET /vendors/onboarding/draft — get or create the caller's draft. */
  async getOrCreateDraft(userId: string) {
    const draft = await this.prisma.onboardingDraft.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    return draft;
  }

  /**
   * GET /vendors/onboarding/draft/status — read-only status for the
   * account dashboard. Unlike getOrCreateDraft this never creates a
   * draft. `hasVendor` lets the dashboard suppress the resume prompt for
   * users who already completed onboarding.
   */
  async getDraftStatus(userId: string) {
    const [draft, vendor] = await Promise.all([
      this.prisma.onboardingDraft.findUnique({
        where: { userId },
        select: { status: true, currentStep: true },
      }),
      this.prisma.vendor.findUnique({
        where: { userId },
        select: { id: true },
      }),
    ]);
    return {
      draft: draft
        ? { status: draft.status, currentStep: draft.currentStep }
        : null,
      hasVendor: vendor !== null,
    };
  }

  /** PUT /vendors/onboarding/draft — save progress (all fields optional). */
  async saveDraft(userId: string, dto: SaveDraftDto) {
    const draft = await this.prisma.onboardingDraft.findUnique({
      where: { userId },
      select: { status: true },
    });
    if (draft && draft.status === OnboardingDraftStatus.COMPLETED) {
      throw new ConflictException('Onboarding is already completed');
    }

    // Reject unknown category ids early so a bad draft can never be
    // persisted and fail later at completion.
    if (dto.primaryCategoryId) {
      await this.assertCategoryExists(dto.primaryCategoryId);
    }
    if (dto.secondaryCategoryIds?.length) {
      await this.assertCategoriesExist(dto.secondaryCategoryIds);
    }

    // Build a plain scalar object usable for both create and update.
    const fields: Record<string, unknown> = {};
    if (dto.currentStep !== undefined) fields.currentStep = dto.currentStep;
    if (dto.storeName !== undefined) fields.storeName = dto.storeName;
    if (dto.slug !== undefined) fields.slug = dto.slug;
    if (dto.description !== undefined) fields.description = dto.description;
    if (dto.businessTypes !== undefined) fields.businessTypes = dto.businessTypes;
    if (dto.primaryCategoryId !== undefined) fields.primaryCategoryId = dto.primaryCategoryId;
    if (dto.secondaryCategoryIds !== undefined) fields.secondaryCategoryIds = dto.secondaryCategoryIds;
    if (dto.locationVisibility !== undefined) fields.locationVisibility = dto.locationVisibility;
    if (dto.locationData !== undefined) {
      fields.locationData = dto.locationData === null ? Prisma.DbNull : dto.locationData;
    }
    if (dto.contactEmail !== undefined) fields.contactEmail = dto.contactEmail;
    if (dto.contactPhone !== undefined) fields.contactPhone = dto.contactPhone;
    if (dto.deliveryAvailable !== undefined) fields.deliveryAvailable = dto.deliveryAvailable;
    if (dto.pickupAvailable !== undefined) fields.pickupAvailable = dto.pickupAvailable;
    if (dto.coverageRadiusKm !== undefined) fields.coverageRadiusKm = dto.coverageRadiusKm;
    if (dto.coverageNamedAreas !== undefined) fields.coverageNamedAreas = dto.coverageNamedAreas;
    if (dto.termsAccepted) fields.termsAcceptedAt = new Date();

    return this.prisma.onboardingDraft.upsert({
      where: { userId },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      create: { userId, ...(fields as any) },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      update: fields as any,
    });
  }

  /**
   * POST /vendors/onboarding/draft/complete — validate, then atomically
   * create the Vendor (or use existing) + first Store. Idempotent: if the
   * vendor already exists and has stores, returns the existing profile.
   */
  async completeDraft(userId: string, dto: CompleteDraftDto): Promise<VendorProfile> {
    if (!dto.termsAccepted) {
      throw new BadRequestException('You must accept the terms to complete onboarding');
    }

    const draft = await this.prisma.onboardingDraft.findUnique({ where: { userId } });
    if (!draft) {
      throw new NotFoundException('No onboarding draft found. Start onboarding first');
    }
    if (draft.status === OnboardingDraftStatus.ABANDONED) {
      throw new BadRequestException('This onboarding draft has been abandoned');
    }

    // ── Validate required fields ──
    if (!draft.storeName?.trim()) {
      throw new BadRequestException('Store name is required to complete onboarding');
    }
    if (!draft.primaryCategoryId) {
      throw new BadRequestException(
        'A primary category is required to complete onboarding',
      );
    }
    if (!draft.contactEmail && !draft.contactPhone) {
      throw new BadRequestException(
        'At least one contact method (email or phone) is required',
      );
    }
    // Contact verification happens AFTER store creation — verification
    // tokens are store-scoped, so requiring a verified contact here
    // deadlocks onboarding. A verified contact is instead required to
    // publish listings (see ListingsService.update).

    // ── Idempotency: already completed ──
    const existingVendor = await this.prisma.vendor.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existingVendor) {
      // Mark draft completed if not yet, then return vendor profile.
      await this.prisma.onboardingDraft.update({
        where: { userId },
        data: { status: OnboardingDraftStatus.COMPLETED, completedAt: new Date() },
      });
      return this.getMyVendor(userId);
    }

    // ── Validate draft payload before touching the DB ──
    const types = (draft.businessTypes ?? []) as BusinessType[];
    const validTypes = new Set<string>(Object.values(BusinessType));
    if (types.some((t) => !validTypes.has(t))) {
      throw new BadRequestException('Draft contains an invalid business type');
    }
    const secIds = (draft.secondaryCategoryIds ?? []) as string[];
    if (secIds.length) {
      await this.assertCategoriesExist(secIds);
    }

    // ── Validate and resolve locationVisibility ──
    // draft.locationVisibility is a typed Prisma enum column; validate it
    // at runtime too so a corrupted DB row never creates a Store with an
    // invalid value.  Reject unknown values; default to GENERAL if absent.
    const validVisibilities: Set<string> = new Set(Object.values(LocationVisibility));
    const rawVis = draft.locationVisibility as unknown as string | null | undefined;
    if (rawVis != null && !validVisibilities.has(rawVis)) {
      throw new BadRequestException(
        `Draft locationVisibility '${rawVis}' is not a valid visibility value`,
      );
    }
    const resolvedVisibility: LocationVisibility =
      rawVis && validVisibilities.has(rawVis)
        ? (rawVis as LocationVisibility)
        : LocationVisibility.GENERAL;

    // ── Runtime-validate the stored draft location JSON ──
    // draft.locationData is a Prisma Json field (unknown at runtime).
    // We re-run it through DraftLocationDto so class-validator rules are
    // enforced before anything reaches Prisma.
    const validatedLoc = draft.locationData
      ? await this.validateDraftLocation(draft.locationData)
      : null;

    // ── Determine slug ──
    // An explicit draft slug is a vendor choice: validate format and
    // availability, and fail with a clear conflict rather than silently
    // suffixing. Without one, auto-generate from the store name.
    let slug: string;
    if (draft.slug) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug) || draft.slug.length > 70) {
        throw new BadRequestException('Draft slug is invalid');
      }
      await this.assertSlugAvailable(draft.slug, null);
      slug = draft.slug;
    } else {
      slug = await this.generateUniqueSlug(this.slugify(draft.storeName), null);
    }

    // ── Atomic creation ──
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.assertCategoryExistsTx(tx, draft.primaryCategoryId);

        const storeData: Prisma.StoreCreateWithoutVendorInput = {
          name: draft.storeName!,
          slug,
          description: draft.description ?? null,
          contactEmail: draft.contactEmail ?? null,
          contactPhone: draft.contactPhone ?? null,
          // New stores always start unverified — supplying a contact is
          // not proof of ownership. The vendor verifies via the
          // store-scoped verify endpoints before publishing.
          deliveryAvailable: draft.deliveryAvailable,
          pickupAvailable: draft.pickupAvailable,
          locationVisibility: resolvedVisibility,
          logoUrl: draft.logoUrl ?? null,
          logoPublicId: draft.logoPublicId ?? null,
          coverUrl: draft.coverUrl ?? null,
          coverPublicId: draft.coverPublicId ?? null,
        };

        if (draft.primaryCategoryId) {
          storeData.category = { connect: { id: draft.primaryCategoryId } };
        }
        // draft.locationData is re-validated at runtime (not trusted as cast)
        // so the validated dto object is used directly for the Prisma write.
        if (validatedLoc) {
          storeData.location = {
            create: {
              addressLine: validatedLoc.addressLine ?? null,
              city: validatedLoc.city ?? null,
              neighbourhood: validatedLoc.neighbourhood ?? null,
              state: validatedLoc.state ?? null,
              country: validatedLoc.country ?? null,
              postalCode: validatedLoc.postalCode ?? null,
              latitude: validatedLoc.latitude ?? null,
              longitude: validatedLoc.longitude ?? null,
            },
          };
        }

        const vendor = await tx.vendor.create({
          data: {
            user: { connect: { id: userId } },
            stores: { create: storeData },
          },
          select: { stores: { select: { id: true }, take: 1 } },
        });

        const newStoreId = vendor.stores[0]?.id;
        if (!newStoreId) throw new Error('Store creation failed unexpectedly');

        if (types.length > 0) {
          await tx.storeBusinessType.createMany({
            data: types.map((t) => ({ storeId: newStoreId, type: t })),
            skipDuplicates: true,
          });
        }

        if (secIds.length > 0) {
          await tx.storeSecondaryCategory.createMany({
            data: secIds
              .filter((id) => id !== draft.primaryCategoryId)
              .map((categoryId) => ({ storeId: newStoreId, categoryId })),
            skipDuplicates: true,
          });
        }

        // Service coverage
        if (draft.coverageRadiusKm != null || (draft.coverageNamedAreas as unknown[])?.length) {
          await tx.serviceCoverage.create({
            data: {
              storeId: newStoreId,
              radiusKm: draft.coverageRadiusKm ?? null,
              namedAreas: draft.coverageNamedAreas ?? Prisma.DbNull,
            },
          });
        }

        await tx.user.update({
          where: { id: userId },
          data: { primaryIntent: 'SELLER' },
        });

        await tx.onboardingDraft.update({
          where: { userId },
          data: { status: OnboardingDraftStatus.COMPLETED, completedAt: new Date() },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const target = ((error.meta?.target as string[]) ?? []).join(',');
        if (target.includes('userId')) {
          // A concurrent completion won the race and already created the
          // vendor — treat this submit as the idempotent repeat it is.
          return this.getMyVendor(userId);
        }
        throw new ConflictException(
          'Store URL was taken while completing onboarding. Update the slug and retry',
        );
      }
      throw error;
    }

    return this.getMyVendor(userId);
  }

  /** DELETE /vendors/onboarding/draft — safely abandon the draft. */
  async abandonDraft(userId: string): Promise<{ abandoned: boolean }> {
    const draft = await this.prisma.onboardingDraft.findUnique({
      where: { userId },
      select: { status: true, logoPublicId: true, coverPublicId: true },
    });
    if (!draft || draft.status === OnboardingDraftStatus.ABANDONED) {
      return { abandoned: true };
    }
    if (draft.status === OnboardingDraftStatus.COMPLETED) {
      throw new BadRequestException('Cannot abandon a completed onboarding');
    }
    await this.prisma.onboardingDraft.update({
      where: { userId },
      data: { status: OnboardingDraftStatus.ABANDONED },
    });
    // Best-effort cleanup of any uploaded draft assets.
    if (draft.logoPublicId) await this.deleteAssetQuietly(draft.logoPublicId);
    if (draft.coverPublicId) await this.deleteAssetQuietly(draft.coverPublicId);
    return { abandoned: true };
  }

  // ═══════════════════════════════════════════════════════════════
  // Slug history lookup (used by StoresService for redirects)
  // ═══════════════════════════════════════════════════════════════

  /**
   * GET /vendors/onboarding/slug-availability — advisory uniqueness check
   * for the onboarding Store URL. Returns only availability, never store
   * details. Slugs are matched case-insensitively (stored lowercase).
   */
  async checkSlugAvailability(slug: string) {
    const normalized = slug.trim().toLowerCase();
    if (
      !normalized ||
      normalized.length > 70 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)
    ) {
      return { available: false as const, reason: 'invalid' as const };
    }
    const taken = await this.prisma.store.findUnique({
      where: { slug: normalized },
      select: { id: true },
    });
    if (taken) {
      return { available: false as const, reason: 'taken' as const };
    }
    const inHistory = await this.prisma.storeSlugHistory.findUnique({
      where: { slug: normalized },
      select: { id: true },
    });
    if (inHistory) {
      return { available: false as const, reason: 'taken' as const };
    }
    return { available: true as const, reason: 'available' as const };
  }

  /**
   * Returns the current slug for a store that previously used `slug`, or
   * null if `slug` is not in the history table.
   */
  async resolveSlugRedirect(slug: string): Promise<string | null> {
    const history = await this.prisma.storeSlugHistory.findUnique({
      where: { slug },
      select: { store: { select: { slug: true } } },
    });
    return history?.store.slug ?? null;
  }

  // ═══════════════════════════════════════════════════════════════
  // Private helpers
  // ═══════════════════════════════════════════════════════════════

  private async requireVendorId(userId: string): Promise<string> {
    const vendor = await this.prisma.vendor.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!vendor) {
      throw new NotFoundException(
        'No vendor account. Complete vendor onboarding first',
      );
    }
    return vendor.id;
  }

  /** Returns a specific owned store; throws 404 if not found or not owned. */
  private async requireOwnedStore(
    userId: string,
    storeId: string,
  ): Promise<OwnedStoreProfile> {
    const vendorId = await this.requireVendorId(userId);
    const store = await this.prisma.store.findFirst({
      where: { id: storeId, vendorId },
      select: OWNED_STORE_SELECT,
    });
    if (!store) throw new NotFoundException('Store not found');
    return store;
  }

  /** Returns the caller's first (oldest) store; throws 404 if none. */
  private async firstStore(userId: string): Promise<OwnedStoreProfile> {
    const vendorId = await this.requireVendorId(userId);
    const store = await this.prisma.store.findFirst({
      where: { vendorId },
      orderBy: { createdAt: 'asc' },
      select: OWNED_STORE_SELECT,
    });
    if (!store) throw new NotFoundException('Vendor has no store');
    return store;
  }

  private async assertCategoryExists(categoryId: string | null | undefined) {
    if (!categoryId) return;
    const cat = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true, deprecated: true },
    });
    if (!cat) throw new BadRequestException(`Category ${categoryId} does not exist`);
    if (cat.deprecated) throw new BadRequestException(`Category ${categoryId} is deprecated and cannot be used for new assignments`);
  }

  private async assertCategoryExistsTx(
    tx: Prisma.TransactionClient,
    categoryId: string | null | undefined,
  ) {
    if (!categoryId) return;
    const cat = await tx.category.findUnique({
      where: { id: categoryId },
      select: { id: true, deprecated: true },
    });
    if (!cat) throw new BadRequestException(`Category ${categoryId} does not exist`);
    if (cat.deprecated) throw new BadRequestException(`Category ${categoryId} is deprecated and cannot be used for new assignments`);
  }

  private async assertCategoriesExist(
    ids: string[],
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const found = await client.category.findMany({
      where: { id: { in: ids } },
      select: { id: true, deprecated: true },
    });
    if (found.length !== ids.length) {
      throw new BadRequestException('One or more secondary categories do not exist');
    }
    const deprecatedIds = found.filter((c) => c.deprecated).map((c) => c.id);
    if (deprecatedIds.length > 0) {
      throw new BadRequestException(
        `The following secondary categories are deprecated and cannot be used for new assignments: ${deprecatedIds.join(', ')}`,
      );
    }
  }

  /**
   * Generates a unique store slug. Auto-appends numeric suffix on collision.
   * `excludeStoreId` skips the check for the store that currently owns the slug.
   */
  private async generateUniqueSlug(
    base: string,
    excludeStoreId: string | null,
  ): Promise<string> {
    for (let i = 0; i < 20; i++) {
      const candidate = i === 0 ? base : `${base}-${i + 1}`;
      const taken = await this.prisma.store.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      // Also check slug history so old slugs stay reserved.
      const inHistory = await this.prisma.storeSlugHistory.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if ((!taken || taken.id === excludeStoreId) && !inHistory) {
        return candidate;
      }
    }
    throw new ConflictException('Could not generate a unique store slug');
  }

  /** Throws 409 if slug is taken by another store or is in history. */
  private async assertSlugAvailable(slug: string, excludeStoreId: string | null) {
    const taken = await this.prisma.store.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (taken && taken.id !== excludeStoreId) {
      throw new ConflictException('Slug is already taken by another store');
    }
    const inHistory = await this.prisma.storeSlugHistory.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (inHistory) {
      throw new ConflictException(
        'Slug is reserved from a previous store URL. Choose a different one',
      );
    }
  }

  private slugify(name: string): string {
    const base = name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return base || 'store';
  }

  private locationData(dto: StoreLocationDto): Prisma.LocationCreateInput {
    return {
      addressLine: dto.addressLine ?? null,
      city: dto.city ?? null,
      neighbourhood: dto.neighbourhood ?? null,
      state: dto.state ?? null,
      country: dto.country ?? null,
      postalCode: dto.postalCode ?? null,
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
    };
  }

  /**
   * Validate the JSON `locationData` stored in the draft at runtime.
   * Prisma reads it back as `unknown`; we re-instantiate it through the
   * DTO so class-validator rules are enforced before Prisma writes it.
   * Throws BadRequestException (400) on the first violation.
   */
  private async validateDraftLocation(
    raw: unknown,
  ): Promise<DraftLocationDto> {
    if (raw === null || raw === undefined) {
      throw new BadRequestException(
        'Draft location data is required to complete onboarding',
      );
    }
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      throw new BadRequestException('Draft location data must be an object');
    }
    const dto = plainToInstance(DraftLocationDto, raw, {
      excludeExtraneousValues: false,
    });
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: false,
      skipMissingProperties: true,
    });
    if (errors.length > 0) {
      const messages = errors
        .flatMap((e) => Object.values(e.constraints ?? {}))
        .join('; ');
      throw new BadRequestException(
        `Draft location data is invalid: ${messages}`,
      );
    }
    return dto;
  }

  /** Replaces all business types for a store. */
  private async syncBusinessTypes(
    storeId: string,
    types: BusinessType[],
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    await client.storeBusinessType.deleteMany({ where: { storeId } });
    if (types.length > 0) {
      await client.storeBusinessType.createMany({
        data: types.map((t) => ({ storeId, type: t })),
        skipDuplicates: true,
      });
    }
  }

  /**
   * Replaces all secondary categories for a store.
   * Prevents the primary category from also appearing as secondary.
   */
  private async syncSecondaryCategories(
    storeId: string,
    primaryCategoryId: string | null,
    secondaryIds: string[],
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const filtered = secondaryIds.filter((id) => id !== primaryCategoryId);
    if (filtered.length) {
      await this.assertCategoriesExist(filtered, client);
    }
    await client.storeSecondaryCategory.deleteMany({ where: { storeId } });
    if (filtered.length > 0) {
      await client.storeSecondaryCategory.createMany({
        data: filtered.map((categoryId) => ({ storeId, categoryId })),
        skipDuplicates: true,
      });
    }
  }

  private mapVendor(
    vendor: Prisma.VendorGetPayload<{ select: typeof VENDOR_SELECT }>,
  ): VendorProfile {
    return {
      id: vendor.id,
      status: vendor.status,
      stores: vendor.stores,
      store: vendor.stores[0] ?? null,
      createdAt: vendor.createdAt,
      updatedAt: vendor.updatedAt,
    };
  }

  /** Best-effort Cloudinary cleanup — never fails the request. */
  private async deleteAssetQuietly(publicId: string): Promise<void> {
    try {
      await this.cloudinary.deleteMedia(publicId, 'image');
    } catch (error) {
      this.logger.warn(
        `Failed to delete Cloudinary asset ${publicId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
