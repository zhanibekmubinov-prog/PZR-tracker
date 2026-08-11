/**
 * Засев инвентарных номеров для пакеров и АГРП.
 *
 * Для каждой единицы из остатков (Stock) по категориям PACKER и AGRP создаётся
 * запись SerialUnit с инвентарным номером и (пока) случайным количеством рейсов.
 * Повторный запуск не дублирует: создаёт только недостающие единицы.
 *
 * Запуск:  set -a; . ./.env; set +a; npx ts-node prisma/seed-units.ts
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const PREFIX: Record<string, string> = { PACKER: 'ПК', AGRP: 'АГ' };

function randomTrips(): number {
  // Пока случайно: 0–14 рейсов
  return Math.floor(Math.random() * 15);
}

async function main() {
  const stock = await prisma.stock.findMany({
    where: { position: { category: { in: ['PACKER', 'AGRP'] } } },
    include: { position: true, site: true },
  });

  if (stock.length === 0) {
    console.log('Остатков по пакерам/АГРП не найдено — нечего засевать.');
    return;
  }

  // Сколько единиц уже оформлено по каждой позиции/объекту/локации
  const existing = await prisma.serialUnit.findMany();
  const key = (positionId: string, siteId: string | null, bucket: string | null) =>
    `${positionId}|${siteId ?? ''}|${bucket ?? ''}`;
  const have = new Map<string, number>();
  for (const u of existing) {
    const k = key(u.positionId, u.siteId, u.bucket);
    have.set(k, (have.get(k) || 0) + 1);
  }

  // Следующий свободный номер по категории
  const counters: Record<string, number> = { PACKER: 0, AGRP: 0 };
  for (const u of existing) {
    const m = u.serial.match(/(\d+)$/);
    if (!m) continue;
    const n = Number(m[1]);
    for (const cat of Object.keys(PREFIX))
      if (u.serial.startsWith(PREFIX[cat])) counters[cat] = Math.max(counters[cat], n);
  }

  let created = 0;
  for (const s of stock) {
    const cat = s.position.category;
    const k = key(s.positionId, s.siteId, s.bucket);
    const already = have.get(k) || 0;
    const missing = s.quantity - already;
    for (let i = 0; i < missing; i++) {
      const num = ++counters[cat];
      const serial = `${PREFIX[cat]}-${String(num).padStart(4, '0')}`;
      await prisma.serialUnit.create({
        data: {
          serial,
          positionId: s.positionId,
          siteId: s.siteId,
          bucket: s.bucket,
          status: 'in_stock',
          trips: randomTrips(),
        },
      });
      created++;
    }
  }

  const total = await prisma.serialUnit.count();
  console.log(`Создано единиц: ${created}. Всего инвентарных номеров: ${total}.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
