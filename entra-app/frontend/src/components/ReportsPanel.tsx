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

const REPORT_TYPES = [
  { key: 'nkt', label: 'По НКТ' },
  { key: 'packers', label: 'По пакерам' },
  { key: 'agrp', label: 'По АГРП' },
  { key: 'repair', label: 'По ремонту (пакеры, АГРП)' },
  { key: 'defect', label: 'По браку (НКТ)' },
  { key: 'field', label: 'По объекту' },
];
const CAT_OF: Record<string, string> = { nkt: 'NKT', packers: 'PACKER', agrp: 'AGRP' };

type ReportRow = { displayName: string; byBucket: Record<string, number>; total: number };
type Report = { title: string; rows: ReportRow[]; totals: Record<string, number>; total: number };

export default function ReportsPanel() {
  const [type, setType] = useState('nkt');
  const [sites, setSites] = useState<{ id: string; name: string; district: string | null }[]>([]);
  const [siteId, setSiteId] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiFetch('/operations/form-data')
      .then((d) => {
        setSites(d.sites);
        if (d.sites[0]) setSiteId(d.sites[0].id);
      })
      .catch((e) => setErr(e.message));
  }, []);

  const emptyTotals = () => ({ BASE: 0, FIELD: 0, WELLHEAD: 0, INWELL: 0, SPECIAL: 0 });
  const sumRows = (rows: ReportRow[]) => {
    const t = emptyTotals();
    let total = 0;
    for (const r of rows) {
      for (const b of BUCKET_COLS) t[b.key as keyof typeof t] += r.byBucket[b.key] || 0;
      total += r.total;
    }
    return { totals: t as Record<string, number>, total };
  };

  const build = async () => {
    setBusy(true);
    setErr('');
    setReport(null);
    try {
      if (type === 'field') {
        const d = await apiFetch(`/sites/${siteId}`);
        const rows: ReportRow[] = [];
        for (const c of d.categories)
          for (const r of c.rows)
            rows.push({ displayName: `${CAT_LABEL[c.category]} · ${r.displayName}`, byBucket: r.byBucket, total: r.total });
        const { totals, total } = sumRows(rows);
        setReport({ title: `Отчёт по объекту: ${d.site.name}`, rows, totals, total });
      } else {
        const d = await apiFetch('/summary');
        let rows: ReportRow[] = [];
        let title = '';
        if (CAT_OF[type]) {
          const cat = d.categories.find((c: any) => c.category === CAT_OF[type]);
          rows = (cat?.rows || []).filter((r: any) => r.total > 0);
          title = `Отчёт: ${REPORT_TYPES.find((t) => t.key === type)!.label}`;
        } else if (type === 'repair') {
          for (const c of d.categories)
            if (c.category === 'PACKER' || c.category === 'AGRP')
              for (const r of c.rows)
                if (r.byBucket.SPECIAL > 0)
                  rows.push({ displayName: `${CAT_LABEL[c.category]} · ${r.displayName}`, byBucket: r.byBucket, total: r.total });
          title = 'Отчёт: оборудование на ремонте';
        } else if (type === 'defect') {
          const cat = d.categories.find((c: any) => c.category === 'NKT');
          rows = (cat?.rows || [])
            .filter((r: any) => r.byBucket.SPECIAL > 0)
            .map((r: any) => ({ displayName: r.displayName, byBucket: r.byBucket, total: r.total }));
          title = 'Отчёт: брак НКТ';
        }
        const { totals, total } = sumRows(rows);
        setReport({ title, rows, totals, total });
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    if (!report) return;
    const head = ['Позиция', ...BUCKET_COLS.map((b) => b.label), 'Всего'];
    const lines = report.rows.map((r) =>
      [r.displayName, ...BUCKET_COLS.map((b) => r.byBucket[b.key] || 0), r.total].map((v) => `"${v}"`).join(';'),
    );
    const totalLine = ['ИТОГО', ...BUCKET_COLS.map((b) => report.totals[b.key]), report.total]
      .map((v) => `"${v}"`)
      .join(';');
    const csv = '﻿' + [head.join(';'), ...lines, totalLine].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${report.title}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <div className="card no-print">
        <h3>📈 Отчёты</h3>
        <div className="muted" style={{ marginBottom: 12 }}>
          Сформируйте отчёт и выгрузите в CSV (Excel) или распечатайте / сохраните в PDF.
        </div>
        <div className="form-grid">
          <div className="field">
            <label>Тип отчёта</label>
            <select className="full" value={type} onChange={(e) => setType(e.target.value)}>
              {REPORT_TYPES.map((t) => (
                <option key={t.key} value={t.key}>{t.label}</option>
              ))}
            </select>
          </div>
          {type === 'field' && (
            <div className="field">
              <label>Объект</label>
              <select className="full" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.district ? ` (${s.district})` : ''}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="toolbar">
          <button className="btn" disabled={busy} onClick={build}>📊 Сформировать</button>
          {report && (
            <>
              <button className="btn green" onClick={exportCsv}>⬇️ CSV (Excel)</button>
              <button className="btn ghost" onClick={() => window.print()}>🖨️ Печать / PDF</button>
            </>
          )}
        </div>
        {err && <div className="msg-err">{err}</div>}
      </div>

      {report && (
        <div className="card print-area">
          <h3>{report.title}</h3>
          <div className="muted" style={{ marginBottom: 10 }}>Всего: <b>{fmt(report.total)}</b> ед.</div>
          {report.rows.length === 0 ? (
            <div className="muted">Нет данных для этого отчёта.</div>
          ) : (
            <div className="sum-wrap">
              <table className="sum-table">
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
                  {report.rows.map((r, i) => (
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
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="sticky-col" style={{ fontWeight: 750 }}>Итого</td>
                    {BUCKET_COLS.map((b) => (
                      <td key={b.key} style={{ textAlign: 'right', fontWeight: 750 }}>{fmt(report.totals[b.key])}</td>
                    ))}
                    <td style={{ textAlign: 'right', fontWeight: 750, color: 'var(--brand-2)' }}>{fmt(report.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
