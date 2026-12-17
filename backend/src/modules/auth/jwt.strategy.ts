import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { PrimaryIntent } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';

export interface JwtPayload {
  /** User id */
  sub: string;
  email: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  username: string | null;
  firstName: string;
  lastName: string;
  displayName: string | null;
  avatarUrl: string | null;
  primaryIntent: PrimaryIntent;
  ageConfirmedAt: Date | null;
  /** Null until the account email is verified (link or Google claim). */
  emailVerifiedAt: Date | null;
  /**
   * Set while an admin suspension is active. The strategy still
   * authenticates the user — guards decide whether suspended accounts
   * may proceed (JwtAuthGuard blocks them unless the route is marked
   * @AllowSuspendedUser, e.g. the appeals endpoints).
   */
  suspendedAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is not set');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  /**
   * Runs after the token's signature/expiry are verified.
   * The return value lands on request.user for guarded routes.
   */
  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        username: true,
        firstName: true,
        lastName: true,
        displayName: true,
        avatarUrl: true,
        primaryIntent: true,
        ageConfirmedAt: true,
        emailVerifiedAt: true,
        deletedAt: true,
        suspendedAt: true,
        createdAt: true,
      },
    });
    if (!user || user.deletedAt) {
      // Covers both a missing user and an anonymised (deleted) account —
      // outstanding JWTs are rejected immediately because the strategy
      // re-reads the user on every request.
      throw new UnauthorizedException('User no longer exists');
    }
    const { deletedAt: _deletedAt, ...authenticated } = user;
    return authenticated;
  }
}
