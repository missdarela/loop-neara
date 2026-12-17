import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  GarmentCondition,
  ListingAvailability,
  ListingCondition,
  ListingMediaMode,
  ListingMode,
  ListingOfferType,
  ListingPricingType,
  ListingType,
  ServicePricingType,
} from '@prisma/client';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Map empty strings to null so clients can clear nullable fields. */
const emptyToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

/**
 * Optional listing location. Coordinates are validated to geographic
 * bounds so the row is usable for future radius queries.
 */
export class ListingLocationDto {
  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(200)
  @trim()
  addressLine?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(100)
  @trim()
  city?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(100)
  @trim()
  state?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(100)
  @trim()
  country?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(20)
  @trim()
  postalCode?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}

/**
 * Payload for POST /api/listings — always creates a DRAFT.
 * Media is uploaded afterwards (the Cloudinary folder is keyed by
 * listing id), then the draft is published via PATCH status.
 *
 * type=PRODUCT may carry `condition`; type=SERVICE must not.
 */
export class CreateListingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @trim()
  title: string;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(5000)
  @trim()
  description?: string | null;

  @IsEnum(ListingType)
  type: ListingType;

  /** Optional — null represents POA / negotiable. */
  @IsOptional()
  @emptyToNull()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'price must have at most 2 decimal places' })
  @Min(0)
  @Max(9999999999.99)
  price?: number | null;

  /** ISO-4217 style 3-letter code; defaults to NGN in the schema/service. */
  @IsOptional()
  @emptyToNull()
  @IsString()
  @Matches(/^[A-Za-z]{3}$/, { message: 'currency must be a 3-letter code (e.g. NGN)' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  currency?: string | null;

  /** PRODUCT only — the service rejects it for SERVICE listings. */
  @IsOptional()
  @emptyToNull()
  @IsEnum(ListingCondition)
  condition?: ListingCondition | null;

  /**
   * PRODUCT only, PRE_OWNED only — optional garment grade
   * (LIKE_NEW / GOOD / FAIR). Ignored for NEW products.
   */
  @IsOptional()
  @emptyToNull()
  @IsEnum(GarmentCondition)
  garmentCondition?: GarmentCondition | null;

  /** PRODUCT only — fashion offer type. Required to publish. */
  @IsOptional()
  @emptyToNull()
  @IsEnum(ListingOfferType)
  offerType?: ListingOfferType | null;

  /**
   * PRODUCT only — FIXED_PRICE (the listed amount is the price) or
   * STARTING_PRICE (the listed amount is the minimum starting cost).
   * Required to publish a PRODUCT listing.
   */
  @IsOptional()
  @emptyToNull()
  @IsEnum(ListingPricingType)
  pricingType?: ListingPricingType | null;

  /** Whether the price is open to negotiation. Defaults to false. */
  @IsOptional()
  @IsBoolean()
  negotiable?: boolean;

  /** SERVICE only — how the vendor charges (FIXED or STARTING_FROM). */
  @IsOptional()
  @emptyToNull()
  @IsEnum(ServicePricingType)
  servicePricingType?: ServicePricingType | null;

  /**
   * Manual availability — the vendor controls it per listing; nothing
   * decrements it automatically. Defaults to AVAILABLE.
   */
  @IsOptional()
  @IsEnum(ListingAvailability)
  availability?: ListingAvailability;

  /**
   * Structured fashion attributes — audience, sizes, colours, materials,
   * fabric unit pricing, made-to-fit arrangement, service turnaround.
   * Whitelisted and validated in the service before persisting.
   */
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown> | null;

  /**
   * PRODUCT only — SALE (default) or RENT. RENT requires a category
   * with allowsRent=true; the service rejects unsupported combinations.
   */
  @IsOptional()
  @IsEnum(ListingMode)
  listingMode?: ListingMode;

  /** Must reference an existing Category whose type matches `type`. */
  @IsString()
  @IsNotEmpty()
  categoryId: string;

  /**
   * Optional store the listing belongs to — must be one of the caller's
   * ACTIVE stores. Omitted → the vendor's earliest ACTIVE store.
   */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  storeId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ListingLocationDto)
  location?: ListingLocationDto;

  /**
   * Discovery radius in km — how far from the listing location it should appear.
   * null means "Anywhere" (no radius limit). Valid values: 1, 5, 10, 25, 50, or null.
   */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(50)
  discoveryRadiusKm?: number | null;

  /**
   * Media format — VIDEO (1–3 videos, no images) or IMAGE (2–10 images,
   * no videos). Defaults to VIDEO when omitted for backward compatibility.
   */
  @IsOptional()
  @IsEnum(ListingMediaMode)
  mediaMode?: ListingMediaMode;
}
