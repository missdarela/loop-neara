import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import {
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import { verify } from 'jsonwebtoken';
import type { JwtPayload } from '../modules/auth/jwt.strategy';

/**
 * Global rate limiter keyed on the caller's identity:
 *  - Authenticated requests → `user:{sub}` (verified JWT). Each account
 *    gets its own bucket, so users sharing one NAT IP are not lumped
 *    together.
 *  - Anonymous/forged/expired tokens → `ip:{req.ip}`.
 *
 * The token is verified (not just decoded) so a spoofed `sub` cannot
 * mint a fresh bucket on public endpoints.
 *
 * NOTE: req.ip reflects the direct peer unless Express `trust proxy`
 * is enabled — if the API is deployed behind a reverse proxy, set
 * `trust proxy` in main.ts so per-IP buckets see real client IPs.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  constructor(
    options: ThrottlerModuleOptions,
    storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly config: ConfigService,
  ) {
    super(options, storageService, reflector);
  }

  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const userId = this.userIdFromRequest(req);
    if (userId) return `user:${userId}`;
    return `ip:${typeof req.ip === 'string' ? req.ip : 'unknown'}`;
  }

  private userIdFromRequest(req: Record<string, unknown>): string | null {
    const headers = req.headers as Record<string, string | undefined> | undefined;
    const header = headers?.authorization;
    if (!header?.startsWith('Bearer ')) return null;
    const secret = this.config.get<string>('JWT_SECRET');
    if (!secret) return null;
    try {
      const payload = verify(header.slice(7), secret) as JwtPayload;
      return typeof payload?.sub === 'string' ? payload.sub : null;
    } catch {
      return null; // invalid/expired — falls back to the IP bucket
    }
  }
}
