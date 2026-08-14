'use client';
import { Fragment, useEffect, useState } from 'react';
import { apiFetch, apiPost, apiPatchJson } from '@/lib/apiClient';

const SITE_TYPE_OPTS = [
  { key: 'BASE', label: 'База' },
  { key: 'FIELD', label: 'Месторождение' },
  { key: 'WELL', label: 'Скважина' },
];

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const CAT_ORDER = ['NKT', 'PACKER', 'AGRP'];

// Разбивка «сколько НКТ / Пакеров / АГРП».
function CatBreakdown({ byCat }: { byCat?: Record<string, number> }) {
  return (
    <div className="site-cats">
      {CAT_ORDER.map((c) => (
        <span className={'scat' + (byCat?.[c] ? '' : ' zero')} key={c}>
          <span className="scat-l">{CAT_LABEL[c]}</span>
          <span className="scat-n">{fmt(byCat?.[c] || 0)}</span>
        </span>
      ))}
    </div>
  );
}
const SITE_TYPE: Record<string, string> = {
  BASE: 'База',
  FIELD: 'Месторождение',
  WELL: 'Скважина',
  OTHER: '—',
};
// Цвет-метка типа объекта (скважины выделяются синим).
const TYPE_COLOR: Record<string, string> = {
  BASE: '#1a9d5a',
  FIELD: '#e0a800',
  WELL: '#0d6efd',
  OTHER: '#8a94a6',
};
const BUCKET_META: Record<string, { label: string; color: string }> = {
  BASE: { label: 'База', color: '#1a9d5a' },
  FIELD: { label: 'Месторожд.', color: '#e0a800' },
  WELLHEAD: { label: 'Устье', color: '#0aa2c0' },
  INWELL: { label: 'В скважине', color: '#0d6efd' },
  REPAIR: { label: 'Ремонт', color: '#e8850c' },
  SPECIAL: { label: 'Брак', color: '#d33a3a' },
};
// Локации, осмысленные для типа объекта.
const COLS_BY_TYPE: Record<string, string[]> = {
  BASE: ['BASE', 'REPAIR', 'SPECIAL'],
  WELL: ['WELLHEAD', 'INWELL', 'REPAIR', 'SPECIAL'],
  FIELD: ['FIELD', 'REPAIR', 'SPECIAL'],
};
const colsFor = (type: string) =>
  COLS_BY_TYPE[type] || ['BASE', 'FIELD', 'WELLHEAD', 'INWELL', 'REPAIR', 'SPECIAL'];

type TransferState = {
  siteId: string;
  siteName: string;
  positionId: string;
  displayName: string;
  direction: 'in' | 'out';
  max: number;
};

