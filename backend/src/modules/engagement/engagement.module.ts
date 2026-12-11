import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { EngagementController } from './engagement.controller';
import { NotificationsController } from './notifications.controller';
import { EngagementTargets } from './engagement-targets';
import { ReactionsService } from './reactions.service';
import { CommentsService } from './comments.service';
import { SavesService } from './saves.service';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [PrismaModule],
  controllers: [EngagementController, NotificationsController],
  providers: [
    EngagementTargets,
    ReactionsService,
    CommentsService,
    SavesService,
    NotificationsService,
  ],
  // NotificationsService is exported so CreatorsModule can emit
  // CREATOR_FOLLOW notifications from the follow flow.
  exports: [NotificationsService],
})
export class EngagementModule {}
