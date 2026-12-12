import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { normalizeUsername } from '../../common/username';
import { PrismaService } from '../../prisma/prisma.service';
import { EngagementTargets } from '../engagement/engagement-targets';
import { NotificationsService } from '../engagement/notifications.service';
import { decodeCursor, encodeCursor } from '../listings/discovery/cursor';
import {
  ActivateCreatorDto,
  CreatorSearchDto,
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
  displayName: true,
  bio: true,
  locationLabel: true,
  topics: true,
  createdAt: true,
  user: {
    select: {
      username: true, // global account handle — the only username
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
    username: user.username, // global handle — shared with the account
    avatarUrl: user.avatarUrl,
    // Fall back to the account name when no creator displayName exists.
    fallbackName:
      user.displayName ??
      [user.firstName, user.lastName].filter(Boolean).join(' '),
  };
}

@Injectable()
export class CreatorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly targets: EngagementTargets,
  ) {}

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

    // The public creator handle is the account's global username —
    // accounts without one are forced through username setup at login.
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { username: true },
    });
    if (!user?.username) {
      throw new BadRequestException(
        'Set a username on your account before becoming a creator',
      );
    }

    const profile = await this.prisma.creatorProfile.create({
      data: {
        user: { connect: { id: userId } },
        displayName: dto.displayName,
        bio: dto.bio ?? null,
        locationLabel: dto.locationLabel ?? null,
        topics: dto.topics ?? [],
      },
      select: OWNER_PROFILE_SELECT,
    });
    return { profile: toPublicProfile(profile) };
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

  /**
   * PATCH /creators/me — update mutable profile fields.
   * The username is NOT editable here — it is the account's global
   * username and only changes through PATCH /users/me.
   */
  async updateMyProfile(userId: string, dto: UpdateCreatorProfileDto) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException('No creator profile');
    }

    const data: Prisma.CreatorProfileUpdateInput = {};
    if (dto.displayName !== undefined) data.displayName = dto.displayName;
    if (dto.bio !== undefined) data.bio = dto.bio;
    if (dto.locationLabel !== undefined) data.locationLabel = dto.locationLabel;
    if (dto.topics !== undefined) data.topics = dto.topics;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No updatable fields provided');
    }

    const updated = await this.prisma.creatorProfile.update({
      where: { id: profile.id },
      data,
      select: OWNER_PROFILE_SELECT,
    });
    return { profile: toPublicProfile(updated) };
  }

  // ─── public profile ──────────────────────────────────────────────────

  /**
   * GET /creators/:username — public profile + published post count.
   * `viewerId` (optional) adds isFollowing for authenticated callers.
   */
  async getPublicProfile(username: string, viewerId?: string) {
    const profile = await this.prisma.creatorProfile.findFirst({
      where: { user: { username: normalizeUsername(username) } },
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
   * GET /creators/search — public creator discovery. `q` matches the
   * creator display name, the account display name fallback and the
   * global username; results are the same public-safe profile shape as
   * GET /creators/:username (no userId, email or account internals),
   * cursor-paginated on (createdAt, id).
   */
  async searchCreators(dto: CreatorSearchDto) {
    const q = dto.q.trim();
    // A blank term would match every profile — that is a browse-all,
    // not a search. Return an empty page instead.
    if (!q) return { creators: [], nextCursor: null };
    const limit = dto.limit ?? 20;
    const decoded = dto.cursor ? decodeCursor(dto.cursor) : null;
    if (dto.cursor && !decoded) {
      throw new BadRequestException('Invalid cursor');
    }

    const rows = await this.prisma.creatorProfile.findMany({
      where: {
        // A creator profile always has a global username (activation
        // requires one) — the guard just keeps the profile link valid.
        user: {
          username: { not: null },
        },
        OR: [
          { displayName: { contains: q } },
          { user: { username: { contains: q } } },
          { user: { displayName: { contains: q } } },
        ],
        ...(decoded
          ? {
              AND: {
                OR: [
                  { createdAt: { lt: decoded.createdAt } },
                  { createdAt: decoded.createdAt, id: { lt: decoded.id } },
                ],
              },
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        ...PUBLIC_PROFILE_SELECT,
        _count: {
          select: {
            followers: true,
            posts: { where: { status: 'PUBLISHED' } },
          },
        },
      },
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];

    return {
      creators: page.map(({ _count, ...row }) => ({
        ...toPublicProfile(row),
        followersCount: _count.followers,
        postsCount: _count.posts,
      })),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt, id: last.id })
          : null,
    };
  }

  /**
   * GET /creators/:username/posts — public, published posts only,
   * newest first, cursor-paginated on (createdAt, id).
   */
  async listPublicPosts(username: string, cursor?: string, limit = 12) {
    const profile = await this.prisma.creatorProfile.findFirst({
      where: { user: { username: normalizeUsername(username) } },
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
        reactionCount: true,
        commentCount: true,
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
        reactionCount: row.reactionCount,
        commentCount: row.commentCount,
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

  /**
   * GET /creators/:username/posts/:postId — public single-post view for
   * shared links and notification click-throughs. Returns the feed-card
   * projection plus the creator identity; PUBLISHED only — drafts and
   * archives answer 404 as if they never existed.
   */
  async getPublicPost(username: string, postId: string) {
    const row = await this.prisma.creatorPost.findFirst({
      where: {
        id: postId,
        status: 'PUBLISHED',
        creator: { user: { username: normalizeUsername(username) } },
      },
      select: {
        id: true,
        caption: true,
        locationLabel: true,
        topics: true,
        reactionCount: true,
        commentCount: true,
        createdAt: true,
        location: { select: { city: true, state: true } },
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
        creator: {
          select: {
            displayName: true,
            user: { select: { username: true, avatarUrl: true } },
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Post not found');

    return {
      post: {
        id: row.id,
        caption: row.caption,
        locationLabel: row.locationLabel,
        topics: Array.isArray(row.topics) ? (row.topics as string[]) : [],
        reactionCount: row.reactionCount,
        commentCount: row.commentCount,
        publishedAt: row.createdAt,
        location: row.location
          ? { city: row.location.city, state: row.location.state }
          : null,
        media: row.media.map((m) => ({
          type: m.type,
          url: m.url,
          thumbnailUrl: m.thumbnailUrl,
          durationSeconds: m.durationSeconds,
          altText: m.altText,
          sortOrder: m.sortOrder,
        })),
        creator: {
          username: row.creator.user.username ?? '',
          displayName: row.creator.displayName,
          avatarUrl: row.creator.user.avatarUrl,
        },
      },
    };
  }

  /** GET /creators/:username/follow-status — guarded follow state check. */
  async getFollowStatus(userId: string, username: string) {
    const profile = await this.prisma.creatorProfile.findFirst({
      where: { user: { username: normalizeUsername(username) } },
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
    const profile = await this.prisma.creatorProfile.findFirst({
      where: { user: { username: normalizeUsername(username) } },
      select: { id: true, userId: true },
    });
    if (!profile) {
      throw new NotFoundException('Creator not found');
    }
    if (profile.userId === userId) {
      throw new BadRequestException('You cannot follow yourself');
    }
    // A block in either direction makes following unavailable — the
    // same rule comments and reactions already enforce. Runs before the
    // upsert so a rejected attempt writes no follow row and, because
    // notify only runs on success, emits no notification.
    await this.targets.assertNotBlocked(userId, profile.userId);

    await this.prisma.creatorFollow.upsert({
      where: {
        followerId_creatorId: { followerId: userId, creatorId: profile.id },
      },
      create: { followerId: userId, creatorId: profile.id },
      update: {},
    });

    // The dedupe key guarantees at most one follow notification per
    // (follower, creator) pair — re-follows and retries never re-notify.
    await this.notifications.notify({
      recipientId: profile.userId,
      actorId: userId,
      type: 'CREATOR_FOLLOW',
      dedupeKey: NotificationsService.keys.creatorFollow(userId, profile.id),
    });

    const followersCount = await this.prisma.creatorFollow.count({
      where: { creatorId: profile.id },
    });
    return { following: true, followersCount };
  }

  /** DELETE /creators/:username/follow — idempotent unfollow. */
  async unfollow(userId: string, username: string) {
    const profile = await this.prisma.creatorProfile.findFirst({
      where: { user: { username: normalizeUsername(username) } },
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

  /**
   * GET /creators/:username/followers — public follower list (minimal
   * fields), cursor-paginated on (createdAt, id) like the other
   * discovery surfaces. Rows strictly older than the cursor form the
   * next page; a malformed cursor is a 400, matching listPublicPosts.
   */
  async listFollowers(username: string, cursor?: string, limit = 50) {
    const profile = await this.prisma.creatorProfile.findFirst({
      where: { user: { username: normalizeUsername(username) } },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException('Creator not found');
    }

    const decoded = cursor ? decodeCursor(cursor) : null;
    if (cursor && !decoded) {
      throw new BadRequestException('Invalid cursor');
    }

    const follows = await this.prisma.creatorFollow.findMany({
      where: {
        creatorId: profile.id,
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
        createdAt: true,
        follower: {
          select: {
            username: true,
            displayName: true,
            firstName: true,
            lastName: true,
            avatarUrl: true,
            creatorProfile: { select: { id: true } },
          },
        },
      },
    });

    const hasMore = follows.length > limit;
    const page = hasMore ? follows.slice(0, limit) : follows;
    const last = page[page.length - 1];

    return {
      followers: page.map((f) => ({
        username: f.follower.username,
        displayName:
          f.follower.displayName ??
          [f.follower.firstName, f.follower.lastName]
            .filter(Boolean)
            .join(' '),
        avatarUrl: f.follower.avatarUrl,
        isCreator: f.follower.creatorProfile !== null,
      })),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt, id: last.id })
          : null,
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
            displayName: true,
            bio: true,
            locationLabel: true,
            topics: true,
            user: { select: { username: true, avatarUrl: true } },
          },
        },
      },
    });

    return {
      following: follows.map((f) => ({
        id: f.creator.id,
        username: f.creator.user.username,
        displayName: f.creator.displayName,
        bio: f.creator.bio,
        locationLabel: f.creator.locationLabel,
        topics: Array.isArray(f.creator.topics) ? f.creator.topics : [],
        avatarUrl: f.creator.user.avatarUrl,
      })),
    };
  }
}
