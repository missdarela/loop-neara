import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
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

/** Public creator handle — lowercase letters, digits, underscores. */
export const CREATOR_USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

/**
 * POST /creators/activate — create the caller's CreatorProfile.
 * Independent of vendor capability; one profile per user.
 */
export class ActivateCreatorDto {
  @Matches(CREATOR_USERNAME_PATTERN, {
    message:
      'Username must be 3–30 characters: lowercase letters, numbers, underscores',
  })
  username!: string;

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

/** PATCH /creators/me — update mutable profile fields. */
export class UpdateCreatorProfileDto {
  @IsOptional()
  @Matches(CREATOR_USERNAME_PATTERN, {
    message:
      'Username must be 3–30 characters: lowercase letters, numbers, underscores',
  })
  username?: string;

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

