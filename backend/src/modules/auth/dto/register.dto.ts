import { Transform } from 'class-transformer';
import {
  Equals,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PrimaryIntent } from '@prisma/client';
import {
  USERNAME_PATTERN,
  USERNAME_RULE_MESSAGE,
} from '../../../common/username';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

const trimLowercase = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );

export class RegisterDto {
  @IsEmail()
  @trim()
  email: string;

  /**
   * Global username — required at registration, shared across Shopper,
   * Creator and Vendor identities. Stored lowercase; MySQL collation
   * enforces case-insensitive uniqueness.
   */
  @IsString()
  @trimLowercase()
  @Matches(USERNAME_PATTERN, { message: USERNAME_RULE_MESSAGE })
  username: string;

  // bcrypt silently truncates beyond 72 bytes — enforce the limit explicitly
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @trim()
  firstName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @trim()
  lastName: string;

  /**
   * Signup intent — SHOPPER | SELLER. Optional for backward
   * compatibility; the schema defaults omitted values to SHOPPER.
   */
  @IsOptional()
  @IsEnum(PrimaryIntent)
  primaryIntent?: PrimaryIntent;

  /**
   * Mandatory 18+ self-declaration — must be literally `true`. The
   * server stamps ageConfirmedAt/ageDeclarationVersion itself; the
   * client can never supply the timestamp. No DOB is collected.
   */
  @Equals(true, {
    message: 'You must confirm that you are 18 years or older',
  })
  ageConfirmed: boolean;
}
