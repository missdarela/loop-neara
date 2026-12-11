import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { CreatorsService } from './creators.service';
import { NotificationsService } from '../engagement/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Unit tests for creator activation and profile basics — focused on the
 * capability-combination contract: the creator capability is independent
 * of the vendor capability and one account holds at most one creator
 * profile.
 *
 * Global username model: the public handle is the account's
 * User.username — activation derives it from the user row and never
 * writes a separate creator username.
 */

const profileRow = {
  id: 'creator-1',
  userId: 'user-1',
  displayName: 'Alice',
  bio: null,
  locationLabel: null,
  topics: [],
  createdAt: new Date('2026-01-01T00:00:00Z'),
  user: {
    username: 'alice', // global account handle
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
    user: {
      findUnique: jest.fn(),
    },
  };

  beforeEach(async () => {
    const testModule: TestingModule = await Test.createTestingModule({
      providers: [
        CreatorsService,
        { provide: PrismaService, useValue: mockPrisma },
        {
          provide: NotificationsService,
          useValue: { notify: jest.fn() },
        },
      ],
    }).compile();
    service = testModule.get<CreatorsService>(CreatorsService);
    jest.clearAllMocks();
  });

  it('activates a creator profile for a plain shopper account — handle is the global username', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue(null); // no existing profile
    mockPrisma.user.findUnique.mockResolvedValue({ username: 'alice' });
    mockPrisma.creatorProfile.create.mockResolvedValue(profileRow);

    const result = await service.activate('user-1', {
      displayName: 'Alice',
    });

    // No username is written — CreatorProfile no longer stores one; the
    // public handle resolves from the related User row.
    expect(mockPrisma.creatorProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ username: expect.anything() }),
      }),
    );
    expect(result.profile.username).toBe('alice');
    // Public shape: account internals are stripped.
    expect(result.profile).not.toHaveProperty('userId');
    expect(result.profile).not.toHaveProperty('user');
  });

  it('activates a creator profile for a shopper+vendor account — vendor capability is never consulted', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue(null);
    mockPrisma.user.findUnique.mockResolvedValue({ username: 'alice' });
    mockPrisma.creatorProfile.create.mockResolvedValue(profileRow);

    // No vendor/store mock exists on the prisma stub — activation must
    // not touch vendor tables at all (capability independence).
    const result = await service.activate('user-vendor', {
      displayName: 'Alice',
    });
    expect(result.profile.id).toBe('creator-1');
    expect(Object.keys(mockPrisma)).not.toContain('vendor');
  });

  it('rejects activation when the account has no global username yet', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue(null);
    mockPrisma.user.findUnique.mockResolvedValue({ username: null });

    await expect(
      service.activate('user-1', { displayName: 'Alice' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPrisma.creatorProfile.create).not.toHaveBeenCalled();
  });

  it('rejects a second profile for the same account (shopper+creator stays single-profile)', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue({
      id: 'creator-1',
    });

    await expect(
      service.activate('user-1', { displayName: 'Alice' }),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.activate('user-1', { displayName: 'Alice' }),
    ).rejects.toThrow('Creator profile already exists');
    expect(mockPrisma.creatorProfile.create).not.toHaveBeenCalled();
    // Fails before the username check — one profile per account wins.
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('getMyProfile 404s for accounts without a creator profile (shoppers and vendors alike)', async () => {
    mockPrisma.creatorProfile.findUnique.mockResolvedValue(null);
    await expect(service.getMyProfile('user-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('CreatorsService — searchCreators', () => {
  let service: CreatorsService;

  const mockPrisma = {
    creatorProfile: { findMany: jest.fn() },
    user: { findUnique: jest.fn() },
  };

  const row = (over: Record<string, unknown> = {}) => ({
    id: 'creator-1',
    userId: 'user-1',
    displayName: 'Alice Makes',
    bio: 'ceramics',
    locationLabel: 'Lagos',
    topics: ['craft'],
    createdAt: new Date('2026-02-01T00:00:00Z'),
    user: {
      username: 'alicemakes',
      avatarUrl: 'https://img/a.png',
      displayName: 'Alice Account',
      firstName: 'Alice',
      lastName: 'Account',
    },
    _count: { followers: 12, posts: 3 },
    ...over,
  });

  beforeEach(async () => {
    const testModule: TestingModule = await Test.createTestingModule({
      providers: [
        CreatorsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: { notify: jest.fn() } },
      ],
    }).compile();
    service = testModule.get<CreatorsService>(CreatorsService);
    jest.clearAllMocks();
  });

  it('returns public-safe profiles — no userId or account internals', async () => {
    mockPrisma.creatorProfile.findMany.mockResolvedValue([row()]);
    const res = await service.searchCreators({ q: 'alice' });
    expect(res.creators).toHaveLength(1);
    const c = res.creators[0];
    expect(c.username).toBe('alicemakes');
    expect(c.followersCount).toBe(12);
    expect(c.postsCount).toBe(3);
    expect(c).not.toHaveProperty('userId');
    expect(c).not.toHaveProperty('user');
    expect(c).not.toHaveProperty('_count');
    expect(c).not.toHaveProperty('email');
  });

  it('matches username, creator display name and account display name', async () => {
    mockPrisma.creatorProfile.findMany.mockResolvedValue([]);
    await service.searchCreators({ q: 'alice' });
    const where = mockPrisma.creatorProfile.findMany.mock.calls[0][0].where;
    expect(where.OR).toEqual([
      { displayName: { contains: 'alice' } },
      { user: { username: { contains: 'alice' } } },
      { user: { displayName: { contains: 'alice' } } },
    ]);
    expect(where.user).toEqual({ username: { not: null } });
  });

  it('returns an empty page for a blank query — never browses all', async () => {
    const res = await service.searchCreators({ q: '   ' });
    expect(res).toEqual({ creators: [], nextCursor: null });
    expect(mockPrisma.creatorProfile.findMany).not.toHaveBeenCalled();
  });

  it('paginates with a composite cursor — extra row becomes nextCursor', async () => {
    const mk = (id: string) => row({ id });
    mockPrisma.creatorProfile.findMany.mockResolvedValue([
      mk('a'), mk('b'), mk('c'),
    ]);
    const res = await service.searchCreators({ q: 'a', limit: 2 });
    expect(res.creators).toHaveLength(2);
    expect(res.nextCursor).toBeTruthy();

    mockPrisma.creatorProfile.findMany.mockResolvedValue([mk('c')]);
    const page2 = await service.searchCreators({
      q: 'a',
      limit: 2,
      cursor: res.nextCursor!,
    });
    const where = mockPrisma.creatorProfile.findMany.mock.calls[1][0].where;
    expect(where.AND).toBeDefined();
    expect(page2.creators).toHaveLength(1);
    expect(page2.nextCursor).toBeNull();
  });

  it('rejects a malformed cursor', async () => {
    await expect(
      service.searchCreators({ q: 'a', cursor: 'not-a-cursor' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
