// @nestjs/passport ships ESM-only — Jest's CJS runtime can't require
// it. The guard under test only needs AuthGuard's shape (a base class).
jest.mock('@nestjs/passport', () => ({
  // AuthGuard is a factory returning a base class.
  AuthGuard: () => class {},
}));

import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { SKIP_AGE_CONFIRMATION } from './skip-age-confirmation.decorator';
import { REQUIRE_VERIFIED_EMAIL } from './require-verified-email.decorator';
import type { AuthenticatedUser } from './jwt.strategy';

/**
 * JwtAuthGuard.handleRequest — the 18+ age gate and the verified-email
 * publishing gate. The JWT strategy has already verified the token;
 * these layers block authenticated users who haven't recorded the age
 * declaration (except @SkipAgeConfirmation routes) and users without a
 * verified email on @RequireVerifiedEmail publishing routes.
 */

function context(): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

function makeGuard(metadata: {
  skipAge?: boolean;
  requireVerifiedEmail?: boolean;
}) {
  const reflector = {
    getAllAndOverride: jest.fn((key: string) => {
      if (key === SKIP_AGE_CONFIRMATION) return metadata.skipAge ?? false;
      if (key === REQUIRE_VERIFIED_EMAIL)
        return metadata.requireVerifiedEmail ?? false;
      return false;
    }),
  } as unknown as Reflector;
  return new JwtAuthGuard(reflector);
}

const baseUser = {
  id: 'u1',
  email: 'a@b.c',
  ageConfirmedAt: new Date(),
  emailVerifiedAt: new Date(),
} as AuthenticatedUser;

const unconfirmedAge = {
  ...baseUser,
  id: 'u2',
  ageConfirmedAt: null,
} as AuthenticatedUser;

const unverifiedEmail = {
  ...baseUser,
  id: 'u3',
  emailVerifiedAt: null,
} as AuthenticatedUser;

describe('JwtAuthGuard — age confirmation gate', () => {
  it('passes a confirmed user through', () => {
    const guard = makeGuard({});
    const user = guard.handleRequest(null, baseUser, null, context());
    expect(user).toBe(baseUser);
  });

  it('rejects an unconfirmed user with AGE_CONFIRMATION_REQUIRED', () => {
    const guard = makeGuard({});
    try {
      guard.handleRequest(null, unconfirmedAge, null, context());
      fail('expected ForbiddenException');
    } catch (e) {
      expect(e).toBeInstanceOf(ForbiddenException);
      const response = (e as ForbiddenException).getResponse() as {
        code?: string;
      };
      expect(response.code).toBe('AGE_CONFIRMATION_REQUIRED');
    }
  });

  it('lets an unconfirmed user through on @SkipAgeConfirmation routes', () => {
    const guard = makeGuard({ skipAge: true });
    const user = guard.handleRequest(
      null,
      unconfirmedAge,
      null,
      context(),
    );
    expect(user).toBe(unconfirmedAge);
  });

  it('still rejects missing/invalid tokens with 401 before the age check', () => {
    const guard = makeGuard({});
    expect(() =>
      guard.handleRequest(null, false, null, context()),
    ).toThrow(UnauthorizedException);
  });
});

describe('JwtAuthGuard — verified-email publishing gate', () => {
  it('passes a verified user on a @RequireVerifiedEmail route', () => {
    const guard = makeGuard({ requireVerifiedEmail: true });
    const user = guard.handleRequest(null, baseUser, null, context());
    expect(user).toBe(baseUser);
  });

  it('rejects an unverified user with EMAIL_VERIFICATION_REQUIRED', () => {
    const guard = makeGuard({ requireVerifiedEmail: true });
    try {
      guard.handleRequest(null, unverifiedEmail, null, context());
      fail('expected ForbiddenException');
    } catch (e) {
      expect(e).toBeInstanceOf(ForbiddenException);
      const response = (e as ForbiddenException).getResponse() as {
        code?: string;
      };
      expect(response.code).toBe('EMAIL_VERIFICATION_REQUIRED');
    }
  });

  it('does not gate unverified users on ordinary routes', () => {
    const guard = makeGuard({});
    const user = guard.handleRequest(null, unverifiedEmail, null, context());
    expect(user).toBe(unverifiedEmail);
  });

  it('checks age first — an undeclared unverified user gets the age error', () => {
    const guard = makeGuard({ requireVerifiedEmail: true });
    const both = {
      ...unconfirmedAge,
      emailVerifiedAt: null,
    } as AuthenticatedUser;
    try {
      guard.handleRequest(null, both, null, context());
      fail('expected ForbiddenException');
    } catch (e) {
      const response = (e as ForbiddenException).getResponse() as {
        code?: string;
      };
      expect(response.code).toBe('AGE_CONFIRMATION_REQUIRED');
    }
  });
});
