'use client';
import { useEffect, useState } from 'react';
import { apiFetch, apiPost } from '@/lib/apiClient';

const fmt = (n: number) => (n || 0).toLocaleString('ru-RU');
const CAT_LABEL: Record<string, string> = { NKT: 'НКТ', PACKER: 'Пакеры', AGRP: 'АГРП' };
const BUCKET_LABEL: Record<string, string> = {
  BASE: 'На базе',
  FIELD: 'На месторождении',
  WELLHEAD: 'В устье',
  INWELL: 'В скважине',
  REPAIR: 'В ремонте',
  SPECIAL: 'Брак',
};
const TYPE_META: Record<string, { label: string; cls: string }> = {
  INITIAL: { label: 'Первичный ввод', cls: 'initial' },
  IMPORT: { label: 'Импорт', cls: 'initial' },
  MOVE: { label: 'Перемещение', cls: 'move' },
  ADJUST: { label: 'Корректировка', cls: 'adjust' },
  INVENTORY: { label: 'Инвентаризация', cls: 'adjust' },
  WRITEOFF: { label: 'Списание', cls: 'writeoff' },
  REVERSAL: { label: 'Откат', cls: 'reversal' },
};

const loc = (site: string | null, bucket: string | null) =>
  site ? `${site}${bucket ? ` · ${BUCKET_LABEL[bucket] || bucket}` : ''}` : '—';

type Me = { role?: string; email?: string } | null;

export default function JournalPanel({
  me,
  onDone,
}: {
  me: Me;
  onDone: () => void;
}) {
  // Кто может откатывать: админ — любую операцию, оператор — только свои.
  const canReverseAny = me?.role === 'ADMINISTRATOR' || me?.role === 'OPERATOR';
  const canReverseRow = (o: any) =>
    me?.role === 'ADMINISTRATOR' || (me?.role === 'OPERATOR' && o.userEmail === me?.email);
  const [rows, setRows] = useState<any[]>([]);
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [siteId, setSiteId] = useState('');
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const load = () => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (category) qs.set('category', category);
    if (siteId) qs.set('siteId', siteId);
    if (type) qs.set('type', type);
    qs.set('take', '500');
    apiFetch(`/operations?${qs.toString()}`)
      .then((d) => setRows(d))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    apiFetch('/operations/form-data').then((d) => setSites(d.sites)).catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, category, siteId, type]);

  const reverse = async (id: string) => {
    if (!confirm('Откатить эту операцию? Остатки будут возвращены к предыдущему состоянию.')) return;
    try {
      await apiPost(`/operations/${id}/reverse`, {});
      load();
      onDone();
    } catch (e: any) {
      alert('Не удалось откатить: ' + e.message);
    }
  };

  const exportCsv = () => {
    const head = ['Дата', 'Пользователь', 'Тип', 'Категория', 'Позиция', 'Откуда', 'Куда', 'Кол-во', 'Комментарий'];
    const lines = rows.map((o) =>
      [
        new Date(o.createdAt).toLocaleString('ru-RU'),
        o.userEmail || '',
        (TYPE_META[o.type]?.label || o.type),
        CAT_LABEL[o.category] || o.category,
        o.position,
        loc(o.fromSite, o.fromBucket),
        loc(o.toSite, o.toBucket),
        o.quantity,
        (o.comment || '').replace(/"/g, '""'),
      ]
        .map((v) => `"${String(v)}"`)
        .join(';'),
    );
    const csv = '﻿' + [head.join(';'), ...lines].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'журнал-операций.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (err) return <div className="err-box">Ошибка: {err}</div>;

  return (
    <div className="card">
      <h3>📒 Журнал операций</h3>
      <div className="muted" style={{ marginBottom: 12 }}>
        Полная история изменений. Записи не редактируются; неверную операцию можно откатить.
      </div>

      <div className="toolbar">
        <input
          type="search"
          placeholder="Поиск (позиция, комментарий, пользователь)…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 240 }}
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Все категории</option>
          <option value="NKT">НКТ</option>
          <option value="PACKER">Пакеры</option>
          <option value="AGRP">АГРП</option>
        </select>
        <select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
          <option value="">Все объекты</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Все типы</option>
          {Object.entries(TYPE_META).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
        <div className="grow" />
        <button className="btn ghost sm" onClick={exportCsv} disabled={!rows.length}>
          📄 Экспорт CSV
        </button>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Дата и время</th>
              <th>Пользователь</th>
              <th>Тип</th>
              <th>Позиция</th>
              <th>Откуда</th>
              <th>Куда</th>
              <th style={{ textAlign: 'right' }}>Кол-во</th>
              <th>Комментарий</th>
              {canReverseAny && <th></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => {
              const m = TYPE_META[o.type] || { label: o.type, cls: 'move' };
              return (
                <tr key={o.id} style={o.reversed ? { opacity: 0.55 } : undefined}>
                  <td className="muted" style={{ whiteSpace: 'nowrap' }}>
                    {new Date(o.createdAt).toLocaleString('ru-RU')}
                  </td>
                  <td className="muted">{o.userEmail}</td>
                  <td><span className={`tag ${m.cls}`}>{m.label}</span></td>
                  <td>
                    <span className="muted" style={{ fontSize: 12 }}>{CAT_LABEL[o.category]}</span>
                    <br />
                    {o.position}
                  </td>
                  <td className="muted">{loc(o.fromSite, o.fromBucket)}</td>
                  <td className="muted">{loc(o.toSite, o.toBucket)}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(o.quantity)}</td>
                  <td className="muted">{o.comment || ''}</td>
                  {canReverseAny && (
                    <td>
                      {o.reversed ? (
                        <span className="muted" style={{ fontSize: 12 }}>откачено</span>
                      ) : o.type === 'REVERSAL' ? (
                        ''
                      ) : canReverseRow(o) ? (
                        <button className="link-btn" onClick={() => reverse(o.id)}>
                          ↩ откатить
                        </button>
                      ) : (
                        ''
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={canReverseAny ? 9 : 8} className="muted" style={{ textAlign: 'center', padding: 20 }}>
                  Операций не найдено
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
