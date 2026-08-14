import { Injectable, NotFoundException } from '@nestjs/common';
import { Bucket, Category } from '../constants';
import { PrismaService } from '../prisma/prisma.service';

const CATEGORIES: Category[] = [Category.NKT, Category.PACKER, Category.AGRP];
const BUCKETS: Bucket[] = [
  Bucket.BASE,
  Bucket.FIELD,
  Bucket.WELLHEAD,
  Bucket.INWELL,
  Bucket.REPAIR,
  Bucket.SPECIAL,
];

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Данные для дашборда руководителя. */
  async dashboard() {
    const stock = await this.prisma.stock.findMany({
      include: { position: true, site: { include: { district: true } } },
    });

    const byCategory: Record<string, number> = { NKT: 0, PACKER: 0, AGRP: 0 };
    const byBucket: Record<string, number> = { BASE: 0, FIELD: 0, WELLHEAD: 0, INWELL: 0, REPAIR: 0, SPECIAL: 0 };
    const byBucketCat: Record<string, Record<string, number>> = {
      BASE: { NKT: 0, PACKER: 0, AGRP: 0 },
      FIELD: { NKT: 0, PACKER: 0, AGRP: 0 },
      WELLHEAD: { NKT: 0, PACKER: 0, AGRP: 0 },
      INWELL: { NKT: 0, PACKER: 0, AGRP: 0 },
      REPAIR: { NKT: 0, PACKER: 0, AGRP: 0 },
      SPECIAL: { NKT: 0, PACKER: 0, AGRP: 0 },
    };
    const specialByCategory: Record<string, number> = { NKT: 0, PACKER: 0, AGRP: 0 }; // брак
    const repairByCategory: Record<string, number> = { NKT: 0, PACKER: 0, AGRP: 0 }; // в ремонте
    const districtMap = new Map<string, number>();
    const districtCat = new Map<string, Record<string, number>>();
    // Разбивка по объектам внутри каждой локации (для детального окна)
    type BSite = { name: string; district: string; byCat: Record<string, number>; total: number };
    const bucketSites = new Map<string, Map<string, BSite>>();
    let total = 0;

    for (const s of stock) {
      total += s.quantity;
      byCategory[s.position.category] += s.quantity;
      byBucket[s.bucket] += s.quantity;
      byBucketCat[s.bucket][s.position.category] += s.quantity;
      if (s.bucket === Bucket.SPECIAL) specialByCategory[s.position.category] += s.quantity;
      if (s.bucket === Bucket.REPAIR) repairByCategory[s.position.category] += s.quantity;
      const dName = s.site.district?.name || 'Без района';
      districtMap.set(dName, (districtMap.get(dName) || 0) + s.quantity);
      if (!districtCat.has(dName)) districtCat.set(dName, { NKT: 0, PACKER: 0, AGRP: 0 });
      districtCat.get(dName)![s.position.category] += s.quantity;

      if (!bucketSites.has(s.bucket)) bucketSites.set(s.bucket, new Map());
      const bm = bucketSites.get(s.bucket)!;
      let rec = bm.get(s.siteId);
      if (!rec) {
        rec = { name: s.site.name, district: dName, byCat: { NKT: 0, PACKER: 0, AGRP: 0 }, total: 0 };
        bm.set(s.siteId, rec);
      }
      rec.byCat[s.position.category] += s.quantity;
      rec.total += s.quantity;
    }

    const bucketDetail: Record<string, { sites: BSite[] }> = {};
    for (const [bucket, m] of bucketSites.entries()) {
      bucketDetail[bucket] = { sites: [...m.values()].sort((a, b) => b.total - a.total) };
    }

    // Пороги уведомлений из настроек + расчёт предупреждений.
    const settingRows = await this.prisma.appSetting.findMany({
      where: {
        key: {
          in: [
            'threshold.defectNkt',
            'threshold.repairNkt',
            'threshold.repairPackers',
            'threshold.repairAgrp',
            'tripLimit.PACKER',
            'tripLimit.AGRP',
          ],
        },
      },
    });
    const s = new Map(settingRows.map((r) => [r.key, Number(r.value) || 0]));
    const thresholds = {
      defectNkt: s.get('threshold.defectNkt') ?? 50,
      repairNkt: s.get('threshold.repairNkt') ?? 50,
      repairPackers: s.get('threshold.repairPackers') ?? 20,
      repairAgrp: s.get('threshold.repairAgrp') ?? 10,
    };
    const alerts: { level: 'red' | 'amber'; text: string }[] = [];
    if (specialByCategory.NKT > thresholds.defectNkt)
      alerts.push({
        level: 'red',
        text: `Бракованных труб (НКТ): ${specialByCategory.NKT} — превышен лимит ${thresholds.defectNkt}`,
      });
    if (repairByCategory.NKT > thresholds.repairNkt)
      alerts.push({
        level: 'amber',
        text: `НКТ в ремонте: ${repairByCategory.NKT} — превышен лимит ${thresholds.repairNkt}`,
      });
    if (repairByCategory.PACKER > thresholds.repairPackers)
      alerts.push({
        level: 'amber',
        text: `Пакеров в ремонте: ${repairByCategory.PACKER} — превышен лимит ${thresholds.repairPackers}`,
      });
    if (repairByCategory.AGRP > thresholds.repairAgrp)
      alerts.push({
        level: 'amber',
        text: `АГРП в ремонте: ${repairByCategory.AGRP} — превышен лимит ${thresholds.repairAgrp}`,
      });

    // Предупреждения по лимиту рейсов (пакеры, АГРП)
    const tripLimits: Record<string, number> = {
      PACKER: s.get('tripLimit.PACKER') ?? 10,
      AGRP: s.get('tripLimit.AGRP') ?? 8,
    };
    const CAT_NAME: Record<string, string> = { PACKER: 'Пакеры', AGRP: 'АГРП' };
    const units = await this.prisma.serialUnit.findMany({
      where: { position: { category: { in: ['PACKER', 'AGRP'] } } },
      include: { position: true },
    });
    const overLimit: Record<string, string[]> = { PACKER: [], AGRP: [] };
    for (const u of units) {
      const limit = tripLimits[u.position.category] || 0;
      if (limit > 0 && u.trips >= limit) overLimit[u.position.category].push(u.serial);
    }
    for (const cat of ['PACKER', 'AGRP']) {
      const list = overLimit[cat];
      if (list.length)
        alerts.push({
          level: 'red',
          text: `${CAT_NAME[cat]} — достигнут лимит рейсов (${tripLimits[cat]}): ${list
            .slice(0, 8)
            .join(', ')}${list.length > 8 ? ` и ещё ${list.length - 8}` : ''} — требуется обслуживание`,
        });
    }

    return {
      total,
      byCategory,
      byBucket,
      byBucketCat,
      bucketDetail,
      defectNkt: specialByCategory.NKT, // брак НКТ
      repairNkt: repairByCategory.NKT, // НКТ в ремонте
      repairPackers: repairByCategory.PACKER, // пакеры в ремонте
      repairAgrp: repairByCategory.AGRP, // АГРП в ремонте
      defectPackers: specialByCategory.PACKER, // брак пакеров
      defectAgrp: specialByCategory.AGRP, // брак АГРП
      thresholds,
      tripLimits,
      unitsOverLimit: overLimit.PACKER.length + overLimit.AGRP.length,
      alerts,
      byDistrict: [...districtMap.entries()]
        .map(([district, quantity]) => ({
          district,
          quantity,
          byCat: districtCat.get(district) || { NKT: 0, PACKER: 0, AGRP: 0 },
        }))
        .sort((a, b) => b.quantity - a.quantity),
    };
  }

  /** Объекты, сгруппированные по районам, с итогами. */
  async sites() {
    const districts = await this.prisma.district.findMany({ orderBy: { name: 'asc' } });
    const sites = await this.prisma.site.findMany({
      include: { stock: { include: { position: true } } },
      orderBy: { name: 'asc' },
    });

    // Разбивка остатков объекта по категориям (НКТ / Пакеры / АГРП).
    const catOf = (siteId: string) => {
      const byCat: Record<string, number> = {};
      for (const c of CATEGORIES) byCat[c] = 0;
      const site = sites.find((s) => s.id === siteId)!;
      for (const st of site.stock) byCat[st.position.category] = (byCat[st.position.category] || 0) + st.quantity;
      return byCat;
    };
    const totalOf = (siteId: string) =>
      sites.find((s) => s.id === siteId)!.stock.reduce((a, b) => a + b.quantity, 0);
    // Сумма разбивок нескольких объектов
    const sumCats = (siteIds: string[]) => {
      const byCat: Record<string, number> = {};
      for (const c of CATEGORIES) byCat[c] = 0;
      for (const id of siteIds) {
        const c = catOf(id);
        for (const k of CATEGORIES) byCat[k] += c[k] || 0;
      }
      return byCat;
    };
    const mapSite = (s: (typeof sites)[number]) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      total: totalOf(s.id),
      byCat: catOf(s.id),
    });

    const groups = districts.map((d) => {
      const dSites = sites.filter((s) => s.districtId === d.id);
      return {
        id: d.id,
        name: d.name,
        total: dSites.reduce((a, s) => a + totalOf(s.id), 0),
        byCat: sumCats(dSites.map((s) => s.id)),
        sites: dSites.map(mapSite),
      };
    });
    const orphan = sites.filter((s) => !s.districtId);
    if (orphan.length) {
      groups.push({
        id: 'none',
        name: 'Без района',
        total: orphan.reduce((a, s) => a + totalOf(s.id), 0),
        byCat: sumCats(orphan.map((s) => s.id)),
        sites: orphan.map(mapSite),
      });
    }
    return groups;
  }

  /** Детализация объекта: номенклатура по категориям с разбивкой по локациям. */
  async siteDetail(siteId: string) {
    const site = await this.prisma.site.findUnique({
      where: { id: siteId },
      include: { district: true },
    });
    if (!site) throw new NotFoundException('Объект не найден');

    const stock = await this.prisma.stock.findMany({
      where: { siteId },
      include: { position: true },
    });

    type Row = {
      positionId: string;
      displayName: string;
      size: string | null;
      thread: string | null;
      ptype: string | null;
      byBucket: Record<string, number>;
      total: number;
    };
    const byCat = new Map<string, Map<string, Row>>();
    for (const c of CATEGORIES) byCat.set(c, new Map());
    let total = 0;

    for (const s of stock) {
      total += s.quantity;
      const m = byCat.get(s.position.category)!;
      let row = m.get(s.positionId);
      if (!row) {
        row = {
          positionId: s.positionId,
          displayName: s.position.displayName,
          size: s.position.size,
          thread: s.position.thread,
          ptype: s.position.ptype,
          byBucket: { BASE: 0, FIELD: 0, WELLHEAD: 0, INWELL: 0, REPAIR: 0, SPECIAL: 0 },
          total: 0,
        };
        m.set(s.positionId, row);
      }
      row.byBucket[s.bucket] += s.quantity;
      row.total += s.quantity;
    }

    const categories = CATEGORIES.map((c) => {
      const rows = [...byCat.get(c)!.values()]
        .filter((r) => r.total > 0)
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'ru', { numeric: true }));
      return { category: c, total: rows.reduce((a, r) => a + r.total, 0), rows };
    }).filter((c) => c.rows.length > 0);

    return {
      site: { id: site.id, name: site.name, type: site.type, district: site.district?.name ?? null },
      total,
      categories,
    };
  }

  /**
   * Единый отчёт по объектам: для каждого объекта — какие позиции (НКТ/Пакеры/АГРП)
   * и сколько, с разбивкой по локациям. Сгруппировано по районам.
   */
  async objectsReport() {
    const stock = await this.prisma.stock.findMany({
      include: { position: true, site: { include: { district: true } } },
    });

    type Row = {
      positionId: string;
      displayName: string;
      category: string;
      byBucket: Record<string, number>;
      total: number;
    };
    type SiteAgg = { id: string; name: string; district: string; total: number; rows: Map<string, Row> };
    const siteMap = new Map<string, SiteAgg>();

    for (const s of stock) {
      let site = siteMap.get(s.siteId);
      if (!site) {
        site = {
          id: s.siteId,
          name: s.site.name,
          district: s.site.district?.name || 'Без района',
          total: 0,
          rows: new Map(),
        };
        siteMap.set(s.siteId, site);
      }
      let row = site.rows.get(s.positionId);
      if (!row) {
        row = {
          positionId: s.positionId,
          displayName: s.position.displayName,
          category: s.position.category,
          byBucket: { BASE: 0, FIELD: 0, WELLHEAD: 0, INWELL: 0, REPAIR: 0, SPECIAL: 0 },
          total: 0,
        };
        site.rows.set(s.positionId, row);
      }
      row.byBucket[s.bucket] += s.quantity;
      row.total += s.quantity;
      site.total += s.quantity;
    }

    const districts = new Map<string, { name: string; total: number; sites: any[] }>();
    for (const site of siteMap.values()) {
      const rows = [...site.rows.values()].sort(
        (a, b) =>
          CATEGORIES.indexOf(a.category as Category) - CATEGORIES.indexOf(b.category as Category) ||
          a.displayName.localeCompare(b.displayName, 'ru', { numeric: true }),
      );
      const d = districts.get(site.district) || { name: site.district, total: 0, sites: [] };
      d.sites.push({ id: site.id, name: site.name, total: site.total, rows });
      d.total += site.total;
      districts.set(site.district, d);
    }

    return [...districts.values()]
      .map((d) => ({ ...d, sites: d.sites.sort((a, b) => b.total - a.total) }))
      .sort((a, b) => b.total - a.total);
  }

  /** Номенклатура с суммарным остатком по каждой позиции. */
  async positions() {
    const positions = await this.prisma.position.findMany({
      orderBy: [{ category: 'asc' }, { displayName: 'asc' }],
    });
    const sums = await this.prisma.stock.groupBy({ by: ['positionId'], _sum: { quantity: true } });
    const totalById = new Map(sums.map((s) => [s.positionId, s._sum.quantity || 0]));
    return positions.map((p) => ({ ...p, total: totalById.get(p.id) || 0 }));
  }

  /** Список районов. */
  async listDistricts() {
    return this.prisma.district.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } });
  }

  private async resolveDistrictId(name?: string | null): Promise<string | null> {
    const n = (name || '').trim();
    if (!n) return null;
    const existing = await this.prisma.district.findUnique({ where: { name: n } });
    if (existing) return existing.id;
    const created = await this.prisma.district.create({ data: { name: n } });
    return created.id;
  }

  /** Создать объект (название, тип, район — район создаётся, если новый). */
  async createSiteFull(dto: { name: string; type?: string; district?: string }) {
    const name = (dto.name || '').trim();
    if (!name) throw new NotFoundException('Укажите название объекта');
    const exists = await this.prisma.site.findUnique({ where: { name } });
    if (exists) throw new NotFoundException('Объект с таким названием уже существует');
    const districtId = await this.resolveDistrictId(dto.district);
    return this.prisma.site.create({ data: { name, type: dto.type || 'WELL', districtId } });
  }

  /** Переименовать / изменить тип / сменить район объекта. */
  async updateSite(id: string, dto: { name?: string; type?: string; district?: string }) {
    const site = await this.prisma.site.findUnique({ where: { id } });
    if (!site) throw new NotFoundException('Объект не найден');
    const data: { name?: string; type?: string; districtId?: string | null } = {};
    if (dto.name != null) {
      const n = dto.name.trim();
      if (!n) throw new NotFoundException('Название не может быть пустым');
      const other = await this.prisma.site.findUnique({ where: { name: n } });
      if (other && other.id !== id) throw new NotFoundException('Объект с таким названием уже существует');
      data.name = n;
    }
    if (dto.type != null) data.type = dto.type;
    if (dto.district !== undefined) data.districtId = await this.resolveDistrictId(dto.district);
    return this.prisma.site.update({ where: { id }, data });
  }

  /** Удалить объект (только пустой и без операций в журнале). */
  async deleteSite(id: string) {
    const site = await this.prisma.site.findUnique({ where: { id } });
    if (!site) throw new NotFoundException('Объект не найден');
    const sum = await this.prisma.stock.aggregate({ where: { siteId: id }, _sum: { quantity: true } });
    if ((sum._sum.quantity || 0) > 0)
      throw new NotFoundException('Нельзя удалить объект с остатками. Сначала переместите оборудование.');
    const opCount = await this.prisma.operation.count({
      where: { OR: [{ fromSiteId: id }, { toSiteId: id }] },
    });
    if (opCount > 0)
      throw new NotFoundException('Нельзя удалить объект: по нему есть операции в журнале.');
    await this.prisma.stock.deleteMany({ where: { siteId: id } });
    await this.prisma.site.delete({ where: { id } });
    return { deleted: true };
  }

  /** Сводная таблица: позиции × локации и позиции × районы (глобально). */
  async summary() {
    const [positions, stock] = await Promise.all([
      this.prisma.position.findMany({ orderBy: [{ category: 'asc' }, { displayName: 'asc' }] }),
      this.prisma.stock.findMany({
        include: { position: true, site: { include: { district: true } } },
      }),
    ]);

    // список районов (по алфавиту, «Без района» в конец)
    const districtNames = [...new Set(stock.map((s) => s.site.district?.name || 'Без района'))].sort(
      (a, b) => (a === 'Без района' ? 1 : b === 'Без района' ? -1 : a.localeCompare(b, 'ru')),
    );

    const zeroBuckets = () => ({ BASE: 0, FIELD: 0, WELLHEAD: 0, INWELL: 0, REPAIR: 0, SPECIAL: 0 });
    const zeroDistricts = () => Object.fromEntries(districtNames.map((d) => [d, 0]));

    type Row = {
      positionId: string;
      displayName: string;
      byBucket: Record<string, number>;
      byDistrict: Record<string, number>;
      total: number;
    };
    const rowByPos = new Map<string, Row>();
    for (const p of positions) {
      rowByPos.set(p.id, {
        positionId: p.id,
        displayName: p.displayName,
        byBucket: zeroBuckets(),
        byDistrict: zeroDistricts(),
        total: 0,
      });
    }
    for (const s of stock) {
      const row = rowByPos.get(s.positionId);
      if (!row) continue;
      const dName = s.site.district?.name || 'Без района';
      row.byBucket[s.bucket] += s.quantity;
      row.byDistrict[dName] = (row.byDistrict[dName] || 0) + s.quantity;
      row.total += s.quantity;
    }

    const catOf = new Map(positions.map((p) => [p.id, p.category]));
    const categories = CATEGORIES.map((cat) => {
      const rows = [...rowByPos.values()].filter((r) => catOf.get(r.positionId) === cat);
      const totalByBucket = zeroBuckets();
      const totalByDistrict = zeroDistricts();
      let total = 0;
      for (const r of rows) {
        for (const b of BUCKETS) totalByBucket[b] += r.byBucket[b];
        for (const d of districtNames) totalByDistrict[d] += r.byDistrict[d];
        total += r.total;
      }
      return { category: cat, rows, totalByBucket, totalByDistrict, total };
    });

    const grand = { byBucket: zeroBuckets(), byDistrict: zeroDistricts(), total: 0 };
    for (const c of categories) {
      for (const b of BUCKETS) grand.byBucket[b] += c.totalByBucket[b];
      for (const d of districtNames) grand.byDistrict[d] += c.totalByDistrict[d];
      grand.total += c.total;
    }

    return { districts: districtNames, categories, grand };
  }

  /** Карточка оборудования: итог, разбивка по объектам и местонахождению, история. */
  async card(positionId: string) {
    const position = await this.prisma.position.findUnique({ where: { id: positionId } });
    if (!position) throw new NotFoundException('Позиция не найдена');

    const stock = await this.prisma.stock.findMany({
      where: { positionId },
      include: { site: { include: { district: true } } },
    });

    const byBucket: Record<string, number> = { BASE: 0, FIELD: 0, WELLHEAD: 0, INWELL: 0, REPAIR: 0, SPECIAL: 0 };
    const bySiteMap = new Map<string, { site: string; district: string; quantity: number }>();
    let total = 0;
    for (const s of stock) {
      total += s.quantity;
      byBucket[s.bucket] += s.quantity;
      const key = s.siteId;
      const prev = bySiteMap.get(key) || {
        site: s.site.name,
        district: s.site.district?.name || 'Без района',
        quantity: 0,
      };
      prev.quantity += s.quantity;
      bySiteMap.set(key, prev);
    }

    const history = await this.prisma.operation.findMany({
      where: { positionId },
      include: { fromSite: true, toSite: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return {
      position,
      total,
      byBucket,
      bySite: [...bySiteMap.values()].sort((a, b) => b.quantity - a.quantity),
      history: history.map((o) => ({
        id: o.id,
        type: o.type,
        quantity: o.quantity,
        from: o.fromSite ? `${o.fromSite.name} · ${o.fromBucket}` : null,
        to: o.toSite ? `${o.toSite.name} · ${o.toBucket}` : null,
        userEmail: o.userEmail,
        comment: o.comment,
        createdAt: o.createdAt,
      })),
    };
  }
}
