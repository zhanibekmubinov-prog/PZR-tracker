'use client';
import { Fragment, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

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

export default function SitesPanel({ groups }: { groups: any[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, any>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const toggle = (siteId: string) => {
    if (openId === siteId) {
      setOpenId(null);
      return;
    }
    setOpenId(siteId);
    if (!details[siteId]) {
      setLoadingId(siteId);
      apiFetch(`/sites/${siteId}`)
        .then((d) => setDetails((prev) => ({ ...prev, [siteId]: d })))
        .catch(() => {})
        .finally(() => setLoadingId(null));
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
                return (
                  <Fragment key={s.id}>
                    <tr
                      style={{ cursor: 'pointer' }}
                      onClick={() => toggle(s.id)}
                    >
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
                          {detail &&
                            detail.categories.map((c: any) => (
                              <div key={c.category} style={{ marginBottom: 14 }}>
                                <div style={{ fontWeight: 700, margin: '6px 0' }}>
                                  {CAT_LABEL[c.category]}{' '}
                                  <span className="muted" style={{ fontWeight: 400 }}>
                                    · {fmt(c.total)} ед.
                                  </span>
                                </div>
                                <div style={{ overflowX: 'auto' }}>
                                  <table>
                                    <thead>
                                      <tr>
                                        <th>Тип / размер</th>
                                        {BUCKET_COLS.map((b) => (
                                          <th key={b.key} style={{ textAlign: 'right' }}>{b.label}</th>
                                        ))}
                                        <th style={{ textAlign: 'right' }}>Всего</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {c.rows.map((r: any) => (
                                        <tr key={r.positionId}>
                                          <td style={{ fontWeight: 600 }}>{r.displayName}</td>
                                          {BUCKET_COLS.map((b) => (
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
    </>
  );
}
