import { IsNotEmpty, IsString } from 'class-validator';

/**
 * POST /auth/email-verification/confirm body. The token is the sole
 * credential — no auth required, matching how emailed links work.
 */
export class ConfirmEmailVerificationDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}
