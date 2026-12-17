import {
  Body,
  Controller,
  Delete,
  FileTypeValidator,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequireVerifiedEmail } from '../auth/require-verified-email.decorator';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { ListingsService } from '../listings/listings.service';
import { BecomeVendorDto } from './dto/become-vendor.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { CreateStoreDto, SetServiceCoverageDto } from './dto/create-store.dto';
import { UpdateStoreV2Dto } from './dto/update-store-v2.dto';
import {
  SaveDraftDto,
  CompleteDraftDto,
  RequestVerificationDto,
  ConfirmVerificationDto,
} from './dto/onboarding-draft.dto';
import { VendorsService } from './vendors.service';

const MAX_LOGO_BYTES = 5 * 1024 * 1024;   // 5 MB
const MAX_COVER_BYTES = 8 * 1024 * 1024;  // 8 MB

/**
 * Vendor onboarding + self-service store management.
 * All routes resolve the vendor from the JWT — vendors can only ever
 * read or modify their own stores. Store ownership is enforced in the
 * service layer via vendorId checks, not by trusting :storeId alone.
 */
@Controller('vendors')
@UseGuards(JwtAuthGuard)
export class VendorsController {
  constructor(
    private readonly vendorsService: VendorsService,
    private readonly listingsService: ListingsService,
  ) {}

  // ═══════════════════════════════════════════════════════════════
  // Single-step onboarding (backward-compatible)
  // ═══════════════════════════════════════════════════════════════

  /** Become a vendor: atomically creates Vendor + first Store. */
  @Post()
  @RequireVerifiedEmail()
  async becomeVendor(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BecomeVendorDto,
  ) {
    return { vendor: await this.vendorsService.becomeVendor(user.id, dto) };
  }

  // ═══════════════════════════════════════════════════════════════
  // Onboarding draft (Task C)
  // ═══════════════════════════════════════════════════════════════

  /** GET /vendors/onboarding/draft — resume or start a draft. */
  @Get('onboarding/draft')
  async getDraft(@CurrentUser() user: AuthenticatedUser) {
    return { draft: await this.vendorsService.getOrCreateDraft(user.id) };
  }

  /**
   * GET /vendors/onboarding/draft/status — read-only status check for the
   * account dashboard. Never creates a draft (unlike GET .../draft, which
   * upserts). Returns only what the dashboard needs.
   */
  @Get('onboarding/draft/status')
  async draftStatus(@CurrentUser() user: AuthenticatedUser) {
    return { status: await this.vendorsService.getDraftStatus(user.id) };
  }

  /** PUT /vendors/onboarding/draft — save step progress. */
  @Put('onboarding/draft')
  async saveDraft(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SaveDraftDto,
  ) {
    return { draft: await this.vendorsService.saveDraft(user.id, dto) };
  }

  /** POST /vendors/onboarding/draft/complete — complete onboarding atomically. */
  @Post('onboarding/draft/complete')
  @RequireVerifiedEmail()
  async completeDraft(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CompleteDraftDto,
  ) {
    return { vendor: await this.vendorsService.completeDraft(user.id, dto) };
  }

  /**
   * GET /vendors/onboarding/slug-availability?slug=… — advisory check
   * whether a Store URL is free. Returns only availability, never store
   * details. Uniqueness is re-validated inside the completion transaction.
   */
  @Get('onboarding/slug-availability')
  async slugAvailability(@Query('slug') slug: string) {
    return this.vendorsService.checkSlugAvailability(slug ?? '');
  }

  /** DELETE /vendors/onboarding/draft — abandon an in-progress draft. */
  @Delete('onboarding/draft')
  async abandonDraft(@CurrentUser() user: AuthenticatedUser) {
    return this.vendorsService.abandonDraft(user.id);
  }

  // ═══════════════════════════════════════════════════════════════
  // Vendor profile
  // ═══════════════════════════════════════════════════════════════

