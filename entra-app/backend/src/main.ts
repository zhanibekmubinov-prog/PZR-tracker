import { NestFactory } from '@nestjs/core';
import { RequestMethod } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Заголовки безопасности (XSS и пр.)
  app.use(helmet());

  // За обратным прокси Azure App Service — доверяем заголовкам X-Forwarded-* (HTTPS, IP клиента)
  const express = app.getHttpAdapter().getInstance();
  express.set('trust proxy', 1);

  // CORS: список origin из переменной окружения (через запятую)
  app.enableCors({
    origin: (process.env.FRONTEND_ORIGIN || 'http://localhost:3000').split(',').map((s) => s.trim()),
    credentials: true,
  });

  // Префикс /api для всех маршрутов, кроме health check (/health для Azure)
  app.setGlobalPrefix('api', { exclude: [{ path: 'health', method: RequestMethod.GET }] });

  // Централизованная обработка ошибок
  app.useGlobalFilters(new AllExceptionsFilter());

  // Корректная обработка перезапуска/остановки (закрытие соединений Prisma)
  app.enableShutdownHooks();

  // Azure App Service задаёт порт через переменную окружения PORT
  const port = process.env.PORT || 4000;
  await app.listen(port, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(`Backend listening on port ${port}`);
}
bootstrap();
