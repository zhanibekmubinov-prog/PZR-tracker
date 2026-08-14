'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, apiPost, apiPatchJson } from '@/lib/apiClient';

const CAT_LABEL: Record<string, string> = { PACKER: 'Пакеры', AGRP: 'АГРП' };
const BUCKET_LABEL: Record<string, string> = {
  BASE: 'На базе',
  FIELD: 'На месторождении',
  WELLHEAD: 'В устье',
  INWELL: 'В скважине',
  REPAIR: 'В ремонте',
  SPECIAL: 'Брак',
};
const BUCKET_COLOR: Record<string, string> = {
  BASE: '#1a9d5a',
  FIELD: '#e0a800',
  WELLHEAD: '#0aa2c0',
  INWELL: '#0d6efd',
  REPAIR: '#e8850c',
  SPECIAL: '#d33a3a',
};

interface Unit {
  id: string;
  serial: string;
  category: string;
  position: string;
  siteId: string | null;
  siteName: string | null;
  district: string | null;
  bucket: string | null;
  status: string;
  trips: number;
  tripLimit: number;
  overLimit: boolean;
}

export default function UnitsPanel({ me, onDone }: { me: any; onDone: () => void }) {
  const [units, setUnits] = useState<Unit[]>([]);
  const [cat, setCat] = useState('');
  const [search, setSearch] = useState('');
  const [onlyOver, setOnlyOver] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState('');

  const canMove = me?.role === 'ADMINISTRATOR' || me?.role === 'OPERATOR';
  const isAdmin = me?.role === 'ADMINISTRATOR';

  const load = useCallback(() => {
    setLoading(true);
    apiFetch('/units')
      .then(setUnits)
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const move = async (u: Unit, target: string) => {
    setBusyId(u.id);
    setErr('');
    try {
      await apiPost(`/units/${u.id}/move`, { target });
      load();
      onDone();
    } catch (e: any) {
      setErr(`${u.serial}: ${e.message}`);
    } finally {
      setBusyId('');
    }
  };

  // Смена инвентарного номера — только администратор
  const saveSerial = async (u: Unit, value: string) => {
    const next = value.trim();
    if (!next || next === u.serial) return;
    setBusyId(u.id);
    setErr('');
    try {
      await apiPatchJson(`/units/${u.id}/serial`, { serial: next });
      load();
    } catch (e: any) {
      setErr(`${u.serial}: ${e.message}`);
      load(); // вернуть прежнее значение в поле
    } finally {
      setBusyId('');
    }
  };

  const resetTrips = async (u: Unit) => {
    if (!confirm(`Сбросить счётчик рейсов для ${u.serial}? Используйте после обслуживания.`)) return;
    setBusyId(u.id);
    try {
      await apiPost(`/units/${u.id}/reset-trips`, {});
      load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusyId('');
    }
  };

  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return units.filter(
      (u) =>
        (!cat || u.category === cat) &&
        (!onlyOver || u.overLimit) &&
        (!s ||
          u.serial.toLowerCase().includes(s) ||
          (u.siteName || '').toLowerCase().includes(s) ||
          u.position.toLowerCase().includes(s)),
    );
  }, [units, cat, search, onlyOver]);

  const overCount = units.filter((u) => u.overLimit).length;

  return (
    <>
      <div className="card">
        <h3>🔧 Пакеры и АГРП — инвентарные номера</h3>
        <div className="muted" style={{ marginBottom: 12 }}>
          Каждая единица имеет инвентарный номер и счётчик рейсов (спусков в скважину). При
          достижении лимита требуется обслуживание — единица подсвечивается.
        </div>

        {overCount > 0 && (
          <div className="err-box" style={{ marginBottom: 12 }}>
            ⚠️ Достигнут лимит рейсов: <b>{overCount}</b> ед. — требуется обслуживание.
          </div>
        )}
        {err && <div className="msg-err">{err}</div>}

        <div className="toolbar">
          <input
            type="search"
            placeholder="Поиск (инв. номер, объект, тип)…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ minWidth: 220 }}
          />
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Все категории</option>
            <option value="PACKER">Пакеры</option>
            <option value="AGRP">АГРП</option>
          </select>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input type="checkbox" checked={onlyOver} onChange={(e) => setOnlyOver(e.target.checked)} />
            только с лимитом
          </label>
          <div className="grow" />
          <span className="muted" style={{ fontSize: 13 }}>
            Показано: {shown.length} из {units.length}
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Инв. номер</th>
                <th>Категория</th>
                <th>Тип</th>
                <th>Объект</th>
                <th>Локация</th>
                <th style={{ textAlign: 'right' }}>Рейсы</th>
                {canMove && <th>Перемещение</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((u) => {
                const inWell = u.bucket === 'INWELL';
                const atWellhead = u.bucket === 'WELLHEAD';
                const movable = !!u.siteId && (inWell || atWellhead);
                return (
                  <tr key={u.id} className={u.overLimit ? 'unit-over' : undefined}>
                    <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {isAdmin ? (
                        <input
                          className="serial-input"
                          defaultValue={u.serial}
                          key={u.id + u.serial}
                          disabled={busyId === u.id}
                          title="Изменить инвентарный номер (администратор)"
                          onBlur={(e) => saveSerial(u, e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                        />
                      ) : (
                        u.serial
                      )}
                    </td>
                    <td>{CAT_LABEL[u.category] || u.category}</td>
                    <td className="muted">{u.position}</td>
                    <td>
                      {u.siteName || '—'}
                      {u.district && <div className="muted" style={{ fontSize: 12 }}>{u.district}</div>}
                    </td>
                    <td>
                      {u.bucket ? (
                        <span>
                          <span className="idot" style={{ background: BUCKET_COLOR[u.bucket] }} />
                          {BUCKET_LABEL[u.bucket] || u.bucket}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <b className={u.overLimit ? 'trips-over' : undefined}>{u.trips}</b>
                      <span className="muted"> / {u.tripLimit || '—'}</span>
                      {u.overLimit && <div className="trips-badge">лимит</div>}
                    </td>
                    {canMove && (
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {movable ? (
                          <>
                            <button
                              className="btn ghost sm"
                              disabled={inWell || busyId === u.id}
                              title="Спуск в скважину (+1 рейс)"
                              onClick={() => move(u, 'INWELL')}
                            >
                              ⬇ в скважину
                            </button>{' '}
                            <button
                              className="btn ghost sm"
                              disabled={atWellhead || busyId === u.id}
                              title="Подъём на устье"
                              onClick={() => move(u, 'WELLHEAD')}
                            >
                              ⬆ на устье
                            </button>
                          </>
                        ) : (
                          <span className="muted" style={{ fontSize: 12 }}>
                            {u.siteId ? 'не на скважине' : 'нет объекта'}
                          </span>
                        )}
                        {isAdmin && u.trips > 0 && (
                          <>
                            {' '}
                            <button
                              className="link-btn"
                              disabled={busyId === u.id}
                              title="Сбросить счётчик рейсов после обслуживания"
                              onClick={() => resetTrips(u)}
                            >
                              ↺ сброс
                            </button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {!loading && shown.length === 0 && (
                <tr>
                  <td colSpan={canMove ? 7 : 6} className="muted" style={{ textAlign: 'center', padding: 20 }}>
                    Единиц не найдено
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {loading && <div className="muted" style={{ marginTop: 8 }}>Загрузка…</div>}
      </div>
    </>
  );
}
