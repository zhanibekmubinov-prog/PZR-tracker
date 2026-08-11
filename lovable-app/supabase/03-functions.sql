-- ============================================================================
--  InventoryCIS — бизнес-логика в функциях PostgreSQL (замена backend NestJS)
--
--  Запускать ТРЕТЬИМ, после 02-policies.sql.
--
--  Все функции SECURITY DEFINER: сами проверяют роль и целостность остатков,
--  поэтому прямая запись в Stock/Operation закрыта политиками RLS.
--  Поведение полностью повторяет прежний backend.
-- ============================================================================

-- Порядок автоматического списания у источника: устье → база → месторожд. → в скважине
CREATE OR REPLACE FUNCTION source_order() RETURNS text[]
LANGUAGE sql IMMUTABLE AS $$ SELECT ARRAY['WELLHEAD','BASE','FIELD','INWELL'] $$;

-- Изменить остаток в ячейке (объект+позиция+локация) на delta; запрещает минус
CREATE OR REPLACE FUNCTION change_stock(p_site text, p_position text, p_bucket text, p_delta int)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id text; v_qty int;
BEGIN
  SELECT "id", "quantity" INTO v_id, v_qty FROM "Stock"
   WHERE "siteId" = p_site AND "positionId" = p_position AND "bucket" = p_bucket FOR UPDATE;

  IF v_id IS NULL THEN
    IF p_delta < 0 THEN RAISE EXCEPTION 'Недостаточно остатка в источнике для перемещения'; END IF;
    INSERT INTO "Stock" ("siteId","positionId","bucket","quantity") VALUES (p_site,p_position,p_bucket,p_delta);
  ELSE
    IF v_qty + p_delta < 0 THEN RAISE EXCEPTION 'Недостаточно остатка в источнике для перемещения'; END IF;
    UPDATE "Stock" SET "quantity" = v_qty + p_delta WHERE "id" = v_id;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Перемещение между объектами.
-- Локации не выбираются: у источника списывается по порядку source_order(),
-- у приёмника всё зачисляется на «устье». Роль: администратор или оператор.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION op_move(p_position text, p_from_site text, p_to_site text, p_quantity int, p_comment text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email text := app_email();
  v_total int := 0; v_remaining int; v_take int; v_avail int; v_bucket text;
  v_parts jsonb := '[]'::jsonb;
BEGIN
  IF NOT can_edit() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Количество должно быть больше 0'; END IF;
  IF p_from_site = p_to_site THEN RAISE EXCEPTION 'Источник и приёмник совпадают'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "Position" WHERE "id" = p_position) THEN RAISE EXCEPTION 'Позиция не найдена'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "Site" WHERE "id" IN (p_from_site, p_to_site) HAVING COUNT(*) = 2) THEN
    RAISE EXCEPTION 'Объект не найден';
  END IF;

  SELECT COALESCE(SUM("quantity"),0) INTO v_total FROM "Stock"
   WHERE "siteId" = p_from_site AND "positionId" = p_position AND "bucket" = ANY(source_order());
  IF v_total < p_quantity THEN
    RAISE EXCEPTION 'Недостаточно остатка у источника: доступно %', v_total;
  END IF;

  v_remaining := p_quantity;
  FOREACH v_bucket IN ARRAY source_order() LOOP
    EXIT WHEN v_remaining <= 0;
    SELECT COALESCE("quantity",0) INTO v_avail FROM "Stock"
     WHERE "siteId" = p_from_site AND "positionId" = p_position AND "bucket" = v_bucket;
    IF COALESCE(v_avail,0) <= 0 THEN CONTINUE; END IF;

    v_take := LEAST(v_avail, v_remaining);
    PERFORM change_stock(p_from_site, p_position, v_bucket, -v_take);
    PERFORM change_stock(p_to_site,   p_position, 'WELLHEAD', v_take);

    INSERT INTO "Operation" ("type","positionId","fromSiteId","fromBucket","toSiteId","toBucket","quantity","userEmail","comment")
    VALUES ('MOVE', p_position, p_from_site, v_bucket, p_to_site, 'WELLHEAD', v_take, v_email, nullif(btrim(coalesce(p_comment,'')),''));

    v_parts := v_parts || jsonb_build_object('fromBucket', v_bucket, 'quantity', v_take);
    v_remaining := v_remaining - v_take;
  END LOOP;

  RETURN jsonb_build_object('moved', p_quantity, 'parts', v_parts);
END;
$$;

-- ---------------------------------------------------------------------------
-- Спуск/подъём внутри скважины: устье ↔ в скважине (по количеству)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION op_well_transfer(p_site text, p_position text, p_direction text, p_quantity int, p_comment text DEFAULT NULL)
RETURNS "Operation" LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_from text; v_to text; r "Operation";
BEGIN
  IF NOT can_edit() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Количество должно быть больше 0'; END IF;
  IF p_direction NOT IN ('in','out') THEN RAISE EXCEPTION 'Неверное направление'; END IF;

  v_from := CASE WHEN p_direction = 'in' THEN 'WELLHEAD' ELSE 'INWELL' END;
  v_to   := CASE WHEN p_direction = 'in' THEN 'INWELL'   ELSE 'WELLHEAD' END;

  PERFORM change_stock(p_site, p_position, v_from, -p_quantity);
  PERFORM change_stock(p_site, p_position, v_to,    p_quantity);

  INSERT INTO "Operation" ("type","positionId","fromSiteId","fromBucket","toSiteId","toBucket","quantity","userEmail","comment")
  VALUES ('MOVE', p_position, p_site, v_from, p_site, v_to, p_quantity, app_email(),
          COALESCE(nullif(btrim(coalesce(p_comment,'')),''),
                   CASE WHEN p_direction='in' THEN 'Спуск в скважину' ELSE 'Подъём из скважины' END))
  RETURNING * INTO r;
  RETURN r;
