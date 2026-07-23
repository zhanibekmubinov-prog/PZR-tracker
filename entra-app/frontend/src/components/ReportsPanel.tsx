'use client';
import { Fragment, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const CAT_ORDER = ['NKT', 'PACKER', 'AGRP'];
const BUCKET_COLS = [
  { key: 'BASE', label: 'База' },
  { key: 'FIELD', label: 'Месторожд.' },
  { key: 'WELLHEAD', label: 'Устье' },
  { key: 'INWELL', label: 'В скважине' },
  { key: 'SPECIAL', label: 'Брак/Рем.' },
];

type Row = { displayName: string; byBucket: Record<string, number>; total: number };
type Cat = { category: string; total: number; rows: Row[] };

export default function ReportsPanel() {
  const [cats, setCats] = useState<Cat[] | null>(null);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');

  const load = async () => {
    setBusy(true);
    setErr('');
    try {
      const d = await apiFetch('/summary');
      const ordered: Cat[] = CAT_ORDER.map((k) => d.categories.find((c: any) => c.category === k))
        .filter(Boolean)
        .map((c: any) => ({ ...c, rows: c.rows.filter((r: Row) => r.total > 0) }));
      setCats(ordered);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const bucketTotal = (k: string) =>
    cats?.reduce((a, c) => a + c.rows.reduce((x, r) => x + (r.byBucket[k] || 0), 0), 0) || 0;
  const grandTotal = cats?.reduce((a, c) => a + c.total, 0) || 0;
  const today = new Date().toLocaleDateString('ru-RU');

  const exportCsv = () => {
    if (!cats) return;
    const head = ['Категория', 'Позиция', ...BUCKET_COLS.map((b) => b.label), 'Всего'];
    const lines: string[] = [];
    for (const c of cats)
      for (const r of c.rows)
        lines.push(
          [CAT_LABEL[c.category], r.displayName, ...BUCKET_COLS.map((b) => r.byBucket[b.key] || 0), r.total]
            .map((v) => `"${v}"`)
            .join(';'),
        );
    const totalLine = ['', 'ИТОГО', ...BUCKET_COLS.map((b) => bucketTotal(b.key)), grandTotal]
      .map((v) => `"${v}"`)
      .join(';');
    const csv = '﻿' + [head.join(';'), ...lines, totalLine].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Отчёт по оборудованию ${today}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <div className="card no-print">
        <h3>📈 Отчёт по оборудованию</h3>
        <div className="muted" style={{ marginBottom: 12 }}>
          Полный отчёт по всем категориям (НКТ, пакеры, АГРП). Выгрузите в CSV (Excel) или
          распечатайте / сохраните в PDF — печать альбомная, на одной странице.
        </div>
        <div className="toolbar">
          <button className="btn green" onClick={exportCsv} disabled={!cats || busy}>⬇️ CSV (Excel)</button>
          <button className="btn" onClick={() => window.print()} disabled={!cats || busy}>🖨️ Печать / PDF</button>
          <button className="btn ghost" onClick={load} disabled={busy}>↻ Обновить</button>
        </div>
        {err && <div className="msg-err">{err}</div>}
      </div>

      <div className="card print-area report-print">
        <div className="report-head">
          <div>
            <h3 style={{ margin: 0 }}>Отчёт по нефтепромысловому оборудованию</h3>
            <div className="muted" style={{ fontSize: 12 }}>Caspian Integrated Services · {today}</div>
          </div>
          <div className="report-grand">Всего: <b>{fmt(grandTotal)}</b> ед.</div>
        </div>

        {busy ? (
          <div className="muted">Загрузка…</div>
        ) : (
          <div className="sum-wrap">
            <table className="sum-table report-table">
              <thead>
                <tr>
                  <th className="sticky-col">Позиция</th>
                  {BUCKET_COLS.map((b) => (
                    <th key={b.key} style={{ textAlign: 'right' }}>{b.label}</th>
                  ))}
                  <th style={{ textAlign: 'right' }}>Всего</th>
                </tr>
              </thead>
              <tbody>
                {cats?.map((c) => (
                  <Fragment key={c.category}>
                    <tr className="report-cat-row">
                      <td className="sticky-col" colSpan={BUCKET_COLS.length + 2}>
                        {CAT_LABEL[c.category]} · {fmt(c.total)} ед.
                      </td>
                    </tr>
                    {c.rows.length ? (
                      c.rows.map((r, i) => (
                        <tr key={i}>
                          <td className="sticky-col" style={{ fontWeight: 600 }}>{r.displayName}</td>
                          {BUCKET_COLS.map((b) => {
                            const v = r.byBucket[b.key] || 0;
                            return (
                              <td key={b.key} style={{ textAlign: 'right', color: b.key === 'SPECIAL' && v ? 'var(--red)' : undefined }}>
                                {v ? fmt(v) : '—'}
                              </td>
                            );
                          })}
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(r.total)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr><td className="sticky-col muted" colSpan={BUCKET_COLS.length + 2}>нет остатков</td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="sticky-col" style={{ fontWeight: 750 }}>ИТОГО</td>
                  {BUCKET_COLS.map((b) => (
                    <td key={b.key} style={{ textAlign: 'right', fontWeight: 750 }}>{fmt(bucketTotal(b.key))}</td>
                  ))}
                  <td style={{ textAlign: 'right', fontWeight: 750, color: 'var(--brand-2)' }}>{fmt(grandTotal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
