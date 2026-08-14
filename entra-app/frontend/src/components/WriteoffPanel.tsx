'use client';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch, apiPost } from '@/lib/apiClient';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const CAT_ORDER = ['NKT', 'PACKER', 'AGRP'];
const BUCKET_LABEL: Record<string, string> = {
  BASE: 'На базе',
  FIELD: 'На месторождении',
  WELLHEAD: 'В устье',
  INWELL: 'В скважине',
  REPAIR: 'В ремонте',
  SPECIAL: 'Брак',
};

type Position = { id: string; category: string; displayName: string; total: number };
type Cell = { siteId: string; siteName: string; bucket: string; quantity: number };

export default function WriteoffPanel({ onDone }: { onDone: () => void }) {
  const [positions, setPositions] = useState<Position[]>([]);
  const [category, setCategory] = useState('NKT');
  const [positionId, setPositionId] = useState('');
  const [stock, setStock] = useState<Cell[]>([]);
  const [cell, setCell] = useState(''); // "siteId|bucket"
  const [qty, setQty] = useState('');
  const [comment, setComment] = useState('');
  const [recent, setRecent] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [err, setErr] = useState('');

  const loadRecent = () => apiFetch('/operations?type=WRITEOFF&take=15').then(setRecent).catch(() => {});

  useEffect(() => {
    apiFetch('/operations/form-data').then((d) => setPositions(d.positions)).catch((e) => setErr(e.message));
    loadRecent();
  }, []);

  useEffect(() => {
    setCell('');
    if (!positionId) {
      setStock([]);
      return;
    }
    apiFetch(`/operations/stock/${positionId}`).then(setStock).catch(() => setStock([]));
  }, [positionId]);

  const catPositions = positions.filter((p) => p.category === category && (p.total ?? 0) > 0);
  const selected = useMemo(() => stock.find((s) => `${s.siteId}|${s.bucket}` === cell), [stock, cell]);
  const available = selected?.quantity ?? 0;
  const qn = Math.trunc(Number(qty)) || 0;
  const canSubmit = !!positionId && !!selected && qn > 0 && qn <= available && !!comment.trim() && !busy;

  const submit = async () => {
    if (!selected) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiPost('/operations/writeoff', {
        positionId,
        siteId: selected.siteId,
        bucket: selected.bucket,
        quantity: qn,
        comment: comment.trim(),
      });
      setMsg({ ok: true, text: `Списано ${fmt(qn)} ед.` });
      setQty('');
      setComment('');
      const [s] = await Promise.all([apiFetch(`/operations/stock/${positionId}`), loadRecent()]);
      setStock(s);
      setCell('');
      onDone();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (err) return <div className="err-box">Ошибка: {err}</div>;

  return (
    <>
      <div className="card">
        <h3>🗑️ Списание оборудования</h3>
        <div className="muted" style={{ marginBottom: 14 }}>
          Списанные единицы уходят из учёта — общий остаток уменьшается. Операция записывается в
          журнал, при ошибке её можно откатить.
        </div>

        <div className="field">
          <label>Категория</label>
          <div className="cat-tabs">
            {CAT_ORDER.map((c) => (
              <button
                type="button"
                key={c}
                className={'cat-btn' + (category === c ? ' active' : '')}
                onClick={() => {
                  setCategory(c);
                  setPositionId('');
                }}
              >
                {CAT_LABEL[c]}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Позиция — {CAT_LABEL[category]}</label>
          <select className="full" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
            <option value="">— выберите позицию —</option>
            {catPositions.map((p) => (
              <option key={p.id} value={p.id}>{p.displayName}</option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Откуда списать (объект · локация)</label>
          <select className="full" value={cell} onChange={(e) => setCell(e.target.value)} disabled={!positionId}>
            <option value="">{positionId ? '— выберите —' : 'сначала выберите позицию'}</option>
            {stock.map((s) => (
              <option key={`${s.siteId}|${s.bucket}`} value={`${s.siteId}|${s.bucket}`}>
                {s.siteName} · {BUCKET_LABEL[s.bucket] || s.bucket} ({fmt(s.quantity)})
              </option>
            ))}
          </select>
        </div>

        <div className="form-grid">
          <div className="field">
            <label>Количество{selected ? ` (доступно ${fmt(available)})` : ''}</label>
            <input
              type="number"
              className="full"
              min={1}
              max={available || undefined}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="0"
            />
          </div>
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label>Причина списания <span style={{ color: 'var(--red)' }}>*</span></label>
            <input
              type="text"
              className="full"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="износ, утеря, брак не подлежит ремонту…"
            />
          </div>
        </div>

        {qn > available && selected && <div className="msg-err">Недостаточно: доступно {fmt(available)} ед.</div>}

        <div className="toolbar">
          <button className="btn danger" disabled={!canSubmit} onClick={submit}>
            {busy ? 'Списание…' : '🗑️ Списать'}
          </button>
          {msg && <span className={msg.ok ? 'msg-ok' : 'msg-err'}>{msg.text}</span>}
        </div>
      </div>

      <div className="card">
        <h3>Последние списания</h3>
        <table>
          <thead>
            <tr>
              <th>Дата</th>
              <th>Позиция</th>
              <th>Откуда</th>
              <th style={{ textAlign: 'right' }}>Кол-во</th>
              <th>Причина</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((o) => (
              <tr key={o.id}>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{new Date(o.createdAt).toLocaleString('ru-RU')}</td>
                <td>{o.position}</td>
                <td className="muted">{o.fromSite}{o.fromBucket ? ` · ${BUCKET_LABEL[o.fromBucket] || o.fromBucket}` : ''}</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(o.quantity)}</td>
                <td className="muted">{o.comment || ''}</td>
              </tr>
            ))}
            {recent.length === 0 && (
              <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 16 }}>Списаний пока нет</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
