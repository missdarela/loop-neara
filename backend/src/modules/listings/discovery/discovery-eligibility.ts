import { ListingStatus, Prisma, StoreStatus, VendorStatus } from '@prisma/client';
import type { GeoFilter } from './discovery.types';

/**
 * Shared discovery eligibility — the single source of truth for "is this
 * listing visible in Window Shop / search". Pure functions over Prisma
 * where-clauses and row shapes so both the future feed and search
 * endpoints enforce identical rules.
 *
 * Rules (locked):
 *  - status must be PUBLISHED
 *  - mediaMode picks the PRIMARY format; both kinds may coexist:
 *      VIDEO (or legacy null): at least one video; images optional
 *      IMAGE: at least two images (an image with sortOrder > 0 proves a
 *             second image exists); videos optional
 *  - when shopper geo is supplied: distance <= MIN(listing
 *    .discoveryRadiusKm, shopper radiusKm). Seller reach and shopper
 *    radius are two separate concepts — never merged.
 *
 * Ordering: newest-first via the composite cursor in pagination.ts.
 * No ranking/recommendation logic lives here by design.
 */

/**
 * Database-level eligibility — everything MySQL can evaluate directly:
 * PUBLISHED + valid media for its format + a bounding-box pre-filter when
 * geo params are present. The exact radius check runs in
 * `passesRadiusGate` after fetch (haversine in app code — no spatial DB
 * features in v1).
 */
export function discoveryWhere(geo?: GeoFilter): Prisma.ListingWhereInput {
  const where: Prisma.ListingWhereInput = {
    status: ListingStatus.PUBLISHED,
    OR: [
      // VIDEO listings: ≥1 video; supplementary images allowed.
      // mediaMode null = legacy video.
      {
        AND: [
          { OR: [{ mediaMode: 'VIDEO' }, { mediaMode: { equals: null } }] },
          { videos: { some: {} } },
        ],
      },
      // IMAGE listings: ≥2 images (sortOrder>0 proves a 2nd exists);
      // supplementary videos allowed.
      {
        mediaMode: 'IMAGE',
        images: { some: { sortOrder: { gt: 0 } } },
      },
    ],
    // Listings from suspended/pending vendors or deactivated stores
    // must never appear publicly.
    store: {
      status: StoreStatus.ACTIVE,
      vendor: { status: VendorStatus.ACTIVE },
    },
  };

  if (geo) {
    // Bounding box — cheap pre-filter using the @@index([latitude,
    // longitude]). Exact distance is enforced post-fetch.
    const latDelta = geo.radiusKm / 111;
    const lngDelta = geo.radiusKm / (111 * Math.cos((geo.latitude * Math.PI) / 180) || 1e-9);
    where.location = {
      latitude: { gte: geo.latitude - latDelta, lte: geo.latitude + latDelta },
      longitude: { gte: geo.longitude - lngDelta, lte: geo.longitude + lngDelta },
    };
  }

  return where;
}

/**
 * Exact post-fetch eligibility for geo-filtered requests.
 * Returns the distance in km when the listing qualifies, null otherwise.
 *
 * distance <= MIN(listing.discoveryRadiusKm, shopper.radiusKm)
 * discoveryRadiusKm == null means "Anywhere" — no seller-side ceiling.
 */
export function passesRadiusGate(
  listing: {
    discoveryRadiusKm: number | null;
    location: { latitude: unknown; longitude: unknown } | null;
  },
  geo: GeoFilter,
): number | null {
  if (!listing.location) return null;
  const lat = toNumber(listing.location.latitude);
  const lng = toNumber(listing.location.longitude);
  if (lat == null || lng == null) return null;

  const distance = haversineKm(geo.latitude, geo.longitude, lat, lng);
  const allowedRadius =
    listing.discoveryRadiusKm == null
      ? geo.radiusKm
      : Math.min(listing.discoveryRadiusKm, geo.radiusKm);

  return distance <= allowedRadius ? distance : null;
}

/** Great-circle distance in km between two WGS84 points. */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Prisma Decimal | number | string → number | null. */
function toNumber(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
