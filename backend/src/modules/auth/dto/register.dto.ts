import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PrimaryIntent } from '@prisma/client';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export class RegisterDto {
  @IsEmail()
  @trim()
  email: string;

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
}
