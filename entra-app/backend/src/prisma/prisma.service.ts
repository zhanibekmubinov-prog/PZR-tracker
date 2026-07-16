import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Prisma');
  async onModuleInit() {
    // Не валим запуск приложения, если БД временно недоступна:
    // Prisma переподключится при первом запросе, а /health покажет статус БД.
    try {
      await this.$connect();
    } catch (e) {
      this.logger.error('Не удалось подключиться к БД при старте: ' + (e as Error).message);
    }
  }
  // Корректно закрываем соединения при перезапуске/остановке App Service
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
