'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMsal, useIsAuthenticated } from '@azure/msal-react';
import { loginRequest, ALLOWED_DOMAIN } from '@/authConfig';

const DEV_MODE = process.env.NEXT_PUBLIC_DEV_MODE === 'true';

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  );
}
function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function DevRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/inventory');
  }, [router]);
  return <div className="center muted">Загрузка приложения…</div>;
}

function LoginInner() {
  const { instance } = useMsal();
  const isAuthenticated = useIsAuthenticated();
  const router = useRouter();
  const [email, setEmail] = useState('');

  useEffect(() => {
    if (isAuthenticated) router.replace('/inventory');
  }, [isAuthenticated, router]);

  const signIn = () => {
    // Пароль вводится на стороне Microsoft — мы его не собираем.
    // Введённая почта передаётся как подсказка (login_hint).
    instance
      .loginRedirect({ ...loginRequest, loginHint: email.trim() || undefined })
      .catch((e) => console.error(e));
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    signIn();
  };

  return (
    <div className="login-wrap">
      <form className="login-glass" onSubmit={onSubmit}>
        <div className="login-avatar" aria-hidden>
          <UserIcon />
        </div>
        <img src="/cis-logo.svg" alt="Caspian Integrated Services" className="login-brand" />
        <h1>Учёт НКТ, АГРП, Пакер</h1>
        <p className="app-desc">
          Вход по корпоративной учётной записи Microsoft 365.
          <br />
          Доступ только для сотрудников&nbsp;@{ALLOWED_DOMAIN}.
        </p>

        <div className="login-field">
          <span className="fico" aria-hidden>
            <MailIcon />
          </span>
          <input
            type="email"
            autoComplete="username"
            placeholder="Корпоративная почта"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <button type="submit" className="login-submit">
          <span className="ms-logo" aria-hidden>
            <svg viewBox="0 0 21 21" width="20" height="20">
              <rect x="1" y="1" width="9" height="9" fill="#f25022" />
              <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
              <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
              <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
            </svg>
          </span>
          Войти через Microsoft
        </button>

        <div className="login-foot">Пароль вводится на защищённой странице Microsoft.</div>
      </form>
    </div>
  );
}

export default function HomePage() {
  return DEV_MODE ? <DevRedirect /> : <LoginInner />;
}
