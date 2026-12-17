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
    update: jest.fn(),
  },
};
const jwtService = { sign: jest.fn().mockReturnValue('loop-neara.jwt') };
const configService = {
  get: jest.fn((key: string) =>
    key === 'GOOGLE_CLIENT_ID' ? CLIENT_ID : undefined,
  ),
};
const emailVerification = {
  issueForUser: jest
    .fn()
    .mockResolvedValue({ expiresAt: new Date(), devToken: null }),
};

const service = new AuthService(
  prisma as never,
  jwtService as never,
  configService as never,
  emailVerification as never,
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
  // markEmailVerifiedIfNeeded updates unverified linked accounts —
  // return the merged user so toPublicUser sees a full record.
  prisma.user.update.mockImplementation(async (args: {
    data: Record<string, unknown>;
  }) => ({ ...existingUser(), ...args.data }));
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
    // Existing profile data is returned untouched — no create ran.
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
      ageConfirmed: true,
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
    // The declaration is server-stamped — never client-supplied.
    expect(data.ageConfirmedAt).toBeInstanceOf(Date);
    expect(data.ageDeclarationVersion).toBe('18-plus-v1');
    // Google's verified-email claim was enforced — account starts verified.
    expect(data.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('marks a previously-unverified linked account as verified via Google', async () => {
    useGooglePayload(VERIFIED_PAYLOAD);
    prisma.user.findUnique.mockResolvedValue(
      existingUser({ emailVerifiedAt: null }),
    );
    prisma.user.update.mockImplementation(async (args: {
      data: Record<string, unknown>;
    }) => ({ ...existingUser(), ...args.data }));

    await service.googleAuth({ idToken: 'tok' });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { emailVerifiedAt: expect.any(Date) },
      }),
    );
  });

  it('does not touch emailVerifiedAt when already verified', async () => {
    useGooglePayload(VERIFIED_PAYLOAD);
    prisma.user.findUnique.mockResolvedValue(
      existingUser({ emailVerifiedAt: new Date('2024-01-01') }),
    );

    await service.googleAuth({ idToken: 'tok' });

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('creates a SELLER account (vendor onboarding stays in /sell)', async () => {
    prisma.user.create.mockResolvedValue(
      createdUser({ primaryIntent: PrimaryIntent.SELLER }),
    );
    const result = await service.googleAuth({
      idToken: 'tok',
      primaryIntent: PrimaryIntent.SELLER,
      ageConfirmed: true,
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
    await service.googleAuth({ idToken: 'tok', primaryIntent: 'SHOPPER', ageConfirmed: true });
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
    await service.googleAuth({ idToken: 'tok', primaryIntent: 'SHOPPER', ageConfirmed: true });
    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data.firstName).toBe('quietuser');
    expect(data.lastName).toBe('');
  });

  it('lowercases the Google email before lookup and create', async () => {
    useGooglePayload({ ...VERIFIED_PAYLOAD, email: 'Ada@Example.COM' });
    prisma.user.create.mockResolvedValue(createdUser());
    await service.googleAuth({ idToken: 'tok', primaryIntent: 'SHOPPER', ageConfirmed: true });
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
      ageConfirmed: true,
    });
    expect(result).toMatchObject({ isNewUser: false });
    expect((result as { user: { id: string } }).user.id).toBe('user-1');
  });
});

describe('googleAuth — 18+ declaration enforcement', () => {
  beforeEach(() => {
    useGooglePayload(VERIFIED_PAYLOAD);
    prisma.user.findUnique.mockResolvedValue(null);
  });

  it('rejects a new account when ageConfirmed is missing', async () => {
    await expect(
      service.googleAuth({ idToken: 'tok', primaryIntent: 'SHOPPER' }),
    ).rejects.toThrow(/18 years or older/);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it('rejects a new account when ageConfirmed is false', async () => {
    await expect(
      service.googleAuth({
        idToken: 'tok',
        primaryIntent: 'SHOPPER',
        ageConfirmed: false,
      }),
    ).rejects.toThrow(/18 years or older/);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('still returns requiresIntent before the age check', async () => {
    const result = await service.googleAuth({ idToken: 'tok' });
    expect(result).toMatchObject({ requiresIntent: true });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});

describe('register — 18+ declaration', () => {
  it('stamps the declaration server-side on account creation', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'u1',
      email: 'new@example.com',
      username: 'newbie',
      firstName: 'New',
      lastName: 'User',
      displayName: null,
      avatarUrl: null,
      primaryIntent: PrimaryIntent.SHOPPER,
      ageConfirmedAt: new Date(),
      createdAt: new Date(),
    });

    await service.register({
      email: 'New@Example.com',
      username: 'newbie',
      password: 'password123',
      firstName: 'New',
      lastName: 'User',
      ageConfirmed: true,
    } as never);

    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data.ageConfirmedAt).toBeInstanceOf(Date);
    expect(data.ageDeclarationVersion).toBe('18-plus-v1');
    expect(data.passwordHash).toBeTruthy();
    expect(data.passwordHash).not.toBe('password123');
    // A verification email is issued for the new account.
    expect(emailVerification.issueForUser).toHaveBeenCalledWith('u1');
  });

  it('still returns the session when verification delivery fails', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'u2',
      email: 'two@example.com',
      username: 'two',
      firstName: 'Two',
      lastName: 'User',
      displayName: null,
      avatarUrl: null,
      primaryIntent: PrimaryIntent.SHOPPER,
      ageConfirmedAt: new Date(),
      createdAt: new Date(),
    });
    emailVerification.issueForUser.mockRejectedValueOnce(
      new Error('resend down'),
    );

    const result = await service.register({
      email: 'two@example.com',
      username: 'two',
      password: 'password123',
      firstName: 'Two',
      lastName: 'User',
      ageConfirmed: true,
    } as never);

    expect(result.accessToken).toBe('loop-neara.jwt');
    expect(result.user.email).toBe('two@example.com');
  });
});
