import { Module } from '@nestjs/common';
import { ModerationAdminController } from './moderation-admin.controller';
import { ModerationAppealsController } from './moderation-appeals.controller';
import { ModerationService } from './moderation.service';

@Module({
  controllers: [ModerationAdminController, ModerationAppealsController],
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}
