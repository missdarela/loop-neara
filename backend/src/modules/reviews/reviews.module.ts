import { Module } from '@nestjs/common';
import { EngagementModule } from '../engagement/engagement.module';
import {
  ReviewRepliesController,
  ReviewsController,
} from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [EngagementModule],
  controllers: [ReviewsController, ReviewRepliesController],
  providers: [ReviewsService],
})
export class ReviewsModule {}
