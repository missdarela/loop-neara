import { LocationVisibility, Prisma } from '@prisma/client';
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
  mediaMode: true,
  price: true,
  currency: true,
  negotiable: true,
  condition: true,
  garmentCondition: true,
  offerType: true,
  pricingType: true,
  availability: true,
  servicePricingType: true,
  listingMode: true,
  discoveryRadiusKm: true, // eligibility only — never emitted on the card
  reactionCount: true,
  commentCount: true,
  createdAt: true,
  store: {
    select: { id: true, name: true, slug: true, logoUrl: true, messagingEnabled: true, locationVisibility: true },
  },
  category: { select: { name: true, slug: true } },
  location: { select: { city: true, neighbourhood: true, latitude: true, longitude: true } },
  // Primary video = sortOrder 0 (upload order; reordered via videoOrder PATCH)
  videos: {
    select: { url: true, thumbnailUrl: true, durationSeconds: true },
    orderBy: { sortOrder: 'asc' as const },
    take: 1,
  },
  // IMAGE listings: all images in display order (max 10 by publish gate).
  images: {
    select: { url: true, altText: true },
    orderBy: { sortOrder: 'asc' as const },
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
  const mediaMode: 'VIDEO' | 'IMAGE' = row.mediaMode === 'IMAGE' ? 'IMAGE' : 'VIDEO';

  // Validate the row carries media matching its declared format —
  // eligibility normally guarantees this; guard anyway.
  const video = row.videos[0] ?? null;
  if (mediaMode === 'VIDEO' && !video) return null;
  if (mediaMode === 'IMAGE' && row.images.length < 2) return null;

  const card: FeedCard = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    type: row.type,
    mediaMode,
    price: row.price == null ? null : row.price.toString(),
    currency: row.currency,
    negotiable: row.negotiable,
    condition: row.type === 'PRODUCT' ? row.condition : null,
    garmentCondition: row.type === 'PRODUCT' ? row.garmentCondition : null,
    offerType: row.type === 'PRODUCT' ? row.offerType : null,
    pricingType: row.type === 'PRODUCT' ? row.pricingType : null,
    availability: row.availability,
    servicePricingType: row.type === 'SERVICE' ? row.servicePricingType : null,
    // PRODUCT transaction mode — SERVICE rows always report SALE.
    listingMode: row.type === 'PRODUCT' ? row.listingMode : null,
    store: {
      id: row.store.id,
      name: row.store.name,
      slug: row.store.slug,
      logoUrl: row.store.logoUrl,
      canMessage: row.store.messagingEnabled,
    },
    category: { name: row.category.name, slug: row.category.slug },
    // Privacy: apply location visibility to the feed card.
    // EXACT  : city, neighbourhood, and precise listing coordinates.
    // GENERAL: city and neighbourhood only — no coordinates, no distance.
    // HIDDEN : entire location block is null — no public location data.
    // Internal coordinates on `row` are still used by passesRadiusGate
    // above, so proximity matching is preserved regardless of visibility.
    location: row.location
      ? (() => {
          const vis = row.store.locationVisibility;
          if (vis === LocationVisibility.HIDDEN) return null;
          const isGeneral = vis === LocationVisibility.GENERAL;
          return {
            city: row.location.city,
            neighbourhood: row.location.neighbourhood,
            latitude: isGeneral ? null : toNumber(row.location.latitude),
            longitude: isGeneral ? null : toNumber(row.location.longitude),
          };
        })()
      : null,
    video:
      mediaMode === 'VIDEO' && video
        ? {
            url: video.url,
            thumbnailUrl: video.thumbnailUrl,
            durationSeconds: video.durationSeconds,
          }
        : null,
    images:
      mediaMode === 'IMAGE'
        ? row.images.map((img) => ({ url: img.url, altText: img.altText }))
        : [],
    reactionCount: row.reactionCount,
    commentCount: row.commentCount,
    publishedAt: row.createdAt,
  };

  if (geo) {
    const distanceKm = passesRadiusGate(row, geo);
    if (distanceKm == null) return null;
    // Distances reveal precise proximity — suppress for GENERAL and HIDDEN.
    if (row.store.locationVisibility === LocationVisibility.EXACT) {
      card.distanceKm = Math.round(distanceKm * 10) / 10;
    }
  }

  return card;
}

function toNumber(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
