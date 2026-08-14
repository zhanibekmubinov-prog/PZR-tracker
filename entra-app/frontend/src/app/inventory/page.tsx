'use client';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { useI18n } from '@/lib/i18n';
import AccountMenu from '@/components/AccountMenu';
import AddEquipmentModal from '@/components/AddEquipmentModal';
import HelpButton from '@/components/HelpButton';
import AdminNotifications from '@/components/AdminNotifications';
import MovePanel from '@/components/MovePanel';
import JournalPanel from '@/components/JournalPanel';
import SitesPanel from '@/components/SitesPanel';
import SettingsPanel from '@/components/SettingsPanel';
import ReportsPanel from '@/components/ReportsPanel';
import UsersPanel from '@/components/UsersPanel';
import WriteoffPanel from '@/components/WriteoffPanel';
import UnitsPanel from '@/components/UnitsPanel';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');

const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const CAT_META: { key: string; label: string; color: string }[] = [
  { key: 'NKT', label: 'НКТ', color: '#0d6efd' },
  { key: 'PACKER', label: 'Пакеры', color: '#8e44ad' },
  { key: 'AGRP', label: 'АГРП', color: '#1a9d5a' },
];
const BUCKET_LABEL: Record<string, string> = {
  BASE: 'На базе',
  FIELD: 'На месторождении',
  WELLHEAD: 'В устье',
  INWELL: 'В скважине',
  REPAIR: 'В ремонте',
  SPECIAL: 'Брак',
};
const BUCKET_COLOR: Record<string, string> = {
  BASE: '#1a9d5a',
  FIELD: '#e0a800',
  WELLHEAD: '#0aa2c0',
  INWELL: '#0d6efd',
  REPAIR: '#e8850c',
  SPECIAL: '#d33a3a',
};
const OP_LABEL: Record<string, string> = {
  INITIAL: 'Первичный ввод',
  IMPORT: 'Импорт Excel',
  MOVE: 'Перемещение',
  ADJUST: 'Корректировка',
  INVENTORY: 'Инвентаризация',
  WRITEOFF: 'Списание',
  REVERSAL: 'Откат',
};
const PALETTE = ['#0d6efd', '#e8850c', '#1a9d5a', '#8e44ad', '#0aa2c0', '#e0a800', '#d33a3a'];

function Bars({ items }: { items: { label: string; value: number; color?: string }[] }) {
  if (!items.length || items.every((i) => !i.value)) return <div className="muted">Нет данных</div>;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div>
      {items.map((i, idx) => (
        <div className="bar-row" key={idx}>
          <div className="bar-label" title={i.label}>{i.label}</div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${(i.value / max) * 100}%`, background: i.color || '#0d6efd' }} />
          </div>
          <div className="bar-val">{fmt(i.value)}</div>
        </div>
      ))}
    </div>
  );
}

// Распределение с разбивкой по категориям (НКТ/Пакеры/АГРП) — по районам и по местонахождению.
function CatBars({ items }: { items: { label: string; total: number; byCat: Record<string, number> }[] }) {
  if (!items.length || items.every((i) => !i.total)) return <div className="muted">Нет данных</div>;
  const max = Math.max(1, ...items.map((i) => i.total));
  return (
    <div>
      {items.map((d, idx) => (
        <div className="dist-row" key={idx}>
          <div className="dist-head">
            <span className="dist-name" title={d.label}>{d.label}</span>
            <b className="dist-total">{fmt(d.total)}</b>
          </div>
          <div className="dist-track">
            <div className="dist-fill" style={{ width: `${(d.total / max) * 100}%` }}>
              {CAT_META.map((c) => {
                const v = d.byCat?.[c.key] || 0;
                return v ? (
                  <div key={c.key} className="dist-seg" style={{ flexGrow: v, background: c.color }} title={`${c.label}: ${fmt(v)}`} />
                ) : null;
              })}
            </div>
          </div>
          <div className="dist-cats">
            {CAT_META.map((c) => (
              <span className={'dist-cat' + (d.byCat?.[c.key] ? '' : ' zero')} key={c.key}>
                <span className="idot" style={{ background: c.color }} />
                {c.label}: <b>{fmt(d.byCat?.[c.key] || 0)}</b>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Donut({ items }: { items: { label: string; value: number; color: string }[] }) {
  const { t } = useI18n();
  const total = items.reduce((a, i) => a + i.value, 0);
  const R = 58;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div style={{ display: 'flex', gap: 26, alignItems: 'center', flexWrap: 'wrap' }}>
      <svg width={156} height={156} viewBox="0 0 156 156" style={{ flex: 'none' }}>
        <circle cx={78} cy={78} r={R} fill="none" stroke="var(--border)" strokeWidth={18} />
        <g transform="rotate(-90 78 78)">
          {total > 0 &&
            items.map((i, idx) => {
              const len = (i.value / total) * C;
              const el = (
                <circle
                  key={idx}
                  cx={78}
                  cy={78}
                  r={R}
                  fill="none"
                  stroke={i.color}
                  strokeWidth={18}
                  strokeDasharray={`${len} ${C - len}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="butt"
                />
              );
              offset += len;
              return el;
            })}
        </g>
        <text x={78} y={74} textAnchor="middle" fontSize={26} fontWeight={750} fill="var(--text)">
          {fmt(total)}
        </text>
        <text x={78} y={96} textAnchor="middle" fontSize={12} fill="var(--muted)">
          {t('common.total').toLowerCase()}
        </text>
      </svg>
      <div style={{ flex: 1, minWidth: 170 }}>
        {items.map((i, idx) => (
          <div key={idx} className="brk-row" style={{ border: 'none', padding: '6px 0' }}>
            <span>
              <span className="idot" style={{ background: i.color }} />
              {i.label}
            </span>
            <b>
              {fmt(i.value)}{' '}
              <span className="muted" style={{ fontWeight: 400 }}>
                · {total ? Math.round((i.value / total) * 100) : 0}%
              </span>
            </b>
          </div>
        ))}
      </div>
    </div>
  );
}

