import { Controller, Get, Param, Query } from '@nestjs/common';
import { FeedQueryDto } from '../listings/dto/feed-query.dto';
import { StoreQueryDto } from './dto/store-query.dto';
import { StoresService } from './stores.service';

/**
 * Public store routes — anonymous-safe, no auth guard. Responses use a
 * deliberate public projection: no contact fields, no vendor internals.
 */
@Controller('stores')
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  /** Store discovery — list/search stores (q, geo, cursor pagination). */
  @Get()
  async findAll(@Query() query: StoreQueryDto) {
    return this.storesService.findAll(query);
  }

  /** Public store profile by slug. */
  @Get(':slug')
  async findBySlug(@Param('slug') slug: string) {
    return this.storesService.findBySlug(slug);
  }

  /** The store's eligible public listings (feed-card projection). */
  @Get(':slug/listings')
  async listings(@Param('slug') slug: string, @Query() query: FeedQueryDto) {
    return this.storesService.listingsFor(slug, query);
  }
}
