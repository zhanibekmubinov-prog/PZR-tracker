/**
 * Разовый перенос данных из офлайн-версии (стартовые-данные.json) в PostgreSQL (SQL Server).
 * Сопоставляет позиции по code и объекты по имени (они уже засеяны seed.ts),
 * заполняет таблицу Stock и создаёт операции INITIAL (для истории).
 *
 * Запуск (из entra-app/backend):
 *   npx ts-node prisma/import-legacy.ts [путь_к_json]
 * По умолчанию берётся ../../../стартовые-данные.json (корень репозитория).
 */
import { PrismaClient } from '@prisma/client';
import { Bucket, OperationType, Category } from '../src/constants';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

const BUCKET_MAP: Record<string, Bucket> = {
  base: Bucket.BASE,
  field: Bucket.FIELD,
  wellhead: Bucket.WELLHEAD,
  inwell: Bucket.INWELL,
  special: Bucket.SPECIAL,
};

function codeForOfflinePosition(category: Category, p: any): string {
  if (category === Category.NKT) return `NKT|${p.size}|${p.thread}`;
  if (category === Category.PACKER) return `PACKER|${p.size}|${p.type}`;
  return `AGRP||${p.type}`;
}

async function main() {
  const file = process.argv[2] || path.resolve(__dirname, '../../../стартовые-данные.json');
  if (!fs.existsSync(file)) {
    throw new Error(`Файл не найден: ${file}`);
  }
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));

  // offlinePosId -> code
  const posCode = new Map<string, string>();
  for (const p of data.positions.nkt || []) posCode.set(p.id, codeForOfflinePosition(Category.NKT, p));
  for (const p of data.positions.packers || []) posCode.set(p.id, codeForOfflinePosition(Category.PACKER, p));
  for (const p of data.positions.agrp || []) posCode.set(p.id, codeForOfflinePosition(Category.AGRP, p));

  // code -> DB Position id
  const dbPositions = await prisma.position.findMany();
  const positionIdByCode = new Map(dbPositions.map((p) => [p.code, p.id]));

  // offline field id -> field name; DB Site by name
  const fieldName = new Map<string, string>();
  for (const f of data.fields || []) fieldName.set(f.id, f.name);
  const dbSites = await prisma.site.findMany();
  const siteIdByName = new Map(dbSites.map((s) => [s.name, s.id]));

  const problems: string[] = [];
  const stockRows: { siteId: string; positionId: string; bucket: Bucket; quantity: number }[] = [];

  for (const [offFieldId, positions] of Object.entries<any>(data.inv || {})) {
    const sName = fieldName.get(offFieldId);
    const siteId = sName ? siteIdByName.get(sName) : undefined;
    if (!siteId) {
      problems.push(`Объект не найден: ${sName || offFieldId}`);
      continue;
    }
    for (const [offPosId, counts] of Object.entries<any>(positions)) {
      const code = posCode.get(offPosId);
      const positionId = code ? positionIdByCode.get(code) : undefined;
      if (!positionId) {
        problems.push(`Позиция не найдена: ${code || offPosId}`);
        continue;
      }
      for (const [bk, qty] of Object.entries<any>(counts)) {
        const bucket = BUCKET_MAP[bk];
        const quantity = Number(qty) || 0;
        if (bucket && quantity > 0) stockRows.push({ siteId, positionId, bucket, quantity });
      }
    }
  }

  // Перезаписываем начальные данные идемпотентно
  await prisma.$transaction([
    prisma.operation.deleteMany({ where: { type: OperationType.INITIAL } }),
    prisma.stock.deleteMany({}),
  ]);

  let total = 0;
  for (const r of stockRows) {
    await prisma.stock.create({ data: r });
    await prisma.operation.create({
      data: {
        type: OperationType.INITIAL,
        positionId: r.positionId,
        toSiteId: r.siteId,
        toBucket: r.bucket,
        quantity: r.quantity,
        userEmail: 'система (перенос из офлайн-версии)',
        comment: 'Первичный перенос остатков',
      },
    });
    total += r.quantity;
  }

  console.log(`Перенесено строк остатков: ${stockRows.length}, всего единиц: ${total}`);
  if (problems.length) {
    console.log(`Проблемы (${problems.length}):`);
    problems.forEach((p) => console.log('  - ' + p));
  } else {
    console.log('Проблем нет — все позиции и объекты сопоставлены.');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
