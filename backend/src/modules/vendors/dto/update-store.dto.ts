import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { StoreLocationDto } from './become-vendor.dto';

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
 * Partial store update — only provided fields are applied.
 * `description`, `contactEmail`, `contactPhone`, `categoryId` and
 * `location` accept null ("" for strings) to clear them.
 * `name` is a required column, so null is rejected.
 */
export class UpdateStoreDto {
  @ValidateIf((o: UpdateStoreDto) => o.name !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @trim()
  name?: string;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(2000)
  @trim()
  description?: string | null;

  /** String = switch category (must exist); null = remove category. */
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

  /** Object = create/replace location; null = remove location. */
  @IsOptional()
  @ValidateNested()
  @Type(() => StoreLocationDto)
  location?: StoreLocationDto | null;
}
