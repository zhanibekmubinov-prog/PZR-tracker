import { API_URL } from '@/authConfig';

type FetchOpts = { method?: string; body?: unknown };

/**
 * Запрос к backend. В режиме разработки токен не передаётся
 * (backend принимает запрос через DEV_AUTH_EMAIL). При включённой
 * авторизации сюда позже будет добавляться токен MSAL.
 */
export async function apiFetch<T = any>(path: string, opts: FetchOpts = {}): Promise<T> {
  const init: RequestInit = { method: opts.method || 'GET' };
  if (opts.body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(opts.body);
  }
  const r = await fetch(`${API_URL}${path}`, init);
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error(body.message || `Ошибка запроса (${r.status})`);
  }
  return r.json();
}

/** Удобные обёртки. */
export const apiPost = <T = any>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: 'POST', body });
export const apiPatchJson = <T = any>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: 'PATCH', body });
