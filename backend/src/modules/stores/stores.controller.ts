import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { FeedQueryDto } from '../listings/dto/feed-query.dto';
import { StoreQueryDto } from './dto/store-query.dto';
import { StoresService } from './stores.service';
import { VendorsService } from '../vendors/vendors.service';

/**
 * Public store routes — anonymous-safe, no auth guard. Responses use a
 * deliberate public projection: no contact fields, no vendor internals.
 */
@Controller('stores')
export class StoresController {
  constructor(
    private readonly storesService: StoresService,
    private readonly vendorsService: VendorsService,
  ) {}

  /** Store discovery — list/search stores (q, geo, cursor pagination). */
  @Get()
  async findAll(@Query() query: StoreQueryDto) {
    return this.storesService.findAll(query);
  }

  /**
   * Public store profile by slug.
   * If the slug is in StoreSlugHistory (a former URL), 301-redirects to
   * the store's current slug. Otherwise returns the public store profile.
   */
  @Get(':slug')
  async findBySlug(
    @Param('slug') slug: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.storesService.findBySlug(slug);
    if ('redirect' in result) {
      res.redirect(301, `/api/stores/${result.redirect}`);
      return;
    }
    return result;
  }

  /** The store's eligible public listings (feed-card projection). */
  @Get(':slug/listings')
  async listings(@Param('slug') slug: string, @Query() query: FeedQueryDto) {
    return this.storesService.listingsFor(slug, query);
  }
}
