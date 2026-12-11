import { ListingCondition, ListingType, ServicePricingType } from '@prisma/client';

/**
 * Shopper-supplied geographic filter for discovery queries.
 * `radiusKm` is the SHOPPER's search radius — it is always combined with
 * the seller-declared `discoveryRadiusKm` via MIN(); the two radius
 * concepts are intentionally never merged.
 */
export interface GeoFilter {
  latitude: number;
  longitude: number;
  /** Shopper search radius in km. */
  radiusKm: number;
}

/** Public store identity on a feed card — never contact fields. */
export interface FeedCardStore {
  name: string;
  slug: string;
  logoUrl: string | null;
}

export interface FeedCardCategory {
  name: string;
  slug: string;
}

export interface FeedCardLocation {
  city: string | null;
  /** Exposed for GENERAL and EXACT visibility; null for HIDDEN. */
  neighbourhood: string | null;
  /** Null for GENERAL and HIDDEN — only populated for EXACT. */
  latitude: number | null;
  /** Null for GENERAL and HIDDEN — only populated for EXACT. */
  longitude: number | null;
}

/** Primary video (sortOrder = 0) summary for card surfaces. */
export interface FeedCardVideo {
  url: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
}

/** Image summary for card surfaces — sorted by sortOrder. */
export interface FeedCardImage {
  url: string;
  altText: string | null;
}

/**
 * Public discovery card — the ONLY shape the Window Shop feed and search
 * may emit. Deliberately excludes vendor internals: no contactEmail,
 * contactPhone, vendor id, user linkage, or Cloudinary publicIds.
 */
export interface FeedCard {
  id: string;
  slug: string;
  title: string;
  type: ListingType;
  /** VIDEO (or legacy null) or IMAGE — determines which media field is populated. */
  mediaMode: 'VIDEO' | 'IMAGE';
  price: string | null;
  currency: string;
  negotiable: boolean;
  /** PRODUCT listings only — null for SERVICE. */
  condition: ListingCondition | null;
  /** SERVICE listings only — null for PRODUCT. */
  servicePricingType: ServicePricingType | null;
  store: FeedCardStore;
  category: FeedCardCategory;
  location: FeedCardLocation | null;
  /** VIDEO listings only — the primary video. Null on IMAGE listings. */
  video: FeedCardVideo | null;
  /** IMAGE listings only — all images in display order. Empty on VIDEO listings. */
  images: FeedCardImage[];
  /** Engagement counters — denormalised on the listing row. */
  reactionCount: number;
  commentCount: number;
  publishedAt: Date;
  /**
   * Shopper→listing distance in km. Only populated when the request
   * supplied coordinates (GeoFilter); undefined otherwise.
   */
  distanceKm?: number;
}

/** Shared collection envelope: `{ items, nextCursor }` for all public reads. */
export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}
