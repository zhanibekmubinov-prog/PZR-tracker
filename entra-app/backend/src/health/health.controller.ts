import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Health check для Azure App Service (путь /health, вне префикса /api).
 * Возвращает 200, если приложение живо; поле db показывает доступность БД.
 */
@Controller('health')
export class HealthController {
  private readonly startedAt = Date.now();
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    let db = 'up';
    try {
      await this.prisma.$queryRawUnsafe('SELECT 1');
    } catch {
      db = 'down';
    }
    return {
      status: 'ok',
      db,
      uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
      time: new Date().toISOString(),
    };
  }
}
