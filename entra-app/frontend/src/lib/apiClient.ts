import { API_URL } from '@/authConfig';

type FetchOpts = { method?: string; body?: unknown };

/**
 * Поставщик токена MSAL. Устанавливается после входа (см. AuthGate).
 * В режиме разработки не задаётся — тогда backend принимает запрос
 * через DEV_AUTH_EMAIL.
 */
let tokenProvider: (() => Promise<string>) | null = null;
export function setApiTokenProvider(fn: (() => Promise<string>) | null) {
  tokenProvider = fn;
}

/**
 * Запрос к backend. Если задан поставщик токена (боевой режим),
 * к каждому запросу добавляется Authorization: Bearer <ID-токен>.
 */
export async function apiFetch<T = any>(path: string, opts: FetchOpts = {}): Promise<T> {
  const init: RequestInit = { method: opts.method || 'GET' };
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(opts.body);
  }
  if (tokenProvider) {
    headers['Authorization'] = `Bearer ${await tokenProvider()}`;
  }
  init.headers = headers;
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
