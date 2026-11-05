import { Module } from '@nestjs/common';
import { ListingsModule } from '../listings/listings.module';
import { StoresController } from './stores.controller';
import { StoresService } from './stores.service';

@Module({
  imports: [ListingsModule],
  controllers: [StoresController],
  providers: [StoresService],
})
export class StoresModule {}
