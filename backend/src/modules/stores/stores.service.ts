import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LocationVisibility, Prisma, VendorStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ListingsService } from '../listings/listings.service';
import { VendorsService } from '../vendors/vendors.service';
import {
  decodeCursor,
  encodeCursor,
} from '../listings/discovery/cursor';
import { haversineKm } from '../listings/discovery/discovery-eligibility';
import type {
  CursorPage,
  FeedCard,
  GeoFilter,
} from '../listings/discovery/discovery.types';
import { StoreQueryDto } from './dto/store-query.dto';
import { FeedQueryDto } from '../listings/dto/feed-query.dto';
import {
  PUBLIC_CONTACT_STORE_SELECT,
  toPublicContact,
  type PublicContact,
} from './public-contact';

const DEFAULT_STORE_LIMIT = 10;

/**
 * Public store projection — the ONLY fields store surfaces may emit.
 * Deliberately excludes contactEmail, contactPhone, logoPublicId,
 * vendorId and every user-internal field: the shopper sees a storefront,
 * never the vendor account.
 */
const PUBLIC_STORE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  logoUrl: true,
  coverUrl: true,
  locationVisibility: true,
  // Raw contact fields are selected ONLY so toPublicContact can gate
  // them — they are stripped in toCard and never reach the response.
  ...PUBLIC_CONTACT_STORE_SELECT,
  category: { select: { id: true, name: true, slug: true } },
  location: {
    select: {
      addressLine: true,
      city: true,
      neighbourhood: true,
      state: true,
      country: true,
      postalCode: true,
      latitude: true,
      longitude: true,
    },
  },
  createdAt: true,
  // Real metric the design surfaces need — eligible public listings only.
  _count: {
    select: {
      listings: {
        where: { status: 'PUBLISHED', videos: { some: {} } },
      },
    },
  },
} satisfies Prisma.StoreSelect;

type StoreRow = Prisma.StoreGetPayload<{ select: typeof PUBLIC_STORE_SELECT }>;

