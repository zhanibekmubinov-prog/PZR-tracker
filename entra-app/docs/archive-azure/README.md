# Архив: инструкции по Azure (не актуальны)

Проект больше **не привязан к Azure SQL** — база переведена на PostgreSQL
(см. `entra-app/backend/prisma/schema.prisma`, переменная `DATABASE_URL`).

Файлы в этой папке оставлены только для истории:

- `DEPLOY-AZURE.md` — развёртывание на Azure App Service (было заблокировано
  лимитом расходов пробной подписки);
- `AZURE-SQL-ЗАЯВКА-В-IT.md` — заявка в IT на создание Azure SQL.

Актуальный вход через Microsoft Entra ID (авторизация) описан в `ENTRA-SETUP.md`
и остаётся в силе — он не связан с базой данных.
