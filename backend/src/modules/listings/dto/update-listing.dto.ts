import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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
  ListingMode,
  ListingOfferType,
  ListingPricingType,
  ListingStatus,
  ListingType,
  ServicePricingType,
} from '@prisma/client';
import { ListingLocationDto } from './create-listing.dto';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

const emptyToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

/**
 * Payload for PATCH /api/listings/:id — every field optional.
 * Cross-field invariants (condition vs type, category vs type,
 * publish requirements) are enforced in the service against the
 * post-update state.
 */
export class UpdateListingDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @trim()
  title?: string;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(5000)
  @trim()
  description?: string | null;

  @IsOptional()
  @IsEnum(ListingType)
  type?: ListingType;

  @IsOptional()
  @emptyToNull()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'price must have at most 2 decimal places' })
  @Min(0)
  @Max(9999999999.99)
  price?: number | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @Matches(/^[A-Za-z]{3}$/, { message: 'currency must be a 3-letter code (e.g. NGN)' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  currency?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsEnum(ListingCondition)
  condition?: ListingCondition | null;

  /** PRODUCT + PRE_OWNED only — optional garment grade. */
  @IsOptional()
  @emptyToNull()
  @IsEnum(GarmentCondition)
  garmentCondition?: GarmentCondition | null;

  /** PRODUCT only — fashion offer type (READY_TO_WEAR/MADE_TO_FIT/FABRIC/CUSTOM_DESIGN). */
  @IsOptional()
  @emptyToNull()
  @IsEnum(ListingOfferType)
  offerType?: ListingOfferType | null;

  /** PRODUCT only — FIXED_PRICE or STARTING_PRICE. */
  @IsOptional()
  @emptyToNull()
  @IsEnum(ListingPricingType)
  pricingType?: ListingPricingType | null;

  /** Manual availability — per listing, vendor controlled. */
  @IsOptional()
  @IsEnum(ListingAvailability)
  availability?: ListingAvailability;

  /**
   * Structured fashion attributes — pass null to clear. Whitelisted
   * and validated in the service before persisting.
   */
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown> | null;

  @IsOptional()
  @IsBoolean()
  negotiable?: boolean;

  @IsOptional()
  @emptyToNull()
  @IsEnum(ServicePricingType)
  servicePricingType?: ServicePricingType | null;

  /**
   * PRODUCT only — SALE or RENT. Re-validated against the listing's
   * (possibly updated) category allowsRent capability.
   */
  @IsOptional()
  @IsEnum(ListingMode)
  listingMode?: ListingMode;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  categoryId?: string;

  /** Pass null to remove the listing's location entirely. */
  @IsOptional()
  @ValidateNested()
  @Type(() => ListingLocationDto)
  location?: ListingLocationDto | null;

  /**
   * Status transitions — DRAFT → PUBLISHED runs the full publish
   * validation (video, location, condition for products, ...).
   */
  @IsOptional()
  @IsEnum(ListingStatus)
  status?: ListingStatus;

  /**
   * Desired video order — the ids of every video on the listing, first
   * entry becomes the primary/cover video. Stored as Video.sortOrder.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  videoOrder?: string[];

  /**
   * Desired image order — the ids of every image on the listing, first
   * entry becomes the cover image. Stored as Image.sortOrder.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  imageOrder?: string[];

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
}