/** Card shape emitted publicly — coordinates and street address stripped based on visibility. */
export interface PublicStoreCard {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  category: { id: string; name: string; slug: string } | null;
  /**
   * EXACT  : full location — addressLine, postalCode, city, neighbourhood,
   *          state, country.
   * GENERAL: city, neighbourhood, state, country only.
   * HIDDEN : null.
   * Coordinates are never returned directly; distanceKm is computed only
   * for EXACT and exposed as a separate top-level field.
   */
  location: {
    addressLine?: string | null;
    postalCode?: string | null;
    city: string | null;
    neighbourhood: string | null;
    state: string | null;
    country: string | null;
  } | null;
  /** Count of eligible (PUBLISHED + has video) listings — real, not a ranking. */
  listingCount: number;
  /** Present only when the request supplied geo params AND visibility allows it. */
  distanceKm?: number;
  /** Gated public contact channels — verified AND vendor-enabled only. */
  contact: PublicContact;
}

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listingsService: ListingsService,
    private readonly vendorsService: VendorsService,
  ) {}

  /**
   * GET /stores — public store discovery. Only stores whose vendor is
   * ACTIVE are listed. `q` matches name/description and the primary or
   * secondary category names; geo params scope to the shopper radius
   * (no seller-side ceiling for stores).
   */
  async findAll(query: StoreQueryDto): Promise<CursorPage<PublicStoreCard>> {
    const limit = query.limit ?? DEFAULT_STORE_LIMIT;
    const geo = this.parseGeo(query);

    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    if (query.cursor && !cursor) {
      throw new BadRequestException('Invalid stores cursor');
    }

    const and: Prisma.StoreWhereInput[] = [
      { status: 'ACTIVE' },
      { vendor: { status: VendorStatus.ACTIVE } },
    ];
    const q = query.q?.trim();
    if (q) {
      // Category match covers the node and its ancestors (trees are
      // ≤3 levels) — "clo" finds stores filed under Clothing branches.
      const categoryMatch: Prisma.CategoryWhereInput = {
        OR: [
          { name: { contains: q } },
          { parent: { name: { contains: q } } },
          { parent: { parent: { name: { contains: q } } } },
        ],
      };
      and.push({
        OR: [
          { name: { contains: q } },
          { description: { contains: q } },
          { category: categoryMatch },
          {
            secondaryCategories: {
              some: { category: categoryMatch },
            },
          },
        ],
      });
    }
    if (geo) {
      // Bounding-box pre-filter; exact haversine gate runs post-fetch.
      const latDelta = geo.radiusKm / 111;
      const lngDelta =
        geo.radiusKm / (111 * Math.cos((geo.latitude * Math.PI) / 180) || 1e-9);
      and.push({
        location: {
          is: {
            latitude: { gte: geo.latitude - latDelta, lte: geo.latitude + latDelta },
            longitude: { gte: geo.longitude - lngDelta, lte: geo.longitude + lngDelta },
          },
        },
      });
    }
    if (cursor) {
      and.push({
        OR: [
          { createdAt: { lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { lt: cursor.id } },
        ],
      });
    }

    const rows = await this.prisma.store.findMany({
      where: { AND: and },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: PUBLIC_STORE_SELECT,
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null;

    return { items: page.map((row) => this.toCard(row, geo)), nextCursor };
  }

  /**
   * GET /stores/:slug — public store profile.
   * If the slug is in StoreSlugHistory, returns a redirect descriptor.
   * Suspended vendors' stores answer 404 like nonexistent.
   */
  async findBySlug(
    slug: string,
  ): Promise<{ store: PublicStoreCard } | { redirect: string }> {
    const store = await this.prisma.store.findFirst({
      where: {
        slug,
        vendor: { status: VendorStatus.ACTIVE },
        status: 'ACTIVE',
      },
      select: PUBLIC_STORE_SELECT,
    });
    if (store) return { store: this.toCard(store) };

    // Check slug history — return redirect descriptor for old slugs.
    const currentSlug = await this.vendorsService.resolveSlugRedirect(slug);
    if (currentSlug) return { redirect: currentSlug };

    throw new NotFoundException('Store not found');
  }

  /**
   * GET /stores/:slug/listings — the store's eligible public listings.
   * Also follows slug history so old URLs still return listings.
   */
  async listingsFor(
    slug: string,
    query: FeedQueryDto,
  ): Promise<CursorPage<FeedCard>> {
    // Try current slug first; fall through to history.
    let store = await this.prisma.store.findFirst({
      where: { slug, vendor: { status: VendorStatus.ACTIVE }, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!store) {
      const currentSlug = await this.vendorsService.resolveSlugRedirect(slug);
      if (currentSlug) {
        store = await this.prisma.store.findFirst({
          where: { slug: currentSlug, vendor: { status: VendorStatus.ACTIVE }, status: 'ACTIVE' },
          select: { id: true },
        });
      }
    }
    if (!store) throw new NotFoundException('Store not found');
    return this.listingsService.storeFeed(store.id, query);
  }

  // ---------- helpers ----------

  /** Geo is all-or-nothing — lat/lng/radiusKm together or not at all. */
  private parseGeo(query: StoreQueryDto): GeoFilter | undefined {
    const params = [query.lat, query.lng, query.radiusKm];
    const given = params.filter((p) => p !== undefined);
    if (given.length > 0 && given.length < 3) {
      throw new BadRequestException(
        'lat, lng and radiusKm must be supplied together',
      );
    }
    if (given.length === 3) {
      return {
        latitude: query.lat!,
        longitude: query.lng!,
        radiusKm: query.radiusKm!,
      };
    }
    return undefined;
  }

  /**
   * Map a raw store row to the public card, applying location privacy.
   * EXACT  → full location fields including addressLine.
   * GENERAL → city/state/country only (default; hides street + coords).
   * HIDDEN  → null.
   * Distance is only computed+emitted when visibility allows coordinates
   * (EXACT only). GENERAL stores participate in bounding-box geo-search
   * but callers receive no distance value.
   */
  private toCard(row: StoreRow, geo?: GeoFilter): PublicStoreCard {
    const {
      location,
      locationVisibility,
      _count,
      contactEmail,
      contactPhone,
      contactEmailVerified,
      contactPhoneVerified,
      contactPhoneVisible,
      contactWhatsappVisible,
      contactEmailVisible,
      messagingEnabled,
      ...rest
    } = row;

    let distanceKm: number | undefined;
    // Only compute distance when the vendor chose EXACT visibility.
    if (geo && location && locationVisibility === LocationVisibility.EXACT) {
      const lat = Number(location.latitude);
      const lng = Number(location.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const distance = haversineKm(geo.latitude, geo.longitude, lat, lng);
        if (distance <= geo.radiusKm) distanceKm = Math.round(distance * 10) / 10;
      }
    }

    let publicLocation: PublicStoreCard['location'] = null;
    if (location) {
      if (locationVisibility === LocationVisibility.EXACT) {
        publicLocation = {
          addressLine: location.addressLine,
          postalCode: location.postalCode,
          city: location.city,
          neighbourhood: location.neighbourhood,
          state: location.state,
          country: location.country,
        };
      } else if (locationVisibility === LocationVisibility.GENERAL) {
        // No street address, no postal code, no precise coordinates.
        publicLocation = {
          city: location.city,
          neighbourhood: location.neighbourhood,
          state: location.state,
          country: location.country,
        };
      }
      // HIDDEN → publicLocation stays null
    }

    return {
      ...rest,
      location: publicLocation,
      listingCount: _count.listings,
      contact: toPublicContact({
        contactEmail,
        contactPhone,
        contactEmailVerified,
        contactPhoneVerified,
        contactPhoneVisible,
        contactWhatsappVisible,
        contactEmailVisible,
        messagingEnabled,
      }),
      ...(distanceKm !== undefined ? { distanceKm } : {}),
    };
  }
}
