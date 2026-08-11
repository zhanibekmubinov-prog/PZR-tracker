-- ============================================================================
--  InventoryCIS — начальные справочники для Supabase
--
--  Запускать ЧЕТВЁРТЫМ, после 03-functions.sql. Можно запускать повторно.
--
--  Содержит только СПРАВОЧНИКИ проекта (номенклатура, районы, объекты, пороги).
--  Учётные остатки НЕ переносятся — их вносят в приложении
--  («Добавить оборудование») или загрузкой позже.
-- ============================================================================

-- Номенклатура: НКТ (4×5), пакеры (2×10), АГРП (2)
INSERT INTO "Position" ("category","code","displayName","size","thread","ptype") VALUES
  ('NKT', 'NKT|89|TMK', '89 мм TMK', '89', 'TMK', NULL),
  ('NKT', 'NKT|89|VAM', '89 мм VAM', '89', 'VAM', NULL),
  ('NKT', 'NKT|89|EUE', '89 мм EUE', '89', 'EUE', NULL),
  ('NKT', 'NKT|89|NUE', '89 мм NUE', '89', 'NUE', NULL),
  ('NKT', 'NKT|89|NEW VAM', '89 мм NEW VAM', '89', 'NEW VAM', NULL),
  ('NKT', 'NKT|73|TMK', '73 мм TMK', '73', 'TMK', NULL),
  ('NKT', 'NKT|73|VAM', '73 мм VAM', '73', 'VAM', NULL),
  ('NKT', 'NKT|73|EUE', '73 мм EUE', '73', 'EUE', NULL),
  ('NKT', 'NKT|73|NUE', '73 мм NUE', '73', 'NUE', NULL),
  ('NKT', 'NKT|73|NEW VAM', '73 мм NEW VAM', '73', 'NEW VAM', NULL),
  ('NKT', 'NKT|60|TMK', '60 мм TMK', '60', 'TMK', NULL),
  ('NKT', 'NKT|60|VAM', '60 мм VAM', '60', 'VAM', NULL),
  ('NKT', 'NKT|60|EUE', '60 мм EUE', '60', 'EUE', NULL),
  ('NKT', 'NKT|60|NUE', '60 мм NUE', '60', 'NUE', NULL),
  ('NKT', 'NKT|60|NEW VAM', '60 мм NEW VAM', '60', 'NEW VAM', NULL),
  ('NKT', 'NKT|114|TMK', '114 мм TMK', '114', 'TMK', NULL),
  ('NKT', 'NKT|114|VAM', '114 мм VAM', '114', 'VAM', NULL),
  ('NKT', 'NKT|114|EUE', '114 мм EUE', '114', 'EUE', NULL),
  ('NKT', 'NKT|114|NUE', '114 мм NUE', '114', 'NUE', NULL),
  ('NKT', 'NKT|114|NEW VAM', '114 мм NEW VAM', '114', 'NEW VAM', NULL),
  ('PACKER', 'PACKER|92|ПРО-ЯМО', 'ПРО-ЯМО 92 мм', '92', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|112|ПРО-ЯМО', 'ПРО-ЯМО 112 мм', '112', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|114|ПРО-ЯМО', 'ПРО-ЯМО 114 мм', '114', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|116|ПРО-ЯМО', 'ПРО-ЯМО 116 мм', '116', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|118|ПРО-ЯМО', 'ПРО-ЯМО 118 мм', '118', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|122|ПРО-ЯМО', 'ПРО-ЯМО 122 мм', '122', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|136|ПРО-ЯМО', 'ПРО-ЯМО 136 мм', '136', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|142|ПРО-ЯМО', 'ПРО-ЯМО 142 мм', '142', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|145|ПРО-ЯМО', 'ПРО-ЯМО 145 мм', '145', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|152|ПРО-ЯМО', 'ПРО-ЯМО 152 мм', '152', NULL, 'ПРО-ЯМО'),
  ('PACKER', 'PACKER|92|ПРО-ШМ', 'ПРО-ШМ 92 мм', '92', NULL, 'ПРО-ШМ'),
  ('PACKER', 'PACKER|112|ПРО-ШМ', 'ПРО-ШМ 112 мм', '112', NULL, 'ПРО-ШМ'),
  ('PACKER', 'PACKER|114|ПРО-ШМ', 'ПРО-ШМ 114 мм', '114', NULL, 'ПРО-ШМ'),
  ('PACKER', 'PACKER|116|ПРО-ШМ', 'ПРО-ШМ 116 мм', '116', NULL, 'ПРО-ШМ'),
  ('PACKER', 'PACKER|118|ПРО-ШМ', 'ПРО-ШМ 118 мм', '118', NULL, 'ПРО-ШМ'),
  ('PACKER', 'PACKER|122|ПРО-ШМ', 'ПРО-ШМ 122 мм', '122', NULL, 'ПРО-ШМ'),
  ('PACKER', 'PACKER|136|ПРО-ШМ', 'ПРО-ШМ 136 мм', '136', NULL, 'ПРО-ШМ'),
  ('PACKER', 'PACKER|142|ПРО-ШМ', 'ПРО-ШМ 142 мм', '142', NULL, 'ПРО-ШМ'),
  ('PACKER', 'PACKER|145|ПРО-ШМ', 'ПРО-ШМ 145 мм', '145', NULL, 'ПРО-ШМ'),
  ('PACKER', 'PACKER|152|ПРО-ШМ', 'ПРО-ШМ 152 мм', '152', NULL, 'ПРО-ШМ'),
  ('AGRP', 'AGRP||65×70', 'АГРП 65×70', NULL, NULL, '65×70'),
  ('AGRP', 'AGRP||80×105', 'АГРП 80×105', NULL, NULL, '80×105')
ON CONFLICT ("code") DO UPDATE SET "displayName" = EXCLUDED."displayName";

-- Районы
INSERT INTO "District" ("name")
SELECT x FROM unnest(ARRAY['Атырау', 'ЖылыойМунайгаз', 'ЖайыкМунайГаз', 'КайнарМунайГаз', 'Байганин']) AS x
ON CONFLICT ("name") DO NOTHING;

-- Объекты (базы, месторождения, скважины)
INSERT INTO "Site" ("name","type","districtId")
SELECT v.name, v.type, d."id"
  FROM (VALUES
  ('База «CIS» Атамбаева', 'BASE', 'Атырау'),
  ('База «ZMS» Телевышка', 'BASE', 'Атырау'),
  ('С.Нуржанов, скв. №427', 'WELL', 'ЖылыойМунайгаз'),
  ('С.Нуржанов, скв. №432', 'WELL', 'ЖылыойМунайгаз'),
  ('С.Нуржанов, скв. №501', 'WELL', 'ЖылыойМунайгаз'),
  ('С.Нуржанов, скв. №415', 'WELL', 'ЖылыойМунайгаз'),
  ('С.Нуржанов, скв. №513', 'WELL', 'ЖылыойМунайгаз'),
  ('С.Нуржанов, скв. №706', 'WELL', 'ЖылыойМунайгаз'),
  ('З.Прорва, скв. №468', 'WELL', 'ЖылыойМунайгаз'),
  ('База ДостыкВест', 'BASE', 'ЖылыойМунайгаз'),
  ('ЮВН, скв. №Г-20', 'WELL', 'ЖайыкМунайГаз'),
  ('ЮВН, скв. №24', 'WELL', 'ЖайыкМунайГаз'),
  ('ЮВН, скв. №55', 'WELL', 'ЖайыкМунайГаз'),
  ('ЮВН, скв. №59', 'WELL', 'ЖайыкМунайГаз'),
  ('ЮВН, скв. №1', 'WELL', 'ЖайыкМунайГаз'),
  ('Молдабек', 'FIELD', 'КайнарМунайГаз'),
  ('Каратобе', 'FIELD', 'Байганин')
  ) AS v(name, type, district)
  JOIN "District" d ON d."name" = v.district
ON CONFLICT ("name") DO UPDATE SET "type" = EXCLUDED."type", "districtId" = EXCLUDED."districtId";

-- Пороги уведомлений и лимиты рейсов
INSERT INTO "AppSetting" ("key","value") VALUES ('threshold.defectNkt', '50'), ('threshold.repairPackers', '20'), ('threshold.repairAgrp', '10'), ('session.idleMinutes', '30'), ('tripLimit.PACKER', '10'), ('tripLimit.AGRP', '8')
ON CONFLICT ("key") DO NOTHING;

-- Проверка
SELECT (SELECT COUNT(*) FROM "Position") AS "позиций",
       (SELECT COUNT(*) FROM "District") AS "районов",
       (SELECT COUNT(*) FROM "Site")     AS "объектов",
       (SELECT COUNT(*) FROM "AppSetting") AS "настроек";
