'use client';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch, apiPost } from '@/lib/apiClient';

const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const CAT_ORDER = ['NKT', 'PACKER', 'AGRP'];
const BUCKETS: { key: string; label: string }[] = [
  { key: 'BASE', label: 'На базе' },
  { key: 'FIELD', label: 'На месторождении' },
  { key: 'WELLHEAD', label: 'В устье' },
  { key: 'INWELL', label: 'В скважине' },
  { key: 'REPAIR', label: 'В ремонте' },
  { key: 'SPECIAL', label: 'Брак' },
];

type Site = { id: string; name: string; district: string | null };
type Position = { id: string; category: string; displayName: string; total: number };

export default function AddEquipmentModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [sites, setSites] = useState<Site[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [category, setCategory] = useState('NKT');
  const [positionId, setPositionId] = useState('');
  // новая позиция
  const [name, setName] = useState('');
  const [size, setSize] = useState('');
  const [thread, setThread] = useState('');
  // назначение
  const [siteId, setSiteId] = useState('');
  const [bucket, setBucket] = useState('BASE');
  const [qty, setQty] = useState('');
  const [comment, setComment] = useState('');
  const [serials, setSerials] = useState(''); // инвентарные номера (пакеры/АГРП)

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  useEffect(() => {
    apiFetch('/operations/form-data')
      .then((d) => {
        setSites(d.sites);
        setPositions(d.positions);
      })
      .catch((e) => setErr(e.message));
  }, []);

  const catPositions = useMemo(
    () => positions.filter((p) => p.category === category),
    [positions, category],
  );

  const qn = Math.trunc(Number(qty)) || 0;
  // Пакеры и АГРП учитываются поштучно — можно сразу задать инвентарные номера
  const needsSerials = category === 'PACKER' || category === 'AGRP';
  const serialList = serials
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const serialsMismatch = needsSerials && serialList.length > 0 && serialList.length !== qn;
  const serialsDuplicate = needsSerials && new Set(serialList).size !== serialList.length;

  const canSubmit =
    !busy &&
    !!siteId &&
    qn > 0 &&
    !serialsMismatch &&
    !serialsDuplicate &&
    (mode === 'existing' ? !!positionId : !!name.trim());

  const submit = async () => {
    setBusy(true);
    setErr('');
    setOk('');
    try {
      const payload: any = { siteId, bucket, quantity: qn, comment: comment.trim() || undefined };
      if (mode === 'existing') payload.positionId = positionId;
      else payload.newPosition = { category, displayName: name.trim(), size: size.trim() || undefined, thread: thread.trim() || undefined };
      if (needsSerials && serialList.length > 0) payload.serials = serialList;
      await apiPost('/operations/initial', payload);
      setOk(
        needsSerials
          ? serialList.length > 0
            ? `Добавлено: ${serialList.join(', ')}`
            : 'Оборудование добавлено, инвентарные номера присвоены автоматически'
          : 'Оборудование добавлено',
      );
      onDone();
      setQty('');
      setName('');
      setSize('');
      setThread('');
      setSerials('');
      // обновим список позиций (мог появиться новый тип)
      apiFetch('/operations/form-data').then((d) => setPositions(d.positions)).catch(() => {});
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="imodal-bg" onClick={onClose}>
      <div className="imodal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <div className="imodal-head">
          <strong>➕ Добавить оборудование</strong>
          <button className="btn light" style={{ background: '#eee', color: '#333' }} onClick={onClose}>✕</button>
        </div>
        <div className="imodal-body">
          {err && <div className="err-box">{err}</div>}

          <div className="cat-tabs" style={{ marginBottom: 14 }}>
            <button type="button" className={'cat-btn' + (mode === 'existing' ? ' active' : '')} onClick={() => setMode('existing')}>
              Существующая позиция
            </button>
            <button type="button" className={'cat-btn' + (mode === 'new' ? ' active' : '')} onClick={() => setMode('new')}>
              Новый тип
            </button>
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

          {mode === 'existing' ? (
            <div className="field">
              <label>Позиция — {CAT_LABEL[category]}</label>
              <select className="full" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
                <option value="">— выберите позицию —</option>
                {catPositions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName} (всего: {p.total})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="form-grid">
              <div className="field" style={{ gridColumn: 'span 3' }}>
                <label>Название нового типа</label>
                <input className="full" value={name} onChange={(e) => setName(e.target.value)} placeholder="напр. НКТ 73мм группа прочности Д" />
              </div>
              <div className="field">
                <label>Размер (необяз.)</label>
                <input className="full" value={size} onChange={(e) => setSize(e.target.value)} placeholder="73мм" />
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Резьба / тип (необяз.)</label>
                <input className="full" value={thread} onChange={(e) => setThread(e.target.value)} placeholder="напр. НКТ-73" />
              </div>
            </div>
          )}

          <div className="form-grid" style={{ marginTop: 6 }}>
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label>Объект</label>
              <select className="full" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
                <option value="">— выберите —</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}{s.district ? ` (${s.district})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Локация</label>
              <select className="full" value={bucket} onChange={(e) => setBucket(e.target.value)}>
                {BUCKETS.map((b) => (
                  <option key={b.key} value={b.key}>{b.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>Количество</label>
              <input type="number" className="full" min={1} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" />
            </div>
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label>Комментарий (необяз.)</label>
              <input className="full" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Основание / примечание" />
            </div>
          </div>

          {needsSerials && (
            <div className="field">
              <label>
                Инвентарные номера {qn > 0 ? `(нужно ${qn})` : ''} — необязательно
              </label>
              <textarea
                className="full"
                rows={Math.min(Math.max(qn || 1, 2), 6)}
                value={serials}
                onChange={(e) => setSerials(e.target.value)}
                placeholder={'По одному в строке, напр.:\nПК-0101\nПК-0102\n\nОставьте пустым — номера присвоятся автоматически'}
              />
              {serialList.length > 0 && (
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Указано номеров: <b>{serialList.length}</b>
                </div>
              )}
              {serialsMismatch && (
                <div className="msg-err">
                  Номеров {serialList.length}, а количество {qn} — должно совпадать
                </div>
              )}
              {serialsDuplicate && <div className="msg-err">Номера повторяются</div>}
            </div>
          )}

          <div className="toolbar" style={{ marginTop: 8 }}>
            <button className="btn" disabled={!canSubmit} onClick={submit}>
              {busy ? 'Добавление…' : '➕ Добавить'}
            </button>
            {ok && <span className="msg-ok">{ok}</span>}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
