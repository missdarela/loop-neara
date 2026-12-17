import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import type { AuthenticatedUser } from './jwt.strategy';

/**
 * Admin-only guard — JWT auth plus an email allowlist.
 *
 * FYND has no role system yet; admin access is granted by listing
 * comma-separated emails in the ADMIN_EMAILS env var, e.g.
 *   ADMIN_EMAILS=ops@fynd.app,founder@fynd.app
 * Unset/empty means nobody is an admin (fail closed).
 */
@Injectable()
export class AdminGuard extends AuthGuard('jwt') {
  constructor(private readonly config: ConfigService) {
    super();
  }

  handleRequest<TUser = AuthenticatedUser>(
    err: unknown,
    user: AuthenticatedUser | false | null,
  ): TUser {
    if (err || !user) {
      throw err instanceof Error ? err : new UnauthorizedException();
    }
    // A suspended account loses admin access too — no opt-out.
    if (user.suspendedAt) {
      throw new UnauthorizedException('Account suspended');
    }
    const allowed = (this.config.get<string>('ADMIN_EMAILS') ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (!allowed.includes(user.email.toLowerCase())) {
      throw new ForbiddenException('Admin access required');
    }
    return user as TUser;
  }
}
