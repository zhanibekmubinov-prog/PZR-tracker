'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMsal, useIsAuthenticated } from '@azure/msal-react';
import { InteractionRequiredAuthError } from '@azure/msal-browser';
import { getTokens } from '@/lib/token';
import { fetchGraphProfile } from '@/lib/graph';
import { apiLogin, ApiError } from '@/lib/api';
import { setApiTokenProvider } from '@/lib/apiClient';
import { useIdleLogout } from '@/lib/useIdleLogout';
import { ALLOWED_DOMAIN, ACCESS_DENIED_MESSAGE, loginRequest } from '@/authConfig';

const DEV_MODE = process.env.NEXT_PUBLIC_DEV_MODE === 'true';

/**
 * Защита раздела приложения. В боевом режиме требует вход через Microsoft:
 * получает токен, синхронизирует профиль (первый вход регистрирует пользователя),
 * прикрепляет токен ко всем запросам apiClient. Неавторизованных отправляет на вход.
 * В режиме разработки просто пропускает (backend работает через DEV_AUTH_EMAIL).
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  if (DEV_MODE) return <>{children}</>;
  return <Gate>{children}</Gate>;
}

function Gate({ children }: { children: React.ReactNode }) {
  const { instance } = useMsal();
  const isAuthenticated = useIsAuthenticated();
  const router = useRouter();
  const [phase, setPhase] = useState<'loading' | 'denied' | 'ready' | 'error'>('loading');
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

        if (!profile.email.toLowerCase().endsWith('@' + ALLOWED_DOMAIN.toLowerCase())) {
          setPhase('denied');
          return;
        }

        // Регистрация/синхронизация пользователя в БД (первый вход → администратор)
        await apiLogin(idToken, profile);

        // С этого момента все запросы apiClient идут с токеном
        setApiTokenProvider(async () => (await getTokens(instance)).idToken);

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

  if (phase === 'loading') return <div className="center muted">Вход и синхронизация профиля…</div>;

  if (phase === 'denied') {
    return (
      <div className="login-wrap">
        <div className="login-glass" style={{ paddingTop: 40 }}>
          <div className="login-avatar" style={{ background: 'linear-gradient(160deg,#c0392b,#7d1f16)' }} aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M15 9l-6 6M9 9l6 6" />
            </svg>
          </div>
          <h1>Доступ запрещён</h1>
          <p className="app-desc">{ACCESS_DENIED_MESSAGE}</p>
          <button className="login-submit" onClick={() => instance.logoutRedirect().catch(() => {})}>
            Выйти
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="login-wrap">
        <div className="login-glass" style={{ paddingTop: 40 }}>
          <h1>Ошибка входа</h1>
          <p className="app-desc">{errMsg}</p>
          <button className="login-submit" onClick={() => instance.logoutRedirect().catch(() => {})}>
            Выйти
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
