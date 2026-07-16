import { API_URL } from '@/authConfig';

/**
 * Запрос к backend. В режиме разработки токен не передаётся
 * (backend принимает запрос через DEV_AUTH_EMAIL). При включённой
 * авторизации сюда позже будет добавляться токен MSAL.
 */
export async function apiFetch<T = any>(path: string): Promise<T> {
  const r = await fetch(`${API_URL}${path}`);
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error(body.message || `Ошибка запроса (${r.status})`);
  }
  return r.json();
}
