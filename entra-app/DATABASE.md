# База данных — Microsoft Azure SQL Database (SQL Server)

Приложение использует **Azure SQL Database** (Microsoft SQL Server, T-SQL) через
Prisma с провайдером `sqlserver`. PostgreSQL больше не используется.

## Вариант A. Azure SQL Database (рекомендуется, облако Microsoft)

1. Портал <https://portal.azure.com> → **Create a resource → Azure SQL → SQL Database**.
2. Создайте сервер (SQL server) с логином администратора и паролем; базу назовите `inventorycis`.
   Достаточно уровня **Basic/Serverless** для старта.
3. **Networking** → разрешите доступ: добавьте свой IP (firewall rule) и включите
   «Allow Azure services…» при необходимости.
4. Возьмите имя сервера `ВАШ_СЕРВЕР.database.windows.net`, логин и пароль.
5. Впишите в `entra-app/backend/.env`:
   ```
   DATABASE_URL="sqlserver://ВАШ_СЕРВЕР.database.windows.net:1433;database=inventorycis;user=АДМИН;password=ПАРОЛЬ;encrypt=true;trustServerCertificate=false"
   ```

## Вариант B. Локальный SQL Server (для разработки)

Любой из:
- **SQL Server Developer/Express** (Windows) — <https://www.microsoft.com/sql-server/sql-server-downloads>
- **LocalDB** (идёт с SQL Server Express)
- **Azure SQL Edge** в Docker (кросс-платформенно)

Создайте базу `inventorycis` и укажите строку подключения (пример):
```
DATABASE_URL="sqlserver://localhost:1433;database=inventorycis;user=sa;password=Your_Strong_Passw0rd;encrypt=true;trustServerCertificate=true"
```

## Создание таблиц и данных

```bash
cd entra-app/backend
npm install
npm run prisma:generate      # клиент Prisma (sqlserver)
npm run prisma:migrate       # создаст таблицы в SQL Server (T-SQL миграция)
npm run prisma:seed          # номенклатура + районы/объекты + пороги
npx ts-node prisma/import-legacy.ts   # (опц.) перенос остатков из офлайн-версии
npm run prisma:studio        # просмотр данных
```

## Особенности схемы под SQL Server

- **Перечисления** (роли, категории, местонахождение и т.д.) хранятся как строки
  (`NVARCHAR`), т.к. в SQL Server нет нативных enum. Значения заданы в `src/constants.ts`.
- **JSON** исходной строки импорта (`ImportRow.raw`) хранится как `NVARCHAR(MAX)`.
- Длины ключевых/уникальных строк ограничены (`@db.NVarChar(...)`) под лимиты индексов SQL Server.
- Внешние ключи заданы с `NoAction`, чтобы избежать конфликтов каскадных путей SQL Server.

## Таблицы

| Таблица | Назначение |
|---|---|
| `District`, `Site` | Районы и объекты (базы / месторождения / скважины) |
| `Position` | Номенклатура (НКТ/Пакеры/АГРП), уникальный `code` |
| `Stock` | Остаток: объект × позиция × местонахождение |
| `Operation` | Журнал операций (перемещения/корректировки/импорт/инвентаризация, откат) |
| `ImportBatch`, `ImportRow` | Импорт Excel: партия + строки (новых/обновится/без изменений/ошибок) |
| `InventorySession`, `InventoryLine` | Инвентаризация: план vs факт, акт расхождений |
| `SerialUnit` | Задел под поштучный учёт |
| `User`, `LoginLog` | Пользователи/роли и журнал входов |
| `AppSetting` | Пороги уведомлений и параметры |

## Резервные копии

- **Azure SQL**: автоматические бэкапы + экспорт `.bacpac` (портал / `sqlpackage`).
- **Локально**: `BACKUP DATABASE` через `sqlcmd`/SSMS.

> Строка подключения и пароли хранятся только в `.env` (в `.gitignore`).
