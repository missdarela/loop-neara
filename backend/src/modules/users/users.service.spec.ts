import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

import { UsersService } from './users.service';

/**
 * UsersService — age re-confirmation and account deletion.
 * Prisma and Cloudinary are fully mocked; $transaction just records
 * the operations it was given.
 */

const prisma = {
  user: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  message: { deleteMany: jest.fn() },
  conversationParticipant: { deleteMany: jest.fn() },
  messageReport: { deleteMany: jest.fn() },
  userBlock: { deleteMany: jest.fn() },
  comment: { updateMany: jest.fn() },
  storeReview: { deleteMany: jest.fn() },
  reviewReply: { deleteMany: jest.fn() },
  reaction: { deleteMany: jest.fn() },
  commentLike: { deleteMany: jest.fn() },
  savedItem: { deleteMany: jest.fn() },
  creatorFollow: { deleteMany: jest.fn() },
  notification: { deleteMany: jest.fn() },
  shopperInterest: { deleteMany: jest.fn() },
  emailVerificationToken: { deleteMany: jest.fn() },
  contactVerificationToken: { deleteMany: jest.fn() },
  creatorProfile: { deleteMany: jest.fn() },
  onboardingDraft: { deleteMany: jest.fn() },
  store: { updateMany: jest.fn() },
  listing: { updateMany: jest.fn() },
  $transaction: jest.fn((ops: unknown[]) => Promise.all(ops)),
};

const cloudinary = { deleteMedia: jest.fn() };

const service = new UsersService(prisma as never, cloudinary as never);

function accountUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    email: 'ada@example.com',
    passwordHash: null, // Google-style account by default
    avatarPublicId: 'profiles/avatar1',
    deletedAt: null,
    vendor: {
      id: 'vendor-1',
      stores: [
        {
          id: 'store-1',
          logoPublicId: 'stores/logo1',
          coverPublicId: null,
          listings: [
            {
              videos: [{ publicId: 'listings/v1' }],
              images: [{ publicId: 'listings/i1' }],
            },
          ],
        },
      ],
    },
    creatorProfile: {
      posts: [{ media: [{ publicId: 'posts/m1', type: 'VIDEO' }] }],
    },
    onboardingDraft: { logoPublicId: 'drafts/logo', coverPublicId: null },
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  cloudinary.deleteMedia.mockResolvedValue({ result: 'ok' });
});

