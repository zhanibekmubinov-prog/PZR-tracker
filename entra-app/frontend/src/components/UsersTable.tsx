'use client';
import { useEffect, useState } from 'react';
import { apiGet, apiPatch } from '@/lib/api';

interface AppUser {
  id: string;
  name: string;
  email: string;
  jobTitle: string | null;
  department: string | null;
  photoBase64: string | null;
  role: 'ADMINISTRATOR' | 'OPERATOR' | 'VIEWER';
  status: string;
  lastLoginAt: string | null;
}

const ROLE_LABEL: Record<string, string> = {
  ADMINISTRATOR: 'Администратор',
  OPERATOR: 'Оператор',
  VIEWER: 'Просмотр',
};

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();
}
function dt(s: string | null) {
  return s ? new Date(s).toLocaleString('ru-RU') : '—';
}

export default function UsersTable({ idToken, currentUserId }: { idToken: string; currentUserId: string }) {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [err, setErr] = useState('');

  const load = () => apiGet('/users', idToken).then(setUsers).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeRole = async (id: string, role: string) => {
    try {
      await apiPatch(`/users/${id}`, idToken, { role });
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  const toggleStatus = async (u: AppUser) => {
    try {
      await apiPatch(`/users/${u.id}`, idToken, { status: u.status === 'active' ? 'disabled' : 'active' });
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="card">
      <h3>👥 Пользователи</h3>
      {err && <div className="err-box">{err}</div>}
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Фото</th>
              <th>ФИО</th>
              <th>Должность</th>
              <th>Подразделение</th>
              <th>Почта</th>
              <th>Роль</th>
              <th>Последний вход</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  {u.photoBase64 ? (
                    <img className="tbl-avatar" src={u.photoBase64} alt="" />
                  ) : (
                    <span className="tbl-avatar">{initials(u.name)}</span>
                  )}
                </td>
                <td>{u.name}{u.id === currentUserId ? ' (вы)' : ''}</td>
                <td>{u.jobTitle || '—'}</td>
                <td>{u.department || '—'}</td>
                <td>{u.email}</td>
                <td>
                  <select
                    value={u.role}
                    disabled={u.id === currentUserId}
                    onChange={(e) => changeRole(u.id, e.target.value)}
                  >
                    <option value="ADMINISTRATOR">Администратор</option>
                    <option value="OPERATOR">Оператор</option>
                    <option value="VIEWER">Просмотр</option>
                  </select>
                </td>
                <td>{dt(u.lastLoginAt)}</td>
                <td>
                  <button
                    className="btn light"
                    style={{ color: u.status === 'active' ? 'var(--green)' : 'var(--red)', background: '#f1f5f9' }}
                    disabled={u.id === currentUserId}
                    onClick={() => toggleStatus(u)}
                  >
                    {u.status === 'active' ? 'Активен' : 'Отключён'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>
        Роль и статус может менять только администратор. Себе изменить нельзя.
      </div>
    </div>
  );
}
