import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Bucket, OperationType, Role } from '../constants';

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
  toSiteId: string;
  quantity: number;
  comment?: string;
}

export interface WellTransferDto {
  siteId: string;
  positionId: string;
  direction: 'in' | 'out'; // in = устье→в скважине (спуск), out = в скважине→устье (подъём)
  quantity: number;
  comment?: string;
}

export interface WriteoffDto {
  positionId: string;
  siteId: string;
  bucket: string;
  quantity: number;
  comment?: string;
}

export interface RepairTransferDto {
  siteId: string;
  positionId: string;
  direction: 'in' | 'out'; // in = отправить в ремонт, out = вернуть из ремонта
  quantity: number;
  comment?: string;
}

// Порядок автоматического списания у объекта-источника: устье → база → месторождение → в скважине.
// Брак/ремонт (SPECIAL) обычными перемещениями не трогаем.
const SOURCE_ORDER: string[] = [Bucket.WELLHEAD, Bucket.BASE, Bucket.FIELD, Bucket.INWELL];

export interface AdjustDto {
  positionId: string;
  siteId: string;
  bucket: string;
  newQuantity: number;
  comment?: string;
}

export interface AddEquipmentDto {
  // Либо существующая позиция…
  positionId?: string;
  // …либо создать новую номенклатурную позицию:
  newPosition?: {
    category: string;
    displayName: string;
    size?: string;
    thread?: string;
    ptype?: string;
  };
  siteId: string;
  bucket: string;
  quantity: number;
  comment?: string;
  // Инвентарные номера для пакеров и АГРП. Если не заданы — присвоятся автоматически.
  serials?: string[];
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

