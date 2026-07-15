# Настройка базы данных (PostgreSQL + Prisma)

Пошагово: установить PostgreSQL, создать базу, применить схему (создать таблицы),
заполнить справочники. Всё выполняется один раз.

## 1. Установить PostgreSQL

- Windows: <https://www.postgresql.org/download/windows/> (установщик EDB).
  При установке задайте пароль пользователя `postgres` и запомните его.
- Проверка: откройте «SQL Shell (psql)» или `pgAdmin`.

## 2. Создать базу данных

В psql (или pgAdmin) выполните:

```sql
CREATE DATABASE inventorycis;
```

(По желанию — отдельный пользователь приложения вместо `postgres`:)

```sql
CREATE USER inventory_app WITH PASSWORD 'СложныйПароль';
GRANT ALL PRIVILEGES ON DATABASE inventorycis TO inventory_app;
```

## 3. Прописать строку подключения

В `entra-app/backend/.env` (скопируйте из `.env.example`):

```
DATABASE_URL="postgresql://postgres:ВашПароль@localhost:5432/inventorycis?schema=public"
```

Замените `postgres:ВашПароль` на своего пользователя/пароль.

## 4. Создать таблицы и заполнить справочники

```bash
cd entra-app/backend
npm install
npm run prisma:generate     # сгенерировать клиент Prisma
npm run prisma:migrate      # создать таблицы (миграция init)
npm run prisma:seed         # номенклатура + районы/объекты + пороги
```

Проверить содержимое можно визуально:

```bash
npm run prisma:studio       # откроется http://localhost:5555
```

## Что создаёт схема

| Таблица | Назначение |
|---|---|
| `District`, `Site` | Районы и объекты (базы / месторождения / скважины) |
| `Position` | Номенклатура (НКТ/Пакеры/АГРП), уникальный `code` для сопоставления при импорте |
| `Stock` | Остаток: объект × позиция × местонахождение (База/Месторождение/Устье/Скважина/Брак-Ремонт) |
| `Operation` | Неизменяемый журнал операций: перемещения, корректировки, импорт, инвентаризация; поддержка отката (REVERSAL) |
| `ImportBatch`, `ImportRow` | Загрузка из Excel: партия + строки с результатом (новых/обновится/без изменений/ошибок) |
| `InventorySession`, `InventoryLine` | Инвентаризация: план vs факт, акт расхождений, применение после подтверждения |
| `SerialUnit` | Задел под поштучный (серийный) учёт — пока не используется |
| `User`, `LoginLog` | Пользователи/роли и журнал входов (этап авторизации) |
| `AppSetting` | Пороги уведомлений и параметры (ключ-значение) |

## Как ложатся сценарии на таблицы

- **Карточка оборудования** (Всего + разбивка по объектам/местонахождению + история):
  агрегаты из `Stock` по `positionId`; история — `Operation` по `positionId`.
- **Перемещение**: одна запись `Operation` (type=MOVE, from/to объект+местонахождение)
  + обновление двух строк `Stock`.
- **Импорт Excel**: `ImportBatch` со сводкой (`countNew/countUpdate/countUnchanged/countError`)
  и строками `ImportRow`; после подтверждения — применяется к `Stock` через `Operation` (type=IMPORT).
- **Инвентаризация**: `InventorySession` + `InventoryLine` (expectedQty/actualQty);
  после подтверждения ответственным — `Operation` (type=INVENTORY) и обновление `Stock`.
- **Откат ошибочной операции**: создаётся `Operation` type=REVERSAL со ссылкой `reversalOfId`.

## Резервные копии

```bash
# Бэкап
pg_dump -U postgres inventorycis > backup.sql
# Восстановление
psql -U postgres inventorycis < backup.sql
```

> Строка подключения и пароли хранятся только в `.env` (в `.gitignore`) и не попадают в репозиторий.
