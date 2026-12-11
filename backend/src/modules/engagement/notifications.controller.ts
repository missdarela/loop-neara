import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { NotificationsService } from './notifications.service';

/**
 * In-app notifications — JWT-guarded, recipient-scoped.
 *
 *   GET  /notifications               newest-first page
 *   GET  /notifications/unread-count  badge source
 *   POST /notifications/:id/read      mark one read (idempotent)
 *   POST /notifications/read-all      clear the badge
 */
@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const n = limit ? Number(limit) : undefined;
    return this.notifications.list(
      user.id,
      cursor,
      n !== undefined && Number.isFinite(n) ? n : undefined,
    );
  }

  @Get('unread-count')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async unreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.unreadCount(user.id);
  }

  @Post(':id/read')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.notifications.markRead(user.id, id);
  }

  @Post('read-all')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.markAllRead(user.id);
  }
}
