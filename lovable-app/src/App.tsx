import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, signOut, isConfigured, ACCESS_DENIED_MESSAGE, ALLOWED_DOMAIN } from '@/lib/supabase';
import { I18nProvider } from '@/lib/i18n';
import { apiFetch } from '@/lib/apiClient';
import Login from '@/pages/Login';
import Inventory from '@/pages/Inventory';

/**
 * Оболочка приложения: следит за сессией Supabase.
 * Пока не вошли — показывает экран входа; после входа проверяет, что профиль
 * пользователя создан (это делает триггер в базе) и что домен корпоративный.
 */
export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<'loading' | 'anon' | 'ready' | 'denied' | 'error'>('loading');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setPhase(data.session ? 'loading' : 'anon');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setPhase(s ? 'loading' : 'anon');
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Проверка профиля и роли после входа
  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    const email = (session.user.email || '').toLowerCase();
    if (email && !email.endsWith('@' + ALLOWED_DOMAIN.toLowerCase())) {
      setPhase('denied');
      return;
    }

    const check = async (attempt = 0) => {
      try {
        const me = await apiFetch('/auth/me');
        if (cancelled) return;
        if (!me) {
          // Профиль создаётся триггером — при первом входе может появиться с задержкой
          if (attempt < 5) {
            setTimeout(() => check(attempt + 1), 1200);
            return;
          }
          setPhase('denied');
          return;
        }
        if (me.status !== 'active') {
          setPhase('denied');
          return;
        }
        setPhase('ready');
      } catch (e: any) {
        if (cancelled) return;
        setErrMsg(e?.message || 'Ошибка входа');
        setPhase('error');
      }
    };
    check();
    return () => {
      cancelled = true;
    };
  }, [session]);

  // Подключение к Supabase не настроено — показываем понятную подсказку
  if (!isConfigured)
    return (
      <div className="login-wrap">
        <div className="login-glass" style={{ paddingTop: 40, maxWidth: 520 }}>
          <h1>Нужно подключить Supabase</h1>
          <p className="app-desc">
            Не заданы переменные окружения. Укажите их (Lovable → Project Settings, либо файл
            <b> .env</b> локально):
          </p>
          <div className="err-box" style={{ textAlign: 'left', fontFamily: 'monospace', fontSize: 12.5 }}>
            VITE_SUPABASE_URL=https://ваш-проект.supabase.co
            <br />
            VITE_SUPABASE_ANON_KEY=анонимный ключ (anon public)
          </div>
          <div className="login-foot">Значения находятся в Supabase → Project Settings → API.</div>
        </div>
      </div>
    );

  if (phase === 'loading') return <div className="center muted">Вход и синхронизация профиля…</div>;
  if (phase === 'anon') return <Login />;

  if (phase === 'denied' || phase === 'error') {
    const isDenied = phase === 'denied';
    return (
      <div className="login-wrap">
        <div className="login-glass" style={{ paddingTop: 40 }}>
          <div className="login-avatar" style={{ background: 'linear-gradient(160deg,#c0392b,#7d1f16)' }} aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M15 9l-6 6M9 9l6 6" />
            </svg>
          </div>
          <h1>{isDenied ? 'Доступ запрещён' : 'Ошибка входа'}</h1>
          <p className="app-desc">{isDenied ? ACCESS_DENIED_MESSAGE : errMsg}</p>
          <button className="login-submit" onClick={() => signOut()}>
            Выйти
          </button>
        </div>
      </div>
    );
  }

  return (
    <I18nProvider>
      <Inventory />
    </I18nProvider>
  );
}
