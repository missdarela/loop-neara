import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  GarmentCondition,
  ListingAvailability,
  ListingCondition,
  ListingMediaMode,
  ListingMode,
  ListingOfferType,
  ListingPricingType,
  ListingStatus,
  ListingType,
  LocationVisibility,
  Prisma,
  ServicePricingType,
  VendorStatus,
} from '@prisma/client';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { CloudinaryFolder } from '../../cloudinary/cloudinary.constants';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateListingDto, ListingLocationDto } from './dto/create-listing.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { FeedQueryDto } from './dto/feed-query.dto';
import { SearchQueryDto } from './dto/search-query.dto';
import { discoveryWhere, haversineKm, passesRadiusGate } from './discovery/discovery-eligibility';
import { cursorWhere, decodeCursor, encodeCursor } from './discovery/cursor';
import { FEED_CARD_SELECT, toFeedCard } from './discovery/feed-card';
import type {
  CursorPage,
  FeedCard,
  GeoFilter,
} from './discovery/discovery.types';
import {
  PUBLIC_CONTACT_STORE_SELECT,
  toPublicContact,
} from '../stores/public-contact';

const VIDEO_SELECT = {
  id: true,
  url: true,
  thumbnailUrl: true,
  durationSeconds: true,
  sortOrder: true,
  createdAt: true,
} satisfies Prisma.VideoSelect;

const IMAGE_SELECT = {
  id: true,
  url: true,
  altText: true,
  sortOrder: true,
  createdAt: true,
} satisfies Prisma.ImageSelect;

const LOCATION_SELECT = {
  id: true,
  addressLine: true,
  city: true,
  neighbourhood: true,
  state: true,
  country: true,
  postalCode: true,
  latitude: true,
  longitude: true,
} satisfies Prisma.LocationSelect;

/** Public listing shape — no Cloudinary publicIds, no store internals. */
const LISTING_SELECT = {
  id: true,
  title: true,
  slug: true,
  description: true,
  type: true,
  condition: true,
  status: true,
  price: true,
  currency: true,
  negotiable: true,
  servicePricingType: true,
  discoveryRadiusKm: true,
  mediaMode: true,
  listingMode: true,
  offerType: true,
  availability: true,
  pricingType: true,
  garmentCondition: true,
  attributes: true,
  // Denormalised engagement counters — public counts only.
  reactionCount: true,
  commentCount: true,
  createdAt: true,
  updatedAt: true,
  // Public listing shape — store identity only. Vendor contact fields
  // (contactEmail/contactPhone) are intentionally excluded from public
  // responses; in-app messaging is the public contact channel.
  store: {
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
    },
  },
  category: {
    select: { id: true, name: true, slug: true, type: true, allowsRent: true },
  },
  location: { select: LOCATION_SELECT },
  videos: { select: VIDEO_SELECT, orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
  images: { select: IMAGE_SELECT, orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
} satisfies Prisma.ListingSelect;

/**
 * Public detail shape — LISTING_SELECT plus store.locationVisibility,
 * which findBySlug consumes to mask precise coordinates for
 * HIDDEN-visibility stores and strips before returning.
 */
const PUBLIC_LISTING_SELECT = {
  ...LISTING_SELECT,
  store: {
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      locationVisibility: true,
      // Raw contact fields selected only for gating — stripped before
      // the response leaves findBySlug (see toPublicContact).
      ...PUBLIC_CONTACT_STORE_SELECT,
    },
  },
} satisfies Prisma.ListingSelect;

