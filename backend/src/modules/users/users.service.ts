import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
import { CloudinaryFolder } from '../../cloudinary/cloudinary.constants';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { NearbyPreferenceDto } from './dto/nearby-preference.dto';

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

  /** Best-effort Cloudinary cleanup — never fails the request. */
  private async deleteAssetQuietly(publicId: string): Promise<void> {
    try {
      await this.cloudinary.deleteMedia(publicId, 'image');
    } catch (error) {
      this.logger.warn(
        `Failed to delete Cloudinary asset ${publicId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