END;
$$;

-- ---------------------------------------------------------------------------
-- Списание: причина обязательна
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION op_writeoff(p_position text, p_site text, p_bucket text, p_quantity int, p_comment text)
RETURNS "Operation" LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_reason text := btrim(coalesce(p_comment,'')); r "Operation";
BEGIN
  IF NOT can_edit() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Количество должно быть больше 0'; END IF;
  IF v_reason = '' THEN RAISE EXCEPTION 'Укажите причину списания'; END IF;
  IF p_bucket NOT IN ('BASE','FIELD','WELLHEAD','INWELL','SPECIAL') THEN RAISE EXCEPTION 'Неверная локация (bucket)'; END IF;

  PERFORM change_stock(p_site, p_position, p_bucket, -p_quantity);

  INSERT INTO "Operation" ("type","positionId","fromSiteId","fromBucket","quantity","userEmail","comment")
  VALUES ('WRITEOFF', p_position, p_site, p_bucket, p_quantity, app_email(), v_reason)
  RETURNING * INTO r;
  RETURN r;
END;
$$;

-- ---------------------------------------------------------------------------
-- Корректировка остатка до нового значения (пишется дельта)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION op_adjust(p_position text, p_site text, p_bucket text, p_new_quantity int, p_comment text DEFAULT NULL)
RETURNS "Operation" LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_old int; v_delta int; r "Operation";
BEGIN
  IF NOT can_edit() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  IF p_new_quantity IS NULL OR p_new_quantity < 0 THEN RAISE EXCEPTION 'Некорректное количество'; END IF;

  SELECT COALESCE("quantity",0) INTO v_old FROM "Stock"
   WHERE "siteId"=p_site AND "positionId"=p_position AND "bucket"=p_bucket;
  v_old := COALESCE(v_old,0);
  v_delta := p_new_quantity - v_old;
  IF v_delta = 0 THEN RETURN NULL; END IF;

  PERFORM change_stock(p_site, p_position, p_bucket, v_delta);

  INSERT INTO "Operation" ("type","positionId","toSiteId","toBucket","quantity","userEmail","comment")
  VALUES ('ADJUST', p_position, p_site, p_bucket, v_delta, app_email(),
          COALESCE(nullif(btrim(coalesce(p_comment,'')),''), format('Корректировка: %s → %s', v_old, p_new_quantity)))
  RETURNING * INTO r;
  RETURN r;
END;
$$;

-- ---------------------------------------------------------------------------
-- Добавление оборудования (первичный ввод) — только администратор.
-- Можно указать существующую позицию или создать новый тип.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION op_add_equipment(
  p_site text, p_bucket text, p_quantity int,
  p_position text DEFAULT NULL,
  p_category text DEFAULT NULL, p_display_name text DEFAULT NULL,
  p_size text DEFAULT NULL, p_thread text DEFAULT NULL, p_comment text DEFAULT NULL)
RETURNS "Operation" LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_position text := p_position; v_code text; v_base text; v_n int := 1; r "Operation";
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Укажите количество больше нуля'; END IF;
  IF p_bucket NOT IN ('BASE','FIELD','WELLHEAD','INWELL','SPECIAL') THEN RAISE EXCEPTION 'Неверная локация (bucket)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "Site" WHERE "id" = p_site) THEN RAISE EXCEPTION 'Объект не найден'; END IF;

  IF v_position IS NULL THEN
    IF p_category IS NULL OR btrim(coalesce(p_display_name,'')) = '' THEN
      RAISE EXCEPTION 'Укажите категорию и название нового оборудования';
    END IF;
    IF upper(p_category) NOT IN ('NKT','PACKER','AGRP') THEN RAISE EXCEPTION 'Неизвестная категория'; END IF;

    v_base := concat_ws(' | ', upper(p_category), btrim(p_display_name), nullif(btrim(coalesce(p_size,'')),''));
    v_code := v_base;
    WHILE EXISTS (SELECT 1 FROM "Position" WHERE "code" = v_code) LOOP
      v_n := v_n + 1; v_code := v_base || ' #' || v_n;
    END LOOP;

    INSERT INTO "Position" ("category","code","displayName","size","thread")
    VALUES (upper(p_category), v_code, btrim(p_display_name),
            nullif(btrim(coalesce(p_size,'')),''), nullif(btrim(coalesce(p_thread,'')),''))
    RETURNING "id" INTO v_position;
  ELSIF NOT EXISTS (SELECT 1 FROM "Position" WHERE "id" = v_position) THEN
    RAISE EXCEPTION 'Позиция не найдена';
  END IF;

  PERFORM change_stock(p_site, v_position, p_bucket, p_quantity);

  INSERT INTO "Operation" ("type","positionId","toSiteId","toBucket","quantity","userEmail","comment")
  VALUES ('INITIAL', v_position, p_site, p_bucket, p_quantity, app_email(),
          COALESCE(nullif(btrim(coalesce(p_comment,'')),''), 'Добавление оборудования'))
  RETURNING * INTO r;
  RETURN r;
END;
$$;

