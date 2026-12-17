import {
  Body,
  Controller,
  Delete,
  FileTypeValidator,
  Get,
  MaxFileSizeValidator,
  ParseFilePipe,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { NearbyPreferenceDto } from './dto/nearby-preference.dto';
import { UpdateInterestsDto } from './dto/interests.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { SkipAgeConfirmation } from '../auth/skip-age-confirmation.decorator';
import { UsersService } from './users.service';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Authenticated self-profile endpoints. Every route resolves the user
 * from the JWT — there is no :id parameter, so one user can never
 * read or write another user's profile through this controller.
 */
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @SkipAgeConfirmation()
  async me(@CurrentUser() user: AuthenticatedUser) {
    return { user: await this.usersService.getProfile(user.id) };
  }

  /**
   * POST /users/me/age-confirmation — record the 18+ self-declaration
   * for accounts created before the requirement existed. Idempotent:
   * the first call stamps the server time + declaration version; later
   * calls return the existing record untouched. The client can never
   * supply the timestamp.
   */
  @Post('me/age-confirmation')
  @SkipAgeConfirmation()
  async confirmAge(@CurrentUser() user: AuthenticatedUser) {
    return {
      user: await this.usersService.confirmAgeDeclaration(user.id),
    };
  }

  /**
   * DELETE /users/me — irreversible account deletion. Verifies the
   * account email (and password when the account has one), then
   * anonymises the user row and removes/deactivates their content.
   * Exempt from the age gate so erasure is never blocked; outstanding
   * JWTs die immediately because JwtStrategy rejects deletedAt users.
   */
  @Delete('me')
  @SkipAgeConfirmation()
  async deleteMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DeleteAccountDto,
  ) {
    return this.usersService.deleteAccount(user.id, dto);
  }

  @Patch('me')
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return { user: await this.usersService.updateProfile(user.id, dto) };
  }

  /** The shopper's saved Nearby search area (null when unset). */
  @Get('me/nearby-preference')
  async getNearbyPreference(@CurrentUser() user: AuthenticatedUser) {
    return {
      preference: await this.usersService.getNearbyPreference(user.id),
    };
  }

  /**
   * Persist the shopper's Nearby search area across sessions and
   * devices. A saved 'manual' pick can never be overwritten by an
   * 'auto' geolocation suggestion.
   */
  @Put('me/nearby-preference')
  async putNearbyPreference(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: NearbyPreferenceDto,
  ) {
    return {
      preference: await this.usersService.saveNearbyPreference(user.id, dto),
    };
  }

  /** Clear the saved Nearby search area (idempotent). */
  @Delete('me/nearby-preference')
  async deleteNearbyPreference(@CurrentUser() user: AuthenticatedUser) {
    await this.usersService.clearNearbyPreference(user.id);
    return { preference: null };
  }

  /** The shopper's saved main-category interests (may be empty). */
  @Get('me/interests')
  async getInterests(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getInterests(user.id);
  }

  /**
   * Replace the shopper's interest set — main categories only.
   * Interests personalize recommendations; they never gate access.
   */
  @Put('me/interests')
  async putInterests(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateInterestsDto,
  ) {
    return this.usersService.saveInterests(user.id, dto);
  }

  /**
   * Upload/replace the profile image (multipart form-data, field "avatar").
   * Stored in the loop-neara/profiles Cloudinary folder; the previous
   * asset is deleted after a successful swap.
   */
  @Post('me/avatar')
  @UseInterceptors(
    FileInterceptor('avatar', { limits: { fileSize: MAX_AVATAR_BYTES } }),
  )
  async uploadAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_AVATAR_BYTES }),
          new FileTypeValidator({ fileType: /^image\/(jpeg|png|webp)$/ }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    return { user: await this.usersService.updateAvatar(user.id, file) };
  }

  /**
   * Remove the profile image: deletes the Cloudinary asset and clears
   * avatarUrl/avatarPublicId. Idempotent — succeeds even when the user
   * has no avatar.
   */
  @Delete('me/avatar')
  async deleteAvatar(@CurrentUser() user: AuthenticatedUser) {
    return { user: await this.usersService.removeAvatar(user.id) };
  }
}
