import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ReportReason } from '@prisma/client';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/**
 * POST /messages/conversations — start or retrieve the direct
 * conversation with a store's vendor. At least one of storeId/listingId
 * is required; listingId must belong to storeId when both are given.
 */
export class CreateConversationDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  storeId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  listingId?: string;
}

/** POST /messages/conversations/:id/messages — send a TEXT message. */
export class SendMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @trim()
  content: string;

  /** Optional context — the store/listing the sender was viewing. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  storeId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  listingId?: string;
}

/** POST /messages/conversations/:id/report — report the conversation. */
export class ReportConversationDto {
  @IsEnum(ReportReason)
  reason: ReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @trim()
  description?: string;
}

/** POST /messages/blocks — block a user. */
export class BlockUserDto {
  @IsString()
  @IsNotEmpty()
  userId: string;
}