-- ---------------------------------------------------------------------------
-- Откат операции: администратор — любую, оператор — только свою
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION op_reverse(p_operation text)
RETURNS "Operation" LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o "Operation"; r "Operation";
BEGIN
  IF NOT can_edit() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  SELECT * INTO o FROM "Operation" WHERE "id" = p_operation;
  IF o IS NULL THEN RAISE EXCEPTION 'Операция не найдена'; END IF;
  IF NOT is_admin() AND o."userEmail" <> app_email() THEN
    RAISE EXCEPTION 'Оператор может откатывать только свои операции';
  END IF;
  IF o."type" = 'REVERSAL' THEN RAISE EXCEPTION 'Нельзя откатить откат'; END IF;
  IF EXISTS (SELECT 1 FROM "Operation" WHERE "reversalOfId" = p_operation) THEN
    RAISE EXCEPTION 'Операция уже откачена';
  END IF;

  IF o."type" = 'MOVE' AND o."fromSiteId" IS NOT NULL AND o."toSiteId" IS NOT NULL THEN
    PERFORM change_stock(o."fromSiteId", o."positionId", o."fromBucket",  o."quantity");
    PERFORM change_stock(o."toSiteId",   o."positionId", o."toBucket",   -o."quantity");
  ELSIF o."type" = 'WRITEOFF' AND o."fromSiteId" IS NOT NULL THEN
    PERFORM change_stock(o."fromSiteId", o."positionId", o."fromBucket",  o."quantity");
  ELSIF o."toSiteId" IS NOT NULL THEN
    PERFORM change_stock(o."toSiteId",   o."positionId", o."toBucket",   -o."quantity");
  ELSE
    RAISE EXCEPTION 'Эту операцию нельзя откатить автоматически';
  END IF;

  INSERT INTO "Operation" ("type","positionId","fromSiteId","fromBucket","toSiteId","toBucket","quantity","userEmail","comment","reversalOfId")
  VALUES ('REVERSAL', o."positionId", o."toSiteId", o."toBucket", o."fromSiteId", o."fromBucket", o."quantity", app_email(),
          'Откат операции от ' || to_char(o."createdAt", 'YYYY-MM-DD'), p_operation)
  RETURNING * INTO r;
  RETURN r;
END;
$$;

-- ---------------------------------------------------------------------------
-- Создать объект (по умолчанию скважина)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_site(p_name text, p_type text DEFAULT 'WELL', p_district text DEFAULT NULL)
RETURNS "Site" LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_name text := btrim(coalesce(p_name,'')); v_district text; r "Site";
BEGIN
  IF NOT can_edit() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  IF v_name = '' THEN RAISE EXCEPTION 'Укажите название объекта'; END IF;
  IF EXISTS (SELECT 1 FROM "Site" WHERE "name" = v_name) THEN
    RAISE EXCEPTION 'Объект с таким названием уже существует';
  END IF;

  IF nullif(btrim(coalesce(p_district,'')),'') IS NOT NULL THEN
    SELECT "id" INTO v_district FROM "District" WHERE "name" = btrim(p_district);
    IF v_district IS NULL THEN
      INSERT INTO "District" ("name") VALUES (btrim(p_district)) RETURNING "id" INTO v_district;
    END IF;
  END IF;

  INSERT INTO "Site" ("name","type","districtId") VALUES (v_name, COALESCE(p_type,'WELL'), v_district)
  RETURNING * INTO r;
  RETURN r;
END;
$$;

-- ---------------------------------------------------------------------------
-- Единицы с инвентарными номерами: перемещение внутри скважины и рейсы
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trip_limit(p_category text) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT "value"::int FROM "AppSetting" WHERE "key" = 'tripLimit.' || p_category),
                  CASE WHEN p_category = 'PACKER' THEN 10 WHEN p_category = 'AGRP' THEN 8 ELSE 0 END)
$$;

