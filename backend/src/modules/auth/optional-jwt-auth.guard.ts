import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { AuthenticatedUser } from './jwt.strategy';

/**
 * JWT-optional variant of JwtAuthGuard: a valid Bearer token populates
 * request.user; a missing/invalid/expired token simply leaves it
 * undefined instead of rejecting with 401. For public endpoints that
 * personalise their response for signed-in viewers (e.g. "did I like
 * this comment") without requiring authentication.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<T>(err: unknown, user: T): T | undefined {
    if (err || !user) return undefined;
    // Suspended accounts are treated as guests on public surfaces.
    if ((user as unknown as AuthenticatedUser).suspendedAt) return undefined;
    return user;
  }
}
