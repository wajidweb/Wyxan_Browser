import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  app.useBodyParser('json', { limit: '512kb' });
  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('port');

  app.enableShutdownHooks();
  await app.listen(port);
}

void bootstrap();
