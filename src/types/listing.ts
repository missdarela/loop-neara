/**
 * Shared types for the Create Listing wizard.
 * ListingType mirrors the backend `ListingType` enum so the draft the
 * wizard accumulates can be submitted to POST /api/listings unchanged.
 */

export type ListingType = "PRODUCT" | "SERVICE";

/** PRODUCT transaction mode — mirrors backend ListingMode enum. */
export type ListingMode = "SALE" | "RENT";

/** Listing media format — mirrors backend ListingMediaMode enum. */
export type ListingMediaMode = "VIDEO" | "IMAGE";

/**
 * Product condition — mirrors the backend ListingCondition enum.
 * NEW and PRE_OWNED are the fashion-marketplace values; the legacy
 * values remain for backward compatibility with older records.
 */
export type ListingCondition =
  | "NEW"
  | "PRE_OWNED"
  | "USED"
  | "LIKE_NEW"
  | "FAIRLY_USED"
  | "REFURBISHED";

/** Garment grade — only meaningful on PRE_OWNED products. */
export type GarmentCondition = "LIKE_NEW" | "GOOD" | "FAIR";

/** Fashion offer type — mirrors backend ListingOfferType enum. */
export type ListingOfferType =
  | "READY_TO_WEAR"
  | "MADE_TO_FIT"
  | "FABRIC"
  | "CUSTOM_DESIGN";

/** Product pricing mode — mirrors backend ListingPricingType enum. */
export type ListingPricingType = "FIXED_PRICE" | "STARTING_PRICE";

/** Manual availability — mirrors backend ListingAvailability enum. */
export type ListingAvailability =
  | "AVAILABLE"
  | "ON_ORDER"
  | "LIMITED_AVAILABILITY"
  | "OUT_OF_STOCK";

/** Audiences a fashion listing can target. */
export type FashionAudience = "WOMEN" | "MEN" | "UNISEX" | "BABY" | "CHILDREN";

/** Fabric units for FABRIC listings. */
export type FabricUnit = "YARD" | "METRE" | "PIECE" | "CUSTOM";

/** Who supplies the fabric for made-to-fit / custom-design listings. */
export type FabricSource = "VENDOR" | "CUSTOMER";

/** Measurement arrangements for made-to-fit listings. */
export type MeasurementMethod =
  | "IN_PERSON"
  | "SELF"
  | "VIDEO_CALL"
  | "OTHER";

/**
 * Fashion attributes stored as Listing.attributes JSON — mirrors the
 * backend sanitizer's canonical shape (unknown keys are dropped
 * server-side).
 */
export interface FashionAttributes {
  audience?: FashionAudience[];
  sizes?: string[];
  colours?: string[];
  materials?: string[];
  fabric?: {
    unit?: FabricUnit;
    unitLabel?: string;
    minQuantity?: number;
    colourPattern?: string;
  };
  madeToFit?: {
    fabricSource?: FabricSource;
    measurementMethod?: MeasurementMethod;
    measurementMethodLabel?: string;
    turnaroundDays?: number;
    customisationNotes?: string;
  };
  service?: {
    turnaroundDays?: number;
    appointmentInfo?: string;
  };
}

/** Service pricing type — mirrors backend ServicePricingType enum. */
export type ServicePricingType = "FIXED" | "STARTING_FROM";

/** Discovery radius options in km — null means "Anywhere" (no limit). */
export type DiscoveryRadiusKm = 1 | 5 | 10 | 25 | 50 | null;

/** Location selection method for Screen 6. */
export type LocationMethod = "current" | "manual" | null;

/** Location data for the listing draft. */
export interface ListingLocationDraft {
  latitude: number | null;
  longitude: number | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
}

/** Upload state for the video on Screen 3. */
export type VideoUploadStatus =
  | "idle"
  | "uploading"
  | "uploaded"
  | "error";

/** Upload state for an image on the media step — same lifecycle as video. */
export type ImageUploadStatus = VideoUploadStatus;

/**
 * One video selected on Screen 3. The `File` lives only in browser memory
 * (object URL for preview); `url` is populated after the backend upload
 * returns a hosted media reference. Position in the draft's `videos` array
 * IS the display order — index 0 is the primary/cover video.
 */
