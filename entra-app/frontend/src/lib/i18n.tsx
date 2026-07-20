'use client';
import { createContext, useContext, useEffect, useState } from 'react';

export type Lang = 'ru' | 'kk' | 'en';
export const LANGS: { key: Lang; label: string }[] = [
  { key: 'ru', label: 'РУС' },
  { key: 'kk', label: 'ҚАЗ' },
  { key: 'en', label: 'ENG' },
];

type Dict = Record<string, string>;

const ru: Dict = {
  'app.name': 'Учёт нефтепромыслового оборудования',
  'dev.mode': 'Режим разработки',
  'nav.dash': 'Дашборд',
  'nav.sites': 'Объекты',
  'nav.nomen': 'Номенклатура',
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
  'bucket.SPECIAL': 'Брак / Ремонт',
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

const kk: Dict = {
  'app.name': 'Мұнай-кәсіпшілік жабдықтарын есепке алу',
  'dev.mode': 'Әзірлеу режимі',
  'nav.dash': 'Басқару тақтасы',
  'nav.sites': 'Нысандар',
  'nav.nomen': 'Номенклатура',
  'nav.move': 'Ауыстыру',
  'nav.writeoff': 'Есептен шығару',
  'nav.journal': 'Журнал',
  'nav.reports': 'Есептер',
  'nav.users': 'Пайдаланушылар',
  'nav.settings': 'Баптаулар',

  'cat.NKT': 'СКҚ',
  'cat.PACKER': 'Пакерлер',
  'cat.AGRP': 'АГЖ',
  'bucket.BASE': 'Базада',
  'bucket.FIELD': 'Кен орнында',
  'bucket.WELLHEAD': 'Ұңғы аузында',
  'bucket.INWELL': 'Ұңғыда',
  'bucket.SPECIAL': 'Ақау / Жөндеу',
  'unit': 'дана',

  'common.total': 'Барлығы',
  'common.loading': 'Жүктелуде…',
  'common.loadingData': 'Деректер жүктелуде…',
  'common.category': 'Санат',
  'common.position': 'Позиция',
  'common.cancel': 'Болдырмау',
  'nomen.hint': '📦 Номенклатура — карта үшін позицияны басыңыз',
  'card.loading': 'Карта жүктелуде…',
  'card.total': 'Барлығы',
  'card.pcs': 'дана',
  'card.byLocation': 'Орналасуы бойынша',
  'card.bySites': 'Нысандар бойынша',
  'card.noStock': 'Қалдық жоқ',
  'card.history': 'Тарих',
  'card.date': 'Күні',
  'card.operation': 'Операция',
  'card.fromTo': 'Қайдан → Қайда',
  'card.qty': 'Саны',
  'card.noOps': 'Операциялар жоқ',
  'op.INITIAL': 'Бастапқы енгізу',
  'op.IMPORT': 'Импорт',
  'op.MOVE': 'Ауыстыру',
  'op.ADJUST': 'Түзету',
  'op.INVENTORY': 'Түгендеу',
  'op.WRITEOFF': 'Есептен шығару',
  'op.REVERSAL': 'Қайтару',

  'dash.totalEquipment': 'Барлық жабдық',
  'dash.totalNkt': 'Барлық СКҚ',
  'dash.totalPackers': 'Барлық пакерлер',
  'dash.totalAgrp': 'Барлық АГЖ',
  'dash.onBase': '🟢 Базада',
  'dash.atField': '🟡 Кен орнында',
  'dash.atWellhead': '🔵 Ұңғы аузында',
  'dash.inWell': '🔵 Ұңғыда',
  'dash.defectNkt': '🔴 Ақау (СКҚ)',
  'dash.repairPackers': '🟠 Жөндеу (пакерлер)',
  'dash.repairAgrp': '🟠 Жөндеу (АГЖ)',
  'dash.byCategory': '🧰 Санаттар бойынша бөлу',
  'dash.byDistrict': '📍 Аудандар бойынша бөлу',
  'dash.byLocation': '🚩 Орналасуы бойынша бөлу',
  'dash.warnings': '🔔 Ескертулер',
  'dash.waking': 'Дерекқор оянуда, күте тұрыңыз…',
  'dash.wakingHint': 'Тегін дерекқор бос тұрғанда ұйықтайды және 30–60 секундта қосылады. Жүктеу автоматты басталады.',
  'dash.errorHint': 'Backend қосулы екеніне көз жеткізіңіз.',
};

const en: Dict = {
  'app.name': 'Oilfield Equipment Tracking',
  'dev.mode': 'Development mode',
  'nav.dash': 'Dashboard',
  'nav.sites': 'Sites',
  'nav.nomen': 'Nomenclature',
  'nav.move': 'Transfer',
  'nav.writeoff': 'Write-off',
  'nav.journal': 'Journal',
  'nav.reports': 'Reports',
  'nav.users': 'Users',
  'nav.settings': 'Settings',

  'cat.NKT': 'Tubing',
  'cat.PACKER': 'Packers',
  'cat.AGRP': 'AGRP',
  'bucket.BASE': 'At base',
  'bucket.FIELD': 'At field',
  'bucket.WELLHEAD': 'At wellhead',
  'bucket.INWELL': 'In well',
  'bucket.SPECIAL': 'Defect / Repair',
  'unit': 'pcs',

  'common.total': 'Total',
  'common.loading': 'Loading…',
  'common.loadingData': 'Loading data…',
  'common.category': 'Category',
  'common.position': 'Position',
  'common.cancel': 'Cancel',
  'nomen.hint': '📦 Nomenclature — click a position for details',
  'card.loading': 'Loading card…',
  'card.total': 'Total',
  'card.pcs': 'pcs',
  'card.byLocation': 'By location',
  'card.bySites': 'By site',
  'card.noStock': 'No stock',
  'card.history': 'History',
  'card.date': 'Date',
  'card.operation': 'Operation',
  'card.fromTo': 'From → To',
  'card.qty': 'Qty',
  'card.noOps': 'No operations',
  'op.INITIAL': 'Initial entry',
  'op.IMPORT': 'Import',
  'op.MOVE': 'Transfer',
  'op.ADJUST': 'Adjustment',
  'op.INVENTORY': 'Inventory',
  'op.WRITEOFF': 'Write-off',
  'op.REVERSAL': 'Reversal',

  'dash.totalEquipment': 'Total equipment',
  'dash.totalNkt': 'Total tubing',
  'dash.totalPackers': 'Total packers',
  'dash.totalAgrp': 'Total AGRP',
  'dash.onBase': '🟢 At base',
  'dash.atField': '🟡 At field',
  'dash.atWellhead': '🔵 At wellhead',
  'dash.inWell': '🔵 In well',
  'dash.defectNkt': '🔴 Defect (tubing)',
  'dash.repairPackers': '🟠 Repair (packers)',
  'dash.repairAgrp': '🟠 Repair (AGRP)',
  'dash.byCategory': '🧰 Distribution by category',
  'dash.byDistrict': '📍 Distribution by district',
  'dash.byLocation': '🚩 Distribution by location',
  'dash.warnings': '🔔 Warnings',
  'dash.waking': 'Database is waking up, please wait…',
  'dash.wakingHint': 'The free database sleeps when idle and wakes in 30–60 seconds. Loading will start automatically.',
  'dash.errorHint': 'Make sure the backend is running.',
};

const DICTS: Record<Lang, Dict> = { ru, kk, en };

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: string) => string };
const I18nContext = createContext<Ctx>({ lang: 'ru', setLang: () => {}, t: (k) => k });

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('ru');

  useEffect(() => {
    const saved = (typeof localStorage !== 'undefined' && localStorage.getItem('lang')) as Lang | null;
    if (saved && DICTS[saved]) setLangState(saved);
  }, []);

  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem('lang', l);
    } catch {
      /* ignore */
    }
  };

  const t = (key: string) => DICTS[lang][key] ?? DICTS.ru[key] ?? key;

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
