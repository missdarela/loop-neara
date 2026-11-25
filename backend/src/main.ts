import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // All routes are served under /api (e.g. /api/health)
  app.setGlobalPrefix('api');

  // Validate + transform request bodies against DTOs, reject unknown fields
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Allow the Next.js frontend to call the API
  const frontendUrl = configService.get<string>(
    'frontendUrl',
    'http://localhost:3000',
  );
  const nodeEnv = configService.get<string>('nodeEnv', 'development');
  const allowedOrigins = frontendUrl.split(',').map((origin) => origin.trim());
  app.enableCors({
    // In dev, also accept any localhost/127.0.0.1 port — IDE browser
    // previews proxy the frontend through arbitrary local ports.
    origin:
      nodeEnv === 'development'
        ? [...allowedOrigins, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/]
        : allowedOrigins,
    credentials: true,
  });

  const port = configService.get<number>('port', 4000);
  await app.listen(port);

  console.log(`LOOP NEARA API is running on http://localhost:${port}/api`);
}

void bootstrap();
