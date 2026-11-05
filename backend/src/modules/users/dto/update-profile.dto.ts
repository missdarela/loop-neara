import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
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

const toLower = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  );

/**
 * All fields optional — the service only updates what is provided.
 * `username` and `bio` accept null (or "") to clear the field;
 * `firstName`/`lastName` are required columns, so null is rejected.
 */
export class UpdateProfileDto {
  @ValidateIf((o: UpdateProfileDto) => o.firstName !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @trim()
  firstName?: string;

  @ValidateIf((o: UpdateProfileDto) => o.lastName !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @trim()
  lastName?: string;

  // Transforms run in order: trim → lowercase → "" becomes null (clear).
  @IsOptional()
  @trim()
  @toLower()
  @emptyToNull()
  @IsString()
  @Matches(/^[a-z0-9_]{3,20}$/, {
    message:
      'username must be 3-20 characters: lowercase letters, numbers, underscores',
  })
  username?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(500)
  @trim()
  bio?: string | null;
}
