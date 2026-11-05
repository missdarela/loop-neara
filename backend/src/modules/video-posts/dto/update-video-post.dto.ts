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
 * PATCH /video-posts/:id — update mutable fields on a DRAFT post.
 * Status transitions (publish/archive) are separate dedicated endpoints.
 */
export class UpdateVideoPostDto {
  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(2200)
  @trim()
  caption?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  listingId?: string | null;
}
