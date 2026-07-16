# Развёртывание в Microsoft Azure (App Service + Azure SQL + Entra ID)

Промышленное размещение приложения полностью в Azure, без локального сервера/Docker.

```
Пользователь → Microsoft Entra ID (вход Outlook)
             → Azure App Service (frontend, Next.js)
             → Azure App Service (backend, NestJS)
             → Azure SQL Database
             → SharePoint (Excel/PDF/документы — только файлы)
```

Next.js и NestJS — два процесса, поэтому используем **два Azure App Service** (frontend и
backend). Оба — на Azure App Service (единая платформа хостинга). Один процесс на один App Service.

## Предпосылки

- Подписка Azure, права на создание ресурсов.
- Azure SQL Database `inventorycis` (см. `DATABASE.md` и `AZURE-SQL-ЗАЯВКА-В-IT.md`).
- Регистрация приложения в Microsoft Entra ID (см. `ENTRA-SETUP.md`).
- Node.js 20 (среда App Service — Linux, Node 20 LTS).

## Шаг 1. Azure SQL Database

Создайте базу и получите строку подключения (формат в `backend/.env.example`).
Разрешите доступ App Service: в SQL server → Networking включите **Allow Azure services**.

## Шаг 2. Регистрация в Entra ID (обновить redirect)

В App registration добавьте redirect URI боевого фронтенда (SPA):
`https://<frontend>.azurewebsites.net`. Для серверных вызовов Microsoft Graph (SharePoint)
создайте **client secret** (Certificates & secrets) и разрешения Graph
(`Sites.ReadWrite.All` / `Files.ReadWrite.All` — с согласием администратора).

## Шаг 3. Backend (NestJS) → Azure App Service

1. Создайте App Service: **Runtime = Node 20 LTS, OS = Linux**, план **Basic (B1)** или выше
   (нужен для «Always On» и работы 24/7).
2. **Configuration → Application settings** (это и есть безопасное хранилище секретов):
   ```
   DATABASE_URL      = sqlserver://...;encrypt=true;connectionLimit=10
   AZURE_TENANT_ID   = ...
   AZURE_CLIENT_ID   = ...
   AZURE_CLIENT_SECRET = ...        (для Graph/SharePoint)
   ALLOWED_EMAIL_DOMAIN = cis.kz
   FRONTEND_ORIGIN   = https://<frontend>.azurewebsites.net
   ```
   Не задавайте `DEV_AUTH_EMAIL` в проде (иначе вход без Microsoft!).
3. **General settings:**
   - **Startup Command:** `npm run start`  (запустит `node dist/src/main.js`)
   - **Always On:** ON (работа 24/7, без выгрузки при простое)
   - **HTTPS Only:** ON
   - **Health check:** путь **`/health`**
4. **Деплой:** через GitHub Actions / `az webapp up` / VS Code. Oryx на сборке выполнит
   `npm install` (→ `postinstall: prisma generate`) и `npm run build`.
5. **Миграции БД** (один раз при первом деплое и при изменениях схемы):
   - Первичная миграция создаётся командой `npm run prisma:migrate` против доступной SQL-базы
     (с машины разработчика или из консоли App Service), затем файл миграции коммитится.
   - В проде применяется командой `npm run prisma:deploy` (`prisma migrate deploy`).
   - Наполнение справочников: `npm run prisma:seed`; перенос остатков: `npx ts-node prisma/import-legacy.ts`.

## Шаг 4. Frontend (Next.js) → Azure App Service

1. App Service: **Node 20 LTS, Linux**.
2. **Application settings** (задаются ДО сборки — Next «зашивает» `NEXT_PUBLIC_*` в билд):
   ```
   NEXT_PUBLIC_API_URL       = https://<backend>.azurewebsites.net/api
   NEXT_PUBLIC_AZURE_CLIENT_ID = ...
   NEXT_PUBLIC_AZURE_TENANT_ID = ...
   NEXT_PUBLIC_REDIRECT_URI  = https://<frontend>.azurewebsites.net
   NEXT_PUBLIC_ALLOWED_DOMAIN = cis.kz
   NEXT_PUBLIC_APP_NAME      = Учёт нефтепромыслового оборудования
   ```
   `NEXT_PUBLIC_DEV_MODE` в проде НЕ задавать (или `false`) — вход только через Microsoft.
3. **General settings:** Startup `npm run start` (next start слушает порт из `PORT`),
   Always On = ON, HTTPS Only = ON.
4. Деплой аналогично (Oryx: `npm install` + `npm run build`).

## Проверка после деплоя

- `https://<backend>.azurewebsites.net/health` → `{"status":"ok","db":"up"}`.
- Открыть `https://<frontend>.azurewebsites.net` → вход через Microsoft → дашборд.

## Соответствие требованиям

- **24/7:** Always On + Health check `/health` (App Service перезапускает при сбое).
- **HTTPS:** App Service выдаёт TLS-сертификат; HTTPS Only включён; backend доверяет прокси.
- **Секреты:** только в Application settings App Service, не в коде/репозитории.
- **Перезапуск:** graceful shutdown (закрытие соединений Prisma), устойчивый старт при недоступной БД.
- **Пул соединений:** `connectionLimit` в `DATABASE_URL`.
- **Безопасность:** helmet (заголовки), CORS по списку origin, проверка токена Entra, RBAC по ролям.

## Осталось для полной картины (следующие шаги)

- Модуль **SharePoint через Microsoft Graph** (загрузка/чтение Excel, PDF, фото, актов) —
  сервер-сайд с `AZURE_CLIENT_SECRET`; после импорта Excel данные пишутся в Azure SQL.
- Серверная пагинация/кэш на будущих списковых эндпоинтах.
- Расширение RBAC-проверок на операции записи (перемещения/инвентаризация) при их добавлении.
