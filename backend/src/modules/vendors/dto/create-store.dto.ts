import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { BusinessType, LocationVisibility } from '@prisma/client';
import { StoreLocationDto } from './become-vendor.dto';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

const emptyToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

/**
 * Payload for POST /api/vendors/me/stores — creates an additional Store
 * for an existing Vendor. All contact + category fields are optional at
 * creation; activation requirements are enforced later.
 */
export class CreateStoreDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @trim()
  storeName: string;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(2000)
  @trim()
  description?: string | null;

  /** Primary category — must reference an existing Category. */
  @IsOptional()
  @emptyToNull()
  @IsString()
  primaryCategoryId?: string | null;

  /** Secondary categories — must all reference existing Categories. */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  secondaryCategoryIds?: string[];

  /** Business types — one or more of PHYSICAL, ONLINE, HOME_BASED. */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(BusinessType, { each: true })
  businessTypes?: BusinessType[];

  @IsOptional()
  @emptyToNull()
  @IsEmail()
  @trim()
  contactEmail?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @Matches(/^\+?[0-9\s\-().]{7,20}$/, {
    message: 'contactPhone must be a valid phone number',
  })
  @trim()
  contactPhone?: string | null;

  @IsOptional()
  @IsBoolean()
  deliveryAvailable?: boolean;

  @IsOptional()
  @IsBoolean()
  pickupAvailable?: boolean;

  @IsOptional()
  @IsEnum(LocationVisibility)
  locationVisibility?: LocationVisibility;

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreLocationDto)
  location?: StoreLocationDto;
}

/**
 * Payload for PUT /api/vendors/me/stores/:storeId/coverage.
 * Supports radius-based, named-area, or combined service coverage.
 */
export class SetServiceCoverageDto {
  /** Radius in km from the store location. null = no radius constraint. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(500)
  radiusKm?: number | null;

  /** Named cities / regions the service covers. */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  namedAreas?: string[];
}
