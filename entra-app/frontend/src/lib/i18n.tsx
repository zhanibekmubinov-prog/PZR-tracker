'use client';
import { createContext, useContext } from 'react';

export type Lang = 'ru';

type Dict = Record<string, string>;

const ru: Dict = {
  'app.name': 'Учёт нефтепромыслового оборудования',
  'dev.mode': 'Режим разработки',
  'nav.dash': 'Дашборд',
  'nav.sites': 'Объекты',
  'nav.nomen': 'Номенклатура',
  'nav.units': 'Пакеры и АГРП',
  'nav.move': 'Перемещение',
  'nav.writeoff': 'Списание',
  'nav.journal': 'Журнал',
  'nav.reports': 'Отчёты',
  'nav.users': 'Пользователи',
  'nav.settings': 'Настройки',

  'cat.NKT': 'НКТ',
  'cat.PACKER': 'Пакеры',
  'cat.AGRP': 'АГРП',
  'bucket.BASE': 'На базе',
  'bucket.FIELD': 'На месторождении',
  'bucket.WELLHEAD': 'В устье',
  'bucket.INWELL': 'В скважине',
  'bucket.REPAIR': 'В ремонте',
  'bucket.SPECIAL': 'Брак',
  'unit': 'ед.',

  'common.total': 'Всего',
  'common.loading': 'Загрузка…',
  'common.loadingData': 'Загрузка данных…',
  'common.category': 'Категория',
  'common.position': 'Позиция',
  'common.cancel': 'Отмена',
  'nomen.hint': '📦 Номенклатура — нажмите позицию для карточки',
  'card.loading': 'Загрузка карточки…',
  'card.total': 'Всего',
  'card.pcs': 'шт',
  'card.byLocation': 'По местонахождению',
  'card.bySites': 'По объектам',
  'card.noStock': 'Нет остатков',
  'card.history': 'История',
  'card.date': 'Дата',
  'card.operation': 'Операция',
  'card.fromTo': 'Откуда → Куда',
  'card.qty': 'Кол-во',
  'card.noOps': 'Нет операций',
  'op.INITIAL': 'Первичный ввод',
  'op.IMPORT': 'Импорт',
  'op.MOVE': 'Перемещение',
  'op.ADJUST': 'Корректировка',
  'op.INVENTORY': 'Инвентаризация',
  'op.WRITEOFF': 'Списание',
  'op.REVERSAL': 'Откат',

  'dash.totalEquipment': 'Всего оборудования',
  'dash.totalNkt': 'Всего НКТ',
  'dash.totalPackers': 'Всего пакеров',
  'dash.totalAgrp': 'Всего АГРП',
  'dash.onBase': '🟢 На базе',
  'dash.atField': '🟡 На месторождении',
  'dash.atWellhead': '🔵 В устье',
  'dash.inWell': '🔵 В скважине',
  'dash.defectNkt': '🔴 Брак (НКТ)',
  'dash.repairNkt': '🟠 Ремонт (НКТ)',
  'dash.repairPackers': '🟠 Ремонт (пакеры)',
  'dash.repairAgrp': '🟠 Ремонт (АГРП)',
  'dash.byCategory': '🧰 Распределение по категориям',
  'dash.byDistrict': '📍 Распределение по районам',
  'dash.byLocation': '🚩 Распределение по местонахождению',
  'dash.warnings': '🔔 Предупреждения',
  'dash.waking': 'База просыпается, подождите…',
  'dash.wakingHint': 'Бесплатная база засыпает при простое и включается за 30–60 секунд. Загрузка начнётся автоматически.',
  'dash.errorHint': 'Убедитесь, что backend запущен.',
};

const DICTS: Record<Lang, Dict> = { ru };

type Ctx = { t: (key: string) => string };
const I18nContext = createContext<Ctx>({ t: (k) => k });

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const t = (key: string) => DICTS.ru[key] ?? key;
  return <I18nContext.Provider value={{ t }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
