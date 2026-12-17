import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { CreateContentReportDto } from './dto/reports.dto';
import { ReportsService } from './reports.service';

/**
 * POST /reports — report a listing, store, creator post or user.
 * Comments (/engagement/comments/:id/report), reviews
 * (/reviews/:id/report, /review-replies/:id/report) and conversations
 * (/messages/conversations/:id/report) keep their dedicated endpoints.
 */
@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateContentReportDto,
  ) {
    return this.reports.create(user.id, dto);
  }
}