CREATE OR REPLACE FUNCTION unit_move(p_unit text, p_target text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u "SerialUnit"; v_cat text; v_is_trip boolean; v_limit int; v_trips int;
BEGIN
  IF NOT can_edit() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  SELECT * INTO u FROM "SerialUnit" WHERE "id" = p_unit FOR UPDATE;
  IF u IS NULL THEN RAISE EXCEPTION 'Единица не найдена'; END IF;
  IF u."siteId" IS NULL THEN RAISE EXCEPTION 'У единицы не указан объект'; END IF;
  IF p_target NOT IN ('WELLHEAD','INWELL') THEN RAISE EXCEPTION 'Допустимые локации: устье или в скважине'; END IF;
  IF u."bucket" = p_target THEN RAISE EXCEPTION 'Единица уже в этой локации'; END IF;

  v_is_trip := (p_target = 'INWELL');

  IF u."bucket" IS NOT NULL THEN
    PERFORM change_stock(u."siteId", u."positionId", u."bucket", -1);
  END IF;
  PERFORM change_stock(u."siteId", u."positionId", p_target, 1);

  UPDATE "SerialUnit"
     SET "bucket" = p_target,
         "trips"  = "trips" + CASE WHEN v_is_trip THEN 1 ELSE 0 END,
         "status" = CASE WHEN v_is_trip THEN 'in_well' ELSE 'in_stock' END
   WHERE "id" = p_unit
  RETURNING "trips" INTO v_trips;

  SELECT "category" INTO v_cat FROM "Position" WHERE "id" = u."positionId";
  v_limit := trip_limit(v_cat);

  INSERT INTO "Operation" ("type","positionId","fromSiteId","fromBucket","toSiteId","toBucket","quantity","userEmail","comment")
  VALUES ('MOVE', u."positionId", u."siteId", u."bucket", u."siteId", p_target, 1, app_email(),
          u."serial" || ': ' || CASE WHEN v_is_trip THEN 'спуск в скважину (рейс №' || v_trips || ')' ELSE 'подъём на устье' END);

  RETURN jsonb_build_object('id', p_unit, 'bucket', p_target, 'trips', v_trips,
                            'tripLimit', v_limit, 'overLimit', (v_limit > 0 AND v_trips >= v_limit));
END;
$$;

-- Сброс счётчика рейсов после обслуживания — только администратор
CREATE OR REPLACE FUNCTION unit_reset_trips(p_unit text) RETURNS "SerialUnit"
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r "SerialUnit";
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  UPDATE "SerialUnit" SET "trips" = 0 WHERE "id" = p_unit RETURNING * INTO r;
  IF r IS NULL THEN RAISE EXCEPTION 'Единица не найдена'; END IF;
  RETURN r;
END;
$$;

-- Список единиц с рейсами и лимитом (аналог GET /units)
CREATE OR REPLACE FUNCTION units_list()
RETURNS TABLE (id text, serial text, category text, "position" text, "positionId" text,
               "siteId" text, "siteName" text, district text, "siteType" text,
               bucket text, status text, trips int, "tripLimit" int, "overLimit" boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u."id", u."serial", p."category", p."displayName", u."positionId",
         u."siteId", s."name", d."name", s."type",
         u."bucket", u."status", u."trips",
         trip_limit(p."category"),
         trip_limit(p."category") > 0 AND u."trips" >= trip_limit(p."category")
    FROM "SerialUnit" u
    JOIN "Position" p ON p."id" = u."positionId"
    LEFT JOIN "Site" s ON s."id" = u."siteId"
    LEFT JOIN "District" d ON d."id" = s."districtId"
   WHERE p."category" IN ('PACKER','AGRP')
   ORDER BY u."serial";
$$;

-- ---------------------------------------------------------------------------
-- Обращения (жалобы/баги) и управление пользователями
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION ticket_create(p_type text, p_message text) RETURNS "Ticket"
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_msg text := btrim(coalesce(p_message,'')); u "User"; r "Ticket";
BEGIN
  SELECT * INTO u FROM "User" WHERE "oid" = auth.uid()::text;
  IF u IS NULL THEN RAISE EXCEPTION 'Требуется вход'; END IF;
  IF upper(coalesce(p_type,'')) NOT IN ('BUG','COMPLAINT') THEN RAISE EXCEPTION 'Неверный тип обращения'; END IF;
  IF v_msg = '' THEN RAISE EXCEPTION 'Опишите проблему или жалобу'; END IF;
  IF length(v_msg) > 4000 THEN RAISE EXCEPTION 'Слишком длинное сообщение (макс. 4000)'; END IF;

  INSERT INTO "Ticket" ("type","message","userId","userEmail","userName")
  VALUES (upper(p_type), v_msg, u."id", u."email", u."name") RETURNING * INTO r;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION tickets_summary() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN is_admin() THEN jsonb_build_object(
           'unread', (SELECT COUNT(*) FROM "Ticket" WHERE NOT "readByAdmin"),
           'open',   (SELECT COUNT(*) FROM "Ticket" WHERE "status" = 'OPEN'))
         ELSE jsonb_build_object('unread', 0, 'open', 0) END
$$;

CREATE OR REPLACE FUNCTION tickets_mark_read() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  UPDATE "Ticket" SET "readByAdmin" = true WHERE NOT "readByAdmin";
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Смена роли/статуса/должности пользователя — только администратор, себе нельзя
CREATE OR REPLACE FUNCTION user_update(p_user text, p_role text DEFAULT NULL, p_status text DEFAULT NULL, p_job_title text DEFAULT NULL)
RETURNS "User" LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r "User";
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  IF p_role IS NOT NULL AND p_role NOT IN ('ADMINISTRATOR','OPERATOR','VIEWER') THEN
    RAISE EXCEPTION 'Неизвестная роль';
  END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('active','disabled') THEN
    RAISE EXCEPTION 'Неверный статус';
  END IF;
  IF (p_role IS NOT NULL OR p_status IS NOT NULL) AND p_user = app_user_id() THEN
    RAISE EXCEPTION 'Нельзя изменить роль или статус самому себе';
  END IF;

  UPDATE "User"
     SET "role"     = COALESCE(p_role, "role"),
         "status"   = COALESCE(p_status, "status"),
         "jobTitle" = CASE WHEN p_job_title IS NULL THEN "jobTitle" ELSE nullif(btrim(p_job_title),'') END
   WHERE "id" = p_user
  RETURNING * INTO r;
  IF r IS NULL THEN RAISE EXCEPTION 'Пользователь не найден'; END IF;
  RETURN r;
END;
$$;

-- ---------------------------------------------------------------------------
-- Дашборд: итоги, разбивки, пороги и предупреждения (аналог GET /dashboard)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION dashboard() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_total int; v_by_cat jsonb; v_by_bucket jsonb; v_by_bucket_cat jsonb;
  v_by_district jsonb; v_bucket_detail jsonb; v_alerts jsonb := '[]'::jsonb;
  v_defect_nkt int; v_repair_pk int; v_repair_ag int;
  v_th_nkt int; v_th_pk int; v_th_ag int;
  v_lim_pk int := trip_limit('PACKER'); v_lim_ag int := trip_limit('AGRP');
  v_over_pk text[]; v_over_ag text[]; v_over_count int;
BEGIN
  SELECT COALESCE(SUM(s."quantity"),0) INTO v_total FROM "Stock" s;

  SELECT COALESCE(jsonb_object_agg(c.cat, c.q), '{}'::jsonb) INTO v_by_cat FROM (
    SELECT p."category" AS cat, COALESCE(SUM(s."quantity"),0) AS q
      FROM "Stock" s JOIN "Position" p ON p."id" = s."positionId" GROUP BY p."category") c;

  SELECT COALESCE(jsonb_object_agg(b.bucket, b.q), '{}'::jsonb) INTO v_by_bucket FROM (
    SELECT s."bucket", COALESCE(SUM(s."quantity"),0) AS q FROM "Stock" s GROUP BY s."bucket") b;

  SELECT COALESCE(jsonb_object_agg(x.bucket, x.cats), '{}'::jsonb) INTO v_by_bucket_cat FROM (
    SELECT s."bucket", jsonb_object_agg(p."category", s2.q) AS cats
      FROM (SELECT "bucket", "positionId", SUM("quantity") AS q FROM "Stock" GROUP BY "bucket","positionId") s2
      JOIN "Stock" s ON s."bucket" = s2."bucket" AND s."positionId" = s2."positionId"
      JOIN "Position" p ON p."id" = s2."positionId"
     GROUP BY s."bucket") x;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('district', t.dname, 'quantity', t.q, 'byCat', t.cats) ORDER BY t.q DESC), '[]'::jsonb)
    INTO v_by_district FROM (
      SELECT COALESCE(d."name",'Без района') AS dname, SUM(s."quantity") AS q,
             jsonb_object_agg(p."category", s3.q) AS cats
        FROM "Stock" s
        JOIN "Site" si ON si."id" = s."siteId"
        LEFT JOIN "District" d ON d."id" = si."districtId"
        JOIN "Position" p ON p."id" = s."positionId"
        JOIN (SELECT si2."districtId" AS did, p2."category" AS cat, SUM(s2."quantity") AS q
                FROM "Stock" s2 JOIN "Site" si2 ON si2."id" = s2."siteId"
                JOIN "Position" p2 ON p2."id" = s2."positionId"
               GROUP BY si2."districtId", p2."category") s3
          ON s3.did IS NOT DISTINCT FROM si."districtId" AND s3.cat = p."category"
       GROUP BY COALESCE(d."name",'Без района')) t;

  SELECT COALESCE(jsonb_object_agg(z.bucket, jsonb_build_object('sites', z.sites)), '{}'::jsonb)
    INTO v_bucket_detail FROM (
      SELECT s."bucket",
             jsonb_agg(jsonb_build_object('name', si."name", 'district', COALESCE(d."name",'Без района'),
                                          'total', s.q, 'byCat', s.cats) ORDER BY s.q DESC) AS sites
        FROM (SELECT "bucket","siteId", SUM("quantity") AS q,
                     jsonb_object_agg(cat, cq) AS cats
                FROM (SELECT st."bucket", st."siteId", p."category" AS cat, SUM(st."quantity") AS cq
                        FROM "Stock" st JOIN "Position" p ON p."id" = st."positionId"
                       GROUP BY st."bucket", st."siteId", p."category") u
               GROUP BY "bucket","siteId") s
        JOIN "Site" si ON si."id" = s."siteId"
        LEFT JOIN "District" d ON d."id" = si."districtId"
       GROUP BY s."bucket") z;

  SELECT COALESCE(SUM(s."quantity"),0) INTO v_defect_nkt FROM "Stock" s
    JOIN "Position" p ON p."id"=s."positionId" WHERE s."bucket"='SPECIAL' AND p."category"='NKT';
  SELECT COALESCE(SUM(s."quantity"),0) INTO v_repair_pk FROM "Stock" s
    JOIN "Position" p ON p."id"=s."positionId" WHERE s."bucket"='SPECIAL' AND p."category"='PACKER';
  SELECT COALESCE(SUM(s."quantity"),0) INTO v_repair_ag FROM "Stock" s
    JOIN "Position" p ON p."id"=s."positionId" WHERE s."bucket"='SPECIAL' AND p."category"='AGRP';

  v_th_nkt := COALESCE((SELECT "value"::int FROM "AppSetting" WHERE "key"='threshold.defectNkt'), 50);
  v_th_pk  := COALESCE((SELECT "value"::int FROM "AppSetting" WHERE "key"='threshold.repairPackers'), 20);
  v_th_ag  := COALESCE((SELECT "value"::int FROM "AppSetting" WHERE "key"='threshold.repairAgrp'), 10);

  IF v_defect_nkt > v_th_nkt THEN
    v_alerts := v_alerts || jsonb_build_object('level','red',
      'text', format('Бракованных труб (НКТ): %s — превышен лимит %s', v_defect_nkt, v_th_nkt));
  END IF;
  IF v_repair_pk > v_th_pk THEN
    v_alerts := v_alerts || jsonb_build_object('level','amber',
      'text', format('Пакеров на ремонте: %s — превышен лимит %s', v_repair_pk, v_th_pk));
  END IF;
  IF v_repair_ag > v_th_ag THEN
    v_alerts := v_alerts || jsonb_build_object('level','amber',
      'text', format('АГРП на ремонте: %s — превышен лимит %s', v_repair_ag, v_th_ag));
  END IF;

  -- Предупреждения по лимиту рейсов
  SELECT array_agg(u."serial" ORDER BY u."serial") INTO v_over_pk FROM "SerialUnit" u
    JOIN "Position" p ON p."id"=u."positionId"
   WHERE p."category"='PACKER' AND v_lim_pk > 0 AND u."trips" >= v_lim_pk;
  SELECT array_agg(u."serial" ORDER BY u."serial") INTO v_over_ag FROM "SerialUnit" u
    JOIN "Position" p ON p."id"=u."positionId"
   WHERE p."category"='AGRP' AND v_lim_ag > 0 AND u."trips" >= v_lim_ag;

  IF COALESCE(array_length(v_over_pk,1),0) > 0 THEN
    v_alerts := v_alerts || jsonb_build_object('level','red',
      'text', format('Пакеры — достигнут лимит рейсов (%s): %s — требуется обслуживание',
                     v_lim_pk, array_to_string(v_over_pk[1:8], ', ')));
  END IF;
  IF COALESCE(array_length(v_over_ag,1),0) > 0 THEN
    v_alerts := v_alerts || jsonb_build_object('level','red',
      'text', format('АГРП — достигнут лимит рейсов (%s): %s — требуется обслуживание',
                     v_lim_ag, array_to_string(v_over_ag[1:8], ', ')));
  END IF;
  v_over_count := COALESCE(array_length(v_over_pk,1),0) + COALESCE(array_length(v_over_ag,1),0);

  RETURN jsonb_build_object(
    'total', v_total,
    'byCategory', jsonb_build_object('NKT', COALESCE(v_by_cat->>'NKT','0')::int,
                                     'PACKER', COALESCE(v_by_cat->>'PACKER','0')::int,
                                     'AGRP', COALESCE(v_by_cat->>'AGRP','0')::int),
    'byBucket', jsonb_build_object('BASE', COALESCE(v_by_bucket->>'BASE','0')::int,
                                   'FIELD', COALESCE(v_by_bucket->>'FIELD','0')::int,
                                   'WELLHEAD', COALESCE(v_by_bucket->>'WELLHEAD','0')::int,
                                   'INWELL', COALESCE(v_by_bucket->>'INWELL','0')::int,
                                   'SPECIAL', COALESCE(v_by_bucket->>'SPECIAL','0')::int),
    'byBucketCat', v_by_bucket_cat,
    'bucketDetail', v_bucket_detail,
    'byDistrict', v_by_district,
    'defectNkt', v_defect_nkt, 'repairPackers', v_repair_pk, 'repairAgrp', v_repair_ag,
    'thresholds', jsonb_build_object('defectNkt', v_th_nkt, 'repairPackers', v_th_pk, 'repairAgrp', v_th_ag),
    'tripLimits', jsonb_build_object('PACKER', v_lim_pk, 'AGRP', v_lim_ag),
    'unitsOverLimit', v_over_count,
    'alerts', v_alerts);
