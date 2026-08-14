'use client';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch, apiPost } from '@/lib/apiClient';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const CAT_ORDER = ['NKT', 'PACKER', 'AGRP'];
// Локации, из которых можно списывать у источника (брак/ремонт не трогаем).
const SOURCE_BUCKETS = ['WELLHEAD', 'BASE', 'FIELD', 'INWELL'];
const BUCKET_SHORT: Record<string, string> = {
  BASE: 'база',
  FIELD: 'месторожд.',
  WELLHEAD: 'устье',
  INWELL: 'в скважине',
};

type Site = { id: string; name: string; district: string | null };
type Item = {
  positionId: string;
  displayName: string;
  category: string;
  available: number;
  byBucket: Record<string, number>;
};
type Unit = {
  id: string;
  serial: string;
  positionId: string;
  siteId: string | null;
  bucket: string | null;
  trips: number;
  tripLimit: number;
  overLimit: boolean;
};
// Категории, у которых есть инвентарные номера
const SERIAL_CATS = ['PACKER', 'AGRP'];

export default function MovePanel({ onDone }: { onDone: () => void }) {
  const [sites, setSites] = useState<Site[]>([]);
  const [fromSiteId, setFromSiteId] = useState('');
  const [toSiteId, setToSiteId] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [positionId, setPositionId] = useState('');
  const [qty, setQty] = useState('');
  const [comment, setComment] = useState('');
  const [recent, setRecent] = useState<any[]>([]);
  // инвентарные номера (пакеры/АГРП)
  const [units, setUnits] = useState<Unit[]>([]);
  const [pickedUnits, setPickedUnits] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [err, setErr] = useState('');
  // добавление скважины
  const [addWellOpen, setAddWellOpen] = useState(false);
  const [newWell, setNewWell] = useState('');
  const [addingWell, setAddingWell] = useState(false);

  const loadRecent = () =>
    apiFetch('/operations?type=MOVE&take=15').then(setRecent).catch(() => {});
  const loadSites = () =>
    apiFetch('/operations/form-data').then((d) => setSites(d.sites));

  useEffect(() => {
    loadSites().catch((e) => setErr(e.message));
    loadRecent();
    // инвентарные номера пакеров и АГРП — чтобы указывать конкретные единицы
    apiFetch('/units').then(setUnits).catch(() => {});
  }, []);

  // Оборудование, которое реально есть на выбранном объекте
  const loadItems = (siteId: string) => {
    if (!siteId) {
      setItems([]);
      return;
    }
    setLoadingItems(true);
    apiFetch(`/sites/${siteId}`)
      .then((d) => {
        const list: Item[] = [];
        for (const c of d.categories || [])
          for (const r of c.rows || []) {
            const available = SOURCE_BUCKETS.reduce((a, b) => a + (r.byBucket?.[b] || 0), 0);
            if (available > 0)
              list.push({
                positionId: r.positionId,
                displayName: r.displayName,
                category: c.category,
                available,
                byBucket: r.byBucket || {},
              });
          }
        setItems(list);
      })
      .catch(() => setItems([]))
      .finally(() => setLoadingItems(false));
  };

  useEffect(() => {
    setPositionId('');
    setQty('');
    setPickedUnits([]);
    loadItems(fromSiteId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromSiteId]);

  const grouped = useMemo(
    () =>
      CAT_ORDER.map((cat) => ({
        cat,
        rows: items.filter((i) => i.category === cat),
      })).filter((g) => g.rows.length > 0),
    [items],
  );

  const selected = items.find((i) => i.positionId === positionId) || null;
  const available = selected?.available || 0;
  const qn = Math.trunc(Number(qty)) || 0;

  // Для пакеров и АГРП перемещаем конкретные единицы по инвентарным номерам
  const bySerial = !!selected && SERIAL_CATS.includes(selected.category);
  const siteUnits = useMemo(
    () =>
      units
        .filter((u) => u.positionId === positionId && u.siteId === fromSiteId && u.bucket !== 'SPECIAL')
        .sort((a, b) => a.serial.localeCompare(b.serial, 'ru', { numeric: true })),
    [units, positionId, fromSiteId],
  );

  const toggleUnit = (id: string) =>
    setPickedUnits((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  // По номерам — только если для позиции на объекте они действительно заведены
  const useSerial = bySerial && siteUnits.length > 0;

  const canSubmit =
    !!positionId &&
    !!fromSiteId &&
    !!toSiteId &&
    fromSiteId !== toSiteId &&
    !busy &&
    (useSerial ? pickedUnits.length > 0 : qn > 0 && qn <= available);

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      if (useSerial) {
        const r = await apiPost('/units/move-to-site', {
          unitIds: pickedUnits,
          toSiteId,
          comment: comment.trim() || undefined,
        });
        setMsg({ ok: true, text: `Перемещено на устье: ${(r.serials || []).join(', ')}` });
        apiFetch('/units').then(setUnits).catch(() => {});
      } else {
        await apiPost('/operations/move', {
          positionId,
          fromSiteId,
          toSiteId,
          quantity: qn,
          comment: comment.trim() || undefined,
        });
        setMsg({ ok: true, text: `Перемещено ${fmt(qn)} ед. на устье` });
      }
      setQty('');
      setComment('');
      setPositionId('');
      setPickedUnits([]);
      loadItems(fromSiteId);
      loadRecent();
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
      await loadSites();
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
          Выберите объект-источник — появится список оборудования, которое на нём есть.
          Оборудование зачисляется на <b>устье</b> объекта-приёмника; у источника списывается
          автоматически (устье → база/месторождение → в скважине). Спуск в скважину выполняется
          внутри объекта (вкладка «Объекты»).
        </div>

        <div className="move-grid">
          <div className="loc-box">
            <h4>Откуда</h4>
            <div className="field">
              <label>Объект</label>
              <select className="full" value={fromSiteId} onChange={(e) => setFromSiteId(e.target.value)}>
                <option value="">— выберите объект —</option>
                {siteOptions}
              </select>
            </div>
          </div>

          <div className="move-arrow">➜</div>

          <div className="loc-box">
            <h4>Куда · на устье</h4>
            <div className="field">
              <label>Объект</label>
              <select className="full" value={toSiteId} onChange={(e) => setToSiteId(e.target.value)}>
                <option value="">— выберите объект —</option>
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

        {/* Оборудование на выбранном объекте */}
        <div className="field" style={{ marginTop: 16 }}>
          <label>Оборудование на объекте</label>
          {!fromSiteId ? (
            <div className="pick-empty">Сначала выберите объект-источник</div>
          ) : loadingItems ? (
            <div className="pick-empty">Загрузка…</div>
          ) : items.length === 0 ? (
            <div className="pick-empty">На этом объекте нет оборудования, доступного к перемещению</div>
          ) : (
            <div className="pick-list">
              {grouped.map((g) => (
                <div key={g.cat}>
                  <div className="pick-cat">{CAT_LABEL[g.cat]}</div>
                  {g.rows.map((i) => (
                    <button
                      type="button"
                      key={i.positionId}
                      className={'pick-row' + (positionId === i.positionId ? ' active' : '')}
                      onClick={() => {
                        setPositionId(i.positionId);
                        setQty('');
                        setPickedUnits([]);
                      }}
                    >
                      <span className="pick-name">{i.displayName}</span>
                      <span className="pick-locs">
                        {SOURCE_BUCKETS.filter((b) => i.byBucket[b]).map((b) => (
                          <span className="pick-loc" key={b}>
                            {BUCKET_SHORT[b]}: {fmt(i.byBucket[b])}
                          </span>
                        ))}
                      </span>
                      <span className="pick-qty">{fmt(i.available)}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Пакеры и АГРП: выбор конкретных единиц по инвентарным номерам */}
        {selected && bySerial && (
          <div className="field" style={{ marginTop: 6 }}>
            <label>
              Инвентарные номера — выберите, что перемещаем
              {pickedUnits.length > 0 && <> · выбрано: <b>{pickedUnits.length}</b></>}
            </label>
            {siteUnits.length === 0 ? (
              <div className="pick-empty">
                Для этой позиции на объекте не заведены инвентарные номера — переместите по количеству
              </div>
            ) : (
              <>
                <div className="serial-list">
                  {siteUnits.map((u) => (
                    <label key={u.id} className={'serial-chip' + (pickedUnits.includes(u.id) ? ' active' : '')}>
                      <input
                        type="checkbox"
                        checked={pickedUnits.includes(u.id)}
                        onChange={() => toggleUnit(u.id)}
                      />
                      <span className="serial-no">{u.serial}</span>
                      <span className="serial-meta">
                        {BUCKET_SHORT[u.bucket || ''] || u.bucket || '—'} · рейсов {u.trips}
                        {u.tripLimit ? `/${u.tripLimit}` : ''}
                      </span>
                      {u.overLimit && <span className="serial-warn">лимит</span>}
                    </label>
                  ))}
                </div>
                <div className="toolbar" style={{ marginTop: 6 }}>
                  <button className="btn ghost sm" onClick={() => setPickedUnits(siteUnits.map((u) => u.id))}>
                    Выбрать все
                  </button>
                  <button className="btn ghost sm" disabled={!pickedUnits.length} onClick={() => setPickedUnits([])}>
                    Снять выбор
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {selected && (
          <div className="form-grid" style={{ marginTop: 6 }}>
            {!useSerial && (
              <div className="field">
                <label>Количество (доступно: {fmt(available)})</label>
                <input
                  type="number"
                  className="full"
                  min={1}
                  max={available}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  placeholder="0"
                />
              </div>
            )}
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
        )}

        {fromSiteId && toSiteId && fromSiteId === toSiteId && (
          <div className="msg-err">Источник и приёмник совпадают.</div>
        )}
        {qn > available && available > 0 && (
          <div className="msg-err">Недостаточно остатка: доступно {fmt(available)} ед.</div>
        )}

        <div className="toolbar">
          <button className="btn" disabled={!canSubmit} onClick={submit}>
            {busy ? 'Перемещение…' : '🔄 Переместить'}
          </button>
          {msg && <span className={msg.ok ? 'msg-ok' : 'msg-err'}>{msg.text}</span>}
        </div>
      </div>

      <RepairPanel onDone={onDone} sites={sites} />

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

/**
 * Отдельный блок «Ремонт»: отправка оборудования в ремонт и возврат из ремонта.
 * Всё происходит внутри одного объекта — оборудование не покидает объект,
 * только меняет локацию (рабочие локации ↔ «В ремонте»).
 */
function RepairPanel({ sites, onDone }: { sites: Site[]; onDone: () => void }) {
  const [dir, setDir] = useState<'in' | 'out'>('in');
  const [siteId, setSiteId] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [positionId, setPositionId] = useState('');
  const [qty, setQty] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Для отправки в ремонт берём рабочие локации, для возврата — только «В ремонте»
  const load = (site: string, direction: 'in' | 'out') => {
    if (!site) {
      setItems([]);
      return;
    }
    setLoading(true);
    apiFetch(`/sites/${site}`)
      .then((d) => {
        const list: Item[] = [];
        for (const c of d.categories || [])
          for (const r of c.rows || []) {
            const available =
              direction === 'in'
                ? SOURCE_BUCKETS.reduce((a, b) => a + (r.byBucket?.[b] || 0), 0)
                : r.byBucket?.REPAIR || 0;
            if (available > 0)
              list.push({
                positionId: r.positionId,
                displayName: r.displayName,
                category: c.category,
                available,
                byBucket: r.byBucket || {},
              });
          }
        setItems(list);
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setPositionId('');
    setQty('');
    load(siteId, dir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId, dir]);

  const grouped = CAT_ORDER.map((cat) => ({ cat, rows: items.filter((i) => i.category === cat) })).filter(
    (g) => g.rows.length > 0,
  );
  const selected = items.find((i) => i.positionId === positionId) || null;
  const available = selected?.available || 0;
  const qn = Math.trunc(Number(qty)) || 0;
  const canSubmit = !!siteId && !!positionId && qn > 0 && qn <= available && !busy;

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await apiPost('/operations/repair', {
        siteId,
        positionId,
        direction: dir,
        quantity: qn,
        comment: comment.trim() || undefined,
      });
      setMsg({
        ok: true,
        text: dir === 'in' ? `Отправлено в ремонт: ${fmt(qn)} ед.` : `Возвращено из ремонта: ${fmt(qn)} ед.`,
      });
      setQty('');
      setComment('');
      setPositionId('');
      load(siteId, dir);
      onDone();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h3>🛠 Ремонт</h3>
      <div className="muted" style={{ marginBottom: 14 }}>
        Отправка в ремонт и возврат после ремонта. Оборудование остаётся на том же объекте и
        переходит в локацию <b>«В ремонте»</b>; при возврате возвращается в рабочую локацию
        объекта (база → на базу, месторождение → на месторождение, скважина → на устье).
      </div>

      <div className="field">
        <label>Действие</label>
        <div className="cat-tabs">
          <button type="button" className={'cat-btn' + (dir === 'in' ? ' active' : '')} onClick={() => setDir('in')}>
            🛠 Отправить в ремонт
          </button>
          <button type="button" className={'cat-btn' + (dir === 'out' ? ' active' : '')} onClick={() => setDir('out')}>
            ↩ Вернуть из ремонта
          </button>
        </div>
      </div>

      <div className="field">
        <label>Объект</label>
        <select className="full" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
          <option value="">— выберите объект —</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.district ? ` (${s.district})` : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label>{dir === 'in' ? 'Оборудование на объекте' : 'Оборудование в ремонте'}</label>
        {!siteId ? (
          <div className="pick-empty">Сначала выберите объект</div>
        ) : loading ? (
          <div className="pick-empty">Загрузка…</div>
        ) : items.length === 0 ? (
          <div className="pick-empty">
            {dir === 'in' ? 'Нет оборудования, доступного к отправке в ремонт' : 'На этом объекте нет оборудования в ремонте'}
          </div>
        ) : (
          <div className="pick-list">
            {grouped.map((g) => (
              <div key={g.cat}>
                <div className="pick-cat">{CAT_LABEL[g.cat]}</div>
                {g.rows.map((i) => (
                  <button
                    type="button"
                    key={i.positionId}
                    className={'pick-row' + (positionId === i.positionId ? ' active' : '')}
                    onClick={() => {
                      setPositionId(i.positionId);
                      setQty('');
                    }}
                  >
                    <span className="pick-name">{i.displayName}</span>
                    {dir === 'in' && (
                      <span className="pick-locs">
                        {SOURCE_BUCKETS.filter((b) => i.byBucket[b]).map((b) => (
                          <span className="pick-loc" key={b}>
                            {BUCKET_SHORT[b]}: {fmt(i.byBucket[b])}
                          </span>
                        ))}
                      </span>
                    )}
                    <span className="pick-qty">{fmt(i.available)}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div className="form-grid">
          <div className="field">
            <label>Количество (доступно: {fmt(available)})</label>
            <input
              type="number"
              className="full"
              min={1}
              max={available}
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
              placeholder={dir === 'in' ? 'Что ремонтируется…' : 'Результат ремонта…'}
            />
          </div>
        </div>
      )}

      {qn > available && available > 0 && (
        <div className="msg-err">Недостаточно остатка: доступно {fmt(available)} ед.</div>
      )}

      <div className="toolbar">
        <button className="btn" disabled={!canSubmit} onClick={submit}>
          {busy ? 'Выполнение…' : dir === 'in' ? '🛠 Отправить в ремонт' : '↩ Вернуть из ремонта'}
        </button>
        {msg && <span className={msg.ok ? 'msg-ok' : 'msg-err'}>{msg.text}</span>}
      </div>
    </div>
  );
}
