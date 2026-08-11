import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { Bucket, OperationType } from '../constants';

type Actor = { email: string };

/**
 * Учёт единиц оборудования с инвентарными номерами (пакеры, АГРП):
 * количество рейсов, лимит рейсов и перемещение внутри объекта
 * (устье ↔ в скважине).
 */
@Injectable()
export class UnitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** Лимиты рейсов по категориям из настроек. */
  async tripLimits(): Promise<Record<string, number>> {
    const s = await this.settings.getAll();
    return {
      PACKER: Number(s['tripLimit.PACKER']) || 0,
      AGRP: Number(s['tripLimit.AGRP']) || 0,
    };
  }

  /** Список единиц с инвентарными номерами. */
  async list(category?: string) {
    const where = category
      ? { position: { category } }
      : { position: { category: { in: ['PACKER', 'AGRP'] } } };
    const [units, sites, limits] = await Promise.all([
      this.prisma.serialUnit.findMany({
        where,
        include: { position: true },
        orderBy: { serial: 'asc' },
      }),
      this.prisma.site.findMany({ include: { district: true } }),
      this.tripLimits(),
    ]);
    const siteMap = new Map(sites.map((s) => [s.id, s]));
    return units.map((u) => {
      const limit = limits[u.position.category] || 0;
      const site = u.siteId ? siteMap.get(u.siteId) : null;
      return {
        id: u.id,
        serial: u.serial,
        category: u.position.category,
        position: u.position.displayName,
        positionId: u.positionId,
        siteId: u.siteId,
        siteName: site?.name ?? null,
        district: site?.district?.name ?? null,
        siteType: site?.type ?? null,
        bucket: u.bucket,
        status: u.status,
        trips: u.trips,
        tripLimit: limit,
        overLimit: limit > 0 && u.trips >= limit,
      };
    });
  }

  /** Единицы, достигшие лимита рейсов — для предупреждений. */
  async overLimit() {
    const all = await this.list();
    return all.filter((u) => u.overLimit);
  }

  /**
   * Перемещение единицы внутри объекта: на устье или в скважину.
   * Спуск в скважину (bucket=INWELL) увеличивает счётчик рейсов.
   * Синхронно переносит количество в Stock, чтобы остатки не разошлись.
   */
  async move(id: string, target: string, actor: Actor) {
    const unit = await this.prisma.serialUnit.findUnique({
      where: { id },
      include: { position: true },
    });
    if (!unit) throw new NotFoundException('Единица не найдена');
    if (!unit.siteId) throw new BadRequestException('У единицы не указан объект');
    if (![Bucket.WELLHEAD, Bucket.INWELL].includes(target as any))
      throw new BadRequestException('Допустимые локации: устье или в скважине');
    if (unit.bucket === target) throw new BadRequestException('Единица уже в этой локации');

    const from = unit.bucket;
    const siteId = unit.siteId;
    const isTrip = target === Bucket.INWELL;

    return this.prisma.$transaction(async (tx) => {
      // Перенос количества в остатках: -1 из старой локации, +1 в новую
      if (from) {
        const src = await tx.stock.findUnique({
          where: { siteId_positionId_bucket: { siteId, positionId: unit.positionId, bucket: from } },
        });
        if (!src || src.quantity < 1)
          throw new BadRequestException('Остаток в исходной локации не найден');
        await tx.stock.update({ where: { id: src.id }, data: { quantity: src.quantity - 1 } });
      }
      const dst = await tx.stock.findUnique({
        where: { siteId_positionId_bucket: { siteId, positionId: unit.positionId, bucket: target } },
      });
      if (dst) {
        await tx.stock.update({ where: { id: dst.id }, data: { quantity: dst.quantity + 1 } });
      } else {
        await tx.stock.create({
          data: { siteId, positionId: unit.positionId, bucket: target, quantity: 1 },
        });
      }

      const updated = await tx.serialUnit.update({
        where: { id },
        data: {
          bucket: target,
          trips: isTrip ? { increment: 1 } : undefined,
          status: isTrip ? 'in_well' : 'in_stock',
        },
      });

      await tx.operation.create({
        data: {
          type: OperationType.MOVE,
          positionId: unit.positionId,
          fromSiteId: siteId,
          fromBucket: from,
          toSiteId: siteId,
          toBucket: target,
          quantity: 1,
          userEmail: actor.email,
          comment: `${unit.serial}: ${isTrip ? 'спуск в скважину' : 'подъём на устье'}${
            isTrip ? ` (рейс №${updated.trips})` : ''
          }`,
        },
      });

      const limits = await this.tripLimits();
      const limit = limits[unit.position.category] || 0;
      return {
        ...updated,
        tripLimit: limit,
        overLimit: limit > 0 && updated.trips >= limit,
      };
    });
  }

  /** Сброс счётчика рейсов (после обслуживания). */
  async resetTrips(id: string) {
    const unit = await this.prisma.serialUnit.findUnique({ where: { id } });
    if (!unit) throw new NotFoundException('Единица не найдена');
    return this.prisma.serialUnit.update({ where: { id }, data: { trips: 0 } });
  }
}
