import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ALLOW_SUSPENDED_KEY } from './allow-suspended.decorator';
import { SKIP_AGE_CONFIRMATION } from './skip-age-confirmation.decorator';
import { REQUIRE_VERIFIED_EMAIL } from './require-verified-email.decorator';
import type { AuthenticatedUser } from './jwt.strategy';

/**
 * Protects routes with JWT Bearer authentication.
 * Usage: @UseGuards(JwtAuthGuard) — request.user is the AuthenticatedUser.
 *
 * Also enforces the 18+ age declaration: once authenticated, a user
 * whose account predates the declaration (or never completed it) is
 * rejected with 403 AGE_CONFIRMATION_REQUIRED on every guarded route
 * except those marked @SkipAgeConfirmation(). This makes the gate
 * server-side — bypassing the frontend is not possible.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  handleRequest<TUser = AuthenticatedUser>(
    err: unknown,
    user: TUser | false | null,
    _info: unknown,
    context: ExecutionContext,
  ): TUser {
    if (err || !user) {
      throw err instanceof Error ? err : new UnauthorizedException();
    }

    // Admin suspension — blocks every guarded route except those marked
    // @AllowSuspendedUser (the appeals endpoints). Checked here rather
    // than in the strategy so the opt-out is possible per route.
    const allowSuspended = this.reflector.getAllAndOverride<boolean>(
      ALLOW_SUSPENDED_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (
      (user as unknown as AuthenticatedUser).suspendedAt &&
      !allowSuspended
    ) {
      throw new UnauthorizedException('Account suspended');
    }

    const skip = this.reflector.getAllAndOverride<boolean>(
      SKIP_AGE_CONFIRMATION,
      [context.getHandler(), context.getClass()],
    );
    const ageConfirmedAt = (user as unknown as AuthenticatedUser)
      .ageConfirmedAt;
    if (!skip && !ageConfirmedAt) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Age confirmation is required to continue',
        code: 'AGE_CONFIRMATION_REQUIRED',
      });
    }

    // Publishing surfaces additionally require a verified account email.
    // Checked per-request against the freshly-loaded user, so verifying
    // (or a future email change resetting it) takes effect immediately.
    const requiresVerifiedEmail = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_VERIFIED_EMAIL,
      [context.getHandler(), context.getClass()],
    );
    const emailVerifiedAt = (user as unknown as AuthenticatedUser)
      .emailVerifiedAt;
    if (requiresVerifiedEmail && !emailVerifiedAt) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Please verify your email address to continue',
        code: 'EMAIL_VERIFICATION_REQUIRED',
      });
    }

    return user;
  }
}
