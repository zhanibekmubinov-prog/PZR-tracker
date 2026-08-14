'use client';
import { Fragment, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const BUCKET_COLS = [
  { key: 'BASE', label: 'База' },
  { key: 'FIELD', label: 'Месторожд.' },
  { key: 'WELLHEAD', label: 'Устье' },
  { key: 'INWELL', label: 'В скважине' },
  { key: 'REPAIR', label: 'Ремонт' },
  { key: 'SPECIAL', label: 'Брак' },
];
const COLSPAN = BUCKET_COLS.length + 3; // Позиция + Категория + бакеты + Всего

type Row = { positionId: string; displayName: string; category: string; byBucket: Record<string, number>; total: number };
type Site = { id: string; name: string; total: number; rows: Row[] };
type Group = { name: string; total: number; sites: Site[] };

export default function ReportsPanel() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');

  const load = async () => {
    setBusy(true);
    setErr('');
    try {
      setGroups(await apiFetch('/report/objects'));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const grandTotal = groups?.reduce((a, g) => a + g.total, 0) || 0;
  const bucketTotal = (k: string) =>
    groups?.reduce((a, g) => a + g.sites.reduce((x, s) => x + s.rows.reduce((y, r) => y + (r.byBucket[k] || 0), 0), 0), 0) || 0;
  const today = new Date().toLocaleDateString('ru-RU');

  // ---------- Оформленный Excel (.xlsx), все данные на одном листе ----------
  const exportXlsx = async () => {
    if (!groups) return;
    // @ts-expect-error нет типов для пути dist
    const mod = await import('exceljs/dist/exceljs.min.js');
    const ExcelJS: any = (mod as any).default ?? mod;
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Caspian Integrated Services';
    wb.created = new Date();

    const BRAND = 'FF12386A';
    const thin = { style: 'thin', color: { argb: 'FFD0D5DD' } };
    const border = { top: thin, left: thin, bottom: thin, right: thin };
    const headFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND } };
    const distFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCED9E8' } };
    const siteFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF1F7' } };
    const totFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFEFEF' } };

    const ws = wb.addWorksheet('Отчёт', {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } },
    });
    ws.columns = [{ width: 40 }, { width: 11 }, { width: 11 }, { width: 13 }, { width: 10 }, { width: 13 }, { width: 12 }, { width: 11 }];

    ws.mergeCells(1, 1, 1, COLSPAN);
    ws.getCell(1, 1).value = 'Отчёт по нефтепромысловому оборудованию';
    ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: BRAND } };
    ws.mergeCells(2, 1, 2, COLSPAN);
    ws.getCell(2, 1).value = `Caspian Integrated Services   ·   ${today}   ·   Всего: ${grandTotal} ед.`;
    ws.getCell(2, 1).font = { size: 10, color: { argb: 'FF667085' } };

    const hr = ws.getRow(4);
    ['Позиция', 'Категория', ...BUCKET_COLS.map((b) => b.label), 'Всего'].forEach((v, i) => (hr.getCell(i + 1).value = v));
    hr.height = 18;
    hr.eachCell((c: any, col: number) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      c.fill = headFill;
      c.border = border;
      c.alignment = { horizontal: col <= 2 ? 'left' : 'right', vertical: 'middle' };
    });
    ws.views = [{ state: 'frozen', ySplit: 4 }];

    let r = 5;
    const bandRow = (label: string, fill: any, bold: boolean) => {
      ws.mergeCells(r, 1, r, COLSPAN);
      const c = ws.getCell(r, 1);
      c.value = label;
      c.font = { bold, color: { argb: BRAND } };
      c.fill = fill;
      for (let i = 1; i <= COLSPAN; i++) ws.getCell(r, i).border = border;
      r++;
    };

    for (const g of groups) {
      bandRow(`${g.name}  ·  ${g.total} ед.`, distFill, true);
      for (const s of g.sites) {
        bandRow(`   ${s.name}  ·  ${s.total} ед.`, siteFill, true);
        for (const row of s.rows) {
          const vals = [row.displayName, CAT_LABEL[row.category], ...BUCKET_COLS.map((b) => row.byBucket[b.key] || 0), row.total];
          const rr = ws.getRow(r);
          vals.forEach((v, i) => {
            const cc = rr.getCell(i + 1);
            cc.value = v;
            cc.border = border;
            cc.alignment = { horizontal: i <= 1 ? 'left' : 'right' };
            if (i === COLSPAN - 1) cc.font = { bold: true };
          });
          r++;
        }
      }
    }
    const tvals = ['ИТОГО', '', ...BUCKET_COLS.map((b) => bucketTotal(b.key)), grandTotal];
    const tr = ws.getRow(r);
    tvals.forEach((v, i) => {
      const c = tr.getCell(i + 1);
      c.value = v;
      c.font = { bold: true };
      c.fill = totFill;
      c.border = border;
      c.alignment = { horizontal: i <= 1 ? 'left' : 'right' };
    });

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
          Единый отчёт по объектам: что и сколько находится на каждом объекте. Выгрузите в
          оформленный Excel (.xlsx, один лист) или распечатайте / сохраните в PDF (альбомная).
        </div>
        <div className="toolbar">
          <button className="btn green" onClick={exportXlsx} disabled={!groups || busy}>⬇️ Excel (.xlsx)</button>
          <button className="btn" onClick={() => window.print()} disabled={!groups || busy}>🖨️ Печать / PDF</button>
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
          <div className="sum-wrap">
            <table className="sum-table report-table">
              <thead>
                <tr>
                  <th className="sticky-col">Позиция</th>
                  <th>Категория</th>
                  {BUCKET_COLS.map((b) => (
                    <th key={b.key} style={{ textAlign: 'right' }}>{b.label}</th>
                  ))}
                  <th style={{ textAlign: 'right' }}>Всего</th>
                </tr>
              </thead>
              <tbody>
                {groups?.map((g) => (
                  <Fragment key={g.name}>
                    <tr className="report-dist-row">
                      <td className="sticky-col" colSpan={COLSPAN}>📍 {g.name} · {fmt(g.total)} ед.</td>
                    </tr>
                    {g.sites.map((s) => (
                      <Fragment key={s.id}>
                        <tr className="report-site-row">
                          <td className="sticky-col" colSpan={COLSPAN}>{s.name} · {fmt(s.total)} ед.</td>
                        </tr>
                        {s.rows.map((row) => (
                          <tr key={row.positionId}>
                            <td className="sticky-col" style={{ fontWeight: 600 }}>{row.displayName}</td>
                            <td className="muted">{CAT_LABEL[row.category]}</td>
                            {BUCKET_COLS.map((b) => {
                              const v = row.byBucket[b.key] || 0;
                              return (
                                <td key={b.key} style={{ textAlign: 'right', color: b.key === 'SPECIAL' && v ? 'var(--red)' : undefined }}>{v ? fmt(v) : '—'}</td>
                              );
                            })}
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(row.total)}</td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </Fragment>
                ))}
                {groups && groups.length === 0 && (
                  <tr><td className="sticky-col muted" colSpan={COLSPAN}>Нет данных.</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td className="sticky-col" style={{ fontWeight: 750 }}>ИТОГО</td>
                  <td />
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
