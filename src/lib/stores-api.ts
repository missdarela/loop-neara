/**
 * Public store API — GET /api/stores[/:slug[/listings]].
 * Anonymous-safe; the backend emits a deliberate public projection:
 * no contact fields, no vendor internals.
 */

import { apiRequest } from "./api";
import type { FeedPage } from "./discovery-api";
import type { PublicContact } from "./public-contact";

/** Public store card — matches the backend's PublicStoreCard projection. */
export interface StoreCard {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  category: { id: string; name: string; slug: string } | null;
  location: {
    city: string | null;
    state: string | null;
    country: string | null;
  } | null;
  /** Count of eligible (PUBLISHED + has-video) listings. */
  listingCount: number;
  /** Only present when the request supplied geo params. */
  distanceKm?: number;
  /** Gated public contact channels — verified AND vendor-enabled only. */
  contact: PublicContact;
}

export interface StoreListPage {
  items: StoreCard[];
  nextCursor: string | null;
}

export interface StoreQuery {
  q?: string;
  cursor?: string;
  limit?: number;
  lat?: number;
  lng?: number;
  radiusKm?: number;
}

function qs(query: StoreQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** GET /api/stores — store discovery (keyword + geo + cursor). */
export function getStores(query: StoreQuery = {}): Promise<StoreListPage> {
  return apiRequest<StoreListPage>(`/stores${qs(query)}`);
}

/** GET /api/stores/:slug — public store profile. Throws ApiError(404) when absent. */
export function getStore(slug: string): Promise<{ store: StoreCard }> {
  return apiRequest<{ store: StoreCard }>(
    `/stores/${encodeURIComponent(slug)}`,
  );
}

/**
 * GET /api/stores/:slug/listings — the store's eligible published
 * listings in the shared feed-card projection.
 */
export function getStoreListings(
  slug: string,
  query: { cursor?: string; limit?: number } = {},
): Promise<FeedPage> {
  return apiRequest<FeedPage>(
    `/stores/${encodeURIComponent(slug)}/listings${qs(query)}`,
  );
}
