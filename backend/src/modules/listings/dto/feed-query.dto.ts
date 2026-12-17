import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ListingCondition, ListingMode, ListingType } from '@prisma/client';

/**
 * GET /listings/feed query params. All optional — an empty query returns
 * the newest published listings. lat/lng/radiusKm must be supplied
 * together (enforced in the service): they form the shopper's geo intent.
 */
export class FeedQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsEnum(ListingType)
  type?: ListingType;

  /**
   * PRODUCT transaction mode — SALE or RENT. Only meaningful for
   * PRODUCT listings (SERVICE rows always carry the SALE default);
   * combine with type=PRODUCT for precise filtering.
   */
  @IsOptional()
  @IsEnum(ListingMode)
  listingMode?: ListingMode;

  /**
   * Product condition filter — NEW or PRE_OWNED for the thrift
   * collection. Only meaningful for PRODUCT listings (SERVICE rows
   * carry a null condition and are excluded when this is set).
   */
  @IsOptional()
  @IsEnum(ListingCondition)
  condition?: ListingCondition;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsLongitude()
  lng?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(500)
  radiusKm?: number;

  /**
   * Comma-separated state names (e.g. "Delta,Rivers,Edo") — the
   * state-level Nearby mode. Matches Location.state exactly
   * (MySQL collation makes it case-insensitive). Mutually exclusive
   * with the lat/lng/radiusKm window — services reject a mix.
   */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  states?: string;

  /**
   * Result ordering. `recommended`/`newest` use the (createdAt,id)
   * cursor; `price_*` and `nearest` extend the cursor with the sort
   * key. `nearest` requires the geo window.
   */
  @IsOptional()
  @IsIn(['recommended', 'newest', 'nearest', 'price_asc', 'price_desc'])
  sort?: 'recommended' | 'newest' | 'nearest' | 'price_asc' | 'price_desc';
}
