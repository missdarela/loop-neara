/**
 * Listings API client.
 *
 * Handles draft creation and updates. Media upload lives in listing-media.ts.
 */

import { apiRequest, ApiError } from "./api";
import { getStoredToken } from "./token-storage";
import type { FashionAttributes } from "@/types/listing";

/** Product condition values the API accepts — mirrors ListingCondition. */
export type ListingConditionValue =
  | "NEW"
  | "PRE_OWNED"
  | "USED"
  | "LIKE_NEW"
  | "FAIRLY_USED"
  | "REFURBISHED";

export interface ListingDraft {
  id: string;
  title: string;
  slug: string;
  type: "PRODUCT" | "SERVICE";
  /** Media format — VIDEO (primary) or IMAGE (primary). */
  mediaMode?: "VIDEO" | "IMAGE" | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  categoryId?: string;
  condition?: ListingConditionValue | null;
  garmentCondition?: "LIKE_NEW" | "GOOD" | "FAIR" | null;
  offerType?: "READY_TO_WEAR" | "MADE_TO_FIT" | "FABRIC" | "CUSTOM_DESIGN" | null;
  pricingType?: "FIXED_PRICE" | "STARTING_PRICE" | null;
  availability?:
    | "AVAILABLE"
    | "ON_ORDER"
    | "LIMITED_AVAILABILITY"
    | "OUT_OF_STOCK";
  attributes?: FashionAttributes | null;
  videos?: Array<{
    id: string;
    url: string;
    thumbnailUrl?: string;
    durationSeconds?: number;
  }>;
  images?: Array<{
    id: string;
    url: string;
    altText?: string | null;
  }>;
}

/** Location payload — mirrors backend ListingLocationDto. */
export interface ListingLocationPayload {
  addressLine?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  latitude?: number;
  longitude?: number;
}

/** Payload for PATCH /api/listings/:id — every field optional. */
export interface UpdateListingPayload {
  title?: string;
  description?: string | null;
  type?: "PRODUCT" | "SERVICE";
  price?: number | null;
  currency?: string | null;
  condition?: ListingConditionValue | null;
  garmentCondition?: "LIKE_NEW" | "GOOD" | "FAIR" | null;
  offerType?: "READY_TO_WEAR" | "MADE_TO_FIT" | "FABRIC" | "CUSTOM_DESIGN" | null;
  pricingType?: "FIXED_PRICE" | "STARTING_PRICE" | null;
  availability?:
    | "AVAILABLE"
    | "ON_ORDER"
    | "LIMITED_AVAILABILITY"
    | "OUT_OF_STOCK";
  attributes?: FashionAttributes | null;
  negotiable?: boolean;
  servicePricingType?: "FIXED" | "STARTING_FROM" | null;
  /** PRODUCT only — SALE (default) or RENT where the category allows it. */
  listingMode?: "SALE" | "RENT";
  categoryId?: string;
  location?: ListingLocationPayload | null;
  discoveryRadiusKm?: number | null;
  /** Ids of every video on the listing in display order — first = primary. */
  videoOrder?: string[];
  /** Ids of every image on the listing in display order — first = cover. */
  imageOrder?: string[];
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
}

interface CreateDraftPayload {
  title: string;
  type: "PRODUCT" | "SERVICE";
  categoryId: string;
  description?: string;
  /** Defaults to VIDEO when omitted. */
  mediaMode?: "VIDEO" | "IMAGE";
  /** PRODUCT only — defaults to SALE. */
  listingMode?: "SALE" | "RENT";
  /**
   * Store the draft belongs to — the dashboard's selected store.
   * Omitted → the backend falls back to the vendor's primary ACTIVE store.
   */
  storeId?: string;
}

interface ListingResponse {
  listing: ListingDraft;
}

/** Public listing shape — mirrors the backend's LISTING_SELECT. */
export interface PublicListing {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  type: "PRODUCT" | "SERVICE";
  condition: ListingConditionValue | null;
  garmentCondition?: "LIKE_NEW" | "GOOD" | "FAIR" | null;
  offerType?: "READY_TO_WEAR" | "MADE_TO_FIT" | "FABRIC" | "CUSTOM_DESIGN" | null;
  pricingType?: "FIXED_PRICE" | "STARTING_PRICE" | null;
  availability?:
    | "AVAILABLE"
    | "ON_ORDER"
    | "LIMITED_AVAILABILITY"
    | "OUT_OF_STOCK";
  attributes?: FashionAttributes | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  /** Prisma Decimal — arrives as a string in JSON. */
  price: string | number | null;
  currency: string;
  negotiable: boolean;
  servicePricingType: "FIXED" | "STARTING_FROM" | null;
  /** PRODUCT only — SALE or RENT. SERVICE rows report SALE. */
  listingMode?: "SALE" | "RENT" | null;
  discoveryRadiusKm: number | null;
  /** VIDEO (or legacy null) or IMAGE. */
  mediaMode: "VIDEO" | "IMAGE" | null;
  /** Engagement counters — denormalised on the listing row. */
  reactionCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  store: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
    /** Gated public contact channels — verified AND vendor-enabled only. */
    contact: import("./public-contact").PublicContact;
  };
  category: { id: string; name: string; slug: string; type: string; allowsRent?: boolean };
  location: {
    id: string;
    addressLine: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    postalCode: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
  videos: Array<{
    id: string;
    url: string;
    thumbnailUrl: string | null;
    durationSeconds: number | null;
  }>;
  images: Array<{ id: string; url: string; altText: string | null }>;
}

