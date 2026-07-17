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
const BUCKET_META: Record<string, { label: string; color: string }> = {
  BASE: { label: 'База', color: '#1a9d5a' },
  FIELD: { label: 'Месторожд.', color: '#e0a800' },
  WELLHEAD: { label: 'Устье', color: '#0aa2c0' },
  INWELL: { label: 'В скважине', color: '#0d6efd' },
  SPECIAL: { label: 'Брак/Рем.', color: '#d33a3a' },
};
// Локации, осмысленные для типа объекта.
const COLS_BY_TYPE: Record<string, string[]> = {
  BASE: ['BASE', 'SPECIAL'],
  WELL: ['WELLHEAD', 'INWELL', 'SPECIAL'],
  FIELD: ['FIELD', 'SPECIAL'],
};
const colsFor = (type: string) =>
  COLS_BY_TYPE[type] || ['BASE', 'FIELD', 'WELLHEAD', 'INWELL', 'SPECIAL'];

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
          <div className="site-list">
            {g.sites.map((s: any) => {
              const open = openId === s.id;
              const detail = details[s.id];
              const isWell = s.type === 'WELL';
              const cols = colsFor(s.type);
              return (
                <Fragment key={s.id}>
                  <button className="site-row" onClick={() => toggle(s.id)}>
                    <div className="site-row-main">
                      <div className="site-name">{s.name}</div>
                      <div className="site-type">{SITE_TYPE[s.type] || s.type}</div>
                    </div>
                    <div className="site-total">{fmt(s.total)}</div>
                    <div className="site-chev">{open ? '▲' : '▼'}</div>
                  </button>

                  {open && (
                    <div className="site-detail">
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
                                      ⬇ Спуск
                                    </button>
                                    <button
                                      className="btn ghost sm"
                                      disabled={!r.byBucket.INWELL}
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
                                      ⬆ Подъём
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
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
