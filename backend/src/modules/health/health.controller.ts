import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'loop-neara-api',
      message: 'LOOP NEARA API is running',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }
}