describe('confirmAgeDeclaration', () => {
  it('stamps the server time and declaration version once', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      deletedAt: null,
      ageConfirmedAt: null,
    });
    prisma.user.update.mockResolvedValue({});
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: 'user-1', deletedAt: null, ageConfirmedAt: null })
      .mockResolvedValueOnce({
        id: 'user-1',
        email: 'a@b.c',
        username: null,
        firstName: 'A',
        lastName: 'B',
        displayName: null,
        avatarUrl: null,
        bio: null,
        ageConfirmedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });

    await service.confirmAgeDeclaration('user-1');

    const data = prisma.user.update.mock.calls[0][0].data;
    expect(data.ageConfirmedAt).toBeInstanceOf(Date);
    expect(data.ageDeclarationVersion).toBe('18-plus-v1');
  });

  it('is idempotent — a second confirmation does not rewrite the stamp', async () => {
    const stamp = new Date('2026-01-01T00:00:00Z');
    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'user-1',
        deletedAt: null,
        ageConfirmedAt: stamp,
      })
      .mockResolvedValueOnce({
        id: 'user-1',
        email: 'a@b.c',
        username: null,
        firstName: 'A',
        lastName: 'B',
        displayName: null,
        avatarUrl: null,
        bio: null,
        ageConfirmedAt: stamp,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

    await service.confirmAgeDeclaration('user-1');
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('rejects deleted accounts', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      deletedAt: new Date(),
      ageConfirmedAt: null,
    });
    await expect(service.confirmAgeDeclaration('user-1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('deleteAccount — verification', () => {
  it('rejects when the email confirmation does not match', async () => {
    prisma.user.findUnique.mockResolvedValue(accountUser());
    await expect(
      service.deleteAccount('user-1', { confirmEmail: 'wrong@x.com' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('requires the password when the account has one', async () => {
    const hash = await bcrypt.hash('correct-pw', 4);
    prisma.user.findUnique.mockResolvedValue(
      accountUser({ passwordHash: hash }),
    );
    await expect(
      service.deleteAccount('user-1', { confirmEmail: 'ada@example.com' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.deleteAccount('user-1', {
        confirmEmail: 'ada@example.com',
        password: 'wrong',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('accepts a Google-only account with just the email match', async () => {
    prisma.user.findUnique.mockResolvedValue(accountUser());
    await service.deleteAccount('user-1', {
      confirmEmail: 'ADA@example.com',
    });
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('is idempotent for an already-anonymised account', async () => {
    prisma.user.findUnique.mockResolvedValue(
      accountUser({ deletedAt: new Date(), email: 'deleted-x@anonymised.fynd.invalid' }),
    );
    const result = await service.deleteAccount('user-1', {
      confirmEmail: 'anything@x.com',
    });
    expect(result).toEqual({ deleted: true });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(cloudinary.deleteMedia).not.toHaveBeenCalled();
  });

  it('404s for an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.deleteAccount('ghost', { confirmEmail: 'a@b.c' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('deleteAccount — anonymisation and cleanup', () => {
  it('anonymises the user row and deactivates owned stores/listings', async () => {
    prisma.user.findUnique.mockResolvedValue(accountUser());

    await service.deleteAccount('user-1', { confirmEmail: 'ada@example.com' });

    // User scrub — no personal fields survive.
    const userUpdate = prisma.user.update.mock.calls.find(
      (c) => c[0].where?.id === 'user-1',
    );
    expect(userUpdate).toBeTruthy();
    const data = userUpdate![0].data;
    expect(data.email).toBe('deleted-user-1@anonymised.fynd.invalid');
    expect(data.username).toBeNull();
    expect(data.passwordHash).toBeNull();
    expect(data.bio).toBeNull();
    expect(data.avatarUrl).toBeNull();
    expect(data.deletedAt).toBeInstanceOf(Date);

    // Stores deactivated + contact details stripped.
    const storeUpdate = prisma.store.updateMany.mock.calls[0][0];
    expect(storeUpdate.data.status).toBe('INACTIVE');
    expect(storeUpdate.data.contactEmail).toBeNull();
    expect(storeUpdate.data.contactPhone).toBeNull();
    expect(storeUpdate.data.messagingEnabled).toBe(false);

    // Listings archived.
    expect(prisma.listing.updateMany.mock.calls[0][0].data.status).toBe(
      'ARCHIVED',
    );

    // Messages removed, comments soft-deleted (replies preserved).
    expect(prisma.message.deleteMany).toHaveBeenCalledWith({
      where: { senderId: 'user-1' },
    });
    const commentUpdate = prisma.comment.updateMany.mock.calls[0][0];
    expect(commentUpdate.data.deletedAt).toBeInstanceOf(Date);

    // Creator profile and onboarding draft removed.
    expect(prisma.creatorProfile.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(prisma.onboardingDraft.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
  });

  it('deletes every collected Cloudinary asset, videos as video type', async () => {
    prisma.user.findUnique.mockResolvedValue(accountUser());
    await service.deleteAccount('user-1', { confirmEmail: 'ada@example.com' });

    const deleted = cloudinary.deleteMedia.mock.calls.map((c) => c[0]);
    expect(deleted).toEqual(
      expect.arrayContaining([
        'profiles/avatar1',
        'stores/logo1',
        'listings/v1',
        'listings/i1',
        'posts/m1',
        'drafts/logo',
      ]),
    );
    // The creator post media is a VIDEO resource type.
    const videoCall = cloudinary.deleteMedia.mock.calls.find(
      (c) => c[0] === 'posts/m1',
    );
    expect(videoCall?.[1]).toBe('video');
  });

  it('completes even when Cloudinary deletion fails', async () => {
    cloudinary.deleteMedia.mockRejectedValue(new Error('cloudinary down'));
    prisma.user.findUnique.mockResolvedValue(accountUser());

    await expect(
      service.deleteAccount('user-1', { confirmEmail: 'ada@example.com' }),
    ).resolves.toEqual({ deleted: true });
    expect(prisma.user.update).toHaveBeenCalled();
  });
});
