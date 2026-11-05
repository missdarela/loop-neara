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
  app.enableCors({
    origin: frontendUrl.split(',').map((origin) => origin.trim()),
    credentials: true,
  });

  const port = configService.get<number>('port', 4000);
  await app.listen(port);

  console.log(`LOOP NEARA API is running on http://localhost:${port}/api`);
}

void bootstrap();
