'use client';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const BUCKET_COLS = [
  { key: 'BASE', label: 'База' },
  { key: 'FIELD', label: 'Месторожд.' },
  { key: 'WELLHEAD', label: 'Устье' },
  { key: 'INWELL', label: 'В скважине' },
  { key: 'SPECIAL', label: 'Брак/Рем.' },
];

export default function SummaryPanel() {
  const [data, setData] = useState<any>(null);
  const [mode, setMode] = useState<'loc' | 'district'>('loc');
  const [hideZero, setHideZero] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiFetch('/summary').then(setData).catch((e) => setErr(e.message));
  }, []);

  if (err) return <div className="err-box">Ошибка: {err}</div>;
  if (!data) return <div className="muted">Загрузка сводки…</div>;

  const cols: { key: string; label: string }[] =
    mode === 'loc' ? BUCKET_COLS : data.districts.map((d: string) => ({ key: d, label: d }));
  const valOf = (obj: any, key: string) => (mode === 'loc' ? obj.byBucket[key] : obj.byDistrict[key]) || 0;

  return (
    <>
      <div className="card">
        <h3>📋 Сводная таблица</h3>
        <div className="muted" style={{ marginBottom: 12 }}>
          Остатки по всей номенклатуре с разбивкой. Всего по системе: <b>{fmt(data.grand.total)}</b> ед.
        </div>
        <div className="toolbar">
          <div className="cat-tabs">
            <button className={'cat-btn' + (mode === 'loc' ? ' active' : '')} onClick={() => setMode('loc')}>
              По местонахождению
            </button>
            <button
              className={'cat-btn' + (mode === 'district' ? ' active' : '')}
              onClick={() => setMode('district')}
            >
              По районам
            </button>
          </div>
          <label className="chk" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
            <input type="checkbox" checked={hideZero} onChange={(e) => setHideZero(e.target.checked)} />
            Скрыть нулевые позиции
          </label>
        </div>
      </div>

      {data.categories.map((c: any) => {
        const rows = c.rows.filter((r: any) => (hideZero ? r.total > 0 : true));
        if (hideZero && c.total === 0) return null;
        return (
          <div className="card" key={c.category}>
            <h3>
              {CAT_LABEL[c.category]}{' '}
              <span className="muted" style={{ fontWeight: 400 }}>· {fmt(c.total)} ед.</span>
            </h3>
            <div className="sum-wrap">
              <table className="sum-table">
                <thead>
                  <tr>
                    <th className="sticky-col">Тип / размер</th>
                    {cols.map((col) => (
                      <th key={col.key} style={{ textAlign: 'right' }}>{col.label}</th>
                    ))}
                    <th style={{ textAlign: 'right' }}>Всего</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r: any) => (
                    <tr key={r.positionId}>
                      <td className="sticky-col" style={{ fontWeight: 600 }}>{r.displayName}</td>
                      {cols.map((col) => {
                        const v = valOf(r, col.key);
                        const isSpecial = mode === 'loc' && col.key === 'SPECIAL';
                        return (
                          <td key={col.key} style={{ textAlign: 'right', color: isSpecial && v ? 'var(--red)' : undefined }}>
                            {v ? fmt(v) : '—'}
                          </td>
                        );
                      })}
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(r.total)}</td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td className="sticky-col muted" colSpan={cols.length + 2} style={{ textAlign: 'center', padding: 14 }}>
                        Нет остатков
                      </td>
                    </tr>
                  )}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr>
                      <td className="sticky-col" style={{ fontWeight: 750 }}>Итого</td>
                      {cols.map((col) => (
                        <td key={col.key} style={{ textAlign: 'right', fontWeight: 750 }}>
                          {fmt(mode === 'loc' ? c.totalByBucket[col.key] : c.totalByDistrict[col.key])}
                        </td>
                      ))}
                      <td style={{ textAlign: 'right', fontWeight: 750, color: 'var(--brand-2)' }}>{fmt(c.total)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        );
      })}
    </>
  );
}
