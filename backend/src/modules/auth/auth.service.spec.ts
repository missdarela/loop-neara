import { UnauthorizedException } from '@nestjs/common';
import { Prisma, PrimaryIntent } from '@prisma/client';

// @nestjs/jwt ships ESM-only — Jest's CJS runtime can't require it, and
// the service under test only needs JwtService's shape (sign()).
jest.mock('@nestjs/jwt', () => ({
  JwtService: class {},
}));

import { AuthService } from './auth.service';

/**
 * AuthService.googleAuth tests.
 *
 * The Google OAuth2Client is replaced per test: `useGooglePayload(p)`
 * makes verifyIdToken resolve with payload `p`; `useGoogleError()` makes
 * it throw — which the service maps to the generic 401 regardless of
 * whether the token was malformed, expired, or issued for another
 * client ID. The real guard checks (GOOGLE_CLIENT_ID configured,
 * audience passed to verifyIdToken, email_verified === true) still run.
 */

const CLIENT_ID = 'test-google-client-id';

const prisma = {
  user: {
    findUnique: jest.fn(),
    create: jest.fn(),
  },
};
const jwtService = { sign: jest.fn().mockReturnValue('loop-neara.jwt') };
const configService = {
  get: jest.fn((key: string) =>
    key === 'GOOGLE_CLIENT_ID' ? CLIENT_ID : undefined,
  ),
};

const service = new AuthService(
  prisma as never,
  jwtService as never,
  configService as never,
);

const verifyIdToken = jest.fn();

/** Swap the lazily-constructed OAuth2Client for a mock before each test. */
function useGooglePayload(payload: object) {
  verifyIdToken.mockResolvedValue({ getPayload: () => payload });
  (service as unknown as { googleClient: unknown }).googleClient = {
    verifyIdToken,
  };
}
function useGoogleError() {
  verifyIdToken.mockRejectedValue(new Error('invalid token'));
  (service as unknown as { googleClient: unknown }).googleClient = {
    verifyIdToken,
  };
}

const VERIFIED_PAYLOAD = {
  email: 'ada@example.com',
  email_verified: true,
  given_name: 'Ada',
  family_name: 'Lovelace',
  name: 'Ada Lovelace',
  picture: 'https://lh3.googleusercontent.com/pic.jpg',
};

