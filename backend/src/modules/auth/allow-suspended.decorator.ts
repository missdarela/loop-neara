import { SetMetadata } from '@nestjs/common';

export const ALLOW_SUSPENDED_KEY = 'fynd:allowSuspendedUser';

/**
 * Marks a route (or controller) as reachable by suspended accounts.
 * JwtAuthGuard rejects suspended users on every guarded route EXCEPT
 * those carrying this decorator — used by the appeals endpoints so a
 * suspended user can still file and track an appeal.
 */
export const AllowSuspendedUser = () =>
  SetMetadata(ALLOW_SUSPENDED_KEY, true);
