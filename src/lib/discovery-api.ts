/**
 * Public discovery API client — anonymous-safe, no token required.
 * Wraps GET /api/listings/feed (Window Shop) and GET /api/listings/search.
 */

import { apiRequest } from "./api";

export interface FeedCard {
  id: string;
  slug: string;
  title: string;
  type: "PRODUCT" | "SERVICE";
  /** VIDEO (or legacy null) or IMAGE — picks which media field is populated. */
  mediaMode: "VIDEO" | "IMAGE";
  price: string | null;
  currency: string;
  negotiable: boolean;
  condition: string | null;
  garmentCondition?: "LIKE_NEW" | "GOOD" | "FAIR" | null;
  offerType?: "READY_TO_WEAR" | "MADE_TO_FIT" | "FABRIC" | "CUSTOM_DESIGN" | null;
  pricingType?: "FIXED_PRICE" | "STARTING_PRICE" | null;
  availability?:
    | "AVAILABLE"
    | "ON_ORDER"
    | "LIMITED_AVAILABILITY"
    | "OUT_OF_STOCK";
  servicePricingType: string | null;
  /** PRODUCT listings only — SALE or RENT. Null for SERVICE. */
  listingMode?: "SALE" | "RENT" | null;
  store: { id: string; name: string; slug: string; logoUrl: string | null; canMessage: boolean };
  category: { name: string; slug: string };
  location: {
    city: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
  /** VIDEO listings only — null on IMAGE listings. */
  video: { url: string; thumbnailUrl: string | null; durationSeconds: number | null } | null;
  /** IMAGE listings only — display order. Empty on VIDEO listings. */
  images: { url: string; altText: string | null }[];
  publishedAt: string;
  /** Engagement counters — denormalised on the listing row. */
  reactionCount: number;
  commentCount: number;
  /** Present only when the request supplied geo params. */
  distanceKm?: number;
}

export interface FeedPage {
  items: FeedCard[];
  nextCursor: string | null;
}

export interface FeedQuery {
  cursor?: string;
  limit?: number;
  categoryId?: string;
  type?: "PRODUCT" | "SERVICE";
  /** PRODUCT transaction mode — combine with type=PRODUCT. */
  listingMode?: "SALE" | "RENT";
  /** Product condition — NEW or PRE_OWNED for the thrift filter. */
  condition?: "NEW" | "PRE_OWNED";
  lat?: number;
  lng?: number;
  radiusKm?: number;
  /** Comma-separated state names — the state-level Nearby mode. */
  states?: string;
  /** nearest requires lat/lng/radiusKm. */
  sort?: "recommended" | "newest" | "nearest" | "price_asc" | "price_desc";
}

function buildQueryString(query: FeedQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  return params.toString();
}

/** Fetches one Window Shop feed page. Public — no auth token. */
export async function getFeed(query: FeedQuery = {}): Promise<FeedPage> {
  const qs = buildQueryString(query);
  return apiRequest<FeedPage>(`/listings/feed${qs ? `?${qs}` : ""}`);
}

/**
 * Keyword search — all feed filters plus `q`. `q` may be omitted to
 * browse by category/type/geo alone.
 */
export interface SearchQuery extends FeedQuery {
  q?: string;
}

/** Fetches one search results page. Public — no auth token. */
export async function searchListings(
  query: SearchQuery = {},
): Promise<FeedPage> {
  const qs = buildQueryString(query);
  return apiRequest<FeedPage>(`/listings/search${qs ? `?${qs}` : ""}`);
}

/**
 * GET /listings/:slug/related — other eligible listings from the same
 * store ("More from this store"), excluding the viewed listing.
 * Public — no auth token. Small pages by design.
 */
export async function getRelatedListings(
  slug: string,
  query: Pick<FeedQuery, "cursor" | "limit"> = {},
): Promise<FeedPage> {
  const qs = buildQueryString(query);
  return apiRequest<FeedPage>(
    `/listings/${encodeURIComponent(slug)}/related${qs ? `?${qs}` : ""}`,
  );
}
