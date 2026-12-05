import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import configuration from './config/configuration';
import { HealthModule } from './modules/health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { CloudinaryModule } from './cloudinary/cloudinary.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { VendorsModule } from './modules/vendors/vendors.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { ListingsModule } from './modules/listings/listings.module';
import { StoresModule } from './modules/stores/stores.module';
import { VideoPostsModule } from './modules/video-posts/video-posts.module';
import { MessagesModule } from './modules/messages/messages.module';
import { CreatorsModule } from './modules/creators/creators.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [configuration],
    }),
    // Baseline abuse control — generous enough for normal browsing;
    // sensitive endpoints tighten it further via @Throttle.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule,
    CloudinaryModule,
    AuthModule,
    UsersModule,
    VendorsModule,
    CategoriesModule,
    ListingsModule,
    StoresModule,
    VideoPostsModule,
    MessagesModule,
    CreatorsModule,
    HealthModule,
  ],
})
export class AppModule {}
