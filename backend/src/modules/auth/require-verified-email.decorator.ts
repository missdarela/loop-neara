import { SetMetadata } from '@nestjs/common';

/**
 * Marks a JWT-guarded route as requiring a verified account email.
 * JwtAuthGuard rejects users whose emailVerifiedAt is null with 403
 * EMAIL_VERIFICATION_REQUIRED — applied to publishing surfaces
 * (store creation, listings, creator content). Browsing, messaging
 * preparation and account self-service stay available unverified.
 */
export const REQUIRE_VERIFIED_EMAIL = 'requireVerifiedEmail';

export const RequireVerifiedEmail = () =>
  SetMetadata(REQUIRE_VERIFIED_EMAIL, true);
