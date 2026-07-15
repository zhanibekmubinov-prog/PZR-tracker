'use client';
import { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';

interface LogRow {
  id: string;
  email: string;
  success: boolean;
  reason: string | null;
  ip: string | null;
  browser: string | null;
  device: string | null;
  createdAt: string;
}

export default function LoginJournal({ idToken }: { idToken: string }) {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiGet('/login-logs', idToken).then(setRows).catch((e) => setErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="card">
      <h3>📒 Журнал входов</h3>
      {err && <div className="err-box">{err}</div>}
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Дата и время</th>
              <th>Пользователь</th>
              <th>Результат</th>
              <th>IP</th>
              <th>Устройство</th>
              <th>Браузер</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{new Date(r.createdAt).toLocaleString('ru-RU')}</td>
                <td>{r.email}</td>
                <td className={r.success ? 'status-ok' : 'status-no'}>
                  {r.success ? 'Успешно' : `Отказ${r.reason ? ': ' + r.reason : ''}`}
                </td>
                <td>{r.ip || '—'}</td>
                <td>{r.device || '—'}</td>
                <td>{r.browser || '—'}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 20 }}>
                  Записей пока нет
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