function existingUser(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'user-1',
    email: 'ada@example.com',
    username: null,
    firstName: 'Existing',
    lastName: 'Name',
    displayName: 'Ada N.',
    avatarUrl: 'https://cdn.example.com/custom.png',
    avatarPublicId: 'avatars/custom',
    bio: null,
    passwordHash: 'hashed-password',
    primaryIntent: PrimaryIntent.SELLER,
    vendor: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function createdUser(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'user-new',
    email: 'ada@example.com',
    username: null,
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: 'Ada Lovelace',
    avatarUrl: 'https://lh3.googleusercontent.com/pic.jpg',
    primaryIntent: PrimaryIntent.SHOPPER,
    createdAt: new Date(),
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('googleAuth — token verification', () => {
  it('rejects invalid/expired/forged tokens with a generic 401', async () => {
    useGoogleError();
    await expect(
      service.googleAuth({ idToken: 'bogus' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects when GOOGLE_CLIENT_ID is not configured', async () => {
    configService.get.mockReturnValueOnce(undefined);
    (service as unknown as { googleClient: unknown }).googleClient = null;
    await expect(
      service.googleAuth({ idToken: 'any' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it('passes the configured client ID as the required audience', async () => {
    useGooglePayload(VERIFIED_PAYLOAD);
    prisma.user.findUnique.mockResolvedValue(null);
    await service.googleAuth({ idToken: 'tok' });
    expect(verifyIdToken).toHaveBeenCalledWith({
      idToken: 'tok',
      audience: CLIENT_ID,
    });
  });

  it('rejects unverified Google emails', async () => {
    useGooglePayload({ ...VERIFIED_PAYLOAD, email_verified: false });
    await expect(
      service.googleAuth({ idToken: 'tok' }),
    ).rejects.toThrow(/verified email/);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects payloads with no email claim', async () => {
    useGooglePayload({ ...VERIFIED_PAYLOAD, email: undefined });
    await expect(
      service.googleAuth({ idToken: 'tok' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('googleAuth — existing accounts', () => {
  it('authenticates the existing user and never creates a duplicate', async () => {
    useGooglePayload(VERIFIED_PAYLOAD);
    const user = existingUser();
    prisma.user.findUnique.mockResolvedValue(user);

    const result = await service.googleAuth({ idToken: 'tok' });

    expect(result).toMatchObject({
      accessToken: 'loop-neara.jwt',
      isNewUser: false,
    });
    expect(result).not.toHaveProperty('requiresIntent');
    // Existing profile data is returned untouched — no create/update ran.
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect((result as { user: { displayName: string } }).user.displayName).toBe(
      'Ada N.',
    );
    // The issued JWT targets the existing user id.
    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: 'user-1',
      email: 'ada@example.com',
    });
  });

  it('keeps a password account usable — Google login ignores passwordHash', async () => {
    useGooglePayload(VERIFIED_PAYLOAD);
    prisma.user.findUnique.mockResolvedValue(existingUser());
    const result = await service.googleAuth({ idToken: 'tok' });
    expect(result).toMatchObject({ isNewUser: false });
    // passwordHash is never exposed in the public user payload.
    expect(JSON.stringify(result)).not.toContain('hashed-password');
  });

  it('ignores a supplied primaryIntent for existing users', async () => {
    useGooglePayload(VERIFIED_PAYLOAD);
    prisma.user.findUnique.mockResolvedValue(
      existingUser({ primaryIntent: PrimaryIntent.SELLER }),
    );
    const result = await service.googleAuth({
      idToken: 'tok',
      primaryIntent: PrimaryIntent.SHOPPER,
    });
    expect(
      (result as { user: { primaryIntent: string } }).user.primaryIntent,
    ).toBe(PrimaryIntent.SELLER);
  });
});

describe('googleAuth — new accounts', () => {
  beforeEach(() => {
    useGooglePayload(VERIFIED_PAYLOAD);
    prisma.user.findUnique.mockResolvedValue(null);
  });

  it('returns requiresIntent instead of creating a user without an intent', async () => {
    const result = await service.googleAuth({ idToken: 'tok' });
    expect(result).toEqual({
      requiresIntent: true,
      email: 'ada@example.com',
      displayName: 'Ada Lovelace',
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it('creates a SHOPPER with Google profile data and a LOOP NEARA JWT', async () => {
    prisma.user.create.mockResolvedValue(createdUser());
    const result = await service.googleAuth({
      idToken: 'tok',
      primaryIntent: PrimaryIntent.SHOPPER,
    });

    expect(result).toMatchObject({ isNewUser: true, accessToken: 'loop-neara.jwt' });
    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      email: 'ada@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      displayName: 'Ada Lovelace',
      avatarUrl: 'https://lh3.googleusercontent.com/pic.jpg',
      primaryIntent: PrimaryIntent.SHOPPER,
      passwordHash: null,
    });
  });

  it('creates a SELLER account (vendor onboarding stays in /sell)', async () => {
    prisma.user.create.mockResolvedValue(
      createdUser({ primaryIntent: PrimaryIntent.SELLER }),
    );
    const result = await service.googleAuth({
      idToken: 'tok',
      primaryIntent: PrimaryIntent.SELLER,
    });
    expect(result).toMatchObject({ isNewUser: true });
    expect(prisma.user.create.mock.calls[0][0].data.primaryIntent).toBe(
      PrimaryIntent.SELLER,
    );
  });

  it('derives names from displayName when given/family are missing', async () => {
    useGooglePayload({
      ...VERIFIED_PAYLOAD,
      given_name: undefined,
      family_name: undefined,
      name: 'Ada Byron King',
    });
    prisma.user.create.mockResolvedValue(createdUser());
    await service.googleAuth({ idToken: 'tok', primaryIntent: 'SHOPPER' });
    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data.firstName).toBe('Ada');
    expect(data.lastName).toBe('Byron King');
  });

  it('falls back to the email local part when no names are provided', async () => {
    useGooglePayload({
      email: 'quietuser@example.com',
      email_verified: true,
    });
    prisma.user.create.mockResolvedValue(createdUser());
    await service.googleAuth({ idToken: 'tok', primaryIntent: 'SHOPPER' });
    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data.firstName).toBe('quietuser');
    expect(data.lastName).toBe('');
  });

  it('lowercases the Google email before lookup and create', async () => {
    useGooglePayload({ ...VERIFIED_PAYLOAD, email: 'Ada@Example.COM' });
    prisma.user.create.mockResolvedValue(createdUser());
    await service.googleAuth({ idToken: 'tok', primaryIntent: 'SHOPPER' });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'ada@example.com' },
    });
    expect(prisma.user.create.mock.calls[0][0].data.email).toBe(
      'ada@example.com',
    );
  });

  it('authenticates the winner of a concurrent first-signin race (P2002)', async () => {
    const winner = existingUser();
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: '6.19.3',
      }),
    );
    prisma.user.findUnique
      .mockResolvedValueOnce(null) // pre-create lookup
      .mockResolvedValueOnce(winner); // post-race re-fetch

    const result = await service.googleAuth({
      idToken: 'tok',
      primaryIntent: PrimaryIntent.SHOPPER,
    });
    expect(result).toMatchObject({ isNewUser: false });
    expect((result as { user: { id: string } }).user.id).toBe('user-1');
  });
});
