-- ============================================================================
--  InventoryCIS — пользователи, роли и защита данных (RLS) для Supabase
--
--  Запускать ВТОРЫМ, после 01-schema.sql.
--
--  Логика доступа повторяет прежний backend на NestJS:
--   - вход только для корпоративной почты (@cis.kz) через Microsoft;
--   - первый вошедший становится администратором, остальные — «Просмотр»;
--   - читать данные могут все вошедшие; изменять — только через функции
--     (03-functions.sql), которые сами проверяют роль. Поэтому прямые
--     права на запись в таблицах закрыты.
-- ============================================================================

-- Разрешённый домен корпоративной почты
CREATE OR REPLACE FUNCTION allowed_email_domain() RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT 'cis.kz'::text $$;

-- ---------------------------------------------------------------------------
-- Профиль пользователя приложения создаётся автоматически при первом входе.
-- Связь с Supabase Auth — через "User".oid = auth.users.id
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION handle_new_auth_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email text := lower(coalesce(NEW.email, NEW.raw_user_meta_data->>'email', ''));
  v_name  text := coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', v_email);
  v_first boolean;
BEGIN
  -- Доступ только для корпоративной почты
  IF v_email = '' OR v_email NOT LIKE '%@' || allowed_email_domain() THEN
    RAISE EXCEPTION 'Доступ разрешён только для корпоративной почты @%', allowed_email_domain();
  END IF;

  SELECT COUNT(*) = 0 INTO v_first FROM "User";

  INSERT INTO "User" ("oid", "email", "name", "role", "lastLoginAt")
  VALUES (NEW.id::text, v_email, v_name, CASE WHEN v_first THEN 'ADMINISTRATOR' ELSE 'VIEWER' END, now())
  ON CONFLICT ("oid") DO UPDATE SET "email" = EXCLUDED."email", "lastLoginAt" = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- Вспомогательные функции: текущий пользователь и его роль
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_user_id() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT "id" FROM "User" WHERE "oid" = auth.uid()::text AND "status" = 'active'
$$;

CREATE OR REPLACE FUNCTION app_email() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT "email" FROM "User" WHERE "oid" = auth.uid()::text
$$;

CREATE OR REPLACE FUNCTION app_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT "role" FROM "User" WHERE "oid" = auth.uid()::text AND "status" = 'active'
$$;

CREATE OR REPLACE FUNCTION is_admin() RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT app_role() = 'ADMINISTRATOR' $$;

-- Может изменять данные: администратор и оператор
CREATE OR REPLACE FUNCTION can_edit() RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT app_role() IN ('ADMINISTRATOR', 'OPERATOR') $$;

-- Текущий пользователь приложения (аналог GET /auth/me)
CREATE OR REPLACE FUNCTION me() RETURNS "User"
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM "User" WHERE "oid" = auth.uid()::text
$$;

-- Пользователь редактирует свою должность (аналог PATCH /auth/me)
CREATE OR REPLACE FUNCTION update_my_job_title(p_job_title text) RETURNS "User"
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r "User";
BEGIN
  UPDATE "User" SET "jobTitle" = nullif(btrim(coalesce(p_job_title, '')), '')
   WHERE "oid" = auth.uid()::text
  RETURNING * INTO r;
  IF r IS NULL THEN RAISE EXCEPTION 'Пользователь не найден'; END IF;
  RETURN r;
END;
$$;

-- ---------------------------------------------------------------------------
-- Включаем защиту на уровне строк (RLS) для всех таблиц
-- ---------------------------------------------------------------------------
ALTER TABLE "User"             ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LoginLog"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "District"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Site"             ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Position"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Stock"            ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Operation"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ImportBatch"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ImportRow"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InventorySession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InventoryLine"    ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SerialUnit"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AppSetting"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Ticket"           ENABLE ROW LEVEL SECURITY;

-- Чтение справочников и остатков — любой вошедший сотрудник
CREATE POLICY read_all_district ON "District" FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_site     ON "Site"     FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_position ON "Position" FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_stock    ON "Stock"    FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_oper     ON "Operation" FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_unit     ON "SerialUnit" FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_setting  ON "AppSetting" FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_invsess  ON "InventorySession" FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_invline  ON "InventoryLine" FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_batch    ON "ImportBatch" FOR SELECT TO authenticated USING (app_role() IS NOT NULL);
CREATE POLICY read_all_batchrow ON "ImportRow" FOR SELECT TO authenticated USING (app_role() IS NOT NULL);

-- Пользователи: свой профиль видит каждый, весь список — только администратор
CREATE POLICY read_self_user  ON "User" FOR SELECT TO authenticated USING ("oid" = auth.uid()::text);
CREATE POLICY read_all_users  ON "User" FOR SELECT TO authenticated USING (is_admin());
-- Роль/статус/должность меняет только администратор (кроме себя — проверка в функции)
CREATE POLICY admin_update_user ON "User" FOR UPDATE TO authenticated USING (is_admin());

-- Журнал входов — только администратор
CREATE POLICY admin_read_logins ON "LoginLog" FOR SELECT TO authenticated USING (is_admin());

-- Настройки: изменяет только администратор
CREATE POLICY admin_write_settings ON "AppSetting" FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

-- Объекты и районы: создание/изменение/удаление — администратор
CREATE POLICY admin_write_site ON "Site" FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY edit_write_district ON "District" FOR ALL TO authenticated
  USING (can_edit()) WITH CHECK (can_edit());

-- Обращения (баги/жалобы): создаёт любой вошедший, свои видит сам,
-- все видит и закрывает администратор
CREATE POLICY insert_own_ticket ON "Ticket" FOR INSERT TO authenticated
  WITH CHECK (app_role() IS NOT NULL AND "userEmail" = app_email());
CREATE POLICY read_own_ticket   ON "Ticket" FOR SELECT TO authenticated USING ("userEmail" = app_email());
CREATE POLICY admin_read_ticket ON "Ticket" FOR SELECT TO authenticated USING (is_admin());
CREATE POLICY admin_upd_ticket  ON "Ticket" FOR UPDATE TO authenticated USING (is_admin());

-- ВАЖНО: прямая запись в Stock / Operation / SerialUnit намеренно НЕ разрешена.
-- Все изменения остатков идут через функции из 03-functions.sql (SECURITY DEFINER),
-- которые проверяют роль и не дают уйти в минус — как это делал backend.
