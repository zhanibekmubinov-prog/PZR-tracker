import { API_URL } from '@/authConfig';
import { GraphProfile } from './graph';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function handle(r: Response) {
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new ApiError(r.status, body.message || `Ошибка запроса (${r.status})`);
  }
  return r.json();
}

/** Первый вход / синхронизация профиля. Возвращает пользователя приложения с ролью. */
export function apiLogin(idToken: string, profile: GraphProfile) {
  return fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ profile }),
  }).then(handle);
}

export function apiGet(path: string, idToken: string) {
  return fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  }).then(handle);
}

export function apiPatch(path: string, idToken: string, body: unknown) {
  return fetch(`${API_URL}${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  }).then(handle);
}
