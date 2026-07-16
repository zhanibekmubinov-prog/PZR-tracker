/**
 * Наполнение справочников: номенклатура (НКТ/Пакеры/АГРП),
 * районы и объекты, пороги уведомлений.
 * Идемпотентно (upsert) — можно запускать повторно.
 * Запуск:  npm run prisma:seed
 */
import { PrismaClient } from '@prisma/client';
import { Category, SiteType } from '../src/constants';

const prisma = new PrismaClient();

const NKT_SIZES = ['89', '73', '60', '114'];
const NKT_THREADS = ['TMK', 'VAM', 'EUE', 'NUE', 'NEW VAM'];
const PACKER_SIZES = ['92', '112', '114', '116', '118', '122', '136', '142', '145', '152'];
const PACKER_TYPES = ['ПРО-ЯМО', 'ПРО-ШМ'];
const AGRP_TYPES = ['65×70', '80×105'];

async function seedPositions() {
  const upsertPosition = (data: {
    category: Category;
    code: string;
    displayName: string;
    size?: string;
    thread?: string;
    ptype?: string;
  }) =>
    prisma.position.upsert({
      where: { code: data.code },
      update: { displayName: data.displayName },
      create: data,
    });

  for (const size of NKT_SIZES)
    for (const thread of NKT_THREADS)
      await upsertPosition({
        category: Category.NKT,
        code: `NKT|${size}|${thread}`,
        displayName: `${size} мм ${thread}`,
        size,
        thread,
      });

  for (const ptype of PACKER_TYPES)
    for (const size of PACKER_SIZES)
      await upsertPosition({
        category: Category.PACKER,
        code: `PACKER|${size}|${ptype}`,
        displayName: `${ptype} ${size} мм`,
        size,
        ptype,
      });

  for (const ptype of AGRP_TYPES)
    await upsertPosition({
      category: Category.AGRP,
      code: `AGRP||${ptype}`,
      displayName: `АГРП ${ptype}`,
      ptype,
    });
}

const STRUCTURE: { district: string; sites: { name: string; type: SiteType }[] }[] = [
  {
    district: 'Атырау',
    sites: [
      { name: 'База «CIS» Атамбаева', type: SiteType.BASE },
      { name: 'База «ZMS» Телевышка', type: SiteType.BASE },
    ],
  },
  {
    district: 'ЖылыойМунайгаз',
    sites: [
      { name: 'С.Нуржанов, скв. №427', type: SiteType.WELL },
      { name: 'С.Нуржанов, скв. №432', type: SiteType.WELL },
      { name: 'С.Нуржанов, скв. №501', type: SiteType.WELL },
      { name: 'С.Нуржанов, скв. №415', type: SiteType.WELL },
      { name: 'С.Нуржанов, скв. №513', type: SiteType.WELL },
      { name: 'С.Нуржанов, скв. №706', type: SiteType.WELL },
      { name: 'З.Прорва, скв. №468', type: SiteType.WELL },
      { name: 'База ДостыкВест', type: SiteType.BASE },
    ],
  },
  {
    district: 'ЖайыкМунайГаз',
    sites: [
      { name: 'ЮВН, скв. №Г-20', type: SiteType.WELL },
      { name: 'ЮВН, скв. №24', type: SiteType.WELL },
      { name: 'ЮВН, скв. №55', type: SiteType.WELL },
      { name: 'ЮВН, скв. №59', type: SiteType.WELL },
      { name: 'ЮВН, скв. №1', type: SiteType.WELL },
    ],
  },
  { district: 'КайнарМунайГаз', sites: [{ name: 'Молдабек', type: SiteType.FIELD }] },
  { district: 'Байганин', sites: [{ name: 'Каратобе', type: SiteType.FIELD }] },
];

async function seedStructure() {
  for (const d of STRUCTURE) {
    const district = await prisma.district.upsert({
      where: { name: d.district },
      update: {},
      create: { name: d.district },
    });
    for (const s of d.sites) {
      await prisma.site.upsert({
        where: { name: s.name },
        update: { type: s.type, districtId: district.id },
        create: { name: s.name, type: s.type, districtId: district.id },
      });
    }
  }
}

async function seedSettings() {
  const defaults: Record<string, string> = {
    'threshold.defectNkt': '50',
    'threshold.repairPackers': '20',
    'threshold.repairAgrp': '10',
    'session.idleMinutes': '30',
  };
  for (const [key, value] of Object.entries(defaults)) {
    await prisma.appSetting.upsert({ where: { key }, update: {}, create: { key, value } });
  }
}

async function main() {
  await seedPositions();
  await seedStructure();
  await seedSettings();
  const positions = await prisma.position.count();
  const sites = await prisma.site.count();
  const districts = await prisma.district.count();
  // eslint-disable-next-line no-console
  console.log(`Готово: позиций ${positions}, районов ${districts}, объектов ${sites}.`);
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
