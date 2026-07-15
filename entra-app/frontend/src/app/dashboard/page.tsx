'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMsal, useIsAuthenticated } from '@azure/msal-react';
import { InteractionRequiredAuthError } from '@azure/msal-browser';
import { getTokens } from '@/lib/token';
import { fetchGraphProfile } from '@/lib/graph';
import { apiLogin, ApiError } from '@/lib/api';
import { useIdleLogout } from '@/lib/useIdleLogout';
import { ALLOWED_DOMAIN, ACCESS_DENIED_MESSAGE, APP_NAME, loginRequest } from '@/authConfig';
import UsersTable from '@/components/UsersTable';
import LoginJournal from '@/components/LoginJournal';

const ROLE_LABEL: Record<string, string> = {
  ADMINISTRATOR: 'Администратор',
  OPERATOR: 'Оператор',
  VIEWER: 'Просмотр',
};

interface AppUser {
  id: string;
  name: string;
  email: string;
  jobTitle: string | null;
  department: string | null;
  photoBase64: string | null;
  role: 'ADMINISTRATOR' | 'OPERATOR' | 'VIEWER';
  status: string;
}

export default function Dashboard() {
  const { instance } = useMsal();
  const isAuthenticated = useIsAuthenticated();
  const router = useRouter();
  const [phase, setPhase] = useState<'loading' | 'denied' | 'ready' | 'error'>('loading');
  const [user, setUser] = useState<AppUser | null>(null);
  const [idToken, setIdToken] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const didInit = useRef(false);

  useIdleLogout(30);

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/');
      return;
    }
    if (didInit.current) return;
    didInit.current = true;

    (async () => {
      try {
        const { idToken, accessToken } = await getTokens(instance);
        const profile = await fetchGraphProfile(accessToken);

        // Проверка домена на стороне клиента (backend проверяет повторно)
        if (!profile.email.toLowerCase().endsWith('@' + ALLOWED_DOMAIN.toLowerCase())) {
          setPhase('denied');
          return;
        }

        const appUser = await apiLogin(idToken, profile);
        setUser(appUser);
        setIdToken(idToken);
        setPhase('ready');
      } catch (e: any) {
        if (e instanceof InteractionRequiredAuthError) {
          instance.acquireTokenRedirect(loginRequest);
          return;
        }
        if (e instanceof ApiError && e.status === 403) {
          setPhase('denied');
          return;
        }
        setErrMsg(e?.message || 'Ошибка входа');
        setPhase('error');
      }
    })();
  }, [isAuthenticated, instance, router]);

  const logout = () => instance.logoutRedirect().catch(() => {});

  if (phase === 'loading') return <div className="center muted">Вход и синхронизация профиля…</div>;

  if (phase === 'denied') {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <div className="logo-badge" style={{ background: 'var(--red)' }}>!</div>
          <h1>Доступ запрещён</h1>
          <div className="err-box" style={{ marginTop: 12 }}>{ACCESS_DENIED_MESSAGE}</div>
          <button className="ms-btn" onClick={logout}>Выйти и сменить учётную запись</button>
        </div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <h1>Ошибка</h1>
          <div className="err-box">{errMsg}</div>
          <button className="ms-btn" onClick={logout}>Выйти</button>
        </div>
      </div>
    );
  }

  const isAdmin = user!.role === 'ADMINISTRATOR';

  return (
    <>
      <header className="appbar">
        <h2>🛢️ {APP_NAME}</h2>
        <div className="spacer" />
        <div className="userchip">
          {user!.photoBase64 ? (
            <img className="avatar" src={user!.photoBase64} alt="" />
          ) : (
            <span className="avatar">{user!.name.slice(0, 1)}</span>
          )}
          <div style={{ lineHeight: 1.2 }}>
            <div style={{ fontWeight: 600 }}>{user!.name}</div>
            <span className="role-pill">{ROLE_LABEL[user!.role]}</span>
          </div>
          <button className="btn light" onClick={logout} style={{ marginLeft: 12 }}>
            Выйти
          </button>
        </div>
      </header>

      <main className="content">
        <div className="card">
          <h3>Профиль (синхронизирован из Microsoft 365)</h3>
          <div className="profile-grid">
            <b>ФИО</b><span>{user!.name}</span>
            <b>Почта</b><span>{user!.email}</span>
            <b>Должность</b><span>{user!.jobTitle || '—'}</span>
            <b>Подразделение</b><span>{user!.department || '—'}</span>
            <b>Роль</b><span>{ROLE_LABEL[user!.role]}</span>
          </div>
        </div>

        {isAdmin ? (
          <>
            <UsersTable idToken={idToken} currentUserId={user!.id} />
            <LoginJournal idToken={idToken} />
          </>
        ) : (
          <div className="card">
            <h3>Учёт оборудования</h3>
            <p className="muted">
              Раздел учёта (районы, объекты, остатки, перемещения, отчёты) будет подключён на
              следующем этапе. Ваша роль — <b>{ROLE_LABEL[user!.role]}</b>.
            </p>
          </div>
        )}
      </main>
    </>
  );
}