  /** The caller's vendor record + all stores. 404 for non-vendors. */
  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser) {
    return { vendor: await this.vendorsService.getMyVendor(user.id) };
  }

  /** The caller's own listings — all statuses. 404 for non-vendors. */
  @Get('me/listings')
  async myListings(@CurrentUser() user: AuthenticatedUser) {
    return { listings: await this.listingsService.findByVendor(user.id) };
  }

  /**
   * PATCH /vendors/me — backward-compatible update of the first store.
   * New clients should prefer PATCH /vendors/me/stores/:storeId.
   */
  @Patch('me')
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStoreDto,
  ) {
    return { vendor: await this.vendorsService.updateMyStore(user.id, dto) };
  }

  /**
   * POST /vendors/me/store/logo — backward-compatible logo upload on the
   * first (primary) store. New clients use POST /vendors/me/stores/:id/logo.
   */
  @Post('me/store/logo')
  @UseInterceptors(
    FileInterceptor('logo', { limits: { fileSize: MAX_LOGO_BYTES } }),
  )
  async uploadLogoLegacy(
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
    return { vendor: await this.vendorsService.updateStoreLogoLegacy(user.id, file) };
  }

  // ═══════════════════════════════════════════════════════════════
  // Multi-store management (Task A)
  // ═══════════════════════════════════════════════════════════════

  /** GET /vendors/me/stores — all stores owned by the caller. */
  @Get('me/stores')
  async listStores(@CurrentUser() user: AuthenticatedUser) {
    return { stores: await this.vendorsService.getMyStores(user.id) };
  }

  /** POST /vendors/me/stores — create an additional store. */
  @Post('me/stores')
  @RequireVerifiedEmail()
  async createStore(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStoreDto,
  ) {
    return { store: await this.vendorsService.createStore(user.id, dto) };
  }

  /** GET /vendors/me/stores/:storeId — a specific owned store. */
  @Get('me/stores/:storeId')
  async getStore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId') storeId: string,
  ) {
    return { store: await this.vendorsService.getMyStore(user.id, storeId) };
  }

  /** PATCH /vendors/me/stores/:storeId — update a specific store. */
  @Patch('me/stores/:storeId')
  async updateStore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: UpdateStoreV2Dto,
  ) {
    return { store: await this.vendorsService.updateStore(user.id, storeId, dto) };
  }

  /** DELETE /vendors/me/stores/:storeId — deactivate (soft-delete) a store. */
  @Delete('me/stores/:storeId')
  async deactivateStore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId') storeId: string,
  ) {
    return this.vendorsService.deactivateStore(user.id, storeId);
  }

  /** POST /vendors/me/stores/:storeId/reactivate — restore a deactivated store. */
  @Post('me/stores/:storeId/reactivate')
  async reactivateStore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId') storeId: string,
  ) {
    return this.vendorsService.reactivateStore(user.id, storeId);
  }

  // ═══════════════════════════════════════════════════════════════
  // Store media
  // ═══════════════════════════════════════════════════════════════

  @Post('me/stores/:storeId/logo')
  @UseInterceptors(
    FileInterceptor('logo', { limits: { fileSize: MAX_LOGO_BYTES } }),
  )
  async uploadLogo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId') storeId: string,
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
    return { store: await this.vendorsService.updateStoreLogo(user.id, storeId, file) };
  }

  @Post('me/stores/:storeId/cover')
  @UseInterceptors(
    FileInterceptor('cover', { limits: { fileSize: MAX_COVER_BYTES } }),
  )
  async uploadCover(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_COVER_BYTES }),
          new FileTypeValidator({ fileType: /^image\/(jpeg|png|webp)$/ }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    return { store: await this.vendorsService.updateStoreCover(user.id, storeId, file) };
  }

  // ═══════════════════════════════════════════════════════════════
  // Service coverage (Task F)
  // ═══════════════════════════════════════════════════════════════

  /** PUT /vendors/me/stores/:storeId/coverage — set service coverage. */
  @Put('me/stores/:storeId/coverage')
  async setCoverage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: SetServiceCoverageDto,
  ) {
    return { store: await this.vendorsService.setServiceCoverage(user.id, storeId, dto) };
  }

  // ═══════════════════════════════════════════════════════════════
  // Contact verification (Task G)
  // ═══════════════════════════════════════════════════════════════

  /** POST /vendors/me/stores/:storeId/verify/request — request verification token. */
  @Post('me/stores/:storeId/verify/request')
  async requestVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: RequestVerificationDto,
  ) {
    return this.vendorsService.requestContactVerification(user.id, storeId, dto);
  }

  /** POST /vendors/me/stores/:storeId/verify/confirm — confirm token. */
  @Post('me/stores/:storeId/verify/confirm')
  async confirmVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: ConfirmVerificationDto,
  ) {
    return { store: await this.vendorsService.confirmContactVerification(user.id, storeId, dto) };
  }
}
