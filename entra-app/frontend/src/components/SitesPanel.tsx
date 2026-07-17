'use client';
import { Fragment, useState } from 'react';
import { apiFetch, apiPost } from '@/lib/apiClient';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const SITE_TYPE: Record<string, string> = {
  BASE: 'База',
  FIELD: 'Месторождение',
  WELL: 'Скважина',
  OTHER: '—',
};
const BUCKET_COLS = [
  { key: 'BASE', label: 'База' },
  { key: 'FIELD', label: 'Месторожд.' },
  { key: 'WELLHEAD', label: 'Устье' },
  { key: 'INWELL', label: 'В скважине' },
  { key: 'SPECIAL', label: 'Брак/Рем.' },
];

// Показываем только локации, осмысленные для типа объекта.
const COLS_BY_TYPE: Record<string, string[]> = {
  BASE: ['BASE', 'SPECIAL'],
  WELL: ['WELLHEAD', 'INWELL', 'SPECIAL'],
  FIELD: ['FIELD', 'SPECIAL'],
};
const colsFor = (type: string) => {
  const keys = COLS_BY_TYPE[type] || ['BASE', 'FIELD', 'WELLHEAD', 'INWELL', 'SPECIAL'];
  return BUCKET_COLS.filter((b) => keys.includes(b.key));
};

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
      {groups.map((g) => (
        <div className="card" key={g.id}>
          <h3>
            📍 {g.name}{' '}
            <span className="muted" style={{ fontWeight: 400 }}>
              · {g.sites.length} объект(ов) · {fmt(g.total)} ед.
            </span>
          </h3>
          <table>
            <thead>
              <tr>
                <th>Объект</th>
                <th>Тип</th>
                <th style={{ textAlign: 'right' }}>Всего</th>
                <th style={{ width: 40 }}></th>
              </tr>
            </thead>
            <tbody>
              {g.sites.map((s: any) => {
                const open = openId === s.id;
                const detail = details[s.id];
                const isWell = s.type === 'WELL';
                const cols = colsFor(s.type);
                return (
                  <Fragment key={s.id}>
                    <tr style={{ cursor: 'pointer' }} onClick={() => toggle(s.id)}>
                      <td style={{ fontWeight: 600 }}>{s.name}</td>
                      <td className="muted">{SITE_TYPE[s.type] || s.type}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(s.total)}</td>
                      <td className="muted" style={{ textAlign: 'center' }}>{open ? '▲' : '▼'}</td>
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={4} style={{ background: '#f7f9fc', padding: '10px 14px' }}>
                          {loadingId === s.id && <div className="muted">Загрузка…</div>}
                          {detail && detail.categories.length === 0 && (
                            <div className="muted">На объекте нет оборудования.</div>
                          )}
                          {isWell && detail && detail.categories.length > 0 && (
                            <div className="muted" style={{ marginBottom: 8, fontSize: 12.5 }}>
                              Скважина: кнопками ⬇/⬆ выполняется спуск (устье → в скважине) и подъём.
                            </div>
                          )}
                          {detail &&
                            detail.categories.map((c: any) => (
                              <div key={c.category} style={{ marginBottom: 14 }}>
                                <div style={{ fontWeight: 700, margin: '6px 0' }}>
                                  {CAT_LABEL[c.category]}{' '}
                                  <span className="muted" style={{ fontWeight: 400 }}>· {fmt(c.total)} ед.</span>
                                </div>
                                <div style={{ overflowX: 'auto' }}>
                                  <table>
                                    <thead>
                                      <tr>
                                        <th>Тип / размер</th>
                                        {cols.map((b) => (
                                          <th key={b.key} style={{ textAlign: 'right' }}>{b.label}</th>
                                        ))}
                                        <th style={{ textAlign: 'right' }}>Всего</th>
                                        {isWell && <th style={{ textAlign: 'center' }}>Спуск/Подъём</th>}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {c.rows.map((r: any) => (
                                        <tr key={r.positionId}>
                                          <td style={{ fontWeight: 600 }}>{r.displayName}</td>
                                          {cols.map((b) => (
                                            <td
                                              key={b.key}
                                              style={{
                                                textAlign: 'right',
                                                color: b.key === 'SPECIAL' && r.byBucket[b.key] ? 'var(--red)' : undefined,
                                              }}
                                            >
                                              {r.byBucket[b.key] ? fmt(r.byBucket[b.key]) : '—'}
                                            </td>
                                          ))}
                                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(r.total)}</td>
                                          {isWell && (
                                            <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                              <button
                                                className="link-btn"
                                                disabled={!r.byBucket.WELLHEAD}
                                                title="Спуск в скважину (устье → в скважине)"
                                                onClick={() =>
                                                  setTransfer({
                                                    siteId: s.id,
                                                    siteName: s.name,
                                                    positionId: r.positionId,
                                                    displayName: r.displayName,
                                                    direction: 'in',
                                                    max: r.byBucket.WELLHEAD,
                                                  })
                                                }
                                              >
                                                ⬇
                                              </button>{' '}
                                              <button
                                                className="link-btn"
                                                disabled={!r.byBucket.INWELL}
                                                title="Подъём из скважины (в скважине → устье)"
                                                onClick={() =>
                                                  setTransfer({
                                                    siteId: s.id,
                                                    siteName: s.name,
                                                    positionId: r.positionId,
                                                    displayName: r.displayName,
                                                    direction: 'out',
                                                    max: r.byBucket.INWELL,
                                                  })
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
                              </div>
                            ))}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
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