interface PublicListingResponse {
  listing: PublicListing;
}

/**
 * Fetches a PUBLISHED listing by slug (GET /listings/:slug).
 * Public endpoint — no token. Returns null only when the API answers
 * 404 (unknown or non-public listing); other failures rethrow so they
 * surface as errors instead of a misleading "not found".
 */
export async function getListingBySlug(
  slug: string,
): Promise<PublicListing | null> {
  try {
    const { listing } = await apiRequest<PublicListingResponse>(
      `/listings/${encodeURIComponent(slug)}`,
    );
    return listing;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/**
 * Creates a draft listing. Required before uploading media.
 * The listing starts in DRAFT status and can be published later.
 */
export async function createListingDraft(
  payload: CreateDraftPayload,
): Promise<ListingDraft> {
  const token = getStoredToken();
  const { listing } = await apiRequest<ListingResponse>("/listings", {
    method: "POST",
    body: payload,
    token,
  });
  return listing;
}

/**
 * Updates a draft listing (PATCH /api/listings/:id).
 * Passing `status: "PUBLISHED"` runs the backend's full publish gate
 * (1–3 videos 30s–3min, location with coordinates, description,
 * category/type match, condition/pricing rules).
 */
export async function updateListing(
  id: string,
  payload: UpdateListingPayload,
): Promise<ListingDraft> {
  const token = getStoredToken();
  const { listing } = await apiRequest<ListingResponse>(`/listings/${id}`, {
    method: "PATCH",
    body: payload,
    token,
  });
  return listing;
}

/**
 * Fetches a listing by ID (for refreshing after upload).
 */
export async function getListingById(id: string): Promise<ListingDraft | null> {
  const token = getStoredToken();
  try {
    const { listing } = await apiRequest<ListingResponse>(`/listings/${id}`, {
      method: "GET",
      token,
    });
    return listing;
  } catch {
    return null;
  }
}

/**
 * Vendor listing row — mirrors backend VENDOR_LISTING_SELECT
 * (GET /vendors/me/listings). Includes storeId for per-store grouping.
 */
export interface VendorListing {
  id: string;
  storeId: string;
  title: string;
  slug: string;
  description: string | null;
  type: "PRODUCT" | "SERVICE";
  condition: ListingConditionValue | null;
  garmentCondition?: "LIKE_NEW" | "GOOD" | "FAIR" | null;
  offerType?: "READY_TO_WEAR" | "MADE_TO_FIT" | "FABRIC" | "CUSTOM_DESIGN" | null;
  pricingType?: "FIXED_PRICE" | "STARTING_PRICE" | null;
  availability?:
    | "AVAILABLE"
    | "ON_ORDER"
    | "LIMITED_AVAILABILITY"
    | "OUT_OF_STOCK";
  attributes?: FashionAttributes | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  price: string | number | null;
  currency: string;
  negotiable: boolean;
  servicePricingType: "FIXED" | "STARTING_FROM" | null;
  listingMode?: "SALE" | "RENT" | null;
  discoveryRadiusKm: number | null;
  /** VIDEO (or legacy null) or IMAGE. */
  mediaMode: "VIDEO" | "IMAGE" | null;
  createdAt: string;
  updatedAt: string;
  category: { id: string; name: string; slug: string; type: string; allowsRent?: boolean } | null;
  location: {
    id: string;
    addressLine: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    postalCode: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
  videos: Array<{
    id: string;
    url: string;
    thumbnailUrl: string | null;
    durationSeconds: number | null;
  }>;
  images: Array<{ id: string; url: string; altText: string | null }>;
}

/**
 * GET /vendors/me/listings — every listing across ALL of the caller's
 * stores, in every status (drafts included), newest first.
 * Throws ApiError 404 for non-vendors.
 */
export async function getMyListings(): Promise<VendorListing[]> {
  const token = getStoredToken();
  const res = await apiRequest<{ listings: VendorListing[] }>(
    "/vendors/me/listings",
    { token },
  );
  return res.listings;
}

/**
 * DELETE /listings/:id — soft delete; sets status to ARCHIVED.
 * Ownership is enforced server-side.
 */
export async function archiveListing(id: string): Promise<VendorListing> {
  const token = getStoredToken();
  const res = await apiRequest<{ listing: VendorListing }>(
    `/listings/${id}`,
    { method: "DELETE", token },
  );
  return res.listing;
}
