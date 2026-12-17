import { SetMetadata } from '@nestjs/common';

/**
 * Marks a JWT-guarded route as reachable BEFORE the 18+ age
 * declaration is confirmed. Used only where the client must be able
 * to read its own state or record the declaration itself (e.g.
 * GET /auth/me, GET /users/me, POST /users/me/age-confirmation) and
 * for account deletion, which must stay available so erasure rights
 * are never blocked by the gate.
 */
export const SKIP_AGE_CONFIRMATION = 'skipAgeConfirmation';

export const SkipAgeConfirmation = () =>
  SetMetadata(SKIP_AGE_CONFIRMATION, true);
