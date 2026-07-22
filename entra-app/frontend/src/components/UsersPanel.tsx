'use client';
import { useEffect, useState } from 'react';
import { apiFetch, apiPatchJson } from '@/lib/apiClient';

interface AppUser {
  id: string;
  name: string;
  email: string;
  jobTitle: string | null;
  department: string | null;
  role: 'ADMINISTRATOR' | 'OPERATOR' | 'VIEWER';
  status: string;
  lastLoginAt: string | null;
}

const dt = (s: string | null) => (s ? new Date(s).toLocaleString('ru-RU') : '—');
const initials = (name: string) =>
  name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();

export default function UsersPanel() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [meId, setMeId] = useState('');
  const [err, setErr] = useState('');

  const load = () => apiFetch('/users').then(setUsers).catch((e) => setErr(e.message));

  useEffect(() => {
    apiFetch('/auth/me').then((u) => setMeId(u.id)).catch(() => {});
    load();
    apiFetch('/login-logs').then(setLogs).catch(() => {});
  }, []);

  const changeRole = async (id: string, role: string) => {
    try {
      await apiPatchJson(`/users/${id}`, { role });
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  const toggleStatus = async (u: AppUser) => {
    try {
      await apiPatchJson(`/users/${u.id}`, { status: u.status === 'active' ? 'disabled' : 'active' });
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  const saveJob = async (u: AppUser, value: string) => {
    const next = value.trim();
    if (next === (u.jobTitle || '')) return;
    try {
      await apiPatchJson(`/users/${u.id}`, { jobTitle: next });
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <>
      <div className="card">
        <h3>👥 Пользователи и роли</h3>
        <div className="muted" style={{ marginBottom: 12 }}>
          Управление доступом. Роль и статус меняет только администратор; себе изменить нельзя.
          Пользователи появляются автоматически при первом входе через Microsoft.
        </div>
        {err && <div className="err-box">{err}</div>}
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th></th>
                <th>ФИО</th>
                <th>Должность</th>
                <th>Почта</th>
                <th>Роль</th>
                <th>Посл. вход</th>
                <th>Статус</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><span className="tbl-avatar">{initials(u.name)}</span></td>
                  <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {u.name}{u.id === meId ? ' (вы)' : ''}
                  </td>
                  <td>
                    <input
                      className="job-input"
                      defaultValue={u.jobTitle || ''}
                      placeholder="—"
                      key={u.id + (u.jobTitle || '')}
                      onBlur={(e) => saveJob(u, e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    />
                  </td>
                  <td className="muted">{u.email}</td>
                  <td>
                    <select value={u.role} disabled={u.id === meId} onChange={(e) => changeRole(u.id, e.target.value)}>
                      <option value="ADMINISTRATOR">Администратор</option>
                      <option value="OPERATOR">Оператор</option>
                      <option value="VIEWER">Просмотр</option>
                    </select>
                  </td>
                  <td className="muted" style={{ whiteSpace: 'nowrap' }}>{dt(u.lastLoginAt)}</td>
                  <td>
                    <button
                      className="btn ghost sm"
                      style={{ color: u.status === 'active' ? 'var(--green)' : 'var(--red)' }}
                      disabled={u.id === meId}
                      onClick={() => toggleStatus(u)}
                    >
                      {u.status === 'active' ? 'Активен' : 'Отключён'}
                    </button>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 16 }}>Пользователей пока нет</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3>Права ролей</h3>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr><th>Действие</th><th>Админ.</th><th>Оператор</th><th>Просмотр</th></tr>
            </thead>
            <tbody>
              <tr><td>Просмотр данных и отчётов</td><td>✅</td><td>✅</td><td>✅</td></tr>
              <tr><td>Перемещение, спуск/подъём, корректировки</td><td>✅</td><td>✅</td><td>—</td></tr>
              <tr><td>Откат операций</td><td>✅</td><td>—</td><td>—</td></tr>
              <tr><td>Настройки, управление пользователями</td><td>✅</td><td>—</td><td>—</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      {logs.length > 0 && (
        <div className="card">
          <h3>Журнал входов</h3>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr><th>Дата</th><th>Почта</th><th>Результат</th><th>Причина</th></tr>
              </thead>
              <tbody>
                {logs.slice(0, 50).map((l) => (
                  <tr key={l.id}>
                    <td className="muted" style={{ whiteSpace: 'nowrap' }}>{dt(l.createdAt)}</td>
                    <td>{l.email}</td>
                    <td className={l.success ? 'status-ok' : 'status-no'}>{l.success ? 'Успех' : 'Отказ'}</td>
                    <td className="muted">{l.reason || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
