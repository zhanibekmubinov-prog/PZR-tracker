'use client';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch, apiPost } from '@/lib/apiClient';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const CAT_ORDER = ['NKT', 'PACKER', 'AGRP'];
// Локации, из которых можно списывать у источника (брак/ремонт не трогаем).
const SOURCE_BUCKETS = ['WELLHEAD', 'BASE', 'FIELD', 'INWELL'];

type Site = { id: string; name: string; district: string | null };
type Position = { id: string; category: string; displayName: string; total: number };
type Cell = { siteId: string; siteName: string; bucket: string; quantity: number };

export default function MovePanel({ onDone }: { onDone: () => void }) {
  const [sites, setSites] = useState<Site[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [category, setCategory] = useState('NKT');
  const [positionId, setPositionId] = useState('');
  const [stock, setStock] = useState<Cell[]>([]);
  const [fromSiteId, setFromSiteId] = useState('');
  const [toSiteId, setToSiteId] = useState('');
  const [qty, setQty] = useState('');
  const [comment, setComment] = useState('');
  const [recent, setRecent] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [err, setErr] = useState('');
  // добавление скважины
  const [addWellOpen, setAddWellOpen] = useState(false);
  const [newWell, setNewWell] = useState('');
  const [addingWell, setAddingWell] = useState(false);

  const loadRecent = () =>
    apiFetch('/operations?type=MOVE&take=15').then(setRecent).catch(() => {});
  const loadForm = () =>
    apiFetch('/operations/form-data').then((d) => {
      setSites(d.sites);
      setPositions(d.positions);
    });

  useEffect(() => {
    loadForm().catch((e) => setErr(e.message));
    loadRecent();
  }, []);

  useEffect(() => {
    if (!positionId) {
      setStock([]);
      return;
    }
    apiFetch(`/operations/stock/${positionId}`).then(setStock).catch(() => setStock([]));
  }, [positionId]);

  // Только существующие позиции (с остатком); нулевые не показываем.
  const catPositions = positions.filter((p) => p.category === category && (p.total ?? 0) > 0);

  // Доступно у источника = сумма по локациям SOURCE_BUCKETS (без брака).
  const available = useMemo(() => {
    return stock
      .filter((s) => s.siteId === fromSiteId && SOURCE_BUCKETS.includes(s.bucket))
      .reduce((a, s) => a + s.quantity, 0);
  }, [stock, fromSiteId]);

  const qn = Math.trunc(Number(qty)) || 0;
  const canSubmit =
    !!positionId && !!fromSiteId && !!toSiteId && fromSiteId !== toSiteId && qn > 0 && qn <= available && !busy;

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await apiPost('/operations/move', {
        positionId,
        fromSiteId,
        toSiteId,
        quantity: qn,
        comment: comment.trim() || undefined,
      });
      setMsg({ ok: true, text: `Перемещено ${fmt(qn)} ед. на устье` });
      setQty('');
      setComment('');
      const [s] = await Promise.all([apiFetch(`/operations/stock/${positionId}`), loadRecent()]);
      setStock(s);
      onDone();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const addWell = async () => {
    const name = newWell.trim();
    if (!name) return;
    setAddingWell(true);
    try {
      const site = await apiPost('/operations/site', { name, type: 'WELL' });
      await loadForm();
      setToSiteId(site.id);
      setNewWell('');
      setAddWellOpen(false);
      onDone();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setAddingWell(false);
    }
  };

  if (err) return <div className="err-box">Ошибка: {err}</div>;

  const siteOptions = sites.map((s) => (
    <option key={s.id} value={s.id}>
      {s.name}
      {s.district ? ` (${s.district})` : ''}
    </option>
  ));

  return (
    <>
      <div className="card">
        <h3>🔄 Перемещение оборудования</h3>
        <div className="muted" style={{ marginBottom: 14 }}>
          Перенос между объектами. Оборудование зачисляется на <b>устье</b> объекта-приёмника; у
          источника списывается автоматически (устье → база/месторождение → в скважине). Спуск в
          скважину выполняется внутри объекта (вкладка «Объекты»).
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

        <div className="move-grid">
          <div className="loc-box">
            <h4>Откуда</h4>
            <div className="field">
              <label>Объект</label>
              <select className="full" value={fromSiteId} onChange={(e) => setFromSiteId(e.target.value)}>
                <option value="">— выберите —</option>
                {siteOptions}
              </select>
            </div>
            <div className={'avail' + (available ? '' : ' zero')}>Доступно: {fmt(available)} ед.</div>
          </div>

          <div className="move-arrow">➜</div>

          <div className="loc-box">
            <h4>Куда · на устье</h4>
            <div className="field">
              <label>Объект</label>
              <select className="full" value={toSiteId} onChange={(e) => setToSiteId(e.target.value)}>
                <option value="">— выберите —</option>
                {siteOptions}
              </select>
            </div>
            {addWellOpen ? (
              <div className="field">
                <label>Название новой скважины</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    className="full"
                    value={newWell}
                    onChange={(e) => setNewWell(e.target.value)}
                    placeholder="напр. Скв. №777"
                    onKeyDown={(e) => e.key === 'Enter' && addWell()}
                  />
                  <button className="btn sm" disabled={!newWell.trim() || addingWell} onClick={addWell}>
                    {addingWell ? '…' : 'OK'}
                  </button>
                  <button className="btn ghost sm" onClick={() => setAddWellOpen(false)}>✕</button>
                </div>
              </div>
            ) : (
              <button className="link-btn" onClick={() => setAddWellOpen(true)}>➕ Добавить скважину</button>
            )}
          </div>
        </div>

        <div className="form-grid" style={{ marginTop: 14 }}>
          <div className="field">
            <label>Количество</label>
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
            <label>Комментарий (необязательно)</label>
            <input
              type="text"
              className="full"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Причина перемещения…"
            />
          </div>
        </div>

        {fromSiteId && toSiteId && fromSiteId === toSiteId && (
          <div className="msg-err">Источник и приёмник совпадают.</div>
        )}
        {qn > available && <div className="msg-err">Недостаточно остатка: доступно {fmt(available)} ед.</div>}

        <div className="toolbar">
          <button className="btn" disabled={!canSubmit} onClick={submit}>
            {busy ? 'Перемещение…' : '🔄 Переместить'}
          </button>
          {msg && <span className={msg.ok ? 'msg-ok' : 'msg-err'}>{msg.text}</span>}
        </div>
      </div>

      <div className="card">
        <h3>Последние перемещения</h3>
        <table>
          <thead>
            <tr>
              <th>Дата</th>
              <th>Позиция</th>
              <th>Откуда → Куда</th>
              <th style={{ textAlign: 'right' }}>Кол-во</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((o) => (
              <tr key={o.id}>
                <td className="muted">{new Date(o.createdAt).toLocaleString('ru-RU')}</td>
                <td>{o.position}</td>
                <td className="muted">{o.fromSite} → {o.toSite}</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(o.quantity)}</td>
              </tr>
            ))}
            {recent.length === 0 && (
              <tr>
                <td colSpan={4} className="muted" style={{ textAlign: 'center', padding: 16 }}>
                  Перемещений пока нет
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
