import {
  Body,
  Controller,
  Delete,
  FileTypeValidator,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { CreateVideoPostDto } from './dto/create-video-post.dto';
import { UpdateVideoPostDto } from './dto/update-video-post.dto';
import { VideoPostsService } from './video-posts.service';

const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

/** Matches the same set accepted by the listing upload route. */
const VIDEO_MIME =
  /^(video\/(mp4|quicktime|webm|x-matroska|mpeg|mp2t|3gpp|3gpp2|x-msvideo|x-m4v|ogg)|application\/octet-stream)$/;

/**
 * VideoPost routes — all require a valid JWT.
 *
 *   POST   /video-posts              Create a DRAFT post
 *   PATCH  /video-posts/:id          Update caption / listing link (DRAFT only)
 *   POST   /video-posts/:id/video    Upload the video (DRAFT only)
 *   POST   /video-posts/:id/publish  DRAFT → PUBLISHED (ACTIVE vendor required)
 *   POST   /video-posts/:id/archive  Any status → ARCHIVED
 *   DELETE /video-posts/:id          Hard delete + Cloudinary cleanup
 */
@Controller('video-posts')
@UseGuards(JwtAuthGuard)
export class VideoPostsController {
  constructor(private readonly videoPostsService: VideoPostsService) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateVideoPostDto,
  ) {
    return { post: await this.videoPostsService.create(user.id, dto) };
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateVideoPostDto,
  ) {
    return { post: await this.videoPostsService.update(user.id, id, dto) };
  }

  @Post(':id/video')
  @UseInterceptors(
    FileInterceptor('video', { limits: { fileSize: MAX_VIDEO_BYTES } }),
  )
  async uploadVideo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_VIDEO_BYTES }),
          new FileTypeValidator({ fileType: VIDEO_MIME }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    return { post: await this.videoPostsService.uploadVideo(user.id, id, file) };
  }

  @Post(':id/publish')
  async publish(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return { post: await this.videoPostsService.publish(user.id, id) };
  }

  @Post(':id/archive')
  async archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return { post: await this.videoPostsService.archive(user.id, id) };
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.videoPostsService.remove(user.id, id);
  }
}
