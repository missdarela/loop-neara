import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { CreatorsService } from './creators.service';
import { EngagementTargets } from '../engagement/engagement-targets';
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
        {
          provide: EngagementTargets,
          useValue: { assertNotBlocked: jest.fn() },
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
        {
          provide: EngagementTargets,
          useValue: { assertNotBlocked: jest.fn() },
        },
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


describe('CreatorsService — follow/unfollow with blocking', () => {
  let service: CreatorsService;

  const mockPrisma = {
    creatorProfile: { findFirst: jest.fn() },
    creatorFollow: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      count: jest.fn(),
    },
  };
  const mockNotifications = { notify: jest.fn() };
  const mockTargets = { assertNotBlocked: jest.fn() };

  const creatorRow = { id: 'creator-9', userId: 'user-9' };

  beforeEach(async () => {
    const testModule: TestingModule = await Test.createTestingModule({
      providers: [
        CreatorsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: EngagementTargets, useValue: mockTargets },
      ],
    }).compile();
    service = testModule.get<CreatorsService>(CreatorsService);
    jest.clearAllMocks();
    mockPrisma.creatorProfile.findFirst.mockResolvedValue(creatorRow);
    mockTargets.assertNotBlocked.mockResolvedValue(undefined);
    mockPrisma.creatorFollow.count.mockResolvedValue(7);
  });

  it('follows a creator — upserts the row and emits one notification', async () => {
    const res = await service.follow('user-1', 'ownername');
    expect(res).toEqual({ following: true, followersCount: 7 });
    expect(mockTargets.assertNotBlocked).toHaveBeenCalledWith(
      'user-1',
      'user-9',
    );
    expect(mockPrisma.creatorFollow.upsert).toHaveBeenCalledTimes(1);
    expect(mockNotifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: 'user-9',
        actorId: 'user-1',
        type: 'CREATOR_FOLLOW',
      }),
    );
  });

  it('unfollows — deletes the row idempotently', async () => {
    const res = await service.unfollow('user-1', 'ownername');
    expect(res).toEqual({ following: false, followersCount: 7 });
    expect(mockPrisma.creatorFollow.deleteMany).toHaveBeenCalledWith({
      where: { followerId: 'user-1', creatorId: 'creator-9' },
    });
  });

  it('rejects a self-follow without touching the database', async () => {
    mockPrisma.creatorProfile.findFirst.mockResolvedValue({
      id: 'creator-1',
      userId: 'user-1',
    });
    await expect(service.follow('user-1', 'me')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(mockPrisma.creatorFollow.upsert).not.toHaveBeenCalled();
    expect(mockNotifications.notify).not.toHaveBeenCalled();
  });

  it('rejects the follow when the pair is blocked — no row, no notification', async () => {
    // EngagementTargets.assertNotBlocked enforces the either-direction
    // rule (blocker→blocked and blocked→blocker alike); the service
    // delegates so the rejection is identical to comments/reactions.
    mockTargets.assertNotBlocked.mockRejectedValue(
      new ForbiddenException('This action is unavailable for this user'),
    );
    await expect(service.follow('user-1', 'ownername')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(mockPrisma.creatorFollow.upsert).not.toHaveBeenCalled();
    expect(mockNotifications.notify).not.toHaveBeenCalled();
  });

  it('404s on an unknown creator before any write', async () => {
    mockPrisma.creatorProfile.findFirst.mockResolvedValue(null);
    await expect(service.follow('user-1', 'ghost')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(mockTargets.assertNotBlocked).not.toHaveBeenCalled();
    expect(mockPrisma.creatorFollow.upsert).not.toHaveBeenCalled();
  });
});

describe('CreatorsService — listFollowers pagination', () => {
  let service: CreatorsService;

  const mockPrisma = {
    creatorProfile: { findFirst: jest.fn() },
    creatorFollow: { findMany: jest.fn() },
  };
  const mockTargets = { assertNotBlocked: jest.fn() };

  const followRow = (id: string, username: string, createdAt: Date) => ({
    id,
    createdAt,
    follower: {
      username,
      displayName: `User ${username}`,
      firstName: null,
      lastName: null,
      avatarUrl: null,
      creatorProfile: null,
    },
  });

  beforeEach(async () => {
    const testModule: TestingModule = await Test.createTestingModule({
      providers: [
        CreatorsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: { notify: jest.fn() } },
        { provide: EngagementTargets, useValue: mockTargets },
      ],
    }).compile();
    service = testModule.get<CreatorsService>(CreatorsService);
    jest.clearAllMocks();
    mockPrisma.creatorProfile.findFirst.mockResolvedValue({ id: 'creator-1' });
  });

  it('returns the first page with a nextCursor when more rows exist', async () => {
    const t = (s: number) => new Date(`2026-03-0${s}T00:00:00Z`);
    mockPrisma.creatorFollow.findMany.mockResolvedValue([
      followRow('f1', 'a', t(3)),
      followRow('f2', 'b', t(2)),
      followRow('f3', 'c', t(1)),
    ]);
    const res = await service.listFollowers('alice', undefined, 2);
    expect(res.followers).toHaveLength(2);
    expect(res.followers.map((f) => f.username)).toEqual(['a', 'b']);
    expect(res.nextCursor).toBeTruthy();
    // The query over-fetches one row to detect the next page.
    expect(mockPrisma.creatorFollow.findMany.mock.calls[0][0].take).toBe(3);
  });

  it('pages forward with the cursor — strictly older rows, no duplicates', async () => {
    const t = (s: number) => new Date(`2026-03-0${s}T00:00:00Z`);
    mockPrisma.creatorFollow.findMany.mockResolvedValue([
      followRow('f1', 'a', t(3)),
      followRow('f2', 'b', t(2)),
      followRow('f3', 'c', t(1)),
    ]);
    const page1 = await service.listFollowers('alice', undefined, 2);
    mockPrisma.creatorFollow.findMany.mockResolvedValue([
      followRow('f3', 'c', t(1)),
    ]);
    const page2 = await service.listFollowers('alice', page1.nextCursor!, 2);
    const where = mockPrisma.creatorFollow.findMany.mock.calls[1][0].where;
    expect(where.OR).toBeDefined();
    expect(page2.followers.map((f) => f.username)).toEqual(['c']);
    expect(page2.nextCursor).toBeNull();
    const seen = new Set([
      ...page1.followers.map((f) => f.username),
      ...page2.followers.map((f) => f.username),
    ]);
    expect(seen.size).toBe(3);
  });

  it('returns an empty page when the creator has no followers', async () => {
    mockPrisma.creatorFollow.findMany.mockResolvedValue([]);
    const res = await service.listFollowers('alice', undefined, 50);
    expect(res).toEqual({ followers: [], nextCursor: null });
  });

  it('rejects a malformed cursor', async () => {
    await expect(
      service.listFollowers('alice', 'not-a-cursor', 50),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPrisma.creatorFollow.findMany).not.toHaveBeenCalled();
  });
});