  /**
   * Перемещение между объектами. Локации не выбираются:
   *   - у источника списывается автоматически в порядке SOURCE_ORDER (устье→база→месторожд.→скважина);
   *   - у приёмника всё зачисляется на «устье».
   * Если списание охватывает несколько локаций — создаётся операция MOVE на каждую.
   */
  async move(dto: MoveDto, actor: Actor) {
    const { positionId, fromSiteId, toSiteId, comment } = dto;
    const quantity = Math.trunc(Number(dto.quantity));
    if (!quantity || quantity <= 0) throw new BadRequestException('Количество должно быть больше 0');
    if (fromSiteId === toSiteId) throw new BadRequestException('Источник и приёмник совпадают');
    await this.assertRefs(positionId, [fromSiteId, toSiteId]);

    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.stock.findMany({
        where: { siteId: fromSiteId, positionId, bucket: { in: SOURCE_ORDER } },
      });
      const byBucket = new Map(rows.map((r) => [r.bucket, r]));
      const totalAvail = SOURCE_ORDER.reduce((a, b) => a + (byBucket.get(b)?.quantity ?? 0), 0);
      if (totalAvail < quantity)
        throw new BadRequestException(`Недостаточно остатка у источника: доступно ${totalAvail}`);

      let remaining = quantity;
      const created: { fromBucket: string; quantity: number }[] = [];
      for (const bucket of SOURCE_ORDER) {
        if (remaining <= 0) break;
        const st = byBucket.get(bucket);
        const avail = st?.quantity ?? 0;
        if (avail <= 0) continue;
        const take = Math.min(avail, remaining);
        await tx.stock.update({ where: { id: st!.id }, data: { quantity: avail - take } });
        await this.changeStock(tx, toSiteId, positionId, Bucket.WELLHEAD, take);
        await tx.operation.create({
          data: {
            type: OperationType.MOVE,
            positionId,
            fromSiteId,
            fromBucket: bucket,
            toSiteId,
            toBucket: Bucket.WELLHEAD,
            quantity: take,
            userEmail: actor.email,
            comment: comment || null,
          },
        });
        created.push({ fromBucket: bucket, quantity: take });
        remaining -= take;
      }
      return { moved: quantity, parts: created };
    });
  }

  /** Спуск/подъём внутри скважины: устье ↔ в скважине. Пишется операция MOVE. */
  async wellTransfer(dto: WellTransferDto, actor: Actor) {
    const { siteId, positionId, direction, comment } = dto;
    const quantity = Math.trunc(Number(dto.quantity));
    if (!quantity || quantity <= 0) throw new BadRequestException('Количество должно быть больше 0');
    if (direction !== 'in' && direction !== 'out')
      throw new BadRequestException('Неверное направление');
    await this.assertRefs(positionId, [siteId]);
    const from = direction === 'in' ? Bucket.WELLHEAD : Bucket.INWELL;
    const to = direction === 'in' ? Bucket.INWELL : Bucket.WELLHEAD;

    return this.prisma.$transaction(async (tx) => {
      await this.changeStock(tx, siteId, positionId, from, -quantity);
      await this.changeStock(tx, siteId, positionId, to, quantity);
      return tx.operation.create({
        data: {
          type: OperationType.MOVE,
          positionId,
          fromSiteId: siteId,
          fromBucket: from,
          toSiteId: siteId,
          toBucket: to,
          quantity,
          userEmail: actor.email,
          comment: comment || (direction === 'in' ? 'Спуск в скважину' : 'Подъём из скважины'),
        },
      });
    });
  }

  /**
   * Отправка в ремонт и возврат из ремонта — внутри одного объекта.
   *   in  — списываем из рабочих локаций (устье→база→месторожд.→скважина) в «В ремонте»;
   *   out — возвращаем из «В ремонте» в основную локацию объекта
   *         (база → БАЗА, месторождение → МЕСТОРОЖД., скважина → УСТЬЕ).
   */
  async repairTransfer(dto: RepairTransferDto, actor: Actor) {
    const { siteId, positionId, direction, comment } = dto;
    const quantity = Math.trunc(Number(dto.quantity));
    if (!quantity || quantity <= 0) throw new BadRequestException('Количество должно быть больше 0');
    if (direction !== 'in' && direction !== 'out')
      throw new BadRequestException('Неверное направление');
    await this.assertRefs(positionId, [siteId]);

    const site = await this.prisma.site.findUnique({ where: { id: siteId } });
    if (!site) throw new NotFoundException('Объект не найден');
    // Куда возвращать из ремонта — зависит от типа объекта
    const mainBucket =
      site.type === 'BASE' ? Bucket.BASE : site.type === 'FIELD' ? Bucket.FIELD : Bucket.WELLHEAD;

    return this.prisma.$transaction(async (tx) => {
      if (direction === 'out') {
        await this.changeStock(tx, siteId, positionId, Bucket.REPAIR, -quantity);
        await this.changeStock(tx, siteId, positionId, mainBucket, quantity);
        return tx.operation.create({
          data: {
            type: OperationType.MOVE,
            positionId,
            fromSiteId: siteId,
            fromBucket: Bucket.REPAIR,
            toSiteId: siteId,
            toBucket: mainBucket,
            quantity,
            userEmail: actor.email,
            comment: comment?.trim() || 'Возврат из ремонта',
          },
        });
      }

      // Отправка в ремонт: списываем по порядку из рабочих локаций
      const rows = await tx.stock.findMany({
        where: { siteId, positionId, bucket: { in: SOURCE_ORDER } },
      });
      const byBucket = new Map(rows.map((r) => [r.bucket, r]));
      const avail = SOURCE_ORDER.reduce((a, b) => a + (byBucket.get(b)?.quantity ?? 0), 0);
      if (avail < quantity)
        throw new BadRequestException(`Недостаточно остатка на объекте: доступно ${avail}`);

      let remaining = quantity;
      const created: any[] = [];
      for (const bucket of SOURCE_ORDER) {
        if (remaining <= 0) break;
        const st = byBucket.get(bucket);
        const has = st?.quantity ?? 0;
        if (has <= 0) continue;
        const take = Math.min(has, remaining);
        await tx.stock.update({ where: { id: st!.id }, data: { quantity: has - take } });
        await this.changeStock(tx, siteId, positionId, Bucket.REPAIR, take);
        created.push(
          await tx.operation.create({
            data: {
              type: OperationType.MOVE,
              positionId,
              fromSiteId: siteId,
              fromBucket: bucket,
              toSiteId: siteId,
              toBucket: Bucket.REPAIR,
              quantity: take,
              userEmail: actor.email,
              comment: comment?.trim() || 'Отправлено в ремонт',
            },
          }),
        );
        remaining -= take;
      }
      return { moved: quantity, parts: created.length };
    });
  }

  /** Списание: единицы уходят из учёта. Пишется операция WRITEOFF, общий остаток уменьшается. */
  async writeoff(dto: WriteoffDto, actor: Actor) {
    const { positionId, siteId, bucket } = dto;
    const quantity = Math.trunc(Number(dto.quantity));
    const reason = (dto.comment || '').trim();
    if (!quantity || quantity <= 0) throw new BadRequestException('Количество должно быть больше 0');
    if (!reason) throw new BadRequestException('Укажите причину списания');
    if (!BUCKETS.includes(bucket)) throw new BadRequestException('Неверная локация (bucket)');
    await this.assertRefs(positionId, [siteId]);

    return this.prisma.$transaction(async (tx) => {
      await this.changeStock(tx, siteId, positionId, bucket, -quantity);
      return tx.operation.create({
        data: {
          type: OperationType.WRITEOFF,
          positionId,
          fromSiteId: siteId,
          fromBucket: bucket,
          quantity,
          userEmail: actor.email,
          comment: reason,
        },
      });
    });
  }

  /** Создать новый объект (по умолчанию — скважина). */
  async createSite(name: string, type?: string, districtId?: string | null) {
    const clean = (name || '').trim();
    if (!clean) throw new BadRequestException('Укажите название объекта');
    const exists = await this.prisma.site.findUnique({ where: { name: clean } });
    if (exists) throw new BadRequestException('Объект с таким названием уже существует');
    return this.prisma.site.create({
      data: { name: clean, type: type || 'WELL', districtId: districtId || null },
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

  /**
   * Добавление оборудования (первичный ввод). Можно выбрать существующую позицию
   * или создать новую номенклатурную позицию. Увеличивает остаток и пишет операцию INITIAL.
   */
  async addEquipment(dto: AddEquipmentDto, actor: Actor) {
    const quantity = Math.trunc(Number(dto.quantity));
    if (Number.isNaN(quantity) || quantity <= 0)
      throw new BadRequestException('Укажите количество больше нуля');
    if (!BUCKETS.includes(dto.bucket)) throw new BadRequestException('Неверная локация (bucket)');
    const site = await this.prisma.site.findUnique({ where: { id: dto.siteId } });
    if (!site) throw new NotFoundException('Объект не найден');

    return this.prisma.$transaction(async (tx) => {
      let positionId = dto.positionId;

      if (!positionId) {
        const np = dto.newPosition;
        if (!np || !np.category || !np.displayName?.trim())
          throw new BadRequestException('Укажите категорию и название нового оборудования');
        const category = np.category.toUpperCase();
        if (!['NKT', 'PACKER', 'AGRP'].includes(category))
          throw new BadRequestException('Неизвестная категория');
        const displayName = np.displayName.trim();
        // code уникален — строим из категории, названия и размера, при коллизии добавляем суффикс
        const base = [category, displayName, np.size?.trim()].filter(Boolean).join(' | ');
        let code = base;
        let n = 1;
        while (await tx.position.findUnique({ where: { code } })) code = `${base} #${++n}`;
        const pos = await tx.position.create({
          data: {
            category,
            code,
            displayName,
            size: np.size?.trim() || null,
            thread: np.thread?.trim() || null,
            ptype: np.ptype?.trim() || null,
          },
        });
        positionId = pos.id;
      } else {
        const pos = await tx.position.findUnique({ where: { id: positionId } });
        if (!pos) throw new NotFoundException('Позиция не найдена');
      }

      await this.changeStock(tx, dto.siteId, positionId, dto.bucket, quantity);

      // Пакеры и АГРП учитываются поштучно — заводим инвентарные номера
      const pos = await tx.position.findUnique({ where: { id: positionId } });
      const serialPrefix: Record<string, string> = { PACKER: 'ПК', AGRP: 'АГ' };
      if (pos && serialPrefix[pos.category]) {
        const given = (dto.serials || []).map((s) => (s || '').trim()).filter(Boolean);
        if (given.length > 0 && given.length !== quantity)
          throw new BadRequestException(
            `Указано номеров: ${given.length}, а количество: ${quantity} — должно совпадать`,
          );
        if (new Set(given).size !== given.length)
          throw new BadRequestException('Инвентарные номера повторяются');

        let serials = given;
        if (serials.length === 0) {
          // Автонумерация: продолжаем с максимального существующего номера категории
          const prefix = serialPrefix[pos.category];
          const existing = await tx.serialUnit.findMany({
            where: { serial: { startsWith: prefix } },
            select: { serial: true },
          });
          let max = 0;
          for (const e of existing) {
            const m = e.serial.match(/(\d+)\s*$/);
            if (m) max = Math.max(max, Number(m[1]));
          }
          serials = Array.from({ length: quantity }, (_, i) => `${prefix}-${String(max + i + 1).padStart(4, '0')}`);
        } else {
          const clash = await tx.serialUnit.findFirst({ where: { serial: { in: serials } } });
          if (clash) throw new BadRequestException(`Инвентарный номер уже занят: ${clash.serial}`);
        }

        for (const serial of serials) {
          await tx.serialUnit.create({
            data: {
              serial,
              positionId,
              siteId: dto.siteId,
              bucket: dto.bucket,
              status: dto.bucket === Bucket.INWELL ? 'in_well' : 'in_stock',
              trips: 0,
            },
          });
        }
      }

      return tx.operation.create({
        data: {
          type: OperationType.INITIAL,
          positionId,
          toSiteId: dto.siteId,
          toBucket: dto.bucket,
          quantity,
          userEmail: actor.email,
          comment: dto.comment?.trim() || 'Добавление оборудования',
        },
      });
    });
  }

  /** Откат операции: создаёт REVERSAL, применяющий обратное изменение к остаткам.
   *  Администратор откатывает любую операцию; оператор — только свои. */
  async reverse(id: string, actor: { email: string; role?: string }) {
    const op = await this.prisma.operation.findUnique({ where: { id } });
    if (!op) throw new NotFoundException('Операция не найдена');
    if (actor.role !== Role.ADMINISTRATOR && op.userEmail !== actor.email)
      throw new ForbiddenException('Оператор может откатывать только свои операции');
    if (op.type === OperationType.REVERSAL)
      throw new BadRequestException('Нельзя откатить откат');
    const already = await this.prisma.operation.findFirst({ where: { reversalOfId: id } });
    if (already) throw new BadRequestException('Операция уже откачена');

    return this.prisma.$transaction(async (tx) => {
      if (op.type === OperationType.MOVE && op.fromSiteId && op.toSiteId) {
        await this.changeStock(tx, op.fromSiteId, op.positionId, op.fromBucket!, op.quantity);
        await this.changeStock(tx, op.toSiteId, op.positionId, op.toBucket!, -op.quantity);
      } else if (op.type === OperationType.WRITEOFF && op.fromSiteId) {
        // Списание — вернуть единицы обратно на ту же локацию
        await this.changeStock(tx, op.fromSiteId, op.positionId, op.fromBucket!, op.quantity);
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

  /** Плоские справочники для форм: объекты и позиции (с суммарным остатком). */
  async formData() {
    const [sites, positions, sums] = await Promise.all([
      this.prisma.site.findMany({
        include: { district: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.position.findMany({
        where: { active: true },
        orderBy: [{ category: 'asc' }, { displayName: 'asc' }],
      }),
      this.prisma.stock.groupBy({ by: ['positionId'], _sum: { quantity: true } }),
    ]);
    const totalById = new Map(sums.map((s) => [s.positionId, s._sum.quantity || 0]));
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
        total: totalById.get(p.id) || 0,
      })),
    };
  }
}
