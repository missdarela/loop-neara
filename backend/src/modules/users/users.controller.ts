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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { UpdateProfileDto } from './dto/update-profile.dto';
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
  async me(@CurrentUser() user: AuthenticatedUser) {
    return { user: await this.usersService.getProfile(user.id) };
  }

  @Patch('me')
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return { user: await this.usersService.updateProfile(user.id, dto) };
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