export default function SitesPanel({ groups, onChanged }: { groups: any[]; onChanged: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, any>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [transfer, setTransfer] = useState<TransferState | null>(null);
  const [tqty, setTqty] = useState('');
  const [tbusy, setTbusy] = useState(false);
  const [terr, setTerr] = useState('');
  // управление объектами
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addType, setAddType] = useState('WELL');
  const [addDistrict, setAddDistrict] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addErr, setAddErr] = useState('');

  useEffect(() => {
    apiFetch('/districts').then(setDistricts).catch(() => {});
  }, [groups]);

  const addSite = async () => {
    const name = addName.trim();
    if (!name) return;
    setAddBusy(true);
    setAddErr('');
    try {
      await apiPost('/sites', { name, type: addType, district: addDistrict.trim() || undefined });
      setAddName('');
      setAddDistrict('');
      setAddOpen(false);
      onChanged();
    } catch (e: any) {
      setAddErr(e.message);
    } finally {
      setAddBusy(false);
    }
  };

  const renameSite = async (site: any) => {
    const name = window.prompt('Новое название объекта:', site.name);
    if (name == null || !name.trim() || name.trim() === site.name) return;
    try {
      await apiPatchJson(`/sites/${site.id}`, { name: name.trim() });
      onChanged();
    } catch (e: any) {
      alert('Не удалось переименовать: ' + e.message);
    }
  };

  const deleteSite = async (site: any) => {
    if (!window.confirm(`Удалить объект «${site.name}»? Действие необратимо.`)) return;
    try {
      await apiFetch(`/sites/${site.id}`, { method: 'DELETE' });
      if (openId === site.id) setOpenId(null);
      onChanged();
    } catch (e: any) {
      alert('Не удалось удалить: ' + e.message);
    }
  };

  const loadDetail = (siteId: string) =>
    apiFetch(`/sites/${siteId}`).then((d) => setDetails((prev) => ({ ...prev, [siteId]: d })));

  const toggle = (siteId: string) => {
    if (openId === siteId) {
      setOpenId(null);
      return;
    }
    setOpenId(siteId);
    if (!details[siteId]) {
      setLoadingId(siteId);
      loadDetail(siteId)
        .catch(() => {})
        .finally(() => setLoadingId(null));
    }
  };

  const doTransfer = async () => {
    if (!transfer) return;
    const q = Math.trunc(Number(tqty)) || 0;
    if (q <= 0 || q > transfer.max) {
      setTerr(`Введите количество от 1 до ${transfer.max}`);
      return;
    }
    setTbusy(true);
    setTerr('');
    try {
      await apiPost('/operations/well-transfer', {
        siteId: transfer.siteId,
        positionId: transfer.positionId,
        direction: transfer.direction,
        quantity: q,
      });
      await loadDetail(transfer.siteId);
      onChanged();
      setTransfer(null);
      setTqty('');
    } catch (e: any) {
      setTerr(e.message);
    } finally {
      setTbusy(false);
    }
  };

  return (
    <>
      <div className="card">
        {!addOpen ? (
          <button className="btn" onClick={() => setAddOpen(true)}>➕ Добавить объект</button>
        ) : (
          <>
            <h3>➕ Новый объект</h3>
            <div className="form-grid">
              <div className="field">
                <label>Название</label>
                <input
                  type="text"
                  className="full"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder="напр. Скв. №777"
                  autoFocus
                />
              </div>
              <div className="field">
                <label>Тип</label>
                <select className="full" value={addType} onChange={(e) => setAddType(e.target.value)}>
                  {SITE_TYPE_OPTS.map((t) => (
                    <option key={t.key} value={t.key}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Район / месторождение</label>
                <input
                  type="text"
                  className="full"
                  list="district-list"
                  value={addDistrict}
                  onChange={(e) => setAddDistrict(e.target.value)}
                  placeholder="выберите или введите новый"
                />
                <datalist id="district-list">
                  {districts.map((d) => (
                    <option key={d.id} value={d.name} />
                  ))}
                </datalist>
              </div>
            </div>
            {addErr && <div className="msg-err">{addErr}</div>}
            <div className="toolbar">
              <button className="btn" disabled={!addName.trim() || addBusy} onClick={addSite}>
                {addBusy ? 'Создание…' : 'Создать'}
              </button>
              <button className="btn ghost" onClick={() => setAddOpen(false)}>Отмена</button>
            </div>
          </>
        )}
      </div>

      {groups.map((g) => (
        <div className="card" key={g.id}>
          <div className="group-head">
            <h3 style={{ margin: 0 }}>
              📍 {g.name}{' '}
              <span className="muted" style={{ fontWeight: 400 }}>· {g.sites.length} объект(ов)</span>
            </h3>
            <CatBreakdown byCat={g.byCat} />
          </div>
          <div className="site-list">
            {g.sites.map((s: any) => {
              const open = openId === s.id;
              const detail = details[s.id];
              const isWell = s.type === 'WELL';
              const cols = colsFor(s.type);
              return (
                <Fragment key={s.id}>
                  <button className={'site-row st-' + s.type} onClick={() => toggle(s.id)}>
                    <div className="site-row-main">
                      <div className="site-name">{s.name}</div>
                      <div className="site-type">
                        <span className="st-dot" style={{ background: TYPE_COLOR[s.type] || TYPE_COLOR.OTHER }} />
                        {SITE_TYPE[s.type] || s.type}
                      </div>
                    </div>
                    <CatBreakdown byCat={s.byCat} />
                    <div className="site-chev">{open ? '▲' : '▼'}</div>
                  </button>

                  {open && (
                    <div className="site-detail">
                      <div className="pos-actions" style={{ marginBottom: 10 }}>
                        <button className="btn ghost sm" onClick={() => renameSite(s)}>✏️ Переименовать</button>
                        <button className="btn ghost sm" style={{ color: 'var(--red)' }} onClick={() => deleteSite(s)}>🗑️ Удалить</button>
                      </div>
                      {loadingId === s.id && <div className="muted">Загрузка…</div>}
                      {detail && detail.categories.length === 0 && (
                        <div className="muted">На объекте нет оборудования.</div>
                      )}
                      {isWell && detail && detail.categories.length > 0 && (
                        <div className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>
                          Кнопки ⬇ / ⬆ — спуск в скважину и подъём.
                        </div>
                      )}
                      {detail &&
                        detail.categories.map((c: any) => (
                          <div className="cat-block" key={c.category}>
                            <div className="cat-title">
                              {CAT_LABEL[c.category]}{' '}
                              <span className="muted" style={{ fontWeight: 400 }}>· {fmt(c.total)} ед.</span>
                            </div>
                            {/* Десктоп — горизонтальная таблица */}
                            <div className="cat-table sum-wrap">
                              <table className="sum-table">
                                <thead>
                                  <tr>
                                    <th className="sticky-col">Тип / размер</th>
                                    {cols.map((k) => (
                                      <th key={k} style={{ textAlign: 'right' }}>{BUCKET_META[k].label}</th>
                                    ))}
                                    <th style={{ textAlign: 'right' }}>Всего</th>
                                    {isWell && <th style={{ textAlign: 'center' }}>Спуск / Подъём</th>}
                                  </tr>
                                </thead>
                                <tbody>
                                  {c.rows.map((r: any) => (
                                    <tr key={r.positionId}>
                                      <td className="sticky-col" style={{ fontWeight: 600 }}>{r.displayName}</td>
                                      {cols.map((k) => {
                                        const v = r.byBucket[k];
                                        return (
                                          <td key={k} style={{ textAlign: 'right', color: k === 'SPECIAL' && v ? 'var(--red)' : undefined }}>
                                            {v ? fmt(v) : '—'}
                                          </td>
                                        );
                                      })}
                                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(r.total)}</td>
                                      {isWell && (
                                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                          <button
                                            className="link-btn"
                                            disabled={!r.byBucket.WELLHEAD}
                                            title="Спуск в скважину"
                                            onClick={() =>
                                              setTransfer({ siteId: s.id, siteName: s.name, positionId: r.positionId, displayName: r.displayName, direction: 'in', max: r.byBucket.WELLHEAD })
                                            }
                                          >
                                            ⬇
                                          </button>{' '}
                                          <button
                                            className="link-btn"
                                            disabled={!r.byBucket.INWELL}
                                            title="Подъём из скважины"
                                            onClick={() =>
                                              setTransfer({ siteId: s.id, siteName: s.name, positionId: r.positionId, displayName: r.displayName, direction: 'out', max: r.byBucket.INWELL })
                                            }
                                          >
                                            ⬆
                                          </button>
                                        </td>
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            {/* Мобильный — карточки */}
                            <div className="cat-cards">
                              {c.rows.map((r: any) => (
                                <div className="pos-block" key={r.positionId}>
                                  <div className="pos-head">
                                    <span className="pos-name">{r.displayName}</span>
                                    <span className="pos-total">{fmt(r.total)}</span>
                                  </div>
                                  <div className="pos-chips">
                                    {cols
                                      .filter((k) => r.byBucket[k])
                                      .map((k) => (
                                        <span className="chip" key={k}>
                                          <span className="chip-dot" style={{ background: BUCKET_META[k].color }} />
                                          {BUCKET_META[k].label}: <b>{fmt(r.byBucket[k])}</b>
                                        </span>
                                      ))}
                                  </div>
                                  {isWell && (
                                    <div className="pos-actions">
                                      <button
                                        className="btn ghost sm"
                                        disabled={!r.byBucket.WELLHEAD}
                                        onClick={() =>
                                          setTransfer({ siteId: s.id, siteName: s.name, positionId: r.positionId, displayName: r.displayName, direction: 'in', max: r.byBucket.WELLHEAD })
                                        }
                                      >
                                        ⬇ Спуск
                                      </button>
                                      <button
                                        className="btn ghost sm"
                                        disabled={!r.byBucket.INWELL}
                                        onClick={() =>
                                          setTransfer({ siteId: s.id, siteName: s.name, positionId: r.positionId, displayName: r.displayName, direction: 'out', max: r.byBucket.INWELL })
                                        }
                                      >
                                        ⬆ Подъём
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
        </div>
      ))}

      {transfer && (
        <div className="imodal-bg" onClick={() => setTransfer(null)}>
          <div className="imodal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="imodal-head">
              <h3 style={{ margin: 0 }}>
                {transfer.direction === 'in' ? '⬇ Спуск в скважину' : '⬆ Подъём из скважины'}
              </h3>
              <button className="btn light" style={{ background: '#eee', color: '#333' }} onClick={() => setTransfer(null)}>✕</button>
            </div>
            <div className="imodal-body">
              <div className="muted" style={{ marginBottom: 6 }}>{transfer.siteName}</div>
              <div style={{ fontWeight: 600, marginBottom: 12 }}>{transfer.displayName}</div>
              <div className="field">
                <label>
                  Количество ({transfer.direction === 'in' ? 'на устье' : 'в скважине'}: {fmt(transfer.max)})
                </label>
                <input
                  type="number"
                  className="full"
                  min={1}
                  max={transfer.max}
                  value={tqty}
                  autoFocus
                  onChange={(e) => setTqty(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && doTransfer()}
                />
              </div>
              {terr && <div className="msg-err">{terr}</div>}
              <div className="toolbar" style={{ justifyContent: 'flex-end' }}>
                <button className="btn ghost" onClick={() => setTransfer(null)}>Отмена</button>
                <button className="btn" disabled={tbusy} onClick={doTransfer}>
                  {tbusy ? '…' : 'Выполнить'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
