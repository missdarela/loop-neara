import { IsOptional, IsString, MaxLength } from 'class-validator';
import { FeedQueryDto } from './feed-query.dto';

/**
 * GET /listings/search query params — the full feed filter surface
 * (categoryId, type, geo, cursor, limit) plus a keyword `q` matched
 * against title, description, store name and category name. `q` is
 * optional so the
 * search surface can browse by category/type/geo alone.
 */
export class SearchQueryDto extends FeedQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}
