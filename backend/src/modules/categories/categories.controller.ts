import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Query,
} from '@nestjs/common';
import { CategoryType } from '@prisma/client';
import { CategoriesService } from './categories.service';

/**
 * Public, read-only category endpoints — no auth required.
 * Category write operations are intentionally not exposed; categories
 * are managed via the Prisma seed (npm run db:seed).
 */
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  async findAll(
    @Query(
      'type',
      new ParseEnumPipe(CategoryType, {
        optional: true,
        exceptionFactory: () =>
          new BadRequestException('type must be one of: PRODUCT, SERVICE'),
      }),
    )
    type?: CategoryType,
    @Query('roots') roots?: string,
  ) {
    return {
      categories: await this.categoriesService.findAll(type, roots === 'true'),
    };
  }

  @Get(':slug')
  async findBySlug(@Param('slug') slug: string) {
    return { category: await this.categoriesService.findBySlug(slug) };
  }
}
