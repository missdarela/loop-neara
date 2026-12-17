import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AllowSuspendedUser } from '../auth/allow-suspended.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { CreateAppealDto } from './dto/moderation.dto';
import { ModerationService } from './moderation.service';

/**
 * User-facing appeals — JWT-guarded. A user may appeal a USER-targeted
 * moderation action against their own account, or file a general appeal
 * while suspended. Decisions are made by admins via
 * /admin/moderation/appeals.
 */
@Controller('moderation/appeals')
@UseGuards(JwtAuthGuard)
// Suspended users must still be able to appeal — this is the one
// JwtAuthGuard surface they can reach.
@AllowSuspendedUser()
export class ModerationAppealsController {
  constructor(private readonly moderation: ModerationService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAppealDto,
  ) {
    return this.moderation.createAppeal(user.id, dto);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.moderation.listMyAppeals(user.id);
  }
}
