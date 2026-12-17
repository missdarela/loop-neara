// @nestjs/passport is ESM-only and cannot be required in this Jest
// environment — stub AuthGuard so the guard classes can be exercised.
jest.mock('@nestjs/passport', () => ({
  AuthGuard: () => class {},
}));

import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { AdminGuard } from './admin.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { AuthenticatedUser } from './jwt.strategy';

const ctx = {
  getHandler: () => ({}),
  getClass: () => ({}),
} as unknown as ExecutionContext;

const reflector = {
  getAllAndOverride: jest.fn(
    (): boolean | undefined => undefined,
  ),
};

const baseUser: AuthenticatedUser = {
  id: 'u-1',
  email: 'user@example.com',
  username: 'user',
  firstName: 'Test',
  lastName: 'User',
  displayName: null,
  avatarUrl: null,
  primaryIntent: 'SHOPPER' as never,
  ageConfirmedAt: new Date(),
  emailVerifiedAt: new Date(),
  suspendedAt: null,
  createdAt: new Date(),
};

const jwtGuard = () => new JwtAuthGuard(reflector as never);
const adminGuard = () =>
  new AdminGuard({ get: () => 'admin@example.com' } as never);

beforeEach(() => jest.clearAllMocks());

describe('JwtAuthGuard suspension enforcement', () => {
  it('rejects a suspended user on a normal guarded route', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const suspended = { ...baseUser, suspendedAt: new Date() };
    expect(() => jwtGuard().handleRequest(null, suspended, null, ctx)).toThrow(
      UnauthorizedException,
    );
  });

  it('allows a suspended user on an @AllowSuspendedUser route', () => {
    // First call resolves ALLOW_SUSPENDED_KEY → true; later calls
    // (age/email checks) resolve undefined.
    reflector.getAllAndOverride
      .mockReturnValueOnce(true)
      .mockReturnValue(undefined);
    const suspended = { ...baseUser, suspendedAt: new Date() };
    const result = jwtGuard().handleRequest(null, suspended, null, ctx);
    expect(result).toBe(suspended);
  });

  it('passes an unsuspended user', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(jwtGuard().handleRequest(null, baseUser, null, ctx)).toBe(baseUser);
  });
});

describe('AdminGuard suspension enforcement', () => {
  it('rejects a suspended admin even with a valid allowlisted email', () => {
    const suspendedAdmin = {
      ...baseUser,
      email: 'admin@example.com',
      suspendedAt: new Date(),
    };
    expect(() =>
      adminGuard().handleRequest(null, suspendedAdmin),
    ).toThrow(UnauthorizedException);
  });

  it('passes an unsuspended allowlisted admin', () => {
    const admin = { ...baseUser, email: 'admin@example.com' };
    expect(adminGuard().handleRequest(null, admin)).toBe(admin);
  });
});
