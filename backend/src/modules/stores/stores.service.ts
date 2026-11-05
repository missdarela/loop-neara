import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, VendorStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ListingsService } from '../listings/listings.service';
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
  category: { select: { id: true, name: true, slug: true } },
  location: {
    select: { city: true, state: true, country: true, latitude: true, longitude: true },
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

/** Card shape emitted publicly — coordinates stripped after the gate. */
export interface PublicStoreCard {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  category: { id: string; name: string; slug: string } | null;
  location: { city: string | null; state: string | null; country: string | null } | null;
  /** Count of eligible (PUBLISHED + has video) listings — real, not a ranking. */
  listingCount: number;
  /** Present only when the request supplied geo params. */
  distanceKm?: number;
}

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listingsService: ListingsService,
  ) {}

  /**
   * GET /stores — public store discovery. Only stores whose vendor is
   * ACTIVE are listed. `q` matches name/description; geo params scope to
   * the shopper radius (no seller-side ceiling for stores).
   */
  async findAll(query: StoreQueryDto): Promise<CursorPage<PublicStoreCard>> {
    const limit = query.limit ?? DEFAULT_STORE_LIMIT;
    const geo = this.parseGeo(query);

    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    if (query.cursor && !cursor) {
      throw new BadRequestException('Invalid stores cursor');
    }

    const and: Prisma.StoreWhereInput[] = [
      { vendor: { status: VendorStatus.ACTIVE } },
    ];
    const q = query.q?.trim();
    if (q) {
      and.push({
        OR: [{ name: { contains: q } }, { description: { contains: q } }],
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
   * GET /stores/:slug — public store profile. 404 for unknown slugs and
   * for stores whose vendor isn't ACTIVE (same as nonexistent publicly).
   */
  async findBySlug(slug: string): Promise<{ store: PublicStoreCard }> {
    // Gate on the owning vendor's status without exposing it —
    // suspended/non-active vendors' stores answer 404 like nonexistent.
    const store = await this.prisma.store.findFirst({
      where: { slug, vendor: { status: VendorStatus.ACTIVE } },
      select: PUBLIC_STORE_SELECT,
    });
    if (!store) throw new NotFoundException('Store not found');

    return { store: this.toCard(store) };
  }

  /**
   * GET /stores/:slug/listings — the store's eligible public listings
   * (PUBLISHED + has video + geo rules) through the shared discovery
   * projection. 404 when the store isn't publicly visible.
   */
  async listingsFor(
    slug: string,
    query: FeedQueryDto,
  ): Promise<CursorPage<FeedCard>> {
    const store = await this.prisma.store.findFirst({
      where: { slug, vendor: { status: VendorStatus.ACTIVE } },
      select: { id: true },
    });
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

  /** Map a raw store row to the public card; applies the radius gate. */
  private toCard(row: StoreRow, geo?: GeoFilter): PublicStoreCard {
    const { location, _count, ...rest } = row;

    let distanceKm: number | undefined;
    if (geo && location) {
      const lat = Number(location.latitude);
      const lng = Number(location.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const distance = haversineKm(geo.latitude, geo.longitude, lat, lng);
        if (distance <= geo.radiusKm) distanceKm = Math.round(distance * 10) / 10;
      }
    }

    return {
      ...rest,
      location: location
        ? { city: location.city, state: location.state, country: location.country }
        : null,
      listingCount: _count.listings,
      ...(distanceKm !== undefined ? { distanceKm } : {}),
    };
  }
}
