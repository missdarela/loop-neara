import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  USERNAME_PATTERN,
  USERNAME_RULE_MESSAGE,
} from '../../../common/username';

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
 * `bio` accepts null (or "") to clear the field; `firstName`/`lastName`
 * are required columns, so null is rejected. `username` is the global
 * account handle — it can be changed to a new valid value but never
 * cleared (every account keeps exactly one username).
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

  // Transforms run in order: trim → lowercase. Empty fails the pattern —
  // usernames cannot be cleared (post-login setup covers the null case).
  // @ValidateIf (not @IsOptional) so an explicit null fails @IsString —
  // a cleared username would otherwise slip through to the service.
  @ValidateIf((o: UpdateProfileDto) => o.username !== undefined)
  @trim()
  @toLower()
  @IsString()
  @Matches(USERNAME_PATTERN, { message: USERNAME_RULE_MESSAGE })
  username?: string;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(500)
  @trim()
  bio?: string | null;
}