export interface ListingVideoDraft {
  /** Stable client-side id (crypto.randomUUID) — keys the list and targets
      update/remove/reorder calls. Not the backend media id. */
  id: string;
  file: File | null;
  /** Local object URL used for the preview — revoked when cleared. */
  previewUrl: string | null;
  /** Video duration in seconds, probed during validation. */
  durationSeconds: number | null;
  /** Upload state — Next is only enabled when "uploaded". */
  uploadStatus: VideoUploadStatus;
  /** Error message if upload failed. */
  uploadError?: string;
  /** Backend video record ID after successful upload. */
  uploadedVideoId?: string;
  /** Hosted URL once uploaded via POST /api/listings/:id/videos. */
  url?: string;
}

/**
 * One image selected on the media step for IMAGE listings.
 * Mirrors ListingVideoDraft — position in `images` IS the display order.
 */
export interface ListingImageDraft {
  /** Stable client-side id (crypto.randomUUID) — not the backend media id. */
  id: string;
  file: File | null;
  /** Local object URL used for the preview — revoked when cleared. */
  previewUrl: string | null;
  /** Upload state — Next needs ≥2 images in "uploaded". */
  uploadStatus: ImageUploadStatus;
  /** Error message if upload failed. */
  uploadError?: string;
  /** Backend image record ID after successful upload. */
  uploadedImageId?: string;
  /** Hosted URL once uploaded via POST /api/listings/:id/images. */
  url?: string;
}

/**
 * The draft the Create Listing wizard builds up step by step.
 * Screen 1 fills `type`, Screen 2 fills `categoryId`, Screen 3 fills
 * `video`, Screen 4 fills `title`/`description`, Screen 5 fills pricing.
 */
export interface CreateListingDraft {
  type: ListingType;
  /** Selected category id (Screen 2) — matches a backend Category row. */
  categoryId: string | null;
  /** Selected category display name (Screen 2) — cached for the Screen 7 review. */
  categoryName: string | null;
  /** Screen 2 — whether the selected category supports rental listings. */
  categoryAllowsRent: boolean;
  /** PRODUCT only — SALE (default) or RENT where the category allows it. */
  listingMode: ListingMode;
  /** Screen 3 — 1–3 videos; index 0 is the primary/cover video. */
  videos: ListingVideoDraft[];
  /** Media format — selected on Screen 1; VIDEO or IMAGE. */
  mediaMode: ListingMediaMode;
  /** Screen 3 (IMAGE listings) — 2–10 images; index 0 is the cover image. */
  images: ListingImageDraft[];
  /** Screen 4 — matches CreateListingDto.title (required, max 100 UI / 200 API). */
  title: string;
  /** Screen 4 — matches CreateListingDto.description (required in UI, optional on API). */
  description: string;
  /** Backend listing ID — created as DRAFT when the first video upload starts. */
  listingId: string | null;
  /** Screen 5 — price in minor units or as decimal string for display. */
  price: string;
  /** Screen 5 — ISO 4217 currency code, defaults to NGN. */
  currency: string;
  /** Screen 5 — PRODUCT only: NEW or PRE_OWNED (legacy values tolerated). */
  condition: ListingCondition | null;
  /** Screen 5 — PRE_OWNED products only: LIKE_NEW / GOOD / FAIR. */
  garmentCondition: GarmentCondition | null;
  /** PRODUCT only — fashion offer type chosen on Screen 1/3. */
  offerType: ListingOfferType | null;
  /** Screen 5 — PRODUCT only: FIXED_PRICE or STARTING_PRICE. */
  pricingType: ListingPricingType | null;
  /** Screen 3 — manual availability status for the listing. */
  availability: ListingAvailability;
  /** Screen 3 — fashion attributes (audience, sizes, fabric, …). */
  attributes: FashionAttributes | null;
  /** Screen 5 — whether price is open to negotiation. */
  negotiable: boolean;
  /** Screen 5 — SERVICE only: FIXED or STARTING_FROM. */
  servicePricingType: ServicePricingType | null;
  /** Screen 6 — location selection method. */
  locationMethod: LocationMethod;
  /** Screen 6 — location data for the listing. */
  location: ListingLocationDraft | null;
  /** Screen 6 — discovery radius in km, null means "Anywhere". */
  discoveryRadiusKm: DiscoveryRadiusKm;
}