END;
$$;

-- ---------------------------------------------------------------------------
-- Объекты по районам с разбивкой по категориям (аналог GET /sites)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sites_grouped() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH site_cat AS (
    SELECT s."siteId", p."category" AS cat, SUM(s."quantity") AS q
      FROM "Stock" s JOIN "Position" p ON p."id" = s."positionId"
     GROUP BY s."siteId", p."category"),
  site_agg AS (
    SELECT si."id", si."name", si."type", si."districtId",
           COALESCE(SUM(sc.q),0)::int AS total,
           jsonb_build_object(
             'NKT',    COALESCE(SUM(CASE WHEN sc.cat='NKT' THEN sc.q END),0)::int,
             'PACKER', COALESCE(SUM(CASE WHEN sc.cat='PACKER' THEN sc.q END),0)::int,
             'AGRP',   COALESCE(SUM(CASE WHEN sc.cat='AGRP' THEN sc.q END),0)::int) AS "byCat"
      FROM "Site" si LEFT JOIN site_cat sc ON sc."siteId" = si."id"
     GROUP BY si."id", si."name", si."type", si."districtId")
  SELECT COALESCE(jsonb_agg(g ORDER BY g->>'name'), '[]'::jsonb) FROM (
    SELECT jsonb_build_object(
             'id', COALESCE(d."id",'none'),
             'name', COALESCE(d."name",'Без района'),
             'total', COALESCE(SUM(sa.total),0)::int,
             'byCat', jsonb_build_object(
               'NKT',    COALESCE(SUM((sa."byCat"->>'NKT')::int),0),
               'PACKER', COALESCE(SUM((sa."byCat"->>'PACKER')::int),0),
               'AGRP',   COALESCE(SUM((sa."byCat"->>'AGRP')::int),0)),
             'sites', jsonb_agg(jsonb_build_object('id', sa."id", 'name', sa."name",
                       'type', sa."type", 'total', sa.total, 'byCat', sa."byCat") ORDER BY sa."name")) AS g
      FROM site_agg sa LEFT JOIN "District" d ON d."id" = sa."districtId"
     GROUP BY d."id", d."name") q;
