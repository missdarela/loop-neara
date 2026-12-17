import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * DELETE /users/me — irreversible account deletion/anonymisation.
 *
 * `confirmEmail` must match the account's current email — the explicit
 * confirmation step. `password` is required ONLY when the account has a
 * password hash (email/password sign-ups); Google-only accounts verify
 * by email match alone.
 */
export class DeleteAccountDto {
  @IsEmail()
  confirmEmail: string;

  @IsOptional()
  @IsString()
  @MaxLength(72)
  password?: string;
}
