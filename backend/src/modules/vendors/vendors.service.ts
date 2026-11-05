import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, VendorStatus } from '@prisma/client';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { CloudinaryFolder } from '../../cloudinary/cloudinary.constants';
import { PrismaService } from '../../prisma/prisma.service';
import { BecomeVendorDto, StoreLocationDto } from './dto/become-vendor.dto';
import { UpdateStoreDto } from './dto/update-store.dto';

/** Store fields safe to expose — logoPublicId is intentionally excluded. */
const STORE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  logoUrl: true,
  contactEmail: true,
  contactPhone: true,
  category: { select: { id: true, name: true, slug: true } },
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
  // MVP: one store per vendor — take the first for the `store` field
  stores: { select: STORE_SELECT, orderBy: { createdAt: 'asc' as const }, take: 1 },
} satisfies Prisma.VendorSelect;

export type StoreProfile = Prisma.StoreGetPayload<{ select: typeof STORE_SELECT }>;

export interface VendorProfile {
  id: string;
  status: VendorStatus;
  store: StoreProfile | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class VendorsService {
  private readonly logger = new Logger(VendorsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /** GET /vendors/me — the vendor record + primary store. 404 for non-vendors. */
  async getMyVendor(userId: string): Promise<VendorProfile> {
    const vendor = await this.prisma.vendor.findUnique({
      where: { userId },
      select: VENDOR_SELECT,
    });
    if (!vendor) {
      throw new NotFoundException(
        'No vendor account — complete vendor onboarding first',
      );
    }
    return this.mapVendor(vendor);
  }

  /**
   * POST /vendors — create the Vendor record and its store atomically.
   * `Vendor.userId @unique` enforces one vendor per user; the service
   * pre-check gives a friendlier error, the P2002 catch covers races.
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
    const slug = await this.reserveSlug(this.slugify(dto.storeName), null);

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

    try {
      const vendor = await this.prisma.vendor.create({
        data: {
          user: { connect: { id: userId } },
          stores: { create: storeData },
        },
        select: VENDOR_SELECT,
      });
      // Seller intent follows the Vendor record — a shopper who becomes a
      // vendor should land in seller-oriented flows from now on.
      await this.prisma.user.update({
        where: { id: userId },
        data: { primaryIntent: 'SELLER' },
      });
      return this.mapVendor(vendor);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const target = ((error.meta?.target as string[]) ?? []).join(',');
        if (target.includes('userId')) {
          throw new ConflictException('This account is already a vendor');
        }
        throw new ConflictException('A store with this name already exists');
      }
      throw error;
    }
  }

  /**
   * PATCH /vendors/me — update the vendor's own store.
   * Renaming regenerates the slug (must still be unique → 409 on conflict).
   * `location: null` disconnects and deletes the orphaned Location row.
   */
  async updateMyStore(userId: string, dto: UpdateStoreDto): Promise<VendorProfile> {
    const store = await this.findVendorStore(userId);

    const data: Prisma.StoreUpdateInput = {};
    let orphanLocationId: string | null = null;

    if (dto.name !== undefined && dto.name !== store.name) {
      data.name = dto.name;
      data.slug = await this.reserveSlug(this.slugify(dto.name), store.id);
    }
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.contactEmail !== undefined) data.contactEmail = dto.contactEmail;
    if (dto.contactPhone !== undefined) data.contactPhone = dto.contactPhone;

    if (dto.categoryId !== undefined) {
      if (dto.categoryId !== null) {
        await this.assertCategoryExists(dto.categoryId);
      }
      data.category = dto.categoryId
        ? { connect: { id: dto.categoryId } }
        : { disconnect: true };
    }

    if (dto.location !== undefined) {
      if (dto.location === null) {
        data.location = { disconnect: true };
        orphanLocationId = store.locationId;
      } else if (store.locationId) {
        data.location = { update: this.locationData(dto.location) };
      } else {
        data.location = { create: this.locationData(dto.location) };
      }
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No updatable fields provided');
    }

    try {
      await this.prisma.store.update({ where: { id: store.id }, data });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException('A store with this name already exists');
        }
        if (error.code === 'P2025') {
          throw new NotFoundException('Store not found');
        }
      }
      throw error;
    }

    if (orphanLocationId) {
      await this.prisma.location
        .delete({ where: { id: orphanLocationId } })
        .catch(() => undefined); // row may already be gone; non-fatal
    }

    return this.getMyVendor(userId);
  }

  /**
   * POST /vendors/me/store/logo — upload to Cloudinary (loop-neara/stores),
   * store logoUrl + logoPublicId, delete the previous asset best-effort.
   */
  async updateStoreLogo(userId: string, file: Express.Multer.File): Promise<VendorProfile> {
    const store = await this.prisma.store.findFirst({
      where: { vendor: { userId } },
      select: { id: true, logoPublicId: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!store) {
      throw new NotFoundException('No store found — complete vendor onboarding first');
    }

    const uploaded = await this.cloudinary.uploadImage(
      file.buffer,
      CloudinaryFolder.Stores,
    );

    try {
      await this.prisma.store.update({
        where: { id: store.id },
        data: { logoUrl: uploaded.secure_url, logoPublicId: uploaded.public_id },
      });
    } catch (error) {
      await this.deleteAssetQuietly(uploaded.public_id); // don't orphan the new asset
      throw error;
    }

    if (store.logoPublicId) {
      await this.deleteAssetQuietly(store.logoPublicId);
    }

    return this.getMyVendor(userId);
  }

  // ---------- helpers ----------

  /** Resolve the caller's vendor + primary store, or 404. */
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
      select: { id: true, name: true, slug: true, locationId: true },
    });
    if (!store) {
      throw new NotFoundException('Vendor has no store');
    }
    return { vendorId: vendor.id, ...store };
  }

  private async assertCategoryExists(categoryId: string | null | undefined) {
    if (!categoryId) return;
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new BadRequestException('categoryId does not match an existing category');
    }
  }

  /** Base slug must be free (excluding `excludeStoreId`); else 409. */
  private async reserveSlug(slug: string, excludeStoreId: string | null) {
    const taken = await this.prisma.store.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (taken && taken.id !== excludeStoreId) {
      throw new ConflictException('A store with this name already exists');
    }
    return slug;
  }

  private slugify(name: string): string {
    const base = name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '') // strip diacritics
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return base || 'store';
  }

  private locationData(dto: StoreLocationDto): Prisma.LocationCreateInput {
    return {
      addressLine: dto.addressLine ?? null,
      city: dto.city ?? null,
      state: dto.state ?? null,
      country: dto.country ?? null,
      postalCode: dto.postalCode ?? null,
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
    };
  }

  private mapVendor(
    vendor: Prisma.VendorGetPayload<{ select: typeof VENDOR_SELECT }>,
  ): VendorProfile {
    const { stores, ...rest } = vendor;
    return { ...rest, store: stores[0] ?? null };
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
