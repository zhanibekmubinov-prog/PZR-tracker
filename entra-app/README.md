# InventoryCIS — корпоративная версия (вход через Microsoft Entra ID)

Каркас новой версии приложения учёта оборудования с корпоративной авторизацией.
Этап 1: вход через Microsoft 365, синхронизация профиля из Graph, роли, раздел
«Пользователи», журнал входов, авто-выход. Учёт (районы/объекты/остатки/перемещения/
отчёты) переносится на этапе 2.

## Стек

- **Frontend**: Next.js + React + TypeScript, MSAL (Microsoft Authentication Library).
- **Backend**: NestJS, проверка токена Entra (OpenID Connect, JWKS), Prisma.
- **База данных**: Microsoft Azure SQL Database (SQL Server) + Prisma ORM (провайдер `sqlserver`).
- **Auth**: Microsoft Entra ID, OAuth 2.0 + OpenID Connect. Пароли не хранятся.

## Требования (установить один раз)

- **Node.js 18+** — <https://nodejs.org>
- **Azure SQL Database** (облако) или локальный **SQL Server / LocalDB** — база `inventorycis`;
  подробно в **DATABASE.md**
- Регистрация приложения в Entra ID — см. **ENTRA-SETUP.md**

## Быстрый старт

### 1) Backend

```bash
cd entra-app/backend
copy .env.example .env        # затем впишите значения (Tenant/Client ID, DATABASE_URL)
npm install
npm run prisma:generate
npm run prisma:migrate        # создаст таблицы в Azure SQL Database
npm run prisma:seed           # справочники: номенклатура + районы/объекты + пороги
npm run start:dev             # backend на http://localhost:4000/api
```

### 2) Frontend

```bash
cd entra-app/frontend
copy .env.example .env.local  # впишите тот же Client ID и Tenant ID
npm install
npm run dev                   # приложение на http://localhost:3000
```

Откройте <http://localhost:3000> → «Войти через Microsoft».

## Роли

- **Первый вошедший пользователь автоматически становится Администратором** (bootstrap).
- Все последующие получают роль **Viewer (Просмотр)**.
- Роли менять может только Администратор (раздел «Пользователи»).

| Возможность | Administrator | Operator | Viewer |
|---|:--:|:--:|:--:|
| Просмотр | ✅ | ✅ | ✅ |
| Изменять остатки, перемещения, инвентаризация, отчёты | ✅ | ✅ | — |
| Управление пользователями и ролями, настройки | ✅ | — | — |

## Что реализовано (этап 1)

- Экран входа: логотип, название, описание, единственная кнопка «Войти через Microsoft»,
  корпоративный фон. Других способов входа нет.
- OAuth 2.0 / OpenID Connect через MSAL; перенаправление на страницу входа Microsoft.
- Получение профиля через Microsoft Graph: ФИО, почта, должность, подразделение, Object ID, фото.
- Первый вход — создание профиля; при повторном — синхронизация данных.
- Ограничение по домену `@cis.kz` (на клиенте и на сервере). Иначе — сообщение об отказе.
- Роли Administrator / Operator / Viewer; изменение ролей — только администратором.
- Раздел «Пользователи»: фото, ФИО, должность, подразделение, почта, роль, последний вход, статус.
- Журнал входов: дата/время, пользователь, IP, устройство, браузер, успех/отказ.
- Авто-выход после 30 минут бездействия; выход с завершением сессии Microsoft (Single Sign-Out).

## Дальше (этап 2)

Перенос текущего учёта из офлайн-версии в Azure SQL Database: районы, объекты, номенклатура
(НКТ/пакеры/АГРП), остатки по местонахождению, перемещения, журнал операций, отчёты
(Excel/PDF) — с разграничением прав по ролям.

> Секреты (`.env`, `.env.local`) в репозиторий не коммитятся (см. `.gitignore`).
