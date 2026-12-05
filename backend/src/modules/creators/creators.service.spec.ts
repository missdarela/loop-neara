import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreatorsService } from './creators.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Unit tests for creator activation and profile basics — focused on the
 * capability-combination contract: the creator capability is independent
 * of the vendor capability and one account holds at most one creator
 * profile.
 */

const profileRow = {
  id: 'creator-1',
  userId: 'user-1',
  username: 'alice',
  displayName: 'Alice',
  bio: null,
  locationLabel: null,
  topics: [],
  createdAt: new Date('2026-01-01T00:00:00Z'),
  user: {
    avatarUrl: null,
    displayName: 'Alice Account',
    firstName: 'Alice',
    lastName: 'Account',
  },
};

describe('CreatorsService — activation & capability coexistence', () => {
  let service: CreatorsService;

  const mockPrisma = {
    creatorProfile: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CreatorsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get<CreatorsService>(CreatorsService);
    jest.clearAllMocks();
  });

  it('activates a creator profile for a plain shopper account', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue(null); // no existing profile
    mockPrisma.creatorProfile.create.mockResolvedValue(profileRow);

    const result = await service.activate('user-1', {
      username: 'Alice',
      displayName: 'Alice',
    });

    // Usernames are normalized to lowercase before the uniqueness check.
    expect(mockPrisma.creatorProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          username: 'alice',
          displayName: 'Alice',
        }),
      }),
    );
    expect(result.profile.username).toBe('alice');
    // Public shape: account internals are stripped.
    expect(result.profile).not.toHaveProperty('userId');
    expect(result.profile).not.toHaveProperty('user');
  });

  it('activates a creator profile for a shopper+vendor account — vendor capability is never consulted', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue(null);
    mockPrisma.creatorProfile.create.mockResolvedValue(profileRow);

    // No vendor/store mock exists on the prisma stub — activation must
    // not touch vendor tables at all (capability independence).
    const result = await service.activate('user-vendor', {
      username: 'alice',
      displayName: 'Alice',
    });
    expect(result.profile.id).toBe('creator-1');
    expect(Object.keys(mockPrisma)).not.toContain('vendor');
  });

  it('rejects a second profile for the same account (shopper+creator stays single-profile)', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue({
      id: 'creator-1',
    });

    await expect(
      service.activate('user-1', {
        username: 'alice',
        displayName: 'Alice',
      }),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.activate('user-1', {
        username: 'alice',
        displayName: 'Alice',
      }),
    ).rejects.toThrow('Creator profile already exists');
    expect(mockPrisma.creatorProfile.create).not.toHaveBeenCalled();
  });

  it('rejects a username already taken by another creator (P2002 race)', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue(null);
    mockPrisma.creatorProfile.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: '6.19.3',
      }),
    );

    await expect(
      service.activate('user-2', {
        username: 'alice',
        displayName: 'Alice',
      }),
    ).rejects.toThrow('Username is already taken');
  });

  it('getMyProfile 404s for accounts without a creator profile (shoppers and vendors alike)', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue(null);
    await expect(service.getMyProfile('user-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
