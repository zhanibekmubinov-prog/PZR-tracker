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
5. **Миграции БД:**
   - Первичная миграция **уже готова** в `prisma/migrations/20260716120000_init` (T-SQL для SQL Server).
   - Применить к Azure SQL: `npm run prisma:deploy` (`prisma migrate deploy`) — с машины
     разработчика (IP разрешён в firewall) или из консоли App Service (SSH).
   - Затем справочники: `npm run prisma:seed`; перенос остатков: `npx ts-node prisma/import-legacy.ts`.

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

## Создание App Service через Azure CLI (быстрый вариант)

```bash
RG=rg-inventorycis
LOC=westeurope
PLAN=plan-inventorycis
BACK=inventorycis-api        # имя backend (глобально уникальное)
FRONT=inventorycis-web       # имя frontend (глобально уникальное)

az group create -n $RG -l $LOC
az appservice plan create -g $RG -n $PLAN --sku B1 --is-linux

# Backend (NestJS)
az webapp create -g $RG -p $PLAN -n $BACK --runtime "NODE:20-lts"
az webapp config set -g $RG -n $BACK --startup-file "npm run start" --always-on true
az webapp update -g $RG -n $BACK --https-only true
az webapp config set -g $RG -n $BACK --generic-configurations '{"healthCheckPath":"/health"}'
az webapp config appsettings set -g $RG -n $BACK --settings \
  DATABASE_URL="sqlserver://...;encrypt=true;connectionLimit=10" \
  AZURE_TENANT_ID="..." AZURE_CLIENT_ID="..." AZURE_CLIENT_SECRET="..." \
  ALLOWED_EMAIL_DOMAIN="cis.kz" FRONTEND_ORIGIN="https://$FRONT.azurewebsites.net"

# Frontend (Next.js)
az webapp create -g $RG -p $PLAN -n $FRONT --runtime "NODE:20-lts"
az webapp config set -g $RG -n $FRONT --startup-file "npm run start" --always-on true
az webapp update -g $RG -n $FRONT --https-only true
az webapp config appsettings set -g $RG -n $FRONT --settings \
  NEXT_PUBLIC_API_URL="https://$BACK.azurewebsites.net/api" \
  NEXT_PUBLIC_AZURE_TENANT_ID="..." NEXT_PUBLIC_AZURE_CLIENT_ID="..." \
  NEXT_PUBLIC_REDIRECT_URI="https://$FRONT.azurewebsites.net" \
  NEXT_PUBLIC_ALLOWED_DOMAIN="cis.kz"

# Деплой кода (из папок backend/ и frontend/):
#   az webapp up -g $RG -n $BACK
#   az webapp up -g $RG -n $FRONT
```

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
