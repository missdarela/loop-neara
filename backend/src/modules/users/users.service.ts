import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import {
  CreatorMediaType,
  ListingStatus,
  Prisma,
  StoreStatus,
} from '@prisma/client';
import { AGE_DECLARATION_VERSION } from '../../common/age-declaration';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { CloudinaryFolder } from '../../cloudinary/cloudinary.constants';
import { PrismaService } from '../../prisma/prisma.service';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { NearbyPreferenceDto } from './dto/nearby-preference.dto';
import { UpdateInterestsDto } from './dto/interests.dto';

/**
 * Profile fields safe to expose via the API.
 * passwordHash, avatarPublicId and other internals are never selected.
 */
const PROFILE_SELECT = {
  id: true,
  email: true,
  username: true,
  firstName: true,
  lastName: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  ageConfirmedAt: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type UserProfile = Prisma.UserGetPayload<{
  select: typeof PROFILE_SELECT;
}>;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /** Fetch the full profile for the authenticated user. */
  async getProfile(userId: string): Promise<UserProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PROFILE_SELECT,
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  /**
   * Update only the fields present in the DTO.
   * `username`/`bio` may be null to clear them; `firstName`/`lastName`
   * can never be null (DTO validation rejects it before we get here).
   */
  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<UserProfile> {
    const data: Prisma.UserUpdateInput = {};

    if (dto.firstName !== undefined) data.firstName = dto.firstName;
    if (dto.lastName !== undefined) data.lastName = dto.lastName;
    if (dto.username !== undefined) data.username = dto.username;
    if (dto.bio !== undefined) data.bio = dto.bio;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No updatable fields provided');
    }

    // Pre-check for a friendlier message; the DB unique index + P2002
    // catch below make this race-safe. MySQL's default collation makes
    // the lookup case-insensitive, so "John" conflicts with "john".
    if (typeof dto.username === 'string') {
      const existing = await this.prisma.user.findUnique({
        where: { username: dto.username },
        select: { id: true },
      });
      if (existing && existing.id !== userId) {
        throw new ConflictException('Username is already taken');
      }
    }

    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data,
        select: PROFILE_SELECT,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException('Username is already taken');
        }
        if (error.code === 'P2025') {
          throw new NotFoundException('User not found');
        }
      }
      throw error;
    }
  }

  /** The shopper's saved Nearby search area — null when unset. */
  async getNearbyPreference(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { nearbyPreference: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user.nearbyPreference;
  }

  /**
   * Persist the shopper's Nearby search area.
   *
   * A saved preference with source 'manual' can never be overwritten
   * by an 'auto' (geolocation-detected) suggestion — automatic
   * detection may seed the first choice but must not keep overriding
   * an explicit pick. Returns the effective stored value so the client
   * always shows what actually persisted.
   */
  async saveNearbyPreference(
    userId: string,
    dto: NearbyPreferenceDto,
  ) {
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { nearbyPreference: true },
    });
    if (!current) {
      throw new NotFoundException('User not found');
    }

    const existing = current.nearbyPreference as { source?: string } | null;
    if (dto.source === 'auto' && existing?.source === 'manual') {
      return existing;
    }

    const value = {
      mode: dto.mode,
      label: dto.label,
      source: dto.source,
      ...(dto.mode === 'radius'
        ? { lat: dto.lat, lng: dto.lng, radiusKm: dto.radiusKm }
        : { states: dto.states }),
    } satisfies Prisma.InputJsonObject;

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { nearbyPreference: value },
      select: { nearbyPreference: true },
    });
    return updated.nearbyPreference;
  }

  /** Clear the saved Nearby search area (idempotent). */
  async clearNearbyPreference(userId: string) {
    await this.prisma.user
      .update({
        where: { id: userId },
        data: { nearbyPreference: Prisma.DbNull },
      })
      .catch((error) => {
        if (error.code === 'P2025') {
          throw new NotFoundException('User not found');
        }
        throw error;
      });
  }

  /**
   * Upload a new profile image to Cloudinary and point the user at it.
   * The previous avatar asset is deleted afterwards (best-effort).
   */
  async updateAvatar(
    userId: string,
    file: Express.Multer.File,
  ): Promise<UserProfile> {
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarPublicId: true },
    });
    if (!current) {
      throw new NotFoundException('User not found');
    }

    const uploaded = await this.cloudinary.uploadImage(
      file.buffer,
      CloudinaryFolder.Profiles,
    );

    let updated: UserProfile;
    try {
      updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          avatarUrl: uploaded.secure_url,
          avatarPublicId: uploaded.public_id,
        },
        select: PROFILE_SELECT,
      });
    } catch (error) {
      // DB failed after a successful upload — don't leave an orphan asset.
      await this.deleteAssetQuietly(uploaded.public_id);
      throw error;
    }

    // Replace semantics: drop the previous Cloudinary asset, if any.
    if (current.avatarPublicId) {
      await this.deleteAssetQuietly(current.avatarPublicId);
    }

    return updated;
  }

  /**
   * Remove the authenticated user's profile image.
   * Idempotent: a user with no avatar gets their profile back unchanged.
   * The Cloudinary asset is deleted first — if that fails the DB
   * reference is kept so the operation can be retried safely.
   */
  async removeAvatar(userId: string): Promise<UserProfile> {
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarPublicId: true },
    });
    if (!current) {
      throw new NotFoundException('User not found');
    }

    // 'not found' results resolve normally, so already-deleted assets
    // still lead here and the DB reference gets cleared.
    if (current.avatarPublicId) {
      await this.cloudinary.deleteMedia(current.avatarPublicId, 'image');
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: null, avatarPublicId: null },
      select: PROFILE_SELECT,
    });
  }

  /**
   * The shopper's saved category interests — hydrated root categories.
   * Interests personalize recommendations only; they never restrict
   * marketplace access.
   */
  async getInterests(userId: string) {
    const rows = await this.prisma.shopperInterest.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: {
        category: {
          select: { id: true, name: true, slug: true, type: true },
        },
      },
    });
    return { interests: rows.map((r) => r.category) };
  }

  /**
   * Replace the shopper's interest set. Every id must be an active
   * (non-deprecated) ROOT category — subcategories and retired
   * categories are rejected so the interest list always mirrors the
   * canonical top-level taxonomy.
   */
  async saveInterests(userId: string, dto: UpdateInterestsDto) {
    const ids = [...new Set(dto.categoryIds)];
    if (ids.length > 0) {
      const valid = await this.prisma.category.findMany({
        where: { id: { in: ids }, parentId: null, deprecated: false },
        select: { id: true },
      });
      if (valid.length !== ids.length) {
        throw new BadRequestException(
          'Interests must be active main categories',
        );
      }
    }
    await this.prisma.$transaction([
      this.prisma.shopperInterest.deleteMany({ where: { userId } }),
      this.prisma.shopperInterest.createMany({
        data: ids.map((categoryId) => ({ userId, categoryId })),
      }),
    ]);
    return this.getInterests(userId);
  }

  /**
   * Record the 18+ self-declaration for accounts that predate the
   * requirement. Idempotent — the first call stamps the server time and
   * the declaration version; the client can never supply the timestamp.
   */
  async confirmAgeDeclaration(userId: string): Promise<UserProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, deletedAt: true, ageConfirmedAt: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (user.deletedAt) {
      throw new UnauthorizedException('Account no longer exists');
    }
    if (!user.ageConfirmedAt) {
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          ageConfirmedAt: new Date(),
          ageDeclarationVersion: AGE_DECLARATION_VERSION,
        },
      });
    }
    return this.getProfile(userId);
  }

  /**
   * DELETE /users/me — irreversible account deletion.
   *
   * Verification: the caller must supply the account's current email
   * (`confirmEmail`) plus the account password when one exists
   * (email/password sign-ups). Google-only accounts verify by email
   * match — there is no password to check.
   *
   * Approach — anonymise, don't blindly cascade:
   *  - The User row is scrubbed (email, names, username, password,
   *    avatar, bio, nearby preference) and stamped deletedAt, which
   *    makes every outstanding JWT fail on its next request.
   *  - The user's own messages are hard-deleted; their comments are
   *    soft-deleted so other users' replies stay intact; reviews,
   *    reactions, saves, follows, blocks, reports and notifications
   *    are removed.
   *  - Stores are deactivated (not deleted) and stripped of personal
   *    contact details; listings are archived so transaction/history
   *    records survive while public availability ends. Listing and
   *    creator media assets are deleted from Cloudinary best-effort.
   *  - Creator profile/posts are deleted with their media.
   *
   * Cloudinary deletions are best-effort: failures are logged and the
   * account deletion still completes (the public_id references are
   * gone from the DB either way, so assets become unreferenced
   * orphans rather than blocking erasure).
   */
  async deleteAccount(
    userId: string,
    dto: DeleteAccountDto,
  ): Promise<{ deleted: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        avatarPublicId: true,
        deletedAt: true,
        vendor: {
          select: {
            id: true,
            stores: {
              select: {
                id: true,
                logoPublicId: true,
                coverPublicId: true,
                listings: {
                  select: {
                    videos: { select: { publicId: true } },
                    images: { select: { publicId: true } },
                  },
                },
              },
            },
          },
        },
        creatorProfile: {
          select: {
            posts: {
              select: {
                media: { select: { publicId: true, type: true } },
              },
            },
          },
        },
        onboardingDraft: {
          select: { logoPublicId: true, coverPublicId: true },
        },
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    // Idempotent: a repeat call on an already-anonymised account
    // succeeds without re-running cleanup.
    if (user.deletedAt) {
      return { deleted: true };
    }

    // ── Identity verification ──
    if (dto.confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
      throw new ForbiddenException('Email confirmation does not match');
    }
    if (user.passwordHash) {
      const passwordOk = dto.password
        ? await bcrypt.compare(dto.password, user.passwordHash)
        : false;
      if (!passwordOk) {
        throw new ForbiddenException('Password confirmation failed');
      }
    }

    // ── Collect every Cloudinary public_id BEFORE the DB scrub ──
    const assets: { publicId: string; resourceType: 'image' | 'video' }[] = [];
    const pushImage = (publicId: string | null | undefined) => {
      if (publicId) assets.push({ publicId, resourceType: 'image' });
    };
    pushImage(user.avatarPublicId);
    for (const store of user.vendor?.stores ?? []) {
      pushImage(store.logoPublicId);
      pushImage(store.coverPublicId);
      for (const listing of store.listings) {
        for (const v of listing.videos) {
          assets.push({ publicId: v.publicId, resourceType: 'video' });
        }
        for (const img of listing.images) pushImage(img.publicId);
      }
    }
    for (const post of user.creatorProfile?.posts ?? []) {
      for (const media of post.media) {
        assets.push({
          publicId: media.publicId,
          resourceType:
            media.type === CreatorMediaType.VIDEO ? 'video' : 'image',
        });
      }
    }
    pushImage(user.onboardingDraft?.logoPublicId);
    pushImage(user.onboardingDraft?.coverPublicId);

    // Best-effort remote cleanup — never blocks the DB anonymisation.
    for (const asset of assets) {
      await this.deleteAssetQuietly(asset.publicId, asset.resourceType);
    }

    const vendorId = user.vendor?.id ?? null;
    const now = new Date();

    await this.prisma.$transaction([
      // Messaging: remove the user's sent messages and participation.
      this.prisma.message.deleteMany({ where: { senderId: userId } }),
      this.prisma.conversationParticipant.deleteMany({
        where: { userId },
      }),
      this.prisma.messageReport.deleteMany({
        where: {
          OR: [{ reporterId: userId }, { reportedUserId: userId }],
        },
      }),
      this.prisma.userBlock.deleteMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      }),
      // Comments: soft-delete so other users' replies stay intact.
      this.prisma.comment.updateMany({
        where: { authorId: userId, deletedAt: null },
        data: { deletedAt: now },
      }),
      // Reviews authored by the user (cascades revisions/reports).
      this.prisma.storeReview.deleteMany({ where: { customerId: userId } }),
      // Vendor review replies authored through the user's store.
      ...(vendorId
        ? [
            this.prisma.reviewReply.deleteMany({ where: { vendorId } }),
          ]
        : []),
      // Pure interaction rows.
      this.prisma.reaction.deleteMany({ where: { userId } }),
      this.prisma.commentLike.deleteMany({ where: { userId } }),
      this.prisma.savedItem.deleteMany({ where: { userId } }),
      this.prisma.creatorFollow.deleteMany({
        where: {
          OR: [
            { followerId: userId },
            { creator: { userId } },
          ],
        },
      }),
      this.prisma.notification.deleteMany({
        where: { OR: [{ recipientId: userId }, { actorId: userId }] },
      }),
      this.prisma.shopperInterest.deleteMany({ where: { userId } }),
      // Pending account email-verification tokens.
      this.prisma.emailVerificationToken.deleteMany({ where: { userId } }),
      // Pending contact-verification tokens on the user's stores.
      this.prisma.contactVerificationToken.deleteMany({
        where: { store: { vendor: { userId } } },
      }),
      // Creator identity + posts/media rows (cascade).
      this.prisma.creatorProfile.deleteMany({ where: { userId } }),
      // Onboarding draft (personal store-setup data).
      this.prisma.onboardingDraft.deleteMany({ where: { userId } }),
      // Stores: deactivate + strip personal contact/branding pointers.
      // Rows are kept for transaction/history integrity.
      this.prisma.store.updateMany({
        where: { vendor: { userId } },
        data: {
          status: StoreStatus.INACTIVE,
          contactEmail: null,
          contactPhone: null,
          contactEmailVerified: false,
          contactPhoneVerified: false,
          contactPhoneVisible: false,
          contactWhatsappVisible: false,
          contactEmailVisible: false,
          messagingEnabled: false,
          logoUrl: null,
          logoPublicId: null,
          coverUrl: null,
          coverPublicId: null,
        },
      }),
      // Listings: archive (public availability ends, rows retained).
      this.prisma.listing.updateMany({
        where: { store: { vendor: { userId } }, status: { not: ListingStatus.ARCHIVED } },
        data: { status: ListingStatus.ARCHIVED },
      }),
      // The anonymisation itself — last, after every reference is gone.
      this.prisma.user.update({
        where: { id: userId },
        data: {
          email: `deleted-${userId}@anonymised.fynd.invalid`,
          username: null,
          firstName: 'Deleted',
          lastName: 'User',
          displayName: null,
          avatarUrl: null,
          avatarPublicId: null,
          bio: null,
          passwordHash: null,
          nearbyPreference: Prisma.DbNull,
          primaryIntent: 'SHOPPER',
          deletedAt: now,
        },
      }),
    ]);

    this.logger.log(`Account ${userId} anonymised and deactivated`);
    return { deleted: true };
  }

  /** Best-effort Cloudinary cleanup — never fails the request. */
  private async deleteAssetQuietly(
    publicId: string,
    resourceType: 'image' | 'video' = 'image',
  ): Promise<void> {
    try {
      await this.cloudinary.deleteMedia(publicId, resourceType);
    } catch (error) {
      this.logger.warn(
        `Failed to delete Cloudinary asset ${publicId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
