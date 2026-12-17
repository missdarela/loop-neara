import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { CategoriesService } from './categories.service';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
} from './dto/category-admin.dto';

/**
 * Admin category management — every route requires a valid JWT whose
 * email is listed in ADMIN_EMAILS (see AdminGuard). Read endpoints on
 * the public CategoriesController are untouched; deprecated nodes stay
 * resolvable there for historical listings.
 */
@Controller('categories/admin')
@UseGuards(AdminGuard)
export class CategoriesAdminController {
  constructor(private readonly categoriesService: CategoriesService) {}

  /** Full taxonomy including deprecated nodes. */
  @Get('tree')
  async tree() {
    return { categories: await this.categoriesService.findAllForAdmin() };
  }

  @Post()
  async create(@Body() dto: CreateCategoryDto) {
    return { category: await this.categoriesService.createCategory(dto) };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return { category: await this.categoriesService.updateCategory(id, dto) };
  }
}
