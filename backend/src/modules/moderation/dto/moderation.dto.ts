import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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
import {
  AppealStatus,
  ModerationActionType,
  ModerationTargetType,
  ReportStatus,
} from '@prisma/client';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Unified report kinds across the four report tables. */
export const REPORT_KINDS = [
  'COMMENT',
  'REVIEW',
  'REVIEW_REPLY',
  'CONVERSATION',
  'LISTING',
  'STORE',
  'CREATOR_POST',
  'USER',
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** Derived triage severity — computed from the report reason. */
export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Enforcement actions only — REPORT_* decision types have their own routes. */
export const ENFORCEMENT_ACTIONS = [
  'CONTENT_ARCHIVED',
  'CONTENT_RESTORED',
  'REVIEW_HIDDEN',
  'REVIEW_RESTORED',
  'REVIEW_REMOVED',
  'COMMENT_REMOVED',
  'COMMENT_RESTORED',
  'STORE_SUSPENDED',
  'STORE_RESTORED',
  'VENDOR_SUSPENDED',
  'VENDOR_RESTORED',
  'USER_SUSPENDED',
  'USER_UNSUSPENDED',
] as const;
export type EnforcementAction = (typeof ENFORCEMENT_ACTIONS)[number];

/** Which report table a sourceReportId belongs to. */
export const REPORT_SOURCES = [
  'COMMENT',
  'REVIEW',
  'MESSAGE',
  'CONTENT',
] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];

export class ListReportsQueryDto {
  @IsOptional()
  @IsIn(Object.values(ReportStatus))
  status?: ReportStatus;

  @IsOptional()
  @IsIn(REPORT_KINDS)
  type?: ReportKind;

  @IsOptional()
  @IsIn(SEVERITIES)
  severity?: Severity;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class ReportDecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @trim()
  note?: string;
}

export class ModerationActionDto {
  @IsIn(ENFORCEMENT_ACTIONS)
  actionType: EnforcementAction;

  @IsEnum(ModerationTargetType)
  targetType: ModerationTargetType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  targetId: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @trim()
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @trim()
  notes?: string;

  @IsOptional()
  @IsIn(REPORT_SOURCES)
  sourceReportType?: ReportSource;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  sourceReportId?: string;

  /** Mark the linked report RESOLVED in the same transaction. */
  @IsOptional()
  @IsBoolean()
  resolveReport?: boolean;
}

export class ListActionsQueryDto {
  @IsOptional()
  @IsEnum(ModerationTargetType)
  targetType?: ModerationTargetType;

  @IsOptional()
  @IsString()
  targetId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsString()
  cursor?: string;
}

export class ListAppealsQueryDto {
  @IsOptional()
  @IsIn(Object.values(AppealStatus))
  status?: AppealStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class CreateAppealDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  actionId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @trim()
  reason: string;
}

export class AppealDecisionDto {
  @IsIn(['GRANTED', 'DENIED'])
  decision: 'GRANTED' | 'DENIED';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @trim()
  note?: string;
}
