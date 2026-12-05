import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { decodeCursor, encodeCursor } from '../listings/discovery/cursor';
import {
  ActivateCreatorDto,
  UpdateCreatorProfileDto,
} from './dto/creator.dto';

/**
 * Public-safe creator profile shape — never exposes userId, email or
 * other account internals. The avatar comes from the user's account
 * avatar (single avatar system).
 */
const PUBLIC_PROFILE_SELECT = {
  id: true,
  userId: true, // internal — stripped by toPublicProfile, used for isOwner
  username: true,
  displayName: true,
  bio: true,
  locationLabel: true,
  topics: true,
  createdAt: true,
  user: {
    select: {
      avatarUrl: true,
      displayName: true,
      firstName: true,
      lastName: true,
    },
  },
} satisfies Prisma.CreatorProfileSelect;

const OWNER_PROFILE_SELECT = {
  ...PUBLIC_PROFILE_SELECT,
  userId: true,
} satisfies Prisma.CreatorProfileSelect;

type PublicProfileRow = Prisma.CreatorProfileGetPayload<{
  select: typeof PUBLIC_PROFILE_SELECT;
}>;
type OwnerProfileRow = Prisma.CreatorProfileGetPayload<{
  select: typeof OWNER_PROFILE_SELECT;
}>;

/** Strip the Prisma row down to the public API shape. */
function toPublicProfile(row: PublicProfileRow | OwnerProfileRow) {
  const { user, userId: _userId, ...rest } = row;
  return {
    ...rest,
    topics: Array.isArray(rest.topics) ? rest.topics : [],
    avatarUrl: user.avatarUrl,
    // Fall back to the account name when no creator displayName exists.
    fallbackName:
      user.displayName ??
      [user.firstName, user.lastName].filter(Boolean).join(' '),
  };
}