const NAV: { key: string; label: string; icon: string }[] = [
  { key: 'dash', label: 'Дашборд', icon: '◧' },
  { key: 'sites', label: 'Объекты', icon: '◎' },
  { key: 'nomen', label: 'Номенклатура', icon: '▤' },
  { key: 'units', label: 'Пакеры и АГРП', icon: '⛭' },
  { key: 'move', label: 'Перемещение', icon: '⇄' },
  { key: 'writeoff', label: 'Списание', icon: '⊖' },
  { key: 'journal', label: 'Журнал', icon: '❏' },
  { key: 'reports', label: 'Отчёты', icon: '◪' },
  { key: 'users', label: 'Пользователи', icon: '◍' },
  { key: 'settings', label: 'Настройки', icon: '⚙' },
];

export default function InventoryPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<
    'dash' | 'sites' | 'nomen' | 'units' | 'move' | 'writeoff' | 'journal' | 'reports' | 'users' | 'settings'
  >('dash');
  const [dash, setDash] = useState<any>(null);
  const [sites, setSites] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [card, setCard] = useState<any>(null);
  const [err, setErr] = useState('');
  const [waking, setWaking] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [me, setMe] = useState<any>(null);
  const [addOpen, setAddOpen] = useState(false);
  // Детализация карточки: категория целиком ({kind:'category'}) или локация ({kind:'bucket'})
  const [statDetail, setStatDetail] = useState<any>(null);
  // Единицы с инвентарными номерами (пакеры/АГРП) — чтобы видеть, что где стоит
  const [units, setUnits] = useState<any[]>([]);
  const isAdmin = me?.role === 'ADMINISTRATOR';

  const reload = useCallback(() => {
    return Promise.all([apiFetch('/dashboard'), apiFetch('/sites'), apiFetch('/positions')])
      .then(([d, s, p]) => {
        setDash(d);
        setSites(s);
        setPositions(p);
        setErr('');
        apiFetch('/units').then(setUnits).catch(() => {});
      })
      .catch((e) => setErr(e.message));
  }, []);

  // Первичная загрузка с повторами: бесплатная база Azure SQL могла «уснуть»
  // (авто-пауза) и просыпается ~30–60 сек — не показываем ошибку сразу, а ждём.
  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const [d, s, p] = await Promise.all([
          apiFetch('/dashboard'),
          apiFetch('/sites'),
          apiFetch('/positions'),
        ]);
        if (cancelled) return;
        setDash(d);
        setSites(s);
        setPositions(p);
        setErr('');
        setWaking(false);
        apiFetch('/units').then(setUnits).catch(() => {});
      } catch (e: any) {
        if (cancelled) return;
        if (attempt < 12) {
          setWaking(true);
          setTimeout(() => load(attempt + 1), 4000);
        } else {
          setWaking(false);
          setErr(e.message);
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Текущий пользователь и его роль (для доступа к разделам «Пользователи»/«Настройки» и добавления)
  useEffect(() => {
    apiFetch('/auth/me').then(setMe).catch(() => {});
  }, []);

  // Доступные разделы: «Пользователи» и «Настройки» — только администратору
  const visibleNav = NAV.filter((n) => isAdmin || !['users', 'settings'].includes(n.key));
  // Если не-админ оказался на скрытой вкладке — вернуть на дашборд
  useEffect(() => {
    if (me && !isAdmin && (tab === 'users' || tab === 'settings')) setTab('dash');
  }, [me, isAdmin, tab]);

  const openCard = (id: string) => {
    setCard({ loading: true });
    apiFetch(`/positions/${id}/card`).then(setCard).catch((e) => setErr(e.message));
  };

  if (err && !dash)
    return (
      <div className="content">
        <div className="err-box">{err}. {t('dash.errorHint')}</div>
      </div>
    );
  if (!dash)
    return (
      <div className="center muted" style={{ flexDirection: 'column', gap: 10, padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 28 }}>⏳</div>
        {waking ? (
          <>
            <div style={{ fontWeight: 600 }}>{t('dash.waking')}</div>
            <div style={{ fontSize: 13 }}>{t('dash.wakingHint')}</div>
          </>
        ) : (
          <div>{t('common.loadingData')}</div>
        )}
      </div>
    );

  const activeLabel = t('nav.' + tab);

  return (
    <>
      <div className="app-shell">
        {menuOpen && <div className="side-overlay" onClick={() => setMenuOpen(false)} />}
        <aside className={'sidebar' + (menuOpen ? ' open' : '')}>
          <div className="brand">
            <img src="/cis-logo.svg" alt="Caspian Integrated Services" className="brand-logo-img" />
          </div>
          <nav className="side-nav">
            {visibleNav.map((n) => (
              <button
                key={n.key}
                className={'side-link' + (tab === n.key ? ' active' : '')}
                onClick={() => {
                  setTab(n.key as typeof tab);
                  setMenuOpen(false);
                }}
              >
                <span className="side-ic">{n.icon}</span>
                <span>{t('nav.' + n.key)}</span>
              </button>
            ))}
          </nav>
          <div className="side-foot">
            <AccountMenu />
          </div>
        </aside>

        <div className="main-col">
          <div className="mobile-bar">
            <button className="burger" aria-label="Меню" onClick={() => setMenuOpen(true)}>☰</button>
            <img src="/cis-logo.svg" alt="CIS" className="brand-logo-img mobile" />
            <span className="mobile-title">{activeLabel}</span>
          </div>
          <header className="topbar">
            <div className="crumbs">
              <span className="crumb-org">{t('app.name')}</span>
              <h1 className="crumb-title">{activeLabel}</h1>
            </div>
            <div className="topbar-actions">
              {isAdmin && <AdminNotifications />}
              {isAdmin && (
                <button className="btn" onClick={() => setAddOpen(true)}>
                  ➕ Добавить оборудование
                </button>
              )}
            </div>
          </header>

          <main className="content">
        {tab === 'dash' && (
          <>
            {dash.alerts?.length > 0 && (
              <div className="card" style={{ borderLeft: '4px solid var(--red)' }}>
                <h3 style={{ color: 'var(--red)', margin: 0 }}>{t('dash.warnings')} ({dash.alerts.length})</h3>
                <div style={{ marginTop: 8 }}>
                  {dash.alerts.map((a: any, i: number) => (
                    <div
                      key={i}
                      style={{ fontWeight: 600, padding: '4px 0', color: a.level === 'red' ? 'var(--red)' : '#b6820b' }}
                    >
                      ⚠️ {a.text}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="cards">
              <button className="stat accent clickable" onClick={() => setStatDetail({ kind: 'category', cat: 'ALL', title: t('dash.totalEquipment') })}><div className="l">{t('dash.totalEquipment')}</div><div className="v">{fmt(dash.total)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat clickable" onClick={() => setStatDetail({ kind: 'category', cat: 'NKT', title: t('dash.totalNkt') })}><div className="l">{t('dash.totalNkt')}</div><div className="v">{fmt(dash.byCategory.NKT)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat clickable" onClick={() => setStatDetail({ kind: 'category', cat: 'PACKER', title: t('dash.totalPackers') })}><div className="l">{t('dash.totalPackers')}</div><div className="v">{fmt(dash.byCategory.PACKER)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat clickable" onClick={() => setStatDetail({ kind: 'category', cat: 'AGRP', title: t('dash.totalAgrp') })}><div className="l">{t('dash.totalAgrp')}</div><div className="v">{fmt(dash.byCategory.AGRP)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat clickable" onClick={() => setStatDetail({ kind: 'bucket', bucket: 'BASE', title: t('dash.onBase') })}><div className="l">{t('dash.onBase')}</div><div className="v">{fmt(dash.byBucket.BASE)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat clickable" onClick={() => setStatDetail({ kind: 'bucket', bucket: 'FIELD', title: t('dash.atField') })}><div className="l">{t('dash.atField')}</div><div className="v">{fmt(dash.byBucket.FIELD)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat clickable" onClick={() => setStatDetail({ kind: 'bucket', bucket: 'WELLHEAD', title: t('dash.atWellhead') })}><div className="l">{t('dash.atWellhead')}</div><div className="v">{fmt(dash.byBucket.WELLHEAD)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat clickable" onClick={() => setStatDetail({ kind: 'bucket', bucket: 'INWELL', title: t('dash.inWell') })}><div className="l">{t('dash.inWell')}</div><div className="v">{fmt(dash.byBucket.INWELL)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat red clickable" onClick={() => setStatDetail({ kind: 'bucket', bucket: 'SPECIAL', cat: 'NKT', title: t('dash.defectNkt') })}><div className="l">{t('dash.defectNkt')}</div><div className="v">{fmt(dash.defectNkt)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat amber clickable" onClick={() => setStatDetail({ kind: 'bucket', bucket: 'REPAIR', cat: 'NKT', title: t('dash.repairNkt') })}><div className="l">{t('dash.repairNkt')}</div><div className="v">{fmt(dash.repairNkt)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat amber clickable" onClick={() => setStatDetail({ kind: 'bucket', bucket: 'REPAIR', cat: 'PACKER', title: t('dash.repairPackers') })}><div className="l">{t('dash.repairPackers')}</div><div className="v">{fmt(dash.repairPackers)}</div><div className="stat-hint">детально →</div></button>
              <button className="stat amber clickable" onClick={() => setStatDetail({ kind: 'bucket', bucket: 'REPAIR', cat: 'AGRP', title: t('dash.repairAgrp') })}><div className="l">{t('dash.repairAgrp')}</div><div className="v">{fmt(dash.repairAgrp)}</div><div className="stat-hint">детально →</div></button>
            </div>

            <div className="card">
              <h3>{t('dash.byCategory')}</h3>
              <Donut
                items={[
                  { label: t('cat.NKT'), value: dash.byCategory.NKT, color: '#0d6efd' },
                  { label: t('cat.PACKER'), value: dash.byCategory.PACKER, color: '#8e44ad' },
                  { label: t('cat.AGRP'), value: dash.byCategory.AGRP, color: '#1a9d5a' },
                ]}
              />
            </div>

            <div className="card">
              <h3>{t('dash.byDistrict')}</h3>
              <CatBars items={dash.byDistrict.map((d: any) => ({ label: d.district, total: d.quantity, byCat: d.byCat }))} />
            </div>
            <div className="card">
              <h3>{t('dash.byLocation')}</h3>
              <CatBars
                items={Object.keys(BUCKET_LABEL).map((k) => ({
                  label: t('bucket.' + k),
                  total: dash.byBucket[k],
                  byCat: dash.byBucketCat?.[k] || { NKT: 0, PACKER: 0, AGRP: 0 },
                }))}
              />
            </div>
          </>
        )}

        {tab === 'sites' && <SitesPanel groups={sites} onChanged={reload} />}

        {tab === 'nomen' && (
          <div className="card">
            <h3>{t('nomen.hint')}</h3>
            <table>
              <thead><tr><th>{t('common.category')}</th><th>{t('common.position')}</th><th style={{ textAlign: 'right' }}>{t('common.total')}</th></tr></thead>
              <tbody>
                {positions.filter((p) => p.total > 0).map((p) => (
                  <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => openCard(p.id)}>
                    <td className="muted">{t('cat.' + p.category)}</td>
                    <td style={{ fontWeight: 600, color: 'var(--brand-2)' }}>{p.displayName}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(p.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'move' && <MovePanel onDone={reload} />}

        {tab === 'units' && <UnitsPanel me={me} onDone={reload} />}

        {tab === 'writeoff' && <WriteoffPanel onDone={reload} />}

        {tab === 'journal' && <JournalPanel me={me} onDone={reload} />}

        {tab === 'reports' && <ReportsPanel />}

        {tab === 'users' && <UsersPanel />}

        {tab === 'settings' && <SettingsPanel onDone={reload} />}
          </main>
        </div>
      </div>

      {card && (
        <div className="imodal-bg" onClick={() => setCard(null)}>
          <div className="imodal" onClick={(e) => e.stopPropagation()}>
            {card.loading ? (
              <div style={{ padding: 30 }} className="muted">{t('card.loading')}</div>
            ) : (
              <>
                <div className="imodal-head">
                  <div>
                    <div className="muted" style={{ fontSize: 12.5 }}>{t('cat.' + card.position.category)}</div>
                    <h3 style={{ margin: '2px 0' }}>{card.position.displayName}</h3>
                  </div>
                  <button className="btn light" style={{ background: '#eee', color: '#333' }} onClick={() => setCard(null)}>✕</button>
                </div>
                <div className="imodal-body">
                  <div className="big-total">{t('card.total')}: <b>{fmt(card.total)}</b> {t('card.pcs')}</div>

                  <h4>{t('card.byLocation')}</h4>
                  {Object.keys(BUCKET_LABEL).map((k) => (
                    <div className="brk-row" key={k}>
                      <span><span className="idot" style={{ background: BUCKET_COLOR[k] }} />{t('bucket.' + k)}</span>
                      <b>{fmt(card.byBucket[k])}</b>
                    </div>
                  ))}

                  <h4 style={{ marginTop: 16 }}>{t('card.bySites')}</h4>
                  {card.bySite.length ? card.bySite.map((s: any, i: number) => (
                    <div className="brk-row" key={i}>
                      <span>{s.site} <span className="muted">· {s.district}</span></span>
                      <b>{fmt(s.quantity)}</b>
                    </div>
                  )) : <div className="muted">{t('card.noStock')}</div>}

                  <h4 style={{ marginTop: 16 }}>{t('card.history')} ({card.history.length})</h4>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>{t('card.date')}</th><th>{t('card.operation')}</th><th>{t('card.fromTo')}</th><th style={{ textAlign: 'right' }}>{t('card.qty')}</th></tr></thead>
                      <tbody>
                        {card.history.map((h: any) => (
                          <tr key={h.id}>
                            <td className="muted">{new Date(h.createdAt).toLocaleString('ru-RU')}</td>
                            <td>{t('op.' + h.type)}</td>
                            <td className="muted">{h.from ? h.from + ' → ' : ''}{h.to || ''}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(h.quantity)}</td>
                          </tr>
                        ))}
                        {card.history.length === 0 && <tr><td colSpan={4} className="muted" style={{ textAlign: 'center', padding: 16 }}>{t('card.noOps')}</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {statDetail && (() => {
        const sd = statDetail;
        const isCat = sd.kind === 'category';
        let scopeTotal = 0;
        let locationRows: { label: string; color: string; value: number }[] = [];
        let catRows: { label: string; color: string; value: number }[] | null = null;
        let siteRows: { name: string; district: string; qty: number }[] = [];

        if (isCat) {
          const cat = sd.cat;
          scopeTotal = cat === 'ALL' ? dash.total : dash.byCategory[cat];
          locationRows = Object.keys(BUCKET_LABEL).map((k) => ({
            label: t('bucket.' + k),
            color: BUCKET_COLOR[k],
            value: cat === 'ALL' ? dash.byBucket[k] : dash.byBucketCat?.[k]?.[cat] || 0,
          }));
          siteRows = (sites || [])
            .flatMap((g: any) =>
              g.sites.map((s: any) => ({
                name: s.name,
                district: g.name,
                qty: cat === 'ALL' ? s.total : s.byCat?.[cat] || 0,
              })),
            )
            .filter((r: any) => r.qty > 0)
            .sort((a: any, b: any) => b.qty - a.qty);
        } else {
          const bucket = sd.bucket;
          const cat = sd.cat as string | undefined;
          scopeTotal = cat ? dash.byBucketCat?.[bucket]?.[cat] || 0 : dash.byBucket[bucket];
          if (!cat) {
            catRows = CAT_META.map((c) => ({
              label: c.label,
              color: c.color,
              value: dash.byBucketCat?.[bucket]?.[c.key] || 0,
            }));
          }
          const bsites = dash.bucketDetail?.[bucket]?.sites || [];
          siteRows = bsites
            .map((s: any) => ({
              name: s.name,
              district: s.district,
              qty: cat ? s.byCat?.[cat] || 0 : s.total,
            }))
            .filter((r: any) => r.qty > 0)
            .sort((a: any, b: any) => b.qty - a.qty);
        }

        // Конкретные единицы (пакеры/АГРП) в этом разрезе — видно, что где стоит
        const scopeCat = isCat ? (sd.cat === 'ALL' ? null : sd.cat) : (sd.cat as string | undefined) || null;
        const scopeBucket = isCat ? null : (sd.bucket as string);
        const scopeUnits = units.filter(
          (u) =>
            (!scopeCat || u.category === scopeCat) &&
            (!scopeBucket || u.bucket === scopeBucket) &&
            (scopeCat ? true : u.category === 'PACKER' || u.category === 'AGRP'),
        );

        return (
          <div className="imodal-bg" onClick={() => setStatDetail(null)}>
            <div className="imodal" onClick={(e) => e.stopPropagation()}>
              <div className="imodal-head">
                <h3 style={{ margin: 0 }}>{sd.title}</h3>
                <button className="btn light" style={{ background: '#eee', color: '#333' }} onClick={() => setStatDetail(null)}>✕</button>
              </div>
              <div className="imodal-body">
                <div className="big-total">{t('card.total')}: <b>{fmt(scopeTotal)}</b> {t('card.pcs')}</div>

                {isCat && (
                  <>
                    <h4>{t('card.byLocation')}</h4>
                    {locationRows.map((r, i) => (
                      <div className="brk-row" key={i}>
                        <span><span className="idot" style={{ background: r.color }} />{r.label}</span>
                        <b>{fmt(r.value)}</b>
                      </div>
                    ))}
                  </>
                )}

                {catRows && (
                  <>
                    <h4>По категориям</h4>
                    {catRows.map((r, i) => (
                      <div className="brk-row" key={i}>
                        <span><span className="idot" style={{ background: r.color }} />{r.label}</span>
                        <b>{fmt(r.value)}</b>
                      </div>
                    ))}
                  </>
                )}

                {scopeUnits.length > 0 && (
                  <>
                    <h4 style={{ marginTop: 16 }}>Инвентарные номера ({scopeUnits.length})</h4>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Инв. номер</th>
                            <th>Тип</th>
                            <th>Объект</th>
                            <th>Местонахождение</th>
                            <th style={{ textAlign: 'right' }}>Рейсы</th>
                          </tr>
                        </thead>
                        <tbody>
                          {scopeUnits.map((u: any) => (
                            <tr key={u.id}>
                              <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{u.serial}</td>
                              <td className="muted">{t('cat.' + u.category)} · {u.position}</td>
                              <td>{u.siteName || '—'}</td>
                              <td>
                                {u.bucket ? (
                                  <>
                                    <span className="idot" style={{ background: BUCKET_COLOR[u.bucket] }} />
                                    {t('bucket.' + u.bucket)}
                                  </>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <b className={u.overLimit ? 'trips-over' : undefined}>{u.trips}</b>
                                <span className="muted">/{u.tripLimit || '—'}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                <h4 style={{ marginTop: 16 }}>{t('card.bySites')} ({siteRows.length})</h4>
                {siteRows.length ? (
                  siteRows.map((r, i) => (
                    <div className="brk-row" key={i}>
                      <span>{r.name} <span className="muted">· {r.district}</span></span>
                      <b>{fmt(r.qty)}</b>
                    </div>
                  ))
                ) : (
                  <div className="muted">{t('card.noStock')}</div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {addOpen && <AddEquipmentModal onClose={() => setAddOpen(false)} onDone={reload} />}

      <HelpButton />
    </>
  );
}
