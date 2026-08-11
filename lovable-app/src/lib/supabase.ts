import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const ALLOWED_DOMAIN = (import.meta.env.VITE_ALLOWED_DOMAIN as string) || 'cis.kz';
export const APP_NAME = 'Учёт НКТ, АГРП, Пакер';
export const ACCESS_DENIED_MESSAGE =
  'У вас нет доступа к данной системе. Используйте корпоративную учетную запись компании.';

/** Заданы ли настройки подключения (иначе приложение покажет подсказку). */
export const isConfigured = (() => {
  if (!url || !anonKey) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !/[<>]/.test(url);
  } catch {
    return false;
  }
})();

if (!isConfigured) {
  console.error('Не заданы (или неверны) VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY — см. .env.example');
}

// Если настройки не заданы, используем формально корректный адрес-заглушку,
// чтобы приложение не падало с пустым экраном, а показало подсказку.
export const supabase = createClient(isConfigured ? url : 'https://placeholder.supabase.co', anonKey || 'placeholder', {
  auth: {
    persistSession: true, // вход сохраняется между перезапусками браузера
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

/** Вход через корпоративный Microsoft 365 (Entra ID). */
export function signInWithMicrosoft(loginHint?: string) {
  return supabase.auth.signInWithOAuth({
    provider: 'azure',
    options: {
      scopes: 'openid profile email',
      redirectTo: window.location.origin,
      queryParams: loginHint ? { login_hint: loginHint } : undefined,
    },
  });
}

export function signOut() {
  return supabase.auth.signOut();
}
