# База данных — PostgreSQL

Приложение использует **PostgreSQL** через Prisma (провайдер `postgresql`).
Подойдёт любой хостинг Postgres: Railway, Render, Supabase, Neon или локальная база.

> Ранее проект работал на Azure SQL. Привязка убрана: заменены провайдер Prisma и
> типы полей, код приложения не менялся. Старые инструкции — в `docs/archive-azure/`.

## Вариант A. Railway (рекомендуется для развёртывания)

1. <https://railway.app> → **New Project** → **Provision PostgreSQL**.
2. Откройте сервис Postgres → вкладка **Variables** → скопируйте `DATABASE_URL`
   (вида `postgresql://postgres:ПАРОЛЬ@ХОСТ:PORT/railway`).
3. Впишите её в переменные сервиса backend (или в `entra-app/backend/.env` при
   локальном запуске).

## Вариант B. Локальная база (для разработки)

```bash
# macOS (Homebrew)
brew install postgresql@16 && brew services start postgresql@16
createdb inventorycis
```

Строка подключения:

```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/inventorycis"
```

Либо в Docker:

```bash
docker run -d --name pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=inventorycis -p 5432:5432 postgres:16
```

## Создание таблиц и справочников

```bash
cd entra-app/backend
npm install
npx prisma migrate deploy     # создаст 14 таблиц (миграция prisma/migrations)
npm run prisma:seed           # номенклатура (42 позиции), 5 районов, 17 объектов
```

Проверить состояние:

```bash
npx prisma migrate status
npx prisma studio             # визуальный просмотр данных
```

## Схема

`entra-app/backend/prisma/schema.prisma` — 14 таблиц:

| Таблица | Назначение |
|---|---|
| `User`, `LoginLog` | пользователи (роли ADMINISTRATOR/OPERATOR/VIEWER), журнал входов |
| `District`, `Site` | районы и объекты (база / месторождение / скважина) |
| `Position` | номенклатура: НКТ, пакеры, АГРП |
| `Stock` | остатки: объект + позиция + локация → количество |
| `Operation` | журнал всех операций (перемещение, списание, откат и т.д.) |
| `SerialUnit` | единицы с инвентарными номерами (пакеры, АГРП) + счётчик рейсов |
| `AppSetting` | пороги уведомлений, лимиты рейсов |
| `Ticket` | обращения пользователей (ошибки и жалобы) |
| `ImportBatch`, `ImportRow` | импорт из Excel |
| `InventorySession`, `InventoryLine` | инвентаризация |

Локации (`bucket`): `BASE`, `FIELD`, `WELLHEAD`, `INWELL`, `REPAIR` (в ремонте),
`SPECIAL` (брак). Перечисления хранятся строками — см. `src/constants.ts`.

## Перенос данных из офлайн-версии

```bash
cd entra-app/backend
set -a; . ./.env; set +a
npx ts-node prisma/import-legacy.ts ../../стартовые-данные.json
```
