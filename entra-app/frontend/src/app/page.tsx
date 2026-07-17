'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useMsal, useIsAuthenticated } from '@azure/msal-react';
import { loginRequest, APP_NAME } from '@/authConfig';

const DEV_MODE = process.env.NEXT_PUBLIC_DEV_MODE === 'true';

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

  useEffect(() => {
    if (isAuthenticated) router.replace('/inventory');
  }, [isAuthenticated, router]);

  const signIn = () => instance.loginRedirect(loginRequest).catch((e) => console.error(e));

  return (
    <div className="login-wrap">
      <div className="login-card">
        <img src="/cis-logo.svg" alt="Caspian Integrated Services" className="login-logo" />
        <h1>{APP_NAME}</h1>
        <p className="app-desc">
          Корпоративная система учёта нефтепромыслового оборудования (НКТ, пакеры, АГРП)
          по месторождениям и районам. Вход только по корпоративной учётной записи Microsoft&nbsp;365.
        </p>
        <button className="ms-btn" onClick={signIn}>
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
        <div className="login-foot">Доступ разрешён только сотрудникам компании (домен @cis.kz).</div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return DEV_MODE ? <DevRedirect /> : <LoginInner />;
}