describe('CreatorsService — getPublicProfile viewer state', () => {
  let service: CreatorsService;

  const mockPrisma = {
    creatorProfile: { findFirst: jest.fn() },
    creatorFollow: {
      count: jest.fn(),
      findUnique: jest.fn(),
    },
    creatorPost: { count: jest.fn() },
  };
  const mockTargets = { assertNotBlocked: jest.fn() };

  beforeEach(async () => {
    const testModule: TestingModule = await Test.createTestingModule({
      providers: [
        CreatorsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: { notify: jest.fn() } },
        { provide: EngagementTargets, useValue: mockTargets },
      ],
    }).compile();
    service = testModule.get<CreatorsService>(CreatorsService);
    jest.clearAllMocks();
    mockPrisma.creatorProfile.findFirst.mockResolvedValue(profileRow);
    mockPrisma.creatorFollow.count.mockResolvedValue(4);
    mockPrisma.creatorPost.count.mockResolvedValue(9);
    mockPrisma.creatorFollow.findUnique.mockResolvedValue(null);
  });

  it('anonymous viewer — safe defaults, no viewer lookup', async () => {
    const res = await service.getPublicProfile('alice');
    expect(res.profile.isFollowing).toBe(false);
    expect(res.profile.isOwner).toBe(false);
    expect(mockPrisma.creatorFollow.findUnique).not.toHaveBeenCalled();
  });

  it('profile owner — isOwner true', async () => {
    const res = await service.getPublicProfile('alice', 'user-1');
    expect(res.profile.isOwner).toBe(true);
  });

  it('existing follower — isFollowing true', async () => {
    mockPrisma.creatorFollow.findUnique.mockResolvedValue({ id: 'f-1' });
    const res = await service.getPublicProfile('alice', 'user-2');
    expect(res.profile.isFollowing).toBe(true);
    expect(res.profile.isOwner).toBe(false);
  });

  it('authenticated non-follower — accurate false values', async () => {
    const res = await service.getPublicProfile('alice', 'user-3');
    expect(res.profile.isFollowing).toBe(false);
    expect(res.profile.isOwner).toBe(false);
  });

  it('404s for a nonexistent creator', async () => {
    mockPrisma.creatorProfile.findFirst.mockResolvedValue(null);
    await expect(service.getPublicProfile('ghost')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
