import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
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
import { MessagesModule } from './modules/messages/messages.module';
import { CreatorsModule } from './modules/creators/creators.module';
import { EngagementModule } from './modules/engagement/engagement.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { UserThrottlerGuard } from './common/user-throttler.guard';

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
    MessagesModule,
    CreatorsModule,
    EngagementModule,
    ReviewsModule,
    ReportsModule,
    ModerationModule,
    HealthModule,
  ],
  // Actually enforces the limits above — ThrottlerModule.forRoot only
  // configures storage; without this guard every @Throttle is a no-op.
  providers: [{ provide: APP_GUARD, useClass: UserThrottlerGuard }],
})
export class AppModule {}
