import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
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
 * Optional store location captured during onboarding/updates.
 * Coordinates are optional but validated to geographic bounds.
 */
export class StoreLocationDto {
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
  neighbourhood?: string | null;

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
 * Payload for POST /api/vendors — turns the authenticated user into a
 * vendor and creates their store in a single transaction.
 * Only `storeName` is required for MVP.
 */
export class BecomeVendorDto {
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

  /** Must reference an existing Category; verified in the service. */
  @IsOptional()
  @emptyToNull()
  @IsString()
  categoryId?: string | null;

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
  @ValidateNested()
  @Type(() => StoreLocationDto)
  location?: StoreLocationDto;
}
