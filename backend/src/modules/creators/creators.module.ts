import { Module } from '@nestjs/common';
import { CloudinaryModule } from '../../cloudinary/cloudinary.module';
import { EngagementModule } from '../engagement/engagement.module';
import { ListingsModule } from '../listings/listings.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { CreatorsController } from './creators.controller';
import { CreatorsService } from './creators.service';
import { CreatorPostsService } from './creator-posts.service';
import { FeedService } from './feed.service';

@Module({
  imports: [PrismaModule, CloudinaryModule, ListingsModule, EngagementModule],
  controllers: [CreatorsController],
  providers: [CreatorsService, CreatorPostsService, FeedService],
})
export class CreatorsModule {}
