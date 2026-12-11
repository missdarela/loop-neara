import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

const emptyToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

/** Normalize a topics array: trim each entry, drop empties, dedupe. */
const normalizeTopics = () =>
  Transform(({ value }: { value: unknown }) => {
    if (!Array.isArray(value)) return value;
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of value) {
      if (typeof item !== 'string') continue;
      const t = item.trim();
      if (!t || seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());
      out.push(t);
      if (out.length >= 10) break;
    }
    return out;
  });

/**
 * POST /creators/activate — create the caller's CreatorProfile.
 * Independent of vendor capability; one profile per user.
 * The public handle is the account's global username — no username field here.
 */
export class ActivateCreatorDto {
  @IsString()
  @MaxLength(80)
  @trim()
  displayName!: string;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(500)
  @trim()
  bio?: string | null;

  /** General location label only — never a street address or coordinates. */
  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(120)
  @trim()
  locationLabel?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  @normalizeTopics()
  topics?: string[];
}

/**
 * PATCH /creators/me — update mutable profile fields.
 * The username is the account's global handle — it only changes through
 * PATCH /users/me, never here.
 */
export class UpdateCreatorProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @trim()
  displayName?: string;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(500)
  @trim()
  bio?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(120)
  @trim()
  locationLabel?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  @normalizeTopics()
  topics?: string[];
}

/**
 * Structured creator-post area — a GENERAL place (city/state level,
 * e.g. a Nominatim pick), never a street address. Coordinates power
 * server-side Nearby radius matching; they are never emitted in
 * public feed responses. latitude/longitude are required together
 * because a half-coordinate cannot match a search radius.
 */
export class CreatorPostLocationDto {
  @Type(() => Number)
  @IsLatitude()
  latitude!: number;

  @Type(() => Number)
  @IsLongitude()
  longitude!: number;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(120)
  @trim()
  city?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(120)
  @trim()
  state?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(120)
  @trim()
  country?: string | null;
}

/**
 * POST /creators/me/posts — create a DRAFT post. Media is attached
 * afterwards via POST /creators/me/posts/:id/media.
 */
export class CreateCreatorPostDto {
  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(2200)
  @trim()
  caption?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(120)
  @trim()
  locationLabel?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreatorPostLocationDto)
  location?: CreatorPostLocationDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  @normalizeTopics()
  topics?: string[];
}

/** PATCH /creators/me/posts/:id — metadata edits (DRAFT + PUBLISHED). */
export class UpdateCreatorPostDto {
  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(2200)
  @trim()
  caption?: string | null;

  @IsOptional()
  @emptyToNull()
  @IsString()
  @MaxLength(120)
  @trim()
  locationLabel?: string | null;

  /** null clears the structured area; omitted leaves it unchanged. */
  @IsOptional()
  @ValidateNested()
  @Type(() => CreatorPostLocationDto)
  location?: CreatorPostLocationDto | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  @normalizeTopics()
  topics?: string[];
}

/** POST /creators/me/posts/:id/media/reorder — full ordered id list. */
export class ReorderCreatorMediaDto {
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  mediaIds!: string[];
}


/**
 * GET /creators/search — public creator discovery.
 * `q` matches the creator's display name and account username.
 */
export class CreatorSearchDto {
  @IsString()
  @MaxLength(120)
  q!: string;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