$$;

-- Детализация объекта (аналог GET /sites/:id)
CREATE OR REPLACE FUNCTION site_detail(p_site text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH rows_ AS (
    SELECT p."category", s."positionId", p."displayName", p."size", p."thread", p."ptype",
           jsonb_build_object(
             'BASE',     COALESCE(SUM(CASE WHEN s."bucket"='BASE' THEN s."quantity" END),0)::int,
             'FIELD',    COALESCE(SUM(CASE WHEN s."bucket"='FIELD' THEN s."quantity" END),0)::int,
             'WELLHEAD', COALESCE(SUM(CASE WHEN s."bucket"='WELLHEAD' THEN s."quantity" END),0)::int,
             'INWELL',   COALESCE(SUM(CASE WHEN s."bucket"='INWELL' THEN s."quantity" END),0)::int,
             'SPECIAL',  COALESCE(SUM(CASE WHEN s."bucket"='SPECIAL' THEN s."quantity" END),0)::int) AS "byBucket",
           SUM(s."quantity")::int AS total
      FROM "Stock" s JOIN "Position" p ON p."id" = s."positionId"
     WHERE s."siteId" = p_site
     GROUP BY p."category", s."positionId", p."displayName", p."size", p."thread", p."ptype"
    HAVING SUM(s."quantity") > 0)
  SELECT jsonb_build_object(
    'site', (SELECT jsonb_build_object('id', si."id",'name', si."name",'type', si."type",
                                       'district', d."name")
               FROM "Site" si LEFT JOIN "District" d ON d."id"=si."districtId" WHERE si."id"=p_site),
    'total', (SELECT COALESCE(SUM(total),0) FROM rows_),
    'categories', COALESCE((
       SELECT jsonb_agg(jsonb_build_object('category', c.category, 'total', c.total, 'rows', c.rows)
                        ORDER BY array_position(ARRAY['NKT','PACKER','AGRP'], c.category))
         FROM (SELECT category, SUM(total)::int AS total,
                      jsonb_agg(jsonb_build_object('positionId', "positionId", 'displayName', "displayName",
                        'size', "size", 'thread', "thread", 'ptype', "ptype",
                        'byBucket', "byBucket", 'total', total) ORDER BY "displayName") AS rows
                 FROM rows_ GROUP BY category) c), '[]'::jsonb));
$$;

-- Номенклатура с итогами (аналог GET /positions)
CREATE OR REPLACE FUNCTION positions_list() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', p."id", 'category', p."category", 'code', p."code", 'displayName', p."displayName",
    'size', p."size", 'thread', p."thread", 'ptype', p."ptype", 'active', p."active",
    'total', COALESCE(t.q,0)::int) ORDER BY p."category", p."displayName"), '[]'::jsonb)
    FROM "Position" p
    LEFT JOIN (SELECT "positionId", SUM("quantity") AS q FROM "Stock" GROUP BY "positionId") t
      ON t."positionId" = p."id";
