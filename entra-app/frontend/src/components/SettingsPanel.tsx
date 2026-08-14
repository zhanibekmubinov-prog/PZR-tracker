'use client';
import { useEffect, useState } from 'react';
import { apiFetch, apiPatchJson } from '@/lib/apiClient';

const FIELDS = [
  { key: 'threshold.defectNkt', label: 'Брак НКТ — лимит', hint: 'Сколько бракованных труб допустимо до предупреждения' },
  { key: 'threshold.repairNkt', label: 'НКТ в ремонте — лимит', hint: '' },
  { key: 'threshold.repairPackers', label: 'Пакеры в ремонте — лимит', hint: '' },
  { key: 'threshold.repairAgrp', label: 'АГРП в ремонте — лимит', hint: '' },
];

// Лимиты рейсов (спусков в скважину) до обязательного обслуживания
const TRIP_FIELDS = [
  { key: 'tripLimit.PACKER', label: 'Пакеры — лимит рейсов' },
  { key: 'tripLimit.AGRP', label: 'АГРП — лимит рейсов' },
];
const ALL_FIELDS = [...FIELDS, ...TRIP_FIELDS];

export default function SettingsPanel({ onDone }: { onDone: () => void }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiFetch('/settings')
      .then((d) => {
        setValues(d);
        setLoaded(true);
      })
      .catch((e) => setErr(e.message));
  }, []);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const payload: Record<string, string> = {};
      for (const f of ALL_FIELDS) payload[f.key] = String(Math.max(0, Math.trunc(Number(values[f.key]) || 0)));
      await apiPatchJson('/settings', { settings: payload });
      setMsg({ ok: true, text: 'Настройки сохранены' });
      onDone();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (err) return <div className="err-box">Ошибка: {err}</div>;
  if (!loaded) return <div className="muted">Загрузка настроек…</div>;

  return (
    <div className="card">
      <h3>🔔 Пороги уведомлений</h3>
      <div className="muted" style={{ marginBottom: 14 }}>
        Если количество превысит порог, на дашборде появится предупреждение.
      </div>
      <div className="form-grid">
        {FIELDS.map((f) => (
          <div className="field" key={f.key}>
            <label>{f.label}</label>
            <input
              type="number"
              className="full"
              min={0}
              step={1}
              value={values[f.key] ?? ''}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      <h3 style={{ marginTop: 22 }}>♻️ Лимит рейсов (спусков в скважину)</h3>
      <div className="muted" style={{ marginBottom: 14 }}>
        При достижении лимита единица (по инвентарному номеру) помечается как требующая
        обслуживания, и на дашборде появляется предупреждение.
      </div>
      <div className="form-grid">
        {TRIP_FIELDS.map((f) => (
          <div className="field" key={f.key}>
            <label>{f.label}</label>
            <input
              type="number"
              className="full"
              min={0}
              step={1}
              value={values[f.key] ?? ''}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            />
          </div>
        ))}
      </div>

      <div className="toolbar">
        <button className="btn" disabled={busy} onClick={save}>
          {busy ? 'Сохранение…' : '💾 Сохранить настройки'}
        </button>
        {msg && <span className={msg.ok ? 'msg-ok' : 'msg-err'}>{msg.text}</span>}
      </div>
    </div>
  );
}
