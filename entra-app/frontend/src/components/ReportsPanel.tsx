'use client';
import { Fragment, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const CAT_ORDER = ['NKT', 'PACKER', 'AGRP'];
const SITE_TYPE: Record<string, string> = { BASE: 'База', FIELD: 'Месторождение', WELL: 'Скважина', OTHER: '—' };
const BUCKET_COLS = [
  { key: 'BASE', label: 'База' },
  { key: 'FIELD', label: 'Месторожд.' },
  { key: 'WELLHEAD', label: 'Устье' },
  { key: 'INWELL', label: 'В скважине' },
  { key: 'SPECIAL', label: 'Брак/Рем.' },
];

type Row = { displayName: string; byBucket: Record<string, number>; total: number };
type Cat = { category: string; total: number; rows: Row[] };
type Site = { id: string; name: string; type: string; total: number; byCat: Record<string, number> };
type Group = { id: string; name: string; total: number; byCat: Record<string, number>; sites: Site[] };

export default function ReportsPanel() {
  const [cats, setCats] = useState<Cat[] | null>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');

  const load = async () => {
    setBusy(true);
    setErr('');
    try {
      const [summary, sites] = await Promise.all([apiFetch('/summary'), apiFetch('/sites')]);
      const ordered: Cat[] = CAT_ORDER.map((k) => summary.categories.find((c: any) => c.category === k))
        .filter(Boolean)
        .map((c: any) => ({ ...c, rows: c.rows.filter((r: Row) => r.total > 0) }));
      setCats(ordered);
      setGroups(sites);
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

  // ---------- Экспорт в оформленный Excel (.xlsx) ----------
  const exportXlsx = async () => {
    if (!cats || !groups) return;
    // Браузерная сборка exceljs — без node-зависимостей (stream/fs)
    // @ts-expect-error нет типов для пути dist
    const mod = await import('exceljs/dist/exceljs.min.js');
    const ExcelJS: any = (mod as any).default ?? mod;
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Caspian Integrated Services';
    wb.created = new Date();

    const BRAND = 'FF12386A';
    const thin = { style: 'thin' as const, color: { argb: 'FFD0D5DD' } };
    const border = { top: thin, left: thin, bottom: thin, right: thin };
    const headFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: BRAND } };
    const catFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFDDE6F2' } };
    const totFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFEFEFEF' } };

    const styleHeader = (row: any, leftCols: number) => {
      row.height = 18;
      row.eachCell((c: any, col: number) => {
        c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
        c.fill = headFill;
        c.border = border;
        c.alignment = { horizontal: col <= leftCols ? 'left' : 'right', vertical: 'middle' };
      });
    };

    // === Лист 1: Номенклатура ===
    const ws1 = wb.addWorksheet('Номенклатура', {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } },
    });
    ws1.columns = [{ width: 44 }, { width: 12 }, { width: 13 }, { width: 11 }, { width: 13 }, { width: 12 }, { width: 11 }];
    ws1.mergeCells(1, 1, 1, 7);
    Object.assign(ws1.getCell(1, 1), { value: 'Отчёт по нефтепромысловому оборудованию' });
    ws1.getCell(1, 1).font = { bold: true, size: 14, color: { argb: BRAND } };
    ws1.mergeCells(2, 1, 2, 7);
    ws1.getCell(2, 1).value = `Caspian Integrated Services   ·   ${today}   ·   Всего: ${grandTotal} ед.`;
    ws1.getCell(2, 1).font = { size: 10, color: { argb: 'FF667085' } };
    const h1 = ws1.getRow(4);
    ['Позиция', 'База', 'Месторожд.', 'Устье', 'В скважине', 'Брак/Рем.', 'Всего'].forEach((v, i) => (h1.getCell(i + 1).value = v));
    styleHeader(h1, 1);
    let r = 5;
    for (const c of cats) {
      ws1.mergeCells(r, 1, r, 7);
      const cc = ws1.getCell(r, 1);
      cc.value = `${CAT_LABEL[c.category]}  ·  ${c.total} ед.`;
      cc.font = { bold: true, color: { argb: BRAND } };
      cc.fill = catFill;
      for (let i = 1; i <= 7; i++) ws1.getCell(r, i).border = border;
      r++;
      for (const row of c.rows) {
        const vals = [row.displayName, row.byBucket.BASE || 0, row.byBucket.FIELD || 0, row.byBucket.WELLHEAD || 0, row.byBucket.INWELL || 0, row.byBucket.SPECIAL || 0, row.total];
        const rr = ws1.getRow(r);
        vals.forEach((v, i) => {
          const c2 = rr.getCell(i + 1);
          c2.value = v;
          c2.border = border;
          c2.alignment = { horizontal: i === 0 ? 'left' : 'right' };
          if (i === 6) c2.font = { bold: true };
          if (i === 5 && Number(v) > 0) c2.font = { color: { argb: 'FFC0392B' } };
        });
        r++;
      }
    }
    const tvals = ['ИТОГО', bucketTotal('BASE'), bucketTotal('FIELD'), bucketTotal('WELLHEAD'), bucketTotal('INWELL'), bucketTotal('SPECIAL'), grandTotal];
    const tr = ws1.getRow(r);
    tvals.forEach((v, i) => {
      const c3 = tr.getCell(i + 1);
      c3.value = v;
      c3.font = { bold: true };
      c3.fill = totFill;
      c3.border = border;
      c3.alignment = { horizontal: i === 0 ? 'left' : 'right' };
    });
    ws1.views = [{ state: 'frozen', ySplit: 4 }];

    // === Лист 2: По объектам ===
    const ws2 = wb.addWorksheet('По объектам', {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    ws2.columns = [{ width: 36 }, { width: 16 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 11 }];
    ws2.mergeCells(1, 1, 1, 6);
    ws2.getCell(1, 1).value = 'Оборудование по объектам (что где находится)';
    ws2.getCell(1, 1).font = { bold: true, size: 14, color: { argb: BRAND } };
    ws2.mergeCells(2, 1, 2, 6);
    ws2.getCell(2, 1).value = `${today}   ·   Всего: ${grandTotal} ед.`;
    ws2.getCell(2, 1).font = { size: 10, color: { argb: 'FF667085' } };
    const h2 = ws2.getRow(4);
    ['Объект', 'Тип', 'НКТ', 'Пакеры', 'АГРП', 'Всего'].forEach((v, i) => (h2.getCell(i + 1).value = v));
    styleHeader(h2, 2);
    let r2 = 5;
    for (const g of groups) {
      ws2.mergeCells(r2, 1, r2, 6);
      const gc = ws2.getCell(r2, 1);
      gc.value = `${g.name}  ·  ${g.total} ед.`;
      gc.font = { bold: true, color: { argb: BRAND } };
      gc.fill = catFill;
      for (let i = 1; i <= 6; i++) ws2.getCell(r2, i).border = border;
      r2++;
      for (const s of g.sites) {
        const vals = [s.name, SITE_TYPE[s.type] || s.type, s.byCat?.NKT || 0, s.byCat?.PACKER || 0, s.byCat?.AGRP || 0, s.total];
        const rr = ws2.getRow(r2);
        vals.forEach((v, i) => {
          const c = rr.getCell(i + 1);
          c.value = v;
          c.border = border;
          c.alignment = { horizontal: i < 2 ? 'left' : 'right' };
          if (i === 5) c.font = { bold: true };
        });
        r2++;
      }
    }
    ws2.views = [{ state: 'frozen', ySplit: 4 }];

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Отчёт по оборудованию ${today}.xlsx`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <div className="card no-print">
        <h3>📈 Отчёт по оборудованию</h3>
        <div className="muted" style={{ marginBottom: 12 }}>
          Полный отчёт: сводка по номенклатуре и распределение по объектам. Выгрузите в
          оформленный Excel (.xlsx) или распечатайте / сохраните в PDF (альбомная).
        </div>
        <div className="toolbar">
          <button className="btn green" onClick={exportXlsx} disabled={!cats || busy}>⬇️ Excel (.xlsx)</button>
          <button className="btn" onClick={() => window.print()} disabled={!cats || busy}>🖨️ Печать / PDF</button>
          <button className="btn ghost" onClick={load} disabled={busy}>↻ Обновить</button>
        </div>
        {err && <div className="msg-err">{err}</div>}
      </div>

      <div className="card print-area report-doc">
        <div className="report-head">
          <div className="report-brand">
            <img src="/cis-logo.svg" alt="Caspian Integrated Services" className="report-logo" />
            <div>
              <h3 style={{ margin: 0 }}>Отчёт по нефтепромысловому оборудованию</h3>
              <div className="muted" style={{ fontSize: 12 }}>Caspian Integrated Services · {today}</div>
            </div>
          </div>
          <div className="report-grand">Всего: <b>{fmt(grandTotal)}</b> ед.</div>
        </div>

        {busy ? (
          <div className="muted">Загрузка…</div>
        ) : (
          <>
            <h4 className="report-section-title">1. Сводка по номенклатуре</h4>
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
                        <td className="sticky-col" colSpan={BUCKET_COLS.length + 2}>{CAT_LABEL[c.category]} · {fmt(c.total)} ед.</td>
                      </tr>
                      {c.rows.length ? (
                        c.rows.map((row, i) => (
                          <tr key={i}>
                            <td className="sticky-col" style={{ fontWeight: 600 }}>{row.displayName}</td>
                            {BUCKET_COLS.map((b) => {
                              const v = row.byBucket[b.key] || 0;
                              return (
                                <td key={b.key} style={{ textAlign: 'right', color: b.key === 'SPECIAL' && v ? 'var(--red)' : undefined }}>{v ? fmt(v) : '—'}</td>
                              );
                            })}
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(row.total)}</td>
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

            <h4 className="report-section-title report-break">2. Оборудование по объектам (что где находится)</h4>
            <div className="sum-wrap">
              <table className="sum-table report-table">
                <thead>
                  <tr>
                    <th className="sticky-col">Объект</th>
                    <th>Тип</th>
                    <th style={{ textAlign: 'right' }}>НКТ</th>
                    <th style={{ textAlign: 'right' }}>Пакеры</th>
                    <th style={{ textAlign: 'right' }}>АГРП</th>
                    <th style={{ textAlign: 'right' }}>Всего</th>
                  </tr>
                </thead>
                <tbody>
                  {groups?.map((g) => (
                    <Fragment key={g.id}>
                      <tr className="report-cat-row">
                        <td className="sticky-col" colSpan={6}>📍 {g.name} · {fmt(g.total)} ед.</td>
                      </tr>
                      {g.sites.map((s) => (
                        <tr key={s.id}>
                          <td className="sticky-col" style={{ fontWeight: 600 }}>{s.name}</td>
                          <td>{SITE_TYPE[s.type] || s.type}</td>
                          <td style={{ textAlign: 'right' }}>{s.byCat?.NKT ? fmt(s.byCat.NKT) : '—'}</td>
                          <td style={{ textAlign: 'right' }}>{s.byCat?.PACKER ? fmt(s.byCat.PACKER) : '—'}</td>
                          <td style={{ textAlign: 'right' }}>{s.byCat?.AGRP ? fmt(s.byCat.AGRP) : '—'}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(s.total)}</td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="sticky-col" style={{ fontWeight: 750 }}>ИТОГО</td>
                    <td />
                    <td style={{ textAlign: 'right', fontWeight: 750 }}>{fmt(bucketTotalCat('NKT'))}</td>
                    <td style={{ textAlign: 'right', fontWeight: 750 }}>{fmt(bucketTotalCat('PACKER'))}</td>
                    <td style={{ textAlign: 'right', fontWeight: 750 }}>{fmt(bucketTotalCat('AGRP'))}</td>
                    <td style={{ textAlign: 'right', fontWeight: 750, color: 'var(--brand-2)' }}>{fmt(grandTotal)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );

  function bucketTotalCat(cat: string) {
    return groups?.reduce((a, g) => a + (g.byCat?.[cat] || 0), 0) || 0;
  }
}
