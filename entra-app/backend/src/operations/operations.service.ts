import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Bucket, OperationType } from '../constants';

const BUCKETS: string[] = [
  Bucket.BASE,
  Bucket.FIELD,
  Bucket.WELLHEAD,
  Bucket.INWELL,
  Bucket.SPECIAL,
];

export interface MoveDto {
  positionId: string;
  fromSiteId: string;
  fromBucket: string;
  toSiteId: string;
  toBucket: string;
  quantity: number;
  comment?: string;
}

export interface AdjustDto {
  positionId: string;
  siteId: string;
  bucket: string;
  newQuantity: number;
  comment?: string;
}

export interface JournalQuery {
  category?: string;
  siteId?: string;
  type?: string;
  search?: string;
  take?: number;
}

type Actor = { email: string };

@Injectable()
export class OperationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Изменить остаток в ячейке (site+position+bucket) на delta. Запрещает уход в минус. */
  private async changeStock(
    tx: Prisma.TransactionClient,
    siteId: string,
    positionId: string,
    bucket: string,
    delta: number,
  ) {
    const existing = await tx.stock.findUnique({
      where: { siteId_positionId_bucket: { siteId, positionId, bucket } },
    });
    const next = (existing?.quantity ?? 0) + delta;
    if (next < 0) {
      throw new BadRequestException('Недостаточно остатка в источнике для перемещения');
    }
    if (existing) {
      await tx.stock.update({ where: { id: existing.id }, data: { quantity: next } });
    } else {
      await tx.stock.create({ data: { siteId, positionId, bucket, quantity: next } });
    }
  }

  private async assertRefs(positionId: string, siteIds: string[]) {
    const pos = await this.prisma.position.findUnique({ where: { id: positionId } });
    if (!pos) throw new NotFoundException('Позиция не найдена');
    const uniq = [...new Set(siteIds)];
    const count = await this.prisma.site.count({ where: { id: { in: uniq } } });
    if (count !== uniq.length) throw new NotFoundException('Объект не найден');
  }

  /** Перемещение: источник уменьшается, приёмник увеличивается, пишется операция MOVE. */
  async move(dto: MoveDto, actor: Actor) {
    const { positionId, fromSiteId, fromBucket, toSiteId, toBucket, comment } = dto;
    const quantity = Math.trunc(Number(dto.quantity));
    if (!quantity || quantity <= 0) throw new BadRequestException('Количество должно быть больше 0');
    if (!BUCKETS.includes(fromBucket) || !BUCKETS.includes(toBucket))
      throw new BadRequestException('Неверная локация (bucket)');
    if (fromSiteId === toSiteId && fromBucket === toBucket)
      throw new BadRequestException('Источник и приёмник совпадают');
    await this.assertRefs(positionId, [fromSiteId, toSiteId]);

    return this.prisma.$transaction(async (tx) => {
      await this.changeStock(tx, fromSiteId, positionId, fromBucket, -quantity);
      await this.changeStock(tx, toSiteId, positionId, toBucket, quantity);
      return tx.operation.create({
        data: {
          type: OperationType.MOVE,
          positionId,
          fromSiteId,
          fromBucket,
          toSiteId,
          toBucket,
          quantity,
          userEmail: actor.email,
          comment: comment || null,
        },
      });
    });
  }

  /** Корректировка остатка в ячейке до нового значения. Пишется операция ADJUST с дельтой. */
  async adjust(dto: AdjustDto, actor: Actor) {
    const { positionId, siteId, bucket, comment } = dto;
    const newQuantity = Math.trunc(Number(dto.newQuantity));
    if (Number.isNaN(newQuantity) || newQuantity < 0)
      throw new BadRequestException('Некорректное количество');
    if (!BUCKETS.includes(bucket)) throw new BadRequestException('Неверная локация (bucket)');
    await this.assertRefs(positionId, [siteId]);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.stock.findUnique({
        where: { siteId_positionId_bucket: { siteId, positionId, bucket } },
      });
      const old = existing?.quantity ?? 0;
      const delta = newQuantity - old;
      if (delta === 0) return existing;
      if (existing) {
        await tx.stock.update({ where: { id: existing.id }, data: { quantity: newQuantity } });
      } else {
        await tx.stock.create({ data: { siteId, positionId, bucket, quantity: newQuantity } });
      }
      return tx.operation.create({
        data: {
          type: OperationType.ADJUST,
          positionId,
          toSiteId: siteId,
          toBucket: bucket,
          quantity: delta,
          userEmail: actor.email,
          comment: comment || `Корректировка: ${old} → ${newQuantity}`,
        },
      });
    });
  }

  /** Откат операции: создаёт REVERSAL, применяющий обратное изменение к остаткам. */
  async reverse(id: string, actor: Actor) {
    const op = await this.prisma.operation.findUnique({ where: { id } });
    if (!op) throw new NotFoundException('Операция не найдена');
    if (op.type === OperationType.REVERSAL)
      throw new BadRequestException('Нельзя откатить откат');
    const already = await this.prisma.operation.findFirst({ where: { reversalOfId: id } });
    if (already) throw new BadRequestException('Операция уже откачена');

    return this.prisma.$transaction(async (tx) => {
      if (op.type === OperationType.MOVE && op.fromSiteId && op.toSiteId) {
        await this.changeStock(tx, op.fromSiteId, op.positionId, op.fromBucket!, op.quantity);
        await this.changeStock(tx, op.toSiteId, op.positionId, op.toBucket!, -op.quantity);
      } else if (op.toSiteId) {
        // INITIAL / IMPORT / ADJUST — вычесть внесённое изменение из приёмника
        await this.changeStock(tx, op.toSiteId, op.positionId, op.toBucket!, -op.quantity);
      } else {
        throw new BadRequestException('Эту операцию нельзя откатить автоматически');
      }
      return tx.operation.create({
        data: {
          type: OperationType.REVERSAL,
          positionId: op.positionId,
          fromSiteId: op.toSiteId,
          fromBucket: op.toBucket,
          toSiteId: op.fromSiteId,
          toBucket: op.fromBucket,
          quantity: op.quantity,
          userEmail: actor.email,
          comment: `Откат операции от ${op.createdAt.toISOString().slice(0, 10)}`,
          reversalOfId: id,
        },
      });
    });
  }

  /** Журнал операций с фильтрами. */
  async journal(q: JournalQuery) {
    const where: Prisma.OperationWhereInput = {};
    if (q.type) where.type = q.type;
    if (q.category) where.position = { category: q.category };
    if (q.siteId) where.OR = [{ fromSiteId: q.siteId }, { toSiteId: q.siteId }];
    if (q.search) {
      const s = q.search.trim();
      where.AND = [
        {
          OR: [
            { comment: { contains: s } },
            { position: { displayName: { contains: s } } },
            { userEmail: { contains: s } },
          ],
        },
      ];
    }
    const take = Math.min(Math.max(Number(q.take) || 300, 1), 2000);
    const ops = await this.prisma.operation.findMany({
      where,
      include: { position: true, fromSite: true, toSite: true },
      orderBy: { createdAt: 'desc' },
      take,
    });
    const reversed = new Set(
      (
        await this.prisma.operation.findMany({
          where: { reversalOfId: { in: ops.map((o) => o.id) } },
          select: { reversalOfId: true },
        })
      ).map((r) => r.reversalOfId!),
    );
    return ops.map((o) => ({
      id: o.id,
      type: o.type,
      category: o.position.category,
      position: o.position.displayName,
      quantity: o.quantity,
      fromSite: o.fromSite?.name ?? null,
      fromBucket: o.fromBucket,
      toSite: o.toSite?.name ?? null,
      toBucket: o.toBucket,
      userEmail: o.userEmail,
      comment: o.comment,
      createdAt: o.createdAt,
      reversed: reversed.has(o.id),
      isReversal: o.type === OperationType.REVERSAL,
    }));
  }

  /** Остатки конкретной позиции по ячейкам (site+bucket) — для формы перемещения. */
  async stockOf(positionId: string) {
    const rows = await this.prisma.stock.findMany({
      where: { positionId, quantity: { gt: 0 } },
      include: { site: true },
    });
    return rows.map((r) => ({
      siteId: r.siteId,
      siteName: r.site.name,
      bucket: r.bucket,
      quantity: r.quantity,
    }));
  }

  /** Плоские справочники для форм: объекты и позиции. */
  async formData() {
    const [sites, positions] = await Promise.all([
      this.prisma.site.findMany({
        include: { district: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.position.findMany({
        where: { active: true },
        orderBy: [{ category: 'asc' }, { displayName: 'asc' }],
      }),
    ]);
    return {
      sites: sites.map((s) => ({
        id: s.id,
        name: s.name,
        type: s.type,
        district: s.district?.name ?? null,
      })),
      positions: positions.map((p) => ({
        id: p.id,
        category: p.category,
        displayName: p.displayName,
      })),
    };
  }
}