/** Lighter shape for vendor list views — media included, no store/category joins. */
const VENDOR_LISTING_SELECT = {
  id: true,
  // Owning store id — lets the vendor dashboard group/filter listings
  // per store without a join.
  storeId: true,
  title: true,
  slug: true,
  description: true,
  type: true,
  condition: true,
  status: true,
  price: true,
  currency: true,
  negotiable: true,
  servicePricingType: true,
  discoveryRadiusKm: true,
  mediaMode: true,
  listingMode: true,
  offerType: true,
  availability: true,
  pricingType: true,
  garmentCondition: true,
  attributes: true,
  createdAt: true,
  updatedAt: true,
  category: {
    select: { id: true, name: true, slug: true, type: true, allowsRent: true },
  },
  location: { select: LOCATION_SELECT },
  videos: { select: VIDEO_SELECT, orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
  images: { select: IMAGE_SELECT, orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
} satisfies Prisma.ListingSelect;

const SLUG_ATTEMPTS = 50;
/** Default feed page size — callers may request up to FeedQueryDto's @Max. */
const DEFAULT_FEED_LIMIT = 10;

/**
 * Nearest sort scores every bounding-box candidate in app code (no
 * spatial index in v1) and paginates with a keyset cursor, so eligible
 * listings are never silently truncated and pages never skip/dup —
 * the trade-off is one light candidate scan per page request, bounded
 * by the indexed geo window rather than an arbitrary cap.
 */

/** Normalized shopper area filter: either a geo radius or a state set. */
type AreaFilter =
  | { kind: 'geo'; geo: GeoFilter }
  | { kind: 'states'; states: string[] };

/** Parse the mutually exclusive geo/states inputs into one area filter. */
function parseAreaFilter(query: FeedQueryDto): AreaFilter | undefined {
  const geoParams = [query.lat, query.lng, query.radiusKm];
  const geoGiven = geoParams.filter((p) => p !== undefined);
  if (geoGiven.length > 0 && geoGiven.length < 3) {
    throw new BadRequestException(
      'lat, lng and radiusKm must be supplied together',
    );
  }
  const states = (query.states ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (geoGiven.length === 3 && states.length > 0) {
    throw new BadRequestException(
      'states cannot be combined with lat/lng/radiusKm',
    );
  }
  if (geoGiven.length === 3) {
    return {
      kind: 'geo',
      geo: {
        latitude: query.lat!,
        longitude: query.lng!,
        radiusKm: query.radiusKm!,
      },
    };
  }
  if (states.length > 0) {
    return { kind: 'states', states };
  }
  return undefined;
}

/** Where-fragment restricting a listing to a set of state names. */
function statesWhere(states: string[]): Prisma.ListingWhereInput {
  return { location: { state: { in: states } } };
}

/**
 * Price-sort cursor — extends the (createdAt,id) cursor with the sort
 * key. Format: base64url JSON `{ s: 'pa' | 'pd', p: price | null, t: ms, id }`.
 */
function encodePriceCursor(
  sort: 'price_asc' | 'price_desc',
  row: { price: Prisma.Decimal | number | null; createdAt: Date; id: string },
): string {
  return Buffer.from(
    JSON.stringify({
      s: sort === 'price_asc' ? 'pa' : 'pd',
      p: row.price == null ? null : Number(row.price),
      t: row.createdAt.getTime(),
      id: row.id,
    }),
    'utf8',
  ).toString('base64url');
}

interface PriceCursor {
  p: number | null;
  createdAt: Date;
  id: string;
}

function decodePriceCursor(raw: string): PriceCursor | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as { s?: string; p?: number | null; t?: number; id?: string };
    if (parsed.s !== 'pa' && parsed.s !== 'pd') return null;
    if (typeof parsed.id !== 'string' || !parsed.id) return null;
    if (typeof parsed.t !== 'number' || !Number.isFinite(parsed.t)) return null;
    return {
      p: typeof parsed.p === 'number' ? parsed.p : null,
      createdAt: new Date(parsed.t),
      id: parsed.id,
    };
  } catch {
    return null;
  }
}

/**
 * Where-fragment for "rows strictly after this cursor" under
 * ORDER BY price <dir> NULLS LAST, createdAt DESC, id DESC.
 * NULL prices always sort last (enforced explicitly in the query),
 * so they are "after" every priced row; within the NULL group the
 * (createdAt,id) tiebreak carries the position.
 */
function priceCursorWhere(
  sort: 'price_asc' | 'price_desc',
  cursor: PriceCursor,
): Prisma.ListingWhereInput {
  const dir = sort === 'price_asc' ? 'gt' : 'lt';
  const afterTie: Prisma.ListingWhereInput = {
    OR: [
      { createdAt: { lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, id: { lt: cursor.id } },
    ],
  };
  // Cursor anchored on a NULL-price row — "after" means later NULL
  // rows by the tiebreak only. A bare `{ price: null }` here would
  // re-match the rows just emitted and stall pagination.
  if (cursor.p == null) {
    return { AND: [{ price: null }, afterTie] };
  }
  return {
    OR: [
      // NULL prices sit after every priced row — always "after".
      { price: null },
      { price: { [dir]: cursor.p } },
      { AND: [{ price: cursor.p }, afterTie] },
    ],
  };
}

/**
 * Keyset cursor for nearest sort — base64url `n2:<distanceM>:<ms>:<id>`.
 * Distance is stored in whole metres so the cursor comparison is exact
 * integer math; (createdAt,id) breaks ties deterministically.
 */
interface NearestCursor {
  d: number;
  t: number;
  id: string;
}

function encodeNearestCursor(c: NearestCursor): string {
  return Buffer.from(`n2:${c.d}:${c.t}:${c.id}`, 'utf8').toString('base64url');
}

function decodeNearestCursor(raw: string): NearestCursor | null {
  const decoded = Buffer.from(raw, 'base64url').toString('utf8');
  const match = /^n2:(\d+):(\d+):(.+)$/.exec(decoded);
  if (!match) return null;
  const d = Number(match[1]);
  const t = Number(match[2]);
  if (!Number.isSafeInteger(d) || !Number.isSafeInteger(t)) return null;
  return { d, t, id: match[3] };
}

/** Media rules per listing — mirrored by the client (src/lib/listing-video.ts). */
const MIN_VIDEO_SECONDS = 30;
const MAX_VIDEO_SECONDS = 180;
const MAX_VIDEOS_PER_LISTING = 3;
const MIN_IMAGES_PER_LISTING = 2;
const MAX_IMAGES_PER_LISTING = 10;

// ---------- fashion attributes ----------

/** Allowed values inside Listing.attributes — anything else is dropped. */
const AUDIENCES = new Set(['WOMEN', 'MEN', 'UNISEX', 'BABY', 'CHILDREN']);
const FABRIC_SOURCES = new Set(['VENDOR', 'CUSTOMER']);

// Fashion-domain roots where offerType/pricingType are required at
// publish. Beauty & Self-Care is excluded — beauty products and
// services don't carry fashion offer types.
const FASHION_ROOT_SLUGS = ['fashion', 'fabrics', 'fashion-accessories'];
const MEASUREMENT_METHODS = new Set([
  'IN_PERSON',
  'SELF',
  'VIDEO_CALL',
  'OTHER',
]);
const FABRIC_UNITS = new Set(['YARD', 'METRE', 'PIECE', 'CUSTOM']);

function asStringArray(value: unknown, maxItems: number, maxLen: number) {
  if (!Array.isArray(value)) return undefined;
  const out = [
    ...new Set(
      value
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim())
        .filter((v) => v.length > 0 && v.length <= maxLen),
    ),
  ].slice(0, maxItems);
  return out.length ? out : undefined;
}

function asTrimmedString(value: unknown, maxLen: number) {
  if (typeof value !== 'string') return undefined;
  const v = value.trim();
  return v.length > 0 && v.length <= maxLen ? v : undefined;
}

function asIntInRange(value: unknown, min: number, max: number) {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return undefined;
  return n;
}

function asEnum<T extends string>(value: unknown, allowed: Set<string>): T | undefined {
  return typeof value === 'string' && allowed.has(value) ? (value as T) : undefined;
}

/**
 * Whitelists and validates the free-form `attributes` JSON into the
 * canonical fashion-attribute shape. Unknown keys are dropped, invalid
 * values are discarded, and an empty result collapses to null so the
 * column never stores `{}` noise. Shape:
 *
 * {
 *   audience?: ('WOMEN'|'MEN'|'UNISEX'|'BABY'|'CHILDREN')[],
 *   sizes?: string[], colours?: string[], materials?: string[],
 *   fabric?: { unit, unitLabel?, minQuantity?, colourPattern? },
 *   madeToFit?: { fabricSource, measurementMethod?, measurementMethodLabel?,
 *                 turnaroundDays?, customisationNotes? },
 *   service?: { turnaroundDays?, appointmentInfo? },
 * }
 */
function sanitizeAttributes(
  input: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | null {
  if (input == null || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }

  const out: Record<string, unknown> = {};

  const audience = asStringArray(input.audience, 5, 20)?.filter((a) =>
    AUDIENCES.has(a),
  );
  if (audience?.length) out.audience = audience;

  const sizes = asStringArray(input.sizes, 30, 20);
  if (sizes) out.sizes = sizes;
  const colours = asStringArray(input.colours, 30, 30);
  if (colours) out.colours = colours;
  const materials = asStringArray(input.materials, 20, 60);
  if (materials) out.materials = materials;

  const fabricIn =
    input.fabric != null && typeof input.fabric === 'object' && !Array.isArray(input.fabric)
      ? (input.fabric as Record<string, unknown>)
      : null;
  if (fabricIn) {
    const fabric: Record<string, unknown> = {};
    const unit = asEnum<string>(fabricIn.unit, FABRIC_UNITS);
    if (unit) fabric.unit = unit;
    const unitLabel = asTrimmedString(fabricIn.unitLabel, 40);
    if (unitLabel) fabric.unitLabel = unitLabel;
    const minQuantity = asIntInRange(fabricIn.minQuantity, 1, 100000);
    if (minQuantity != null) fabric.minQuantity = minQuantity;
    const colourPattern = asTrimmedString(fabricIn.colourPattern, 120);
    if (colourPattern) fabric.colourPattern = colourPattern;
    if (Object.keys(fabric).length) out.fabric = fabric;
  }

  const madeToFitIn =
    input.madeToFit != null &&
    typeof input.madeToFit === 'object' &&
    !Array.isArray(input.madeToFit)
      ? (input.madeToFit as Record<string, unknown>)
      : null;
  if (madeToFitIn) {
    const madeToFit: Record<string, unknown> = {};
    const fabricSource = asEnum<string>(madeToFitIn.fabricSource, FABRIC_SOURCES);
    if (fabricSource) madeToFit.fabricSource = fabricSource;
    const measurementMethod = asEnum<string>(
      madeToFitIn.measurementMethod,
      MEASUREMENT_METHODS,
    );
    if (measurementMethod) madeToFit.measurementMethod = measurementMethod;
    const measurementMethodLabel = asTrimmedString(
      madeToFitIn.measurementMethodLabel,
      60,
    );
    if (measurementMethodLabel) {
      madeToFit.measurementMethodLabel = measurementMethodLabel;
    }
    const turnaroundDays = asIntInRange(madeToFitIn.turnaroundDays, 1, 365);
    if (turnaroundDays != null) madeToFit.turnaroundDays = turnaroundDays;
    const customisationNotes = asTrimmedString(
      madeToFitIn.customisationNotes,
      1000,
    );
    if (customisationNotes) madeToFit.customisationNotes = customisationNotes;
    if (Object.keys(madeToFit).length) out.madeToFit = madeToFit;
  }

  const serviceIn =
    input.service != null &&
    typeof input.service === 'object' &&
    !Array.isArray(input.service)
      ? (input.service as Record<string, unknown>)
      : null;
  if (serviceIn) {
    const service: Record<string, unknown> = {};
    const turnaroundDays = asIntInRange(serviceIn.turnaroundDays, 1, 365);
    if (turnaroundDays != null) service.turnaroundDays = turnaroundDays;
    const appointmentInfo = asTrimmedString(serviceIn.appointmentInfo, 300);
    if (appointmentInfo) service.appointmentInfo = appointmentInfo;
    if (Object.keys(service).length) out.service = service;
  }

  return Object.keys(out).length ? (out as Prisma.InputJsonValue) : null;
}

@Injectable()
export class ListingsService {
  private readonly logger = new Logger(ListingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /**
   * POST /listings — vendor-only. Creates the listing under the store the
   * caller picked (dto.storeId, validated as owned + ACTIVE) or their
   * primary ACTIVE store when omitted — always as DRAFT (media uploads
   * need the listing id for their Cloudinary folder, so publish happens
   * via PATCH afterwards).
   */
  async create(userId: string, dto: CreateListingDto) {
    const store = dto.storeId
      ? await this.findOwnedActiveStore(userId, dto.storeId)
      : await this.findVendorStore(userId);
    const category = await this.assertValidCategory(dto.categoryId, dto.type);
    this.assertConditionAllowed(dto.type, dto.condition ?? null);
    this.assertServicePricingTypeAllowed(dto.type, dto.servicePricingType ?? null);
    this.assertOfferTypeAllowed(dto.type, dto.offerType ?? null);
    this.assertPricingTypeAllowed(dto.type, dto.pricingType ?? null);
    this.assertGarmentCondition(
      dto.type,
      dto.type === ListingType.PRODUCT ? (dto.condition ?? null) : null,
      dto.garmentCondition ?? null,
    );
    const listingMode = this.assertListingMode(
      dto.type,
      dto.listingMode ?? ListingMode.SALE,
      category.allowsRent,
    );

    const slug = await this.generateSlug(dto.title);
    const isProduct = dto.type === ListingType.PRODUCT;
    // Prisma Json fields need explicit null handling — omit the key when
    // nothing valid survives sanitising so the column stays NULL.
    const attributes = sanitizeAttributes(dto.attributes);

    const data: Prisma.ListingCreateInput = {
      store: { connect: { id: store.id } },
      category: { connect: { id: category.id } },
      title: dto.title,
      slug,
      type: dto.type,
      description: dto.description ?? null,
      condition: isProduct ? (dto.condition ?? null) : null,
      garmentCondition:
        isProduct && dto.condition === ListingCondition.PRE_OWNED
          ? (dto.garmentCondition ?? null)
          : null,
      offerType: isProduct ? (dto.offerType ?? null) : null,
      pricingType: isProduct ? (dto.pricingType ?? null) : null,
      availability: dto.availability ?? ListingAvailability.AVAILABLE,
      ...(attributes !== null ? { attributes } : {}),
      price: dto.price ?? null,
      currency: dto.currency ?? 'NGN',
      negotiable: dto.negotiable ?? false,
      servicePricingType: dto.type === ListingType.SERVICE ? (dto.servicePricingType ?? null) : null,
      listingMode,
      discoveryRadiusKm: dto.discoveryRadiusKm ?? null,
      mediaMode: dto.mediaMode ?? ListingMediaMode.VIDEO,
      status: ListingStatus.DRAFT,
    };
    if (dto.location) {
      data.location = { create: this.locationData(dto.location) };
    }

    const listing = await this.prisma.listing.create({
      data,
      select: LISTING_SELECT,
    });
    return listing;
  }

  /**
   * GET /vendors/me/listings — every listing across ALL of the caller's
   * stores, in all statuses (drafts included), newest first.
   */
  async findByVendor(userId: string) {
    const vendorId = await this.findVendorId(userId);
    return this.prisma.listing.findMany({
      where: { store: { vendorId } },
      orderBy: { createdAt: 'desc' },
      select: VENDOR_LISTING_SELECT,
    });
  }

  /**
   * GET /listings/feed — public, anonymous-safe. Newest-first Window Shop
   * feed over the shared discovery eligibility rules (PUBLISHED + has
   * video + optional geo window). Cursor-paginated on (createdAt, id) so
   * concurrent inserts can't produce duplicates or skips across pages.
   * Emits feed cards only — no vendor contacts or internals.
   */
  async feed(query: FeedQueryDto): Promise<CursorPage<FeedCard>> {
    return this.runDiscoveryQuery(query);
  }

  /**
   * GET /listings/search — public keyword search over the same discovery
   * surface as the feed. `q` is matched case-insensitively (MySQL default
   * collation) against title, description, store name and category name;
   * all other feed filters compose normally.
   */
  async search(query: SearchQueryDto): Promise<CursorPage<FeedCard>> {
    const q = query.q?.trim();
    return this.runDiscoveryQuery(
      query,
      q
        ? [
            {
              OR: [
                { title: { contains: q } },
                { description: { contains: q } },
                { store: { name: { contains: q } } },
                // Category trees are ≤3 levels — match the listing's
                // own category AND its ancestors so "clo" finds
                // listings filed under "Women's Clothing" › "Dresses".
                {
                  category: {
                    OR: [
                      { name: { contains: q } },
                      { parent: { name: { contains: q } } },
                      { parent: { parent: { name: { contains: q } } } },
                    ],
                  },
                },
              ],
            },
          ]
        : [],
    );
  }

  /**
   * GET /stores/:slug/listings — the same eligible public listing
   * projection, scoped to one store. Called by StoresService which owns
   * the store-visibility check.
   */
  async storeFeed(
    storeId: string,
    query: FeedQueryDto,
  ): Promise<CursorPage<FeedCard>> {
    return this.runDiscoveryQuery(query, [{ storeId }]);
  }

  /**
   * GET /listings/:slug/related — "More from this store". The same
   * eligible public listing projection (PUBLISHED + valid media +
   * active store/vendor), scoped to the viewed listing's store and
   * excluding the listing itself. Cursor-paginated, newest-first —
   * the frontend shows a small first page plus a store link.
   */
  async related(
    slug: string,
    query: FeedQueryDto,
  ): Promise<CursorPage<FeedCard>> {
    const current = await this.prisma.listing.findFirst({
      where: {
        slug,
        status: ListingStatus.PUBLISHED,
        store: { status: 'ACTIVE', vendor: { status: VendorStatus.ACTIVE } },
      },
      select: { id: true, storeId: true },
    });
    if (!current) {
      throw new NotFoundException('Listing not found');
    }
    return this.runDiscoveryQuery(query, [
      { storeId: current.storeId },
      { id: { not: current.id } },
    ]);
  }

  /**
   * Shared discovery core — feed and keyword search differ only in the
   * extra predicates layered onto eligibility + geo + cursor.
   */
  private async runDiscoveryQuery(
    query: FeedQueryDto,
    extraWhere: Prisma.ListingWhereInput[] = [],
  ): Promise<CursorPage<FeedCard>> {
    const limit = query.limit ?? DEFAULT_FEED_LIMIT;
    const sort = query.sort ?? 'newest'; // recommended == newest for listings

    // Geo intent is all-or-nothing: lat, lng and radiusKm only make
    // sense together. `states` is the alternative area mode — mixing
    // the two would be ambiguous, so it is rejected outright.
    const area = parseAreaFilter(query);
    const geo = area?.kind === 'geo' ? area.geo : undefined;

    if (sort === 'nearest' && !geo) {
      throw new BadRequestException(
        'sort=nearest requires lat, lng and radiusKm',
      );
    }

    // A categoryId filter may target any tree level (main, subcategory
    // or leaf) — match listings attached to the node or its descendants.
    const categoryIds = query.categoryId
      ? await this.categorySubtreeIds(query.categoryId)
      : null;

    const baseAnd: Prisma.ListingWhereInput[] = [
      discoveryWhere(geo),
      ...(categoryIds ? [{ categoryId: { in: categoryIds } }] : []),
      ...(query.type ? [{ type: query.type }] : []),
      // PRODUCT transaction mode — plain column filter; compose with
      // type=PRODUCT client-side (SERVICE rows always carry SALE).
      ...(query.listingMode ? [{ listingMode: query.listingMode }] : []),
      // Product condition — NEW / PRE_OWNED (thrift filter). SERVICE
      // rows carry a null condition and drop out when this is set.
      ...(query.condition ? [{ condition: query.condition }] : []),
      ...(area?.kind === 'states' ? [statesWhere(area.states)] : []),
      ...extraWhere,
    ];

    // ── nearest: exact distance order over the FULL candidate set ──
    // Light pass scores every listing in the bounding box (indexed),
    // sorts deterministically, then hydrates only the page slice with
    // the feed-card projection — no candidate cap, so nothing eligible
    // is ever dropped.
    if (sort === 'nearest' && geo) {
      const cursor = query.cursor
        ? decodeNearestCursor(query.cursor)
        : null;
      if (query.cursor && cursor === null) {
        throw new BadRequestException('Invalid feed cursor');
      }
      const candidates = await this.prisma.listing.findMany({
        where: { AND: baseAnd },
        select: {
          id: true,
          createdAt: true,
          discoveryRadiusKm: true,
          location: { select: { latitude: true, longitude: true } },
        },
      });
      const scored: {
        row: (typeof candidates)[number];
        distanceM: number;
      }[] = [];
      for (const row of candidates) {
        const km = passesRadiusGate(row, geo);
        if (km !== null) {
          scored.push({ row, distanceM: Math.round(km * 1000) });
        }
      }
      scored.sort(
        (a, b) =>
          a.distanceM - b.distanceM ||
          b.row.createdAt.getTime() - a.row.createdAt.getTime() ||
          (a.row.id < b.row.id ? 1 : a.row.id > b.row.id ? -1 : 0),
      );

      // Resume strictly after the cursor position — distance, then the
      // (createdAt,id) tiebreak, all compared in the same total order
      // the sort above produces.
      const after = cursor
        ? scored.filter(
            (s) =>
              s.distanceM > cursor.d ||
              (s.distanceM === cursor.d &&
                (s.row.createdAt.getTime() < cursor.t ||
                  (s.row.createdAt.getTime() === cursor.t &&
                    s.row.id < cursor.id))),
          )
        : scored;

      const pageSlice = after.slice(0, limit);
      const ids = pageSlice.map((s) => s.row.id);
      const fullRows = ids.length
        ? await this.prisma.listing.findMany({
            where: { id: { in: ids } },
            select: FEED_CARD_SELECT,
          })
        : [];
      const byId = new Map(fullRows.map((r) => [r.id, r]));
      const items = pageSlice
        .map((s) => byId.get(s.row.id))
        .filter((row): row is (typeof fullRows)[number] => row !== undefined)
        .map((row) => toFeedCard(row, geo))
        .filter((card): card is FeedCard => card !== null);
      const lastScored = pageSlice[pageSlice.length - 1];
      return {
        items,
        nextCursor:
          after.length > limit && lastScored
            ? encodeNearestCursor({
                d: lastScored.distanceM,
                t: lastScored.row.createdAt.getTime(),
                id: lastScored.row.id,
              })
            : null,
      };
    }

    // ── price sort: (price, createdAt, id) cursor ───────────────────
    if (sort === 'price_asc' || sort === 'price_desc') {
      const cursor = query.cursor
        ? decodePriceCursor(query.cursor)
        : null;
      if (query.cursor && !cursor) {
        throw new BadRequestException('Invalid feed cursor');
      }
      const dir = sort === 'price_asc' ? ('asc' as const) : ('desc' as const);
      const rows = await this.prisma.listing.findMany({
        where: {
          AND: [
            ...baseAnd,
            ...(cursor ? [priceCursorWhere(sort, cursor)] : []),
          ],
        },
        // NULL prices always sort last — explicit `nulls` because
        // MySQL's native ASC ordering puts NULLs first, which would
        // break priceCursorWhere's "NULLs are after" semantics.
        orderBy: [
          { price: { sort: dir, nulls: 'last' } },
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        take: limit + 1,
        select: FEED_CARD_SELECT,
      });
      const hasMore = rows.length > limit;
      const pageRows = hasMore ? rows.slice(0, limit) : rows;
      const last = pageRows[pageRows.length - 1];
      return {
        items: pageRows
          .map((row) => toFeedCard(row, geo))
          .filter((card): card is FeedCard => card !== null),
        nextCursor: hasMore && last ? encodePriceCursor(sort, last) : null,
      };
    }

    // ── newest (default): (createdAt, id) cursor ────────────────────
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    if (query.cursor && !cursor) {
      throw new BadRequestException('Invalid feed cursor');
    }

    const where: Prisma.ListingWhereInput = {
      AND: [...baseAnd, ...(cursor ? [cursorWhere(cursor)] : [])],
    };

    const rows = await this.prisma.listing.findMany({
      where,
      // Composite ordering matches cursorWhere's (createdAt, id) boundary.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      // Over-fetch one row to detect the next page.
      take: limit + 1,
      select: FEED_CARD_SELECT,
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    // The cursor anchors on the last fetched row — even when the radius
    // gate filters it out, it's consumed and the next page must continue
    // past it, or filtered rows would re-surface or stall pagination.
    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeCursor({ createdAt: last.createdAt, id: last.id })
        : null;

    const items = page
      .map((row) => toFeedCard(row, geo))
      .filter((card): card is FeedCard => card !== null);

    return { items, nextCursor };
  }


  /**
   * GET /listings/:slug — public. Only PUBLISHED listings are visible;
   * drafts, archived rows and listings of suspended vendors or
   * deactivated stores return 404 so unpublished content stays private.
   */
  async findBySlug(slug: string) {
    const listing = await this.prisma.listing.findFirst({
      where: {
        slug,
        status: ListingStatus.PUBLISHED,
        store: { status: 'ACTIVE', vendor: { status: VendorStatus.ACTIVE } },
      },
      select: PUBLIC_LISTING_SELECT,
    });
    if (!listing) {
      throw new NotFoundException('Listing not found');
    }

    // Strip internal store fields; apply location privacy by visibility.
    // EXACT  : full location including addressLine, postalCode, coords.
    // GENERAL: city, neighbourhood, state, country only — no street,
    //          no postal code, no precise coordinates.
    // HIDDEN : entire location block nulled out.
    const {
      locationVisibility,
      contactEmail,
      contactPhone,
      contactEmailVerified,
      contactPhoneVerified,
      contactPhoneVisible,
      contactWhatsappVisible,
      contactEmailVisible,
      messagingEnabled,
      ...publicStoreBase
    } = listing.store;
    const publicStore = {
      ...publicStoreBase,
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
    };
    let location = listing.location;
    if (location) {
      if (locationVisibility === LocationVisibility.HIDDEN) {
        location = {
          ...location,
          addressLine: null,
          neighbourhood: null,
          postalCode: null,
          latitude: null,
          longitude: null,
        };
      } else if (locationVisibility === LocationVisibility.GENERAL) {
        location = {
          ...location,
          addressLine: null,
          postalCode: null,
          latitude: null,
          longitude: null,
        };
      }
      // EXACT: nothing masked
    }

    return { ...listing, store: publicStore, location };
  }

  /**
   * PATCH /listings/:id — owner-only (404 for non-owners so existence
   * isn't leaked). `status: PUBLISHED` triggers full publish validation.
   */
  async update(userId: string, listingId: string, dto: UpdateListingDto) {
    const current = await this.findOwnedListing(userId, listingId);

    const nextType = dto.type ?? current.type;
    const nextCondition =
      dto.condition !== undefined ? dto.condition : current.condition;
    const nextServicePricingType =
      dto.servicePricingType !== undefined
        ? dto.servicePricingType
        : current.servicePricingType;
    const nextOfferType =
      dto.offerType !== undefined ? dto.offerType : current.offerType;
    const nextPricingType =
      dto.pricingType !== undefined ? dto.pricingType : current.pricingType;
    const nextGarmentCondition =
      dto.garmentCondition !== undefined
        ? dto.garmentCondition
        : current.garmentCondition;

    const data: Prisma.ListingUpdateInput = {};

    if (dto.title !== undefined && dto.title !== current.title) {
      data.title = dto.title;
      // Titles may collide — regenerate a unique slug to match the new title
      data.slug = await this.generateSlug(dto.title);
    }
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.price !== undefined) data.price = dto.price;
    if (dto.currency !== undefined) data.currency = dto.currency ?? 'NGN';
    if (dto.negotiable !== undefined) data.negotiable = dto.negotiable;
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.availability !== undefined) data.availability = dto.availability;

    if (dto.attributes !== undefined) {
      // null clears the column; an object is whitelisted/sanitised.
      const sanitized =
        dto.attributes === null ? null : sanitizeAttributes(dto.attributes);
      data.attributes =
        dto.attributes === null || sanitized === null
          ? Prisma.DbNull
          : sanitized;
    }

    if (dto.condition !== undefined || dto.type !== undefined) {
      this.assertConditionAllowed(nextType, nextCondition);
      data.condition =
        nextType === ListingType.PRODUCT ? nextCondition : null;
    }

    // garmentCondition only survives on a PRE_OWNED product — re-check
    // the merged pair whenever condition, grade or type changes.
    if (
      dto.garmentCondition !== undefined ||
      dto.condition !== undefined ||
      dto.type !== undefined
    ) {
      const mergedCondition =
        nextType === ListingType.PRODUCT ? nextCondition : null;
      this.assertGarmentCondition(
        nextType,
        mergedCondition,
        nextGarmentCondition,
      );
      data.garmentCondition =
        mergedCondition === ListingCondition.PRE_OWNED
          ? nextGarmentCondition
          : null;
    }

    if (dto.servicePricingType !== undefined || dto.type !== undefined) {
      this.assertServicePricingTypeAllowed(nextType, nextServicePricingType);
      data.servicePricingType =
        nextType === ListingType.SERVICE ? nextServicePricingType : null;
    }

    if (dto.offerType !== undefined || dto.type !== undefined) {
      this.assertOfferTypeAllowed(nextType, nextOfferType);
      data.offerType =
        nextType === ListingType.PRODUCT ? nextOfferType : null;
    }

    if (dto.pricingType !== undefined || dto.type !== undefined) {
      this.assertPricingTypeAllowed(nextType, nextPricingType);
      data.pricingType =
        nextType === ListingType.PRODUCT ? nextPricingType : null;
    }

    let nextCategoryAllowsRent: boolean | null = null;
    if (dto.categoryId !== undefined) {
      const category = await this.assertValidCategory(dto.categoryId, nextType);
      nextCategoryAllowsRent = category.allowsRent;
      data.category = { connect: { id: dto.categoryId } };
    }

    // listingMode validation — runs whenever mode, type or category changes.
    // assertListingMode is the single authority: SERVICE+RENT → 400,
    // PRODUCT+RENT+!allowsRent → 400.  Do NOT silently coerce RENT→SALE
    // when the type flips to SERVICE (D2 fix): reject instead so callers
    // explicitly clear the mode before changing type.
    if (
      dto.listingMode !== undefined ||
      dto.type !== undefined ||
      dto.categoryId !== undefined
    ) {
      if (nextCategoryAllowsRent === null) {
        const cat = await this.prisma.category.findUnique({
          where: { id: current.categoryId },
          select: { allowsRent: true },
        });
        nextCategoryAllowsRent = cat?.allowsRent ?? false;
      }
      const nextListingMode = dto.listingMode ?? current.listingMode ?? ListingMode.SALE;
      data.listingMode = this.assertListingMode(
        nextType,
        nextListingMode,
        nextCategoryAllowsRent,
      );
    }

    if (dto.discoveryRadiusKm !== undefined) {
      data.discoveryRadiusKm = dto.discoveryRadiusKm;
    }

    let orphanLocationId: string | null = null;
    if (dto.location !== undefined) {
      if (dto.location === null) {
        data.location = { disconnect: true };
        orphanLocationId = current.locationId;
      } else if (current.locationId) {
        data.location = { update: this.locationData(dto.location) };
      } else {
        data.location = { create: this.locationData(dto.location) };
      }
    }

    if (dto.status !== undefined && dto.status !== current.status) {
      if (dto.status === ListingStatus.PUBLISHED) {
        // Security: suspended/non-active vendors cannot publish listings.
        await this.assertVendorActive(userId);
        // And a deactivated store cannot receive newly published listings.
        if (current.store.status !== 'ACTIVE') {
          throw new BadRequestException(
            'This store is deactivated. Reactivate it to publish listings',
          );
        }
        // Security: a store must prove ownership of at least one contact
        // method (email or phone) before it can put listings in public
        // discovery. Supplying a contact is not verification — the flag
        // is only set by confirming a verification token.
        if (
          !current.store.contactEmailVerified &&
          !current.store.contactPhoneVerified
        ) {
          throw new BadRequestException(
            'Verify a contact email or phone number before publishing listings',
          );
        }
      }
      data.status = dto.status;
    }

    // Publish invariants apply to the listing's merged post-update state —
    // not just the →PUBLISHED transition — so a live listing can't be
    // PATCHed into a state the publish gate would reject (empty
    // description, missing condition/pricing, removed coordinates).
    // A location object in this same request satisfies the location gate
    // even when the row has no locationId yet (the write happens below).
    // The UI always captures coordinates, so they are publish-required.
    const finalStatus = dto.status ?? current.status;
    if (finalStatus === ListingStatus.PUBLISHED) {
      const locationCoords =
        dto.location === null
          ? null
          : dto.location != null
            ? {
                latitude: dto.location.latitude ?? null,
                longitude: dto.location.longitude ?? null,
              }
            : current.location;
      const description =
        dto.description !== undefined ? dto.description : current.description;
      await this.assertPublishable({
        id: current.id,
        type: nextType,
        mediaMode: current.mediaMode ?? ListingMediaMode.VIDEO,
        description,
        condition: nextType === ListingType.PRODUCT ? nextCondition : null,
        garmentCondition:
          nextType === ListingType.PRODUCT ? nextGarmentCondition : null,
        offerType: nextType === ListingType.PRODUCT ? nextOfferType : null,
        pricingType:
          nextType === ListingType.PRODUCT ? nextPricingType : null,
        servicePricingType:
          nextType === ListingType.SERVICE ? nextServicePricingType : null,
        attributes:
          dto.attributes !== undefined
            ? dto.attributes === null
              ? null
              : sanitizeAttributes(dto.attributes)
            : ((current as { attributes?: unknown }).attributes ?? null),
        categoryId:
          dto.categoryId !== undefined ? dto.categoryId : current.categoryId,
        locationCoords,
      });
    }

    // videoOrder must reference every video on this listing exactly once —
    // anything else is ambiguous about the ids it doesn't mention.
    let videoIds: string[] | null = null;
    if (dto.videoOrder !== undefined) {
      const existing = await this.prisma.video.findMany({
        where: { listingId: current.id },
        select: { id: true },
      });
      videoIds = existing.map((v) => v.id);
      const provided = new Set(dto.videoOrder);
      if (
        provided.size !== dto.videoOrder.length ||
        provided.size !== videoIds.length ||
        !dto.videoOrder.every((id) => videoIds!.includes(id))
      ) {
        throw new BadRequestException(
          'videoOrder must contain each of the listing video ids exactly once',
        );
      }
    }

    // imageOrder follows the same pattern as videoOrder.
    let imageIds: string[] | null = null;
    if (dto.imageOrder !== undefined) {
      const existing = await this.prisma.image.findMany({
        where: { listingId: current.id },
        select: { id: true },
      });
      imageIds = existing.map((i) => i.id);
      const provided = new Set(dto.imageOrder);
      if (
        provided.size !== dto.imageOrder.length ||
        provided.size !== imageIds.length ||
        !dto.imageOrder.every((id) => imageIds!.includes(id))
      ) {
        throw new BadRequestException(
          'imageOrder must contain each of the listing image ids exactly once',
        );
      }
    }

    if (
      Object.keys(data).length === 0 &&
      dto.videoOrder === undefined &&
      dto.imageOrder === undefined
    ) {
      throw new BadRequestException('No updatable fields provided');
    }

    let listing;
    try {
      const tx: Prisma.PrismaPromise<unknown>[] = [];
      if (dto.videoOrder !== undefined) {
        dto.videoOrder.forEach((id, index) => {
          tx.push(
            this.prisma.video.update({
              where: { id },
              data: { sortOrder: index },
            }),
          );
        });
      }
      if (dto.imageOrder !== undefined) {
        dto.imageOrder.forEach((id, index) => {
          tx.push(
            this.prisma.image.update({
              where: { id },
              data: { sortOrder: index },
            }),
          );
        });
      }
      tx.push(
        this.prisma.listing.update({
          where: { id: current.id },
          data,
          select: LISTING_SELECT,
        }),
      );
      const results = await this.prisma.$transaction(tx);
      listing = results[results.length - 1];
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestException('A listing with this slug already exists');
      }
      throw error;
    }

    if (orphanLocationId) {
      await this.prisma.location
        .delete({ where: { id: orphanLocationId } })
        .catch(() => undefined);
    }

    return listing;
  }

  /** DELETE /listings/:id — soft delete: sets status to ARCHIVED. */
  async archive(userId: string, listingId: string) {
    const current = await this.findOwnedListing(userId, listingId);
    if (current.status === ListingStatus.ARCHIVED) {
      return this.prisma.listing.findUniqueOrThrow({
        where: { id: current.id },
        select: LISTING_SELECT,
      });
    }
    return this.prisma.listing.update({
      where: { id: current.id },
      data: { status: ListingStatus.ARCHIVED },
      select: LISTING_SELECT,
    });
  }

  /**
   * POST /listings/:id/videos — upload a video to
   * loop-neara/listings/{listingId} and record url + publicId.
   */
  async addVideo(userId: string, listingId: string, file: Express.Multer.File) {
    const listing = await this.findOwnedListing(userId, listingId);

    // Videos are allowed on both formats — on IMAGE listings they are
    // supplementary media (the publish gate still requires ≥2 images).
    // Enforce the 3-video cap BEFORE paying for the Cloudinary upload.
    const count = await this.prisma.video.count({
      where: { listingId: listing.id },
    });
    if (count >= MAX_VIDEOS_PER_LISTING) {
      throw new BadRequestException(
        `A listing can have at most ${MAX_VIDEOS_PER_LISTING} videos`,
      );
    }

    const uploaded = await this.cloudinary.uploadVideo(
      file.buffer,
      `${CloudinaryFolder.Listings}/${listing.id}`,
    );

    const durationSeconds =
      typeof uploaded.duration === 'number'
        ? Math.round(uploaded.duration)
        : null;

    // Enforce the 30s–3min window server-side (Cloudinary returns duration).
    if (durationSeconds != null) {
      if (durationSeconds < MIN_VIDEO_SECONDS) {
        await this.deleteAssetQuietly(uploaded.public_id, 'video');
        throw new BadRequestException(
          `Video must be at least ${MIN_VIDEO_SECONDS} seconds.`,
        );
      }
      if (durationSeconds > MAX_VIDEO_SECONDS) {
        await this.deleteAssetQuietly(uploaded.public_id, 'video');
        throw new BadRequestException(
          `Video must be ${MAX_VIDEO_SECONDS / 60} minutes or less.`,
        );
      }
    }

    try {
      return await this.prisma.video.create({
        data: {
          listingId: listing.id,
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
          thumbnailUrl: this.videoThumbnail(uploaded.secure_url),
          durationSeconds,
          sortOrder: count,
        },
        select: VIDEO_SELECT,
      });
    } catch (error) {
      await this.deleteAssetQuietly(uploaded.public_id, 'video');
      throw error;
    }
  }

  /**
   * POST /listings/:id/images — optional photo upload into the same
   * per-listing Cloudinary folder.
   */
  async addImage(
    userId: string,
    listingId: string,
    file: Express.Multer.File,
    altText?: string,
  ) {
    const listing = await this.findOwnedListing(userId, listingId);

    // Images are allowed on both formats — on VIDEO listings they are
    // supplementary media (the publish gate still requires ≥1 video).
    // Enforce the 10-image cap BEFORE paying for the Cloudinary upload.
    const count = await this.prisma.image.count({
      where: { listingId: listing.id },
    });
    if (count >= MAX_IMAGES_PER_LISTING) {
      throw new BadRequestException(
        `A listing can have at most ${MAX_IMAGES_PER_LISTING} images`,
      );
    }

    const uploaded = await this.cloudinary.uploadImage(
      file.buffer,
      `${CloudinaryFolder.Listings}/${listing.id}`,
    );

    try {
      return await this.prisma.image.create({
        data: {
          listingId: listing.id,
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
          altText: altText ?? null,
          sortOrder: count,
        },
        select: IMAGE_SELECT,
      });
    } catch (error) {
      await this.deleteAssetQuietly(uploaded.public_id, 'image');
      throw error;
    }
  }

  /**
   * DELETE /listings/:id/media/:mediaId — removes the row and the
   * Cloudinary asset. Refuses to remove the last video of a PUBLISHED
   * listing (it must be unpublished or archived first).
   */
  async deleteMedia(userId: string, listingId: string, mediaId: string) {
    const listing = await this.findOwnedListing(userId, listingId);

    const video = await this.prisma.video.findFirst({
      where: { id: mediaId, listingId: listing.id },
      select: { id: true, publicId: true },
    });
    if (video) {
      // VIDEO-mode listings must keep ≥1 video to stay publishable;
      // on IMAGE listings videos are supplementary and removable freely.
      if (
        listing.status === ListingStatus.PUBLISHED &&
        listing.mediaMode !== ListingMediaMode.IMAGE &&
        (await this.prisma.video.count({ where: { listingId: listing.id } })) <= 1
      ) {
        throw new BadRequestException(
          'Cannot remove the last video of a published listing',
        );
      }
      await this.cloudinary.deleteMedia(video.publicId, 'video');
      await this.prisma.video.delete({ where: { id: video.id } });
      return { removed: { kind: 'video', id: video.id } };
    }

    const image = await this.prisma.image.findFirst({
      where: { id: mediaId, listingId: listing.id },
      select: { id: true, publicId: true },
    });
    if (image) {
      // IMAGE-mode listings must keep ≥2 images to stay publishable;
      // on VIDEO listings images are supplementary and removable freely.
      if (
        listing.status === ListingStatus.PUBLISHED &&
        listing.mediaMode === ListingMediaMode.IMAGE &&
        (await this.prisma.image.count({ where: { listingId: listing.id } })) <=
          MIN_IMAGES_PER_LISTING
      ) {
        throw new BadRequestException(
          `Cannot remove an image. A published image listing needs at least ${MIN_IMAGES_PER_LISTING} images`,
        );
      }
      await this.cloudinary.deleteMedia(image.publicId, 'image');
      await this.prisma.image.delete({ where: { id: image.id } });
      return { removed: { kind: 'image', id: image.id } };
    }

    throw new NotFoundException('Media not found on this listing');
  }

  // ---------- helpers ----------

  /**
   * Full publish gate — mediaMode picks the PRIMARY format but both
   * media kinds may coexist on one listing:
   *   VIDEO: at least one video (30s–3min each, ≤3 total); images optional (≤10).
   *   IMAGE: at least two images (≤10 total); videos optional (≤3, same duration rules).
   * Plus a location with coordinates, a non-empty description, a valid
   * category, condition + offerType + pricingType for products,
   * servicePricingType for services, and the offer-type-conditional
   * attribute requirements.
   */
  private async assertPublishable(current: {
    id: string;
    type: ListingType;
    mediaMode: ListingMediaMode;
    /** Post-update description — must be non-empty to publish. */
    description: string | null;
    condition: unknown;
    garmentCondition: unknown;
    offerType: unknown;
    pricingType: unknown;
    /** Post-update attributes — already sanitised JSON or null. */
    attributes: unknown;
    servicePricingType: unknown;
    categoryId: string;
    /** Post-update location coordinates — both required to publish. */
    locationCoords: { latitude: unknown; longitude: unknown } | null;
  }) {
    const videos = await this.prisma.video.findMany({
      where: { listingId: current.id },
      select: { durationSeconds: true },
    });
    const imageCount = await this.prisma.image.count({
      where: { listingId: current.id },
    });

    // Shared caps — supplementary media of the other kind is allowed
    // on both formats (photos on video listings, videos on image ones).
    if (videos.length > MAX_VIDEOS_PER_LISTING) {
      throw new BadRequestException(
        `A listing can have at most ${MAX_VIDEOS_PER_LISTING} videos`,
      );
    }
    if (imageCount > MAX_IMAGES_PER_LISTING) {
      throw new BadRequestException(
        `A listing can have at most ${MAX_IMAGES_PER_LISTING} images`,
      );
    }
    // Enforce the 30s–3min window server-side whenever videos exist.
    for (const v of videos) {
      if (v.durationSeconds == null) continue;
      if (v.durationSeconds < MIN_VIDEO_SECONDS) {
        throw new BadRequestException(
          `Each video must be at least ${MIN_VIDEO_SECONDS} seconds.`,
        );
      }
      if (v.durationSeconds > MAX_VIDEO_SECONDS) {
        throw new BadRequestException(
          `Each video must be ${MAX_VIDEO_SECONDS / 60} minutes or less.`,
        );
      }
    }

    if (current.mediaMode === ListingMediaMode.IMAGE) {
      if (imageCount < MIN_IMAGES_PER_LISTING) {
        throw new BadRequestException(
          `An image listing must have at least ${MIN_IMAGES_PER_LISTING} images before it can be published`,
        );
      }
    } else {
      // VIDEO (or legacy null → VIDEO)
      if (videos.length === 0) {
        throw new BadRequestException(
          'A listing must have at least one video before it can be published',
        );
      }
    }
    if (
      !current.locationCoords ||
      current.locationCoords.latitude == null ||
      current.locationCoords.longitude == null
    ) {
      throw new BadRequestException(
        'A listing must have a location with coordinates before it can be published',
      );
    }
    if (
      typeof current.description !== 'string' ||
      current.description.trim() === ''
    ) {
      throw new BadRequestException(
        'A listing must have a description before it can be published',
      );
    }
    // Grandfathered assignments may sit on deprecated categories —
    // publishing must not break listings created before deprecation.
    await this.assertValidCategory(current.categoryId, current.type, {
      allowDeprecated: true,
    });
    this.assertConditionRequired(current.type, current.condition);
    this.assertServicePricingTypeRequired(current.type, current.servicePricingType);
    this.assertGarmentCondition(
      current.type,
      current.type === ListingType.PRODUCT ? current.condition : null,
      current.garmentCondition,
    );
    // offerType/pricingType are always validated when present, but only
    // REQUIRED inside the fashion taxonomy — listings in legacy
    // non-fashion categories keep publishing without them.
    this.assertOfferTypeAllowed(current.type, current.offerType);
    this.assertPricingTypeAllowed(current.type, current.pricingType);
    if (current.type === ListingType.PRODUCT && (await this.isFashionCategory(current.categoryId))) {
      this.assertOfferTypeRequired(current.type, current.offerType);
      this.assertPricingTypeRequired(current.type, current.pricingType);
    }
    this.assertFashionAttributes(current.type, current.offerType, current.attributes);
  }

  /**
   * True when the category sits inside a fashion-domain root — `fashion`,
   * `fabrics` or `fashion-accessories` (self, child or grandchild; the
   * tree is at most 3 levels deep). Beauty & Self-Care is deliberately
   * excluded: beauty products don't carry fashion offer types.
   */
  private async isFashionCategory(categoryId: string): Promise<boolean> {
    const node = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: {
        slug: true,
        parent: {
          select: {
            slug: true,
            parent: { select: { slug: true } },
          },
        },
      },
    });
    if (!node) return false;
    const lineage = [node.slug, node.parent?.slug, node.parent?.parent?.slug];
    return FASHION_ROOT_SLUGS.some((slug) => lineage.includes(slug));
  }

  /**
   * Offer-type-conditional attribute requirements. Only the fields the
   * offer type cannot function without are mandatory — everything else
   * stays optional:
   *   FABRIC            → fabric.unit (per yard/metre/piece/custom)
   *   MADE_TO_FIT /
   *   CUSTOM_DESIGN     → madeToFit.fabricSource (who supplies fabric)
   */
  private assertFashionAttributes(
    type: ListingType,
    offerType: unknown,
    attributes: unknown,
  ) {
    if (type !== ListingType.PRODUCT || offerType == null) return;
    const attrs =
      attributes != null && typeof attributes === 'object' && !Array.isArray(attributes)
        ? (attributes as Record<string, unknown>)
        : null;

    if (
      offerType === ListingOfferType.FABRIC &&
      !(attrs?.fabric != null &&
        typeof attrs.fabric === 'object' &&
        !Array.isArray(attrs.fabric) &&
        typeof (attrs.fabric as Record<string, unknown>).unit === 'string' &&
        (attrs.fabric as Record<string, unknown>).unit !== '')
    ) {
      throw new BadRequestException(
        'FABRIC listings must specify a price unit (yard, metre, piece or custom) in attributes.fabric.unit',
      );
    }

    if (
      (offerType === ListingOfferType.MADE_TO_FIT ||
        offerType === ListingOfferType.CUSTOM_DESIGN) &&
      !(attrs?.madeToFit != null &&
        typeof attrs.madeToFit === 'object' &&
        !Array.isArray(attrs.madeToFit) &&
        typeof (attrs.madeToFit as Record<string, unknown>).fabricSource === 'string' &&
        (attrs.madeToFit as Record<string, unknown>).fabricSource !== '')
    ) {
      throw new BadRequestException(
        'Made-to-fit and custom-design listings must specify who supplies the fabric in attributes.madeToFit.fabricSource',
      );
    }
  }

  /**
   * Resolves a category id to itself plus descendant ids — children and
   * grandchildren cover the 3-level tree (main → subcategory → leaf).
   * Used so feed/search filters on a branch match leaf listings too.
   */
  private async categorySubtreeIds(categoryId: string): Promise<string[]> {
    const node = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: {
        children: {
          select: { id: true, children: { select: { id: true } } },
        },
      },
    });
    if (!node) return [categoryId];
    return [
      categoryId,
      ...node.children.flatMap((c) => [
        c.id,
        ...c.children.map((g) => g.id),
      ]),
    ];
  }

  /**
   * Category must exist, its type must match the listing type, and —
   * unless grandfathered — it must not be deprecated. Deprecated
   * categories stay resolvable for display but can't back NEW or
   * CHANGED assignments.
   */
  private async assertValidCategory(
    categoryId: string,
    type: ListingType,
    opts: { allowDeprecated?: boolean } = {},
  ) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true, type: true, allowsRent: true, deprecated: true },
    });
    if (!category) {
      throw new BadRequestException(
        'categoryId does not match an existing category',
      );
    }
    if (category.type !== type) {
      throw new BadRequestException(
        `Category type ${category.type} does not match listing type ${type}`,
      );
    }
    if (category.deprecated && !opts.allowDeprecated) {
      throw new BadRequestException(
        'This category is no longer available for new listings',
      );
    }
    return category;
  }

  /**
   * listingMode rules: SERVICE listings never carry a transaction mode
   * (always SALE); PRODUCT RENT requires a category flagged allowsRent.
   * Returns the mode to persist.
   */
  private assertListingMode(
    type: ListingType,
    mode: ListingMode,
    allowsRent: boolean,
  ): ListingMode {
    if (type === ListingType.SERVICE) {
      if (mode === ListingMode.RENT) {
        throw new BadRequestException(
          'Service listings cannot be offered for rent',
        );
      }
      return ListingMode.SALE;
    }
    if (mode === ListingMode.RENT && !allowsRent) {
      throw new BadRequestException(
        'This category does not support rental listings',
      );
    }
    return mode;
  }

  /** Services must not carry a product condition. */
  private assertConditionAllowed(type: ListingType, condition: unknown) {
    if (type === ListingType.SERVICE && condition != null) {
      throw new BadRequestException(
        'condition is only valid for PRODUCT listings',
      );
    }
  }

  /** Products need a condition to publish; services must not have one. */
  private assertConditionRequired(type: ListingType, condition: unknown) {
    if (type === ListingType.PRODUCT && condition == null) {
      throw new BadRequestException(
        'PRODUCT listings must have a condition to be published',
      );
    }
    this.assertConditionAllowed(type, condition);
  }

  /** Products must not carry a servicePricingType. */
  private assertServicePricingTypeAllowed(
    type: ListingType,
    servicePricingType: unknown,
  ) {
    if (type === ListingType.PRODUCT && servicePricingType != null) {
      throw new BadRequestException(
        'servicePricingType is only valid for SERVICE listings',
      );
    }
  }

  /** Services need a servicePricingType to publish; products must not have one. */
  private assertServicePricingTypeRequired(
    type: ListingType,
    servicePricingType: unknown,
  ) {
    if (type === ListingType.SERVICE && servicePricingType == null) {
      throw new BadRequestException(
        'SERVICE listings must have a servicePricingType to be published',
      );
    }
    if (
      servicePricingType != null &&
      servicePricingType !== ServicePricingType.FIXED &&
      servicePricingType !== ServicePricingType.STARTING_FROM
    ) {
      throw new BadRequestException(
        'servicePricingType must be FIXED or STARTING_FROM',
      );
    }
    this.assertServicePricingTypeAllowed(type, servicePricingType);
  }

  /** offerType/pricingType/garmentCondition are PRODUCT-only fields. */
  private assertProductOnly(
    field: string,
    type: ListingType,
    value: unknown,
  ) {
    if (type === ListingType.SERVICE && value != null) {
      throw new BadRequestException(
        `${field} is only valid for PRODUCT listings`,
      );
    }
  }

  private assertOfferTypeAllowed(type: ListingType, offerType: unknown) {
    this.assertProductOnly('offerType', type, offerType);
    if (
      offerType != null &&
      offerType !== ListingOfferType.READY_TO_WEAR &&
      offerType !== ListingOfferType.MADE_TO_FIT &&
      offerType !== ListingOfferType.FABRIC &&
      offerType !== ListingOfferType.CUSTOM_DESIGN
    ) {
      throw new BadRequestException('offerType must be a valid offer type');
    }
  }

  /** Products need an offerType to publish; services must not have one. */
  private assertOfferTypeRequired(type: ListingType, offerType: unknown) {
    if (type === ListingType.PRODUCT && offerType == null) {
      throw new BadRequestException(
        'PRODUCT listings must have an offerType to be published',
      );
    }
    this.assertOfferTypeAllowed(type, offerType);
  }

  private assertPricingTypeAllowed(type: ListingType, pricingType: unknown) {
    this.assertProductOnly('pricingType', type, pricingType);
    if (
      pricingType != null &&
      pricingType !== ListingPricingType.FIXED_PRICE &&
      pricingType !== ListingPricingType.STARTING_PRICE
    ) {
      throw new BadRequestException(
        'pricingType must be FIXED_PRICE or STARTING_PRICE',
      );
    }
  }

  /** Products need a pricingType to publish; services must not have one. */
  private assertPricingTypeRequired(type: ListingType, pricingType: unknown) {
    if (type === ListingType.PRODUCT && pricingType == null) {
      throw new BadRequestException(
        'PRODUCT listings must have a pricingType to be published',
      );
    }
    this.assertPricingTypeAllowed(type, pricingType);
  }

  /**
   * garmentCondition is only meaningful on a PRE_OWNED product — a grade
   * on a NEW item or a service listing is rejected outright.
   */
  private assertGarmentCondition(
    type: ListingType,
    condition: unknown,
    garmentCondition: unknown,
  ) {
    this.assertProductOnly('garmentCondition', type, garmentCondition);
    if (
      garmentCondition != null &&
      !(type === ListingType.PRODUCT && condition === ListingCondition.PRE_OWNED)
    ) {
      throw new BadRequestException(
        'garmentCondition is only valid for PRE_OWNED product listings',
      );
    }
    if (
      garmentCondition != null &&
      garmentCondition !== GarmentCondition.LIKE_NEW &&
      garmentCondition !== GarmentCondition.GOOD &&
      garmentCondition !== GarmentCondition.FAIR
    ) {
      throw new BadRequestException(
        'garmentCondition must be LIKE_NEW, GOOD or FAIR',
      );
    }
  }

  /**
   * Resolve the caller's vendor, or 404 for non-vendors.
   * Returns the vendor id — does NOT pick a specific store, so multi-store
   * vendors can interact with any of their stores.
   */
  private async findVendorId(userId: string): Promise<string> {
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

  /**
   * Resolve the caller's primary (earliest) ACTIVE store for use-cases
   * that still need a default store (e.g. listing creation without a
   * storeId). Drafts and listings cannot be attached to deactivated
   * stores.
   */
  private async findVendorStore(userId: string) {
    const vendorId = await this.findVendorId(userId);
    const store = await this.prisma.store.findFirst({
      where: { vendorId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!store) {
      throw new NotFoundException('Vendor has no active store');
    }
    return store;
  }

  /**
   * Resolve an explicitly requested store for listing creation. The store
   * must belong to the caller's vendor and be ACTIVE — 404 intentionally
   * covers both "doesn't exist" and "owned by another vendor" so the
   * response can't be used to enumerate other vendors' store ids.
   */
  private async findOwnedActiveStore(userId: string, storeId: string) {
    const vendorId = await this.findVendorId(userId);
    const store = await this.prisma.store.findFirst({
      where: { id: storeId, vendorId },
      select: { id: true, status: true },
    });
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    if (store.status !== 'ACTIVE') {
      throw new BadRequestException(
        'This store is not active. Reactivate it before creating listings',
      );
    }
    return store;
  }

  /**
   * Resolve a listing owned by ANY store belonging to the caller's vendor.
   * Returns 404 whether the listing doesn't exist or belongs to another
   * vendor — ownership and existence are intentionally indistinguishable.
   */
  private async findOwnedListing(userId: string, listingId: string) {
    const vendorId = await this.findVendorId(userId);
    const listing = await this.prisma.listing.findFirst({
      where: { id: listingId, store: { vendorId } },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        condition: true,
        garmentCondition: true,
        offerType: true,
        pricingType: true,
        availability: true,
        attributes: true,
        servicePricingType: true,
        listingMode: true,
        status: true,
        categoryId: true,
        locationId: true,
        mediaMode: true,
        location: { select: { latitude: true, longitude: true } },
        store: {
          select: {
            status: true,
            contactEmailVerified: true,
            contactPhoneVerified: true,
          },
        },
      },
    });
    if (!listing) {
      throw new NotFoundException('Listing not found');
    }
    return listing;
  }

  /**
   * Throws ForbiddenException when the calling user's vendor account is not
   * ACTIVE. Used to block SUSPENDED vendors from publishing listings.
   */
  private async assertVendorActive(userId: string): Promise<void> {
    const vendor = await this.prisma.vendor.findUnique({
      where: { userId },
      select: { status: true },
    });
    if (!vendor || vendor.status !== VendorStatus.ACTIVE) {
      throw new ForbiddenException(
        'Your vendor account is not active. Publishing is not allowed.',
      );
    }
  }

  /**
   * Unique slug from the title. The first candidate is the clean slug;
   * collisions get a numeric suffix (listing titles are highly duplicable).
   * The DB @unique constraint is the final guard against races.
   */
  private async generateSlug(title: string): Promise<string> {
    const base = this.slugify(title);
    for (let i = 0; i < SLUG_ATTEMPTS; i++) {
      const candidate = i === 0 ? base : `${base}-${i + 1}`;
      const taken = await this.prisma.listing.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!taken) return candidate;
    }
    throw new BadRequestException('Could not generate a unique listing slug');
  }

  private slugify(title: string): string {
    const base = title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '') // strip diacritics
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    return base || 'listing';
  }

  /** Cloudinary serves a poster frame when the video extension is .jpg. */
  private videoThumbnail(videoUrl: string): string | null {
    return videoUrl.match(/\.[a-zA-Z0-9]+$/)
      ? videoUrl.replace(/\.[a-zA-Z0-9]+$/, '.jpg')
      : null;
  }

  private locationData(dto: ListingLocationDto): Prisma.LocationCreateInput {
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

  /** Best-effort Cloudinary cleanup — never fails the request. */
  private async deleteAssetQuietly(
    publicId: string,
    resourceType: 'image' | 'video',
  ): Promise<void> {
    try {
      await this.cloudinary.deleteMedia(publicId, resourceType);
    } catch (error) {
      this.logger.warn(
        `Failed to delete Cloudinary asset ${publicId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
