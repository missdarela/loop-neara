import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ReviewReportReason } from '@prisma/client';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

const emptyToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

/** Customer writes a review for a store — one per (store, customer). */
export class CreateReviewDto {
  @IsString()
  @IsNotEmpty()
  storeId!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(5000)
  body?: string;
}

/**
 * Edit own review — all fields optional; storeId/customerId are never
 * accepted (ownership and store binding are immutable).
 */
export class UpdateReviewDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsOptional()
  @emptyToNull()
  @trim()
  @IsString()
  @MaxLength(120)
  title?: string | null;

  @IsOptional()
  @emptyToNull()
  @trim()
  @IsString()
  @MaxLength(5000)
  body?: string | null;
}

/** Public list query — sort is whitelist-validated, never raw input. */
export class StoreReviewsQueryDto {
  @IsOptional()
  @IsIn(['newest', 'highest'])
  sort?: 'newest' | 'highest';

  @IsOptional()
  @IsString()
  cursor?: string;

  // Page-size bound — NaN, decimals, negatives and oversized values are
  // rejected at the pipe (400) instead of reaching Prisma's `take`.
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class VendorReviewsQueryDto {
  @IsString()
  @IsNotEmpty()
  storeId!: string;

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

export class CreateReviewReplyDto {
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body!: string;
}

export class UpdateReviewReplyDto {
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body!: string;
}

export class ReportReviewDto {
  @IsEnum(ReviewReportReason)
  reason!: ReviewReportReason;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  details?: string;
}
