import { CategoryType } from '@prisma/client';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

/** POST /categories/admin — create a taxonomy node. */
export class CreateCategoryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsIn([CategoryType.PRODUCT, CategoryType.SERVICE, CategoryType.BOTH])
  type: CategoryType;

  /** Omit/null for a root category. */
  @IsOptional()
  @IsString()
  parentId?: string;

  /** PRODUCT leaves only — permits listingMode=RENT. */
  @IsOptional()
  @IsBoolean()
  allowsRent?: boolean;
}

/** PATCH /categories/admin/:id — safe field updates only. */
export class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  allowsRent?: boolean;

  /** Retire/restore — deprecated nodes stay resolvable but unselectable. */
  @IsOptional()
  @IsBoolean()
  deprecated?: boolean;
}
