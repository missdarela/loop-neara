import { Prisma } from '@prisma/client';
import { passesRadiusGate } from './discovery-eligibility';
import type { FeedCard, GeoFilter } from './discovery.types';

/**
 * Shared feed-card projection — the single select+mapper used by both
 * /api/listings/feed and /api/listings/search. Public-safe by
 * construction: the select never fetches contactEmail/contactPhone,
 * vendor internals, or Cloudinary publicIds, so the mapper cannot leak
 * them even accidentally.
 */
export const FEED_CARD_SELECT = {
  id: true,
  slug: true,
  title: true,
  type: true,
  price: true,
  currency: true,
  negotiable: true,
  condition: true,
  servicePricingType: true,
  discoveryRadiusKm: true, // eligibility only — never emitted on the card
  createdAt: true,
  store: { select: { name: true, slug: true, logoUrl: true } },
  category: { select: { name: true, slug: true } },
  location: { select: { city: true, latitude: true, longitude: true } },
  // Primary video = sortOrder 0 (upload order; reordered via videoOrder PATCH)
  videos: {
    select: { url: true, thumbnailUrl: true, durationSeconds: true },
    orderBy: { sortOrder: 'asc' as const },
    take: 1,
  },
} satisfies Prisma.ListingSelect;

export type FeedCardRow = Prisma.ListingGetPayload<{
  select: typeof FEED_CARD_SELECT;
}>;

/**
 * Map a selected row to the public card shape. When `geo` is supplied the
 * radius gate is applied here and the row returns null if out of range —
 * callers filter nulls and paginate on the survivors.
 */
export function toFeedCard(row: FeedCardRow, geo?: GeoFilter): FeedCard | null {
  const video = row.videos[0];
  if (!video) return null; // eligibility predicate guarantees one; be safe anyway

  const card: FeedCard = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    type: row.type,
    price: row.price == null ? null : row.price.toString(),
    currency: row.currency,
    negotiable: row.negotiable,
    condition: row.type === 'PRODUCT' ? row.condition : null,
    servicePricingType: row.type === 'SERVICE' ? row.servicePricingType : null,
    store: {
      name: row.store.name,
      slug: row.store.slug,
      logoUrl: row.store.logoUrl,
    },
    category: { name: row.category.name, slug: row.category.slug },
    location: row.location
      ? {
          city: row.location.city,
          latitude: toNumber(row.location.latitude),
          longitude: toNumber(row.location.longitude),
        }
      : null,
    video: {
      url: video.url,
      thumbnailUrl: video.thumbnailUrl,
      durationSeconds: video.durationSeconds,
    },
    publishedAt: row.createdAt,
  };

  if (geo) {
    const distanceKm = passesRadiusGate(row, geo);
    if (distanceKm == null) return null;
    card.distanceKm = Math.round(distanceKm * 10) / 10;
  }

  return card;
}

function toNumber(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
