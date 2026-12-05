import { Module } from '@nestjs/common';
import { ListingsModule } from '../listings/listings.module';
import { MailModule } from '../../mail/mail.module';
import { VendorsController } from './vendors.controller';
import { VendorsService } from './vendors.service';

@Module({
  imports: [ListingsModule, MailModule],
  controllers: [VendorsController],
  providers: [VendorsService],
  exports: [VendorsService],   // consumed by StoresModule for slug redirect
})
export class VendorsModule {}
