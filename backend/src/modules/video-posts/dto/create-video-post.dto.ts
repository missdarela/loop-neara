import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

const emptyToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

/**
 * POST /video-posts — creates a DRAFT post for the caller's store.
 * The video is uploaded separately via POST /video-posts/:id/video.
 */
export class CreateVideoPostDto {
  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(2200)
  @trim()
  caption?: string | null;

  /** Optional cross-promotion link to an existing listing owned by the same store. */
  @IsOptional()
  @emptyToNull()
  @IsString()
  listingId?: string | null;
}
