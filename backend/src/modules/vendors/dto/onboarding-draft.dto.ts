import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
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
import {
  BusinessType,
  ContactVerificationType,
  LocationVisibility,
} from '@prisma/client';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

const emptyToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

/** Location sub-object within the draft payload. */
export class DraftLocationDto {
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
 * PUT /api/vendors/onboarding/draft — save (or update) an in-progress
 * onboarding draft. All fields are optional so the client can persist
 * one step at a time. Validation is applied on completion, not here.
 */
export class SaveDraftDto {
  /** Which step the vendor has reached (1-based). */
  @IsOptional()
  @IsInt()
  @Min(1)
  currentStep?: number;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(100)
  @trim()
  storeName?: string | null;

  /**
   * Desired slug — validated for format only here; uniqueness is checked
   * on completion so the vendor gets instant feedback on the form.
   */
  @IsOptional()
  @emptyToNull()
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug may only contain lowercase letters, digits and hyphens',
  })
  @MaxLength(70)
  slug?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(2000)
  @trim()
  description?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(BusinessType, { each: true })
  businessTypes?: BusinessType[];

  @IsOptional()
  @emptyToNull()
  @IsString()
  primaryCategoryId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  secondaryCategoryIds?: string[];

  @IsOptional()
  @IsEnum(LocationVisibility)
  locationVisibility?: LocationVisibility;

  @IsOptional()
  @ValidateNested()
  @Type(() => DraftLocationDto)
  locationData?: DraftLocationDto | null;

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
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(500)
  coverageRadiusKm?: number | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  coverageNamedAreas?: string[];

  /** Set to true when the vendor accepts the platform terms. */
  @IsOptional()
  @IsBoolean()
  termsAccepted?: boolean;
}

/**
 * POST /api/vendors/onboarding/draft/complete — submit the draft for
 * final validation and atomic Vendor + Store creation.
 */
export class CompleteDraftDto {
  /** Must be true; explicitly confirms the vendor accepts the terms. */
  @IsBoolean()
  termsAccepted: boolean;
}

/**
 * POST /api/vendors/me/stores/:storeId/verify/request — request a
 * verification token to be delivered to a contact method.
 */
export class RequestVerificationDto {
  @IsEnum(ContactVerificationType)
  type: ContactVerificationType;
}

/**
 * POST /api/vendors/me/stores/:storeId/verify/confirm — confirm the
 * token that was delivered to the contact method.
 */
export class ConfirmVerificationDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}