$$;

-- Карточка позиции (аналог GET /positions/:id/card)
CREATE OR REPLACE FUNCTION position_card(p_position text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'position', (SELECT jsonb_build_object('id',"id",'category',"category",'displayName',"displayName",
                                           'size',"size",'thread',"thread",'ptype',"ptype")
                   FROM "Position" WHERE "id" = p_position),
    'total', COALESCE((SELECT SUM("quantity") FROM "Stock" WHERE "positionId"=p_position),0)::int,
    'byBucket', jsonb_build_object(
      'BASE',     COALESCE((SELECT SUM("quantity") FROM "Stock" WHERE "positionId"=p_position AND "bucket"='BASE'),0)::int,
      'FIELD',    COALESCE((SELECT SUM("quantity") FROM "Stock" WHERE "positionId"=p_position AND "bucket"='FIELD'),0)::int,
      'WELLHEAD', COALESCE((SELECT SUM("quantity") FROM "Stock" WHERE "positionId"=p_position AND "bucket"='WELLHEAD'),0)::int,
      'INWELL',   COALESCE((SELECT SUM("quantity") FROM "Stock" WHERE "positionId"=p_position AND "bucket"='INWELL'),0)::int,
      'SPECIAL',  COALESCE((SELECT SUM("quantity") FROM "Stock" WHERE "positionId"=p_position AND "bucket"='SPECIAL'),0)::int),
    'bySite', COALESCE((SELECT jsonb_agg(jsonb_build_object('site', si."name",
                          'district', COALESCE(d."name",'—'), 'quantity', x.q) ORDER BY x.q DESC)
                 FROM (SELECT "siteId", SUM("quantity") AS q FROM "Stock"
                        WHERE "positionId"=p_position GROUP BY "siteId" HAVING SUM("quantity")>0) x
                 JOIN "Site" si ON si."id"=x."siteId"
                 LEFT JOIN "District" d ON d."id"=si."districtId"), '[]'::jsonb),
    'history', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', o."id", 'type', o."type",
                          'quantity', o."quantity", 'createdAt', o."createdAt",
                          'from', fs."name", 'to', ts."name") ORDER BY o."createdAt" DESC)
                 FROM (SELECT * FROM "Operation" WHERE "positionId"=p_position
                        ORDER BY "createdAt" DESC LIMIT 100) o
                 LEFT JOIN "Site" fs ON fs."id"=o."fromSiteId"
                 LEFT JOIN "Site" ts ON ts."id"=o."toSiteId"), '[]'::jsonb));
$$;

-- Единый отчёт по объектам (аналог GET /report/objects)
CREATE OR REPLACE FUNCTION report_objects() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH rows_ AS (
    SELECT si."id" AS site_id, si."name" AS site_name, COALESCE(d."name",'Без района') AS district,
           s."positionId", p."displayName", p."category",
           jsonb_build_object(
             'BASE',     COALESCE(SUM(CASE WHEN s."bucket"='BASE' THEN s."quantity" END),0)::int,
             'FIELD',    COALESCE(SUM(CASE WHEN s."bucket"='FIELD' THEN s."quantity" END),0)::int,
             'WELLHEAD', COALESCE(SUM(CASE WHEN s."bucket"='WELLHEAD' THEN s."quantity" END),0)::int,
             'INWELL',   COALESCE(SUM(CASE WHEN s."bucket"='INWELL' THEN s."quantity" END),0)::int,
             'SPECIAL',  COALESCE(SUM(CASE WHEN s."bucket"='SPECIAL' THEN s."quantity" END),0)::int) AS "byBucket",
           SUM(s."quantity")::int AS total
      FROM "Stock" s
      JOIN "Site" si ON si."id" = s."siteId"
      LEFT JOIN "District" d ON d."id" = si."districtId"
      JOIN "Position" p ON p."id" = s."positionId"
     GROUP BY si."id", si."name", d."name", s."positionId", p."displayName", p."category"
    HAVING SUM(s."quantity") > 0),
  sites_ AS (
    SELECT district, site_id, site_name, SUM(total)::int AS total,
           jsonb_agg(jsonb_build_object('positionId', "positionId", 'displayName', "displayName",
             'category', "category", 'byBucket', "byBucket", 'total', total)
             ORDER BY array_position(ARRAY['NKT','PACKER','AGRP'], "category"), "displayName") AS rows
      FROM rows_ GROUP BY district, site_id, site_name)
  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', district, 'total', total, 'sites', sites)
                            ORDER BY total DESC), '[]'::jsonb)
    FROM (SELECT district, SUM(total)::int AS total,
                 jsonb_agg(jsonb_build_object('id', site_id, 'name', site_name,
                   'total', total, 'rows', rows) ORDER BY total DESC) AS sites
            FROM sites_ GROUP BY district) g;
