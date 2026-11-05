import { Module } from '@nestjs/common';
import { CloudinaryModule } from '../../cloudinary/cloudinary.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { VideoPostsController } from './video-posts.controller';
import { VideoPostsService } from './video-posts.service';

@Module({
  imports: [PrismaModule, CloudinaryModule],
  controllers: [VideoPostsController],
  providers: [VideoPostsService],
})
export class VideoPostsModule {}