@Injectable()
export class CreatorsService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── activation & profile ────────────────────────────────────────────

  /**
   * POST /creators/activate — create the caller's creator profile.
   * One profile per user; independent of vendor capability.
   */
  async activate(userId: string, dto: ActivateCreatorDto) {
    const existing = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Creator profile already exists');
    }

    const username = dto.username.toLowerCase();
    await this.assertUsernameAvailable(username);

    try {
      const profile = await this.prisma.creatorProfile.create({
        data: {
          user: { connect: { id: userId } },
          username,
          displayName: dto.displayName,
          bio: dto.bio ?? null,
          locationLabel: dto.locationLabel ?? null,
          topics: dto.topics ?? [],
        },
        select: OWNER_PROFILE_SELECT,
      });
      return { profile: toPublicProfile(profile) };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Username is already taken');
      }
      throw error;
    }
  }

  /** GET /creators/me — the caller's own profile, or 404 for non-creators. */
  async getMyProfile(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: OWNER_PROFILE_SELECT,
    });
    if (!profile) {
      throw new NotFoundException('No creator profile');
    }
    const [followersCount, followingCount, postsCount] = await Promise.all([
      this.prisma.creatorFollow.count({ where: { creatorId: profile.id } }),
      this.prisma.creatorFollow.count({
        where: { follower: { id: userId } },
      }),
      this.prisma.creatorPost.count({
        where: { creatorId: profile.id, status: 'PUBLISHED' },
      }),
    ]);
    return {
      profile: {
        ...toPublicProfile(profile),
        followersCount,
        followingCount,
        postsCount,
      },
    };
  }

  /** PATCH /creators/me — update mutable profile fields. */
  async updateMyProfile(userId: string, dto: UpdateCreatorProfileDto) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { id: true, username: true },
    });
    if (!profile) {
      throw new NotFoundException('No creator profile');
    }

    const data: Prisma.CreatorProfileUpdateInput = {};
    if (dto.displayName !== undefined) data.displayName = dto.displayName;
    if (dto.bio !== undefined) data.bio = dto.bio;
    if (dto.locationLabel !== undefined) data.locationLabel = dto.locationLabel;
    if (dto.topics !== undefined) data.topics = dto.topics;
    if (dto.username !== undefined) {
      const username = dto.username.toLowerCase();
      if (username !== profile.username) {
        await this.assertUsernameAvailable(username);
        data.username = username;
      }
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No updatable fields provided');
    }

    try {
      const updated = await this.prisma.creatorProfile.update({
        where: { id: profile.id },
        data,
        select: OWNER_PROFILE_SELECT,
      });
      return { profile: toPublicProfile(updated) };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Username is already taken');
      }
      throw error;
    }
  }

  // ─── public profile ──────────────────────────────────────────────────

  /**
   * GET /creators/:username — public profile + published post count.
   * `viewerId` (optional) adds isFollowing for authenticated callers.
   */
  async getPublicProfile(username: string, viewerId?: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { username: username.toLowerCase() },
      select: PUBLIC_PROFILE_SELECT,
    });
    if (!profile) {
      throw new NotFoundException('Creator not found');
    }

    const [followersCount, followingCount, postsCount, isFollowing] =
      await Promise.all([
        this.prisma.creatorFollow.count({ where: { creatorId: profile.id } }),
        this.prisma.creatorFollow.count({
          where: { follower: { id: profile.userId } },
        }),
        this.prisma.creatorPost.count({
          where: { creatorId: profile.id, status: 'PUBLISHED' },
        }),
        viewerId
          ? this.prisma.creatorFollow.findUnique({
              where: {
                followerId_creatorId: {
                  followerId: viewerId,
                  creatorId: profile.id,
                },
              },
              select: { id: true },
            })
          : Promise.resolve(null),
      ]);

    return {
      profile: {
        ...toPublicProfile(profile),
        followersCount,
        followingCount,
        postsCount,
        isFollowing: isFollowing !== null,
        isOwner: viewerId === profile.userId,
      },
    };
  }

  /**
   * GET /creators/:username/posts — public, published posts only,
   * newest first, cursor-paginated on (createdAt, id).
   */
  async listPublicPosts(username: string, cursor?: string, limit = 12) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException('Creator not found');
    }

    const decoded = cursor ? decodeCursor(cursor) : null;
    if (cursor && !decoded) {
      throw new BadRequestException('Invalid cursor');
    }

    const rows = await this.prisma.creatorPost.findMany({
      where: {
        creatorId: profile.id,
        status: 'PUBLISHED',
        ...(decoded
          ? {
              OR: [
                { createdAt: { lt: decoded.createdAt } },
                { createdAt: decoded.createdAt, id: { lt: decoded.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        caption: true,
        locationLabel: true,
        topics: true,
        createdAt: true,
        media: {
          select: {
            type: true,
            url: true,
            thumbnailUrl: true,
            durationSeconds: true,
            altText: true,
            sortOrder: true,
          },
          orderBy: { sortOrder: 'asc' as const },
        },
      },
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];

    return {
      posts: page.map((row) => ({
        id: row.id,
        caption: row.caption,
        locationLabel: row.locationLabel,
        topics: Array.isArray(row.topics) ? (row.topics as string[]) : [],
        publishedAt: row.createdAt,
        media: row.media.map((m) => ({
          type: m.type,
          url: m.url,
          thumbnailUrl: m.thumbnailUrl,
          durationSeconds: m.durationSeconds,
          altText: m.altText,
          sortOrder: m.sortOrder,
        })),
      })),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt, id: last.id })
          : null,
    };
  }

  /** GET /creators/:username/follow-status — guarded follow state check. */
  async getFollowStatus(userId: string, username: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, userId: true },
    });
    if (!profile) {
      throw new NotFoundException('Creator not found');
    }
    if (profile.userId === userId) {
      return { following: false, isSelf: true };
    }
    const follow = await this.prisma.creatorFollow.findUnique({
      where: {
        followerId_creatorId: { followerId: userId, creatorId: profile.id },
      },
      select: { id: true },
    });
    return { following: follow !== null, isSelf: false };
  }

  // ─── follows ─────────────────────────────────────────────────────────

  /**
   * POST /creators/:username/follow — idempotent follow.
   * Self-follow is rejected; duplicates collapse to the existing row.
   */
  async follow(userId: string, username: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, userId: true },
    });
    if (!profile) {
      throw new NotFoundException('Creator not found');
    }
    if (profile.userId === userId) {
      throw new BadRequestException('You cannot follow yourself');
    }

    await this.prisma.creatorFollow.upsert({
      where: {
        followerId_creatorId: { followerId: userId, creatorId: profile.id },
      },
      create: { followerId: userId, creatorId: profile.id },
      update: {},
    });

    const followersCount = await this.prisma.creatorFollow.count({
      where: { creatorId: profile.id },
    });
    return { following: true, followersCount };
  }

  /** DELETE /creators/:username/follow — idempotent unfollow. */
  async unfollow(userId: string, username: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException('Creator not found');
    }

    await this.prisma.creatorFollow.deleteMany({
      where: { followerId: userId, creatorId: profile.id },
    });

    const followersCount = await this.prisma.creatorFollow.count({
      where: { creatorId: profile.id },
    });
    return { following: false, followersCount };
  }

  /** GET /creators/:username/followers — public follower list (minimal fields). */
  async listFollowers(username: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException('Creator not found');
    }

    const follows = await this.prisma.creatorFollow.findMany({
      where: { creatorId: profile.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        follower: {
          select: {
            username: true,
            displayName: true,
            firstName: true,
            lastName: true,
            avatarUrl: true,
            creatorProfile: { select: { username: true } },
          },
        },
      },
    });

    return {
      followers: follows.map((f) => ({
        username: f.follower.creatorProfile?.username ?? f.follower.username,
        displayName:
          f.follower.creatorProfile?.username ??
          f.follower.displayName ??
          [f.follower.firstName, f.follower.lastName]
            .filter(Boolean)
            .join(' '),
        avatarUrl: f.follower.avatarUrl,
        isCreator: f.follower.creatorProfile !== null,
      })),
    };
  }

  /** GET /creators/me/following — creators the caller follows. */
  async listMyFollowing(userId: string) {
    const follows = await this.prisma.creatorFollow.findMany({
      where: { followerId: userId },
      orderBy: { createdAt: 'desc' },
      select: {
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
            bio: true,
            locationLabel: true,
            topics: true,
            user: { select: { avatarUrl: true } },
          },
        },
      },
    });

    return {
      following: follows.map((f) => ({
        id: f.creator.id,
        username: f.creator.username,
        displayName: f.creator.displayName,
        bio: f.creator.bio,
        locationLabel: f.creator.locationLabel,
        topics: Array.isArray(f.creator.topics) ? f.creator.topics : [],
        avatarUrl: f.creator.user.avatarUrl,
      })),
    };
  }

  // ─── helpers ─────────────────────────────────────────────────────────

  private async assertUsernameAvailable(username: string) {
    const existing = await this.prisma.creatorProfile.findUnique({
      where: { username },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Username is already taken');
    }
  }
}
