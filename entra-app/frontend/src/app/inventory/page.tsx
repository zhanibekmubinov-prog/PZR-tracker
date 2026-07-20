'use client';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { APP_NAME } from '@/authConfig';
import MovePanel from '@/components/MovePanel';
import JournalPanel from '@/components/JournalPanel';
import SitesPanel from '@/components/SitesPanel';
import SettingsPanel from '@/components/SettingsPanel';
import ReportsPanel from '@/components/ReportsPanel';
import UsersPanel from '@/components/UsersPanel';
import WriteoffPanel from '@/components/WriteoffPanel';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');

const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const BUCKET_LABEL: Record<string, string> = {
  BASE: 'На базе',
  FIELD: 'На месторождении',
  WELLHEAD: 'В устье',
  INWELL: 'В скважине',
  SPECIAL: 'Брак / Ремонт',
};
const BUCKET_COLOR: Record<string, string> = {
  BASE: '#1a9d5a',
  FIELD: '#e0a800',
  WELLHEAD: '#0aa2c0',
  INWELL: '#0d6efd',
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

function Donut({ items }: { items: { label: string; value: number; color: string }[] }) {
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
          всего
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
  { key: 'move', label: 'Перемещение', icon: '⇄' },
  { key: 'writeoff', label: 'Списание', icon: '⊖' },
  { key: 'journal', label: 'Журнал', icon: '❏' },
  { key: 'reports', label: 'Отчёты', icon: '◪' },
  { key: 'users', label: 'Пользователи', icon: '◍' },
  { key: 'settings', label: 'Настройки', icon: '⚙' },
];

export default function InventoryPage() {
  const [tab, setTab] = useState<
    'dash' | 'sites' | 'nomen' | 'move' | 'writeoff' | 'journal' | 'reports' | 'users' | 'settings'
  >('dash');
  const [dash, setDash] = useState<any>(null);
  const [sites, setSites] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [card, setCard] = useState<any>(null);
  const [err, setErr] = useState('');
  const [waking, setWaking] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const reload = useCallback(() => {
    return Promise.all([apiFetch('/dashboard'), apiFetch('/sites'), apiFetch('/positions')])
      .then(([d, s, p]) => {
        setDash(d);
        setSites(s);
        setPositions(p);
        setErr('');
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

  const openCard = (id: string) => {
    setCard({ loading: true });
    apiFetch(`/positions/${id}/card`).then(setCard).catch((e) => setErr(e.message));
  };

  if (err && !dash)
    return (
      <div className="content">
        <div className="err-box">Ошибка: {err}. Убедитесь, что backend запущен (http://localhost:4000).</div>
      </div>
    );
  if (!dash)
    return (
      <div className="center muted" style={{ flexDirection: 'column', gap: 10, padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 28 }}>⏳</div>
        {waking ? (
          <>
            <div style={{ fontWeight: 600 }}>База просыпается, подождите…</div>
            <div style={{ fontSize: 13 }}>
              Бесплатная база засыпает при простое и включается за 30–60 секунд. Загрузка начнётся автоматически.
            </div>
          </>
        ) : (
          <div>Загрузка данных…</div>
        )}
      </div>
    );

  const activeLabel = NAV.find((n) => n.key === tab)?.label || '';

  return (
    <>
      <div className="app-shell">
        {menuOpen && <div className="side-overlay" onClick={() => setMenuOpen(false)} />}
        <aside className={'sidebar' + (menuOpen ? ' open' : '')}>
          <div className="brand">
            <span className="brand-logo">CIS</span>
            <span className="brand-name">Caspian Integrated Services</span>
          </div>
          <nav className="side-nav">
            {NAV.map((n) => (
              <button
                key={n.key}
                className={'side-link' + (tab === n.key ? ' active' : '')}
                onClick={() => {
                  setTab(n.key as typeof tab);
                  setMenuOpen(false);
                }}
              >
                <span className="side-ic">{n.icon}</span>
                <span>{n.label}</span>
              </button>
            ))}
          </nav>
          <div className="side-foot">
            <span className="role-pill">Режим разработки</span>
          </div>
        </aside>

        <div className="main-col">
          <div className="mobile-bar">
            <button className="burger" aria-label="Меню" onClick={() => setMenuOpen(true)}>☰</button>
            <span className="brand-logo">CIS</span>
            <span className="mobile-title">{activeLabel}</span>
          </div>
          <header className="topbar">
            <div className="crumbs">
              <span className="crumb-org">{APP_NAME}</span>
              <h1 className="crumb-title">{activeLabel}</h1>
            </div>
          </header>

          <main className="content">
        {tab === 'dash' && (
          <>
            {dash.alerts?.length > 0 && (
              <div className="card" style={{ borderLeft: '4px solid var(--red)' }}>
                <h3 style={{ color: 'var(--red)', margin: 0 }}>🔔 Предупреждения ({dash.alerts.length})</h3>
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
              <div className="stat accent"><div className="l">Всего оборудования</div><div className="v">{fmt(dash.total)}</div></div>
              <div className="stat"><div className="l">Всего НКТ</div><div className="v">{fmt(dash.byCategory.NKT)}</div></div>
              <div className="stat"><div className="l">Всего пакеров</div><div className="v">{fmt(dash.byCategory.PACKER)}</div></div>
              <div className="stat"><div className="l">Всего АГРП</div><div className="v">{fmt(dash.byCategory.AGRP)}</div></div>
              <div className="stat"><div className="l">🟢 На базе</div><div className="v">{fmt(dash.byBucket.BASE)}</div></div>
              <div className="stat"><div className="l">🟡 На месторождении</div><div className="v">{fmt(dash.byBucket.FIELD)}</div></div>
              <div className="stat"><div className="l">🔵 В устье</div><div className="v">{fmt(dash.byBucket.WELLHEAD)}</div></div>
              <div className="stat"><div className="l">🔵 В скважине</div><div className="v">{fmt(dash.byBucket.INWELL)}</div></div>
              <div className="stat red"><div className="l">🔴 Брак (НКТ)</div><div className="v">{fmt(dash.defectNkt)}</div></div>
              <div className="stat amber"><div className="l">🟠 Ремонт (пакеры)</div><div className="v">{fmt(dash.repairPackers)}</div></div>
              <div className="stat amber"><div className="l">🟠 Ремонт (АГРП)</div><div className="v">{fmt(dash.repairAgrp)}</div></div>
            </div>

            <div className="card">
              <h3>🧰 Распределение по категориям</h3>
              <Donut
                items={[
                  { label: 'НКТ', value: dash.byCategory.NKT, color: '#0d6efd' },
                  { label: 'Пакеры', value: dash.byCategory.PACKER, color: '#8e44ad' },
                  { label: 'АГРП', value: dash.byCategory.AGRP, color: '#1a9d5a' },
                ]}
              />
            </div>

            <div className="card">
              <h3>📍 Распределение по районам</h3>
              <Bars items={dash.byDistrict.map((d: any, i: number) => ({ label: d.district, value: d.quantity, color: PALETTE[i % PALETTE.length] }))} />
            </div>
            <div className="card">
              <h3>🚩 Распределение по местонахождению</h3>
              <Bars items={Object.keys(BUCKET_LABEL).map((k) => ({ label: BUCKET_LABEL[k], value: dash.byBucket[k], color: BUCKET_COLOR[k] }))} />
            </div>
          </>
        )}

        {tab === 'sites' && <SitesPanel groups={sites} onChanged={reload} />}

        {tab === 'nomen' && (
          <div className="card">
            <h3>📦 Номенклатура — нажмите позицию для карточки</h3>
            <table>
              <thead><tr><th>Категория</th><th>Позиция</th><th style={{ textAlign: 'right' }}>Всего</th></tr></thead>
              <tbody>
                {positions.filter((p) => p.total > 0).map((p) => (
                  <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => openCard(p.id)}>
                    <td className="muted">{CAT_LABEL[p.category]}</td>
                    <td style={{ fontWeight: 600, color: 'var(--brand-2)' }}>{p.displayName}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(p.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'move' && <MovePanel onDone={reload} />}

        {tab === 'writeoff' && <WriteoffPanel onDone={reload} />}

        {tab === 'journal' && <JournalPanel canReverse onDone={reload} />}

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
              <div style={{ padding: 30 }} className="muted">Загрузка карточки…</div>
            ) : (
              <>
                <div className="imodal-head">
                  <div>
                    <div className="muted" style={{ fontSize: 12.5 }}>{CAT_LABEL[card.position.category]}</div>
                    <h3 style={{ margin: '2px 0' }}>{card.position.displayName}</h3>
                  </div>
                  <button className="btn light" style={{ background: '#eee', color: '#333' }} onClick={() => setCard(null)}>✕</button>
                </div>
                <div className="imodal-body">
                  <div className="big-total">Всего: <b>{fmt(card.total)}</b> шт</div>

                  <h4>По местонахождению</h4>
                  {Object.keys(BUCKET_LABEL).map((k) => (
                    <div className="brk-row" key={k}>
                      <span><span className="idot" style={{ background: BUCKET_COLOR[k] }} />{BUCKET_LABEL[k]}</span>
                      <b>{fmt(card.byBucket[k])}</b>
                    </div>
                  ))}

                  <h4 style={{ marginTop: 16 }}>По объектам</h4>
                  {card.bySite.length ? card.bySite.map((s: any, i: number) => (
                    <div className="brk-row" key={i}>
                      <span>{s.site} <span className="muted">· {s.district}</span></span>
                      <b>{fmt(s.quantity)}</b>
                    </div>
                  )) : <div className="muted">Нет остатков</div>}

                  <h4 style={{ marginTop: 16 }}>История ({card.history.length})</h4>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Дата</th><th>Операция</th><th>Откуда → Куда</th><th style={{ textAlign: 'right' }}>Кол-во</th></tr></thead>
                      <tbody>
                        {card.history.map((h: any) => (
                          <tr key={h.id}>
                            <td className="muted">{new Date(h.createdAt).toLocaleString('ru-RU')}</td>
                            <td>{OP_LABEL[h.type] || h.type}</td>
                            <td className="muted">{h.from ? h.from + ' → ' : ''}{h.to || ''}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(h.quantity)}</td>
                          </tr>
                        ))}
                        {card.history.length === 0 && <tr><td colSpan={4} className="muted" style={{ textAlign: 'center', padding: 16 }}>Нет операций</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
