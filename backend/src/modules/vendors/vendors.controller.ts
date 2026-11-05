import {
  Body,
  Controller,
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
import { ListingsService } from '../listings/listings.service';
import { BecomeVendorDto } from './dto/become-vendor.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { VendorsService } from './vendors.service';

const MAX_LOGO_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Vendor onboarding + self-service store management.
 * Every route resolves the vendor from the JWT — no :id parameters —
 * so a vendor can only ever read or modify their own store.
 */
@Controller('vendors')
@UseGuards(JwtAuthGuard)
export class VendorsController {
  constructor(
    private readonly vendorsService: VendorsService,
    private readonly listingsService: ListingsService,
  ) {}

  /** Become a vendor: creates the Vendor record + store atomically. */
  @Post()
  async becomeVendor(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BecomeVendorDto,
  ) {
    return { vendor: await this.vendorsService.becomeVendor(user.id, dto) };
  }

  /** The caller's vendor record + primary store. 404 for non-vendors. */
  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser) {
    return { vendor: await this.vendorsService.getMyVendor(user.id) };
  }

  /**
   * The caller's own listings — all statuses including drafts and
   * archived, newest first. 404 for non-vendors.
   */
  @Get('me/listings')
  async myListings(@CurrentUser() user: AuthenticatedUser) {
    return { listings: await this.listingsService.findByVendor(user.id) };
  }

  /** Partial update of the caller's own store. */
  @Patch('me')
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStoreDto,
  ) {
    return { vendor: await this.vendorsService.updateMyStore(user.id, dto) };
  }

  /**
   * Upload/replace the store logo (multipart form-data, field "logo").
   * Stored in the loop-neara/stores Cloudinary folder; the previous
   * asset is deleted after a successful swap.
   */
  @Post('me/store/logo')
  @UseInterceptors(
    FileInterceptor('logo', { limits: { fileSize: MAX_LOGO_BYTES } }),
  )
  async uploadLogo(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_LOGO_BYTES }),
          new FileTypeValidator({ fileType: /^image\/(jpeg|png|webp)$/ }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    return { vendor: await this.vendorsService.updateStoreLogo(user.id, file) };
  }
}
