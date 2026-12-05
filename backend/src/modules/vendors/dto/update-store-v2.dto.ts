import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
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
 * Partial update for a specific Store (PATCH /api/vendors/me/stores/:storeId).
 * Extends the original UpdateStoreDto with Phase 1 fields.
 * Only provided fields are applied.
 */
export class UpdateStoreV2Dto {
  @ValidateIf((o: UpdateStoreV2Dto) => o.name !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @trim()
  name?: string;

  /** Vendor-editable slug. Must be unique; triggers slug-history write. */
  @ValidateIf((o: UpdateStoreV2Dto) => o.slug !== undefined)
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug may only contain lowercase letters, digits and hyphens',
  })
  @MaxLength(70)
  slug?: string;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(2000)
  @trim()
  description?: string | null;

  /** Primary category — string to change, null to clear. */
  @IsOptional()
  @emptyToNull()
  @IsString()
  primaryCategoryId?: string | null;

  /** Replace secondary categories entirely. */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  secondaryCategoryIds?: string[];

  /** Replace all business types. */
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

  /** Public contact visibility — verified methods only reach the public
   *  projection when both verified AND enabled here. */
  @IsOptional()
  @IsBoolean()
  contactPhoneVisible?: boolean;

  @IsOptional()
  @IsBoolean()
  contactWhatsappVisible?: boolean;

  @IsOptional()
  @IsBoolean()
  contactEmailVisible?: boolean;

  /** Whether shoppers can start FYND conversations with this store. */
  @IsOptional()
  @IsBoolean()
  messagingEnabled?: boolean;

  @IsOptional()
  @IsEnum(LocationVisibility)
  locationVisibility?: LocationVisibility;

  /** Object = create/replace location; null = remove location. */
  @IsOptional()
  @ValidateNested()
  @Type(() => StoreLocationDto)
  location?: StoreLocationDto | null;
}