$$;

-- Журнал операций с фильтрами (аналог GET /operations)
CREATE OR REPLACE FUNCTION operations_journal(
  p_type text DEFAULT NULL, p_category text DEFAULT NULL,
  p_site text DEFAULT NULL, p_search text DEFAULT NULL, p_take int DEFAULT 300)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', o."id", 'type', o."type", 'category', p."category", 'position', p."displayName",
    'quantity', o."quantity", 'fromSite', fs."name", 'fromBucket', o."fromBucket",
    'toSite', ts."name", 'toBucket', o."toBucket", 'userEmail', o."userEmail",
    'comment', o."comment", 'createdAt', o."createdAt",
    'reversed', EXISTS (SELECT 1 FROM "Operation" r WHERE r."reversalOfId" = o."id")
  ) ORDER BY o."createdAt" DESC), '[]'::jsonb)
  FROM (SELECT * FROM "Operation" o2
         WHERE (p_type IS NULL OR o2."type" = p_type)
           AND (p_site IS NULL OR o2."fromSiteId" = p_site OR o2."toSiteId" = p_site)
         ORDER BY o2."createdAt" DESC
         LIMIT LEAST(GREATEST(COALESCE(p_take,300),1),2000)) o
  JOIN "Position" p ON p."id" = o."positionId"
  LEFT JOIN "Site" fs ON fs."id" = o."fromSiteId"
  LEFT JOIN "Site" ts ON ts."id" = o."toSiteId"
  WHERE (p_category IS NULL OR p."category" = p_category)
    AND (p_search IS NULL OR btrim(p_search) = '' OR
         o."comment" ILIKE '%'||btrim(p_search)||'%' OR
         p."displayName" ILIKE '%'||btrim(p_search)||'%' OR
         o."userEmail" ILIKE '%'||btrim(p_search)||'%');
$$;

-- Остатки позиции по ячейкам (аналог GET /operations/stock/:positionId)
CREATE OR REPLACE FUNCTION stock_of(p_position text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('siteId', s."siteId", 'siteName', si."name",
           'bucket', s."bucket", 'quantity', s."quantity") ORDER BY si."name"), '[]'::jsonb)
    FROM "Stock" s JOIN "Site" si ON si."id" = s."siteId"
   WHERE s."positionId" = p_position AND s."quantity" > 0;
$$;

-- Справочники для форм (аналог GET /operations/form-data)
CREATE OR REPLACE FUNCTION form_data() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'sites', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', si."id", 'name', si."name",
               'type', si."type", 'district', d."name") ORDER BY si."name")
               FROM "Site" si LEFT JOIN "District" d ON d."id" = si."districtId"), '[]'::jsonb),
    'positions', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p."id", 'category', p."category",
                   'displayName', p."displayName", 'total', COALESCE(t.q,0)::int)
                   ORDER BY p."category", p."displayName")
                   FROM "Position" p
                   LEFT JOIN (SELECT "positionId", SUM("quantity") AS q FROM "Stock" GROUP BY "positionId") t
                     ON t."positionId" = p."id"
                  WHERE p."active"), '[]'::jsonb));
$$;

-- Настройки: чтение всем, изменение — администратор
CREATE OR REPLACE FUNCTION settings_get() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(jsonb_object_agg("key","value"), '{}'::jsonb) FROM "AppSetting";
$$;

CREATE OR REPLACE FUNCTION settings_update(p_settings jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k text; v text;
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  FOR k, v IN SELECT * FROM jsonb_each_text(p_settings) LOOP
    INSERT INTO "AppSetting" ("key","value") VALUES (k, v)
    ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";
  END LOOP;
  RETURN settings_get();
END;
$$;

-- Удаление/переименование объекта — администратор
CREATE OR REPLACE FUNCTION site_update(p_site text, p_name text DEFAULT NULL, p_type text DEFAULT NULL, p_district text DEFAULT NULL)
RETURNS "Site" LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_district text; r "Site";
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  IF nullif(btrim(coalesce(p_district,'')),'') IS NOT NULL THEN
    SELECT "id" INTO v_district FROM "District" WHERE "name" = btrim(p_district);
    IF v_district IS NULL THEN
      INSERT INTO "District" ("name") VALUES (btrim(p_district)) RETURNING "id" INTO v_district;
    END IF;
  END IF;
  UPDATE "Site" SET "name" = COALESCE(nullif(btrim(coalesce(p_name,'')),''), "name"),
                    "type" = COALESCE(p_type, "type"),
                    "districtId" = COALESCE(v_district, "districtId")
   WHERE "id" = p_site RETURNING * INTO r;
  IF r IS NULL THEN RAISE EXCEPTION 'Объект не найден'; END IF;
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION site_delete(p_site text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Недостаточно прав'; END IF;
  IF EXISTS (SELECT 1 FROM "Stock" WHERE "siteId" = p_site AND "quantity" > 0) THEN
    RAISE EXCEPTION 'Нельзя удалить объект с остатками';
  END IF;
  DELETE FROM "Stock" WHERE "siteId" = p_site;
  DELETE FROM "Site" WHERE "id" = p_site;
  RETURN jsonb_build_object('ok', true);
END;
$$;
