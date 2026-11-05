import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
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

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [configuration],
    }),
    PrismaModule,
    CloudinaryModule,
    AuthModule,
    UsersModule,
    VendorsModule,
    CategoriesModule,
    ListingsModule,
    StoresModule,
    VideoPostsModule,
    HealthModule,
  ],
})
export class AppModule {}
