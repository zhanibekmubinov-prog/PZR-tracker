# Заявка в IT-отдел: создать базу данных Azure SQL и выдать доступ

Прошу создать базу данных **Azure SQL Database** для корпоративного приложения учёта
нефтепромыслового оборудования (InventoryCIS) и выдать доступ разработчику.

Ниже — что нужно создать, пошаговая инструкция (портал Azure или Azure CLI) и перечень
данных, которые нужно вернуть.

---

## 1. Что нужно создать (кратко)

| Ресурс | Значение |
|---|---|
| Логический сервер (SQL server) | напр. `sql-inventorycis` (+ уникальный суффикс) |
| База данных | **`inventorycis`** |
| Регион | ближайший доступный (напр. UAE North / Central India / West Europe) — по политике компании |
| Тариф | для старта достаточно **Basic (2 ГБ)** или **General Purpose Serverless, 1 vCore** |
| Аутентификация | **SQL authentication** включена (нужна для строки подключения приложения); при желании — добавить администратора Microsoft Entra |
| Отдельный логин приложения | `inventory_app` с правами `db_owner` на базе `inventorycis` |
| Сеть | разрешить IP разработчика (firewall), TLS-шифрование включено |

Требуемые права у исполнителя: роль **Contributor** (или SQL DB Contributor) в подписке/группе ресурсов.

---

## 2. Вариант A — через портал Azure

1. <https://portal.azure.com> → **Create a resource → Databases → SQL Database**.
2. **Basics:**
   - Subscription и Resource group (создать новую, напр. `rg-inventorycis`).
   - **Database name:** `inventorycis`.
   - **Server:** *Create new* →
     - имя сервера (глобально уникальное), напр. `sql-inventorycis-01`;
     - **Location/Region:** ближайший доступный регион;
     - **Authentication method:** *Use SQL authentication* (можно также *Use both* и задать Entra-администратора);
     - **Server admin login** и **Password** — задать и сохранить.
   - **Workload environment:** Development (или Production).
   - **Compute + storage:** *Basic* либо *General Purpose → Serverless* (1 vCore, авто-пауза) — для контроля затрат.
3. **Networking:**
   - **Connectivity method:** Public endpoint.
   - **Firewall rules:** *Add current client IP* (для исполнителя) и добавить **публичный IP разработчика `188.0.128.193`** — правило, напр. `allow-dev` (start IP = end IP = `188.0.128.193`). Примечание: IP может измениться — тогда правило нужно обновить.
   - **Allow Azure services and resources to access this server:** *Yes* (если приложение позже будет работать в Azure).
   - **Encryption in transit:** оставить включённым (по умолчанию).
4. **Additional settings:** Collation по умолчанию (`SQL_Latin1_General_CP1_CI_AS`) — подходит, т.к. текст хранится в Unicode (NVARCHAR).
5. **Review + create → Create.**

---

## 3. Вариант B — через Azure CLI (быстрее)

Замените значения в `<...>`. Пароли — надёжные (12+ символов, буквы/цифры/спецсимволы).

```bash
# Переменные
RG=rg-inventorycis
LOC=westeurope                     # ближайший доступный регион
SERVER=sql-inventorycis-01         # должно быть глобально уникальным
ADMINUSER=sqladmin
ADMINPWD='<СложныйПароль_админа>'
DEVIP='188.0.128.193'              # публичный IP разработчика (может измениться со временем)

az group create -n $RG -l $LOC

az sql server create -n $SERVER -g $RG -l $LOC \
  -u $ADMINUSER -p "$ADMINPWD"

# База: Basic (дёшево) ...
az sql db create -g $RG -s $SERVER -n inventorycis --service-objective Basic
# ... или Serverless General Purpose (авто-пауза), вместо строки выше:
# az sql db create -g $RG -s $SERVER -n inventorycis \
#   --edition GeneralPurpose --compute-model Serverless --family Gen5 --capacity 1 --auto-pause-delay 60

# Firewall: доступ с IP разработчика
az sql server firewall-rule create -g $RG -s $SERVER \
  -n allow-dev --start-ip-address $DEVIP --end-ip-address $DEVIP

# (опционально) доступ сервисам Azure
az sql server firewall-rule create -g $RG -s $SERVER \
  -n allow-azure --start-ip-address 0.0.0.0 --end-ip-address 0.0.0.0
```

---

## 4. Создать отдельную учётную запись приложения (рекомендуется)

Не выдавать приложению админ-логин сервера. Создать отдельный логин `inventory_app`.
Приложение использует Prisma Migrate, поэтому нужны права на создание/изменение таблиц —
роль **`db_owner`** в пределах одной базы `inventorycis`.

Выполнить в Query editor (портал) или через `sqlcmd`:

```sql
-- 1) В контексте базы master:
CREATE LOGIN inventory_app WITH PASSWORD = '<СложныйПароль_приложения>';

-- 2) В контексте базы inventorycis:
CREATE USER inventory_app FOR LOGIN inventory_app;
ALTER ROLE db_owner ADD MEMBER inventory_app;
```

---

## 5. Что вернуть разработчику

Пожалуйста, передайте (пароли — через защищённый канал / менеджер паролей, не в открытом виде):

- [ ] **Имя сервера:** `<server>.database.windows.net`
- [ ] **Имя базы данных:** `inventorycis`
- [ ] **Логин приложения:** `inventory_app`
- [ ] **Пароль приложения:** `<...>` (защищённо)
- [ ] Подтверждение, что **firewall разрешает IP разработчика** (и, если нужно, IP сервера приложения)
- [ ] Подтверждение, что **исходящий TCP-порт 1433** открыт в корпоративной сети

Готовая строка подключения (её впишет разработчик, приведена для проверки формата):

```
sqlserver://<server>.database.windows.net:1433;database=inventorycis;user=inventory_app;password=<ПАРОЛЬ>;encrypt=true;trustServerCertificate=false
```

---

## 6. Безопасность и эксплуатация (примечания)

- **Шифрование** соединения обязательно (`encrypt=true`) — включено по умолчанию.
- **Пароли** не пересылать в почте/чате открытым текстом; использовать менеджер паролей/защищённую передачу.
- **Резервные копии** в Azure SQL создаются автоматически (point-in-time restore) — дополнительно настраивать не требуется.
- **Least privilege:** если политика запрещает `db_owner`, можно выдать `db_datareader + db_datawriter + db_ddladmin` (минимум для миграций Prisma). Тогда сообщите — скорректируем.
- Приложение **не хранит пароли пользователей**: вход сотрудников — через Microsoft Entra ID (Outlook). Пароль нужен только для подключения приложения к базе.
- При переносе приложения в Azure App Service рекомендуется хранить строку подключения в **Azure Key Vault** и использовать управляемую идентичность.
