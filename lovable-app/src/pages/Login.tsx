import { useState } from 'react';
import { ALLOWED_DOMAIN, signInWithMicrosoft } from '@/lib/supabase';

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

export default function Login() {
  const [email, setEmail] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const signIn = async () => {
    const mail = email.trim();
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setErr('Проверьте адрес почты');
      return;
    }
    if (mail && !mail.toLowerCase().endsWith('@' + ALLOWED_DOMAIN.toLowerCase())) {
      setErr(`Используйте корпоративную почту @${ALLOWED_DOMAIN}`);
      return;
    }
    setErr('');
    setBusy(true);
    const { error } = await signInWithMicrosoft(mail || undefined);
    if (error) {
      setErr(error.message || 'Не удалось перейти к входу Microsoft');
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <form
        className="login-glass"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          signIn();
        }}
      >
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
            autoFocus
            onChange={(e) => {
              setEmail(e.target.value);
              setErr('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                signIn();
              }
            }}
          />
        </div>

        {err && <div className="err-box">{err}</div>}

        <button type="submit" className="login-submit" disabled={busy}>
          <span className="ms-logo" aria-hidden>
            <svg viewBox="0 0 21 21" width="20" height="20">
              <rect x="1" y="1" width="9" height="9" fill="#f25022" />
              <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
              <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
              <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
            </svg>
          </span>
          {busy ? 'Переход к Microsoft…' : 'Войти'}
        </button>

        <div className="login-foot">
          Нажмите <b>Enter</b> или кнопку «Войти» — пароль вводится на защищённой странице Microsoft.
        </div>
      </form>
    </div>
  );
}
