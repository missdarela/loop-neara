import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { PrimaryIntent } from '@prisma/client';

/**
 * POST /auth/google — Google Identity Services credential flow.
 *
 * The frontend sends the raw Google ID token; the backend verifies its
 * signature, issuer and audience (GOOGLE_CLIENT_ID) before trusting any
 * claim. `primaryIntent` is only required to create a NEW account —
 * existing users are authenticated without re-asking their intent.
 */
export class GoogleAuthDto {
  @IsString()
  @IsNotEmpty()
  idToken: string;

  /**
   * Optional: a new Google user still has to answer "What are you here
   * to do?". When omitted for an unknown email the backend returns
   * `requiresIntent: true` instead of an access token, and the caller
   * re-posts the same idToken with the chosen intent.
   */
  @IsOptional()
  @IsEnum(PrimaryIntent)
  primaryIntent?: PrimaryIntent;

  /**
   * Mandatory 18+ self-declaration for NEW Google accounts — must be
   * `true` on the call that creates the user (same rule as email
   * registration). Ignored for existing accounts, which confirm via
   * POST /users/me/age-confirmation if they predate the requirement.
   */
  @IsOptional()
  @IsBoolean()
  ageConfirmed?: boolean;
}
