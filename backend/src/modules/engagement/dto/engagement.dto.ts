import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ReactionType, ReportReason } from '@prisma/client';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/**
 * Engagement targets — the two content kinds that accept reactions,
 * comments and saves. Maps to the paired nullable FK columns, never a
 * raw polymorphic id.
 */
export const ENGAGEMENT_TARGETS = ['creator_post', 'listing'] as const;
export type EngagementTargetType = (typeof ENGAGEMENT_TARGETS)[number];

/** Shared target reference for request bodies. */
export class TargetDto {
  @IsIn(ENGAGEMENT_TARGETS)
  targetType: EngagementTargetType;

  @IsString()
  @IsNotEmpty()
  targetId: string;
}

/** PUT /engagement/reactions — set or replace the caller's reaction. */
export class SetReactionDto extends TargetDto {
  @IsEnum(ReactionType)
  type: ReactionType;
}

/** POST /engagement/comments — new comment or reply. */
export class CreateCommentDto extends TargetDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @trim()
  body: string;

  /** Parent comment id — replies only; one level deep enforced in service. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  parentId?: string;
}

/** PATCH /engagement/comments/:id — edit own comment body. */
export class UpdateCommentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @trim()
  body: string;
}

/** POST /engagement/comments/:id/report — report a comment. */
export class ReportCommentDto {
  @IsEnum(ReportReason)
  reason: ReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @trim()
  description?: string;
}

/** POST /engagement/state — batch viewer state for feed cards. */
export class EngagementStateDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(100)
  creatorPostIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(100)
  listingIds?: string[];
}
