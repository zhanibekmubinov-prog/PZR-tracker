/**
 * Слой совместимости: те же apiFetch / apiPost / apiPatchJson, что использовал
 * интерфейс при работе с backend NestJS, но запросы идут напрямую в Supabase
 * (функции PostgreSQL из supabase/03-functions.sql и обычные выборки).
 *
 * Благодаря этому экраны приложения переносятся без изменений.
 */
import { supabase } from './supabase';

type FetchOpts = { method?: string; body?: unknown };

function fail(error: { message?: string } | null, fallback = 'Ошибка запроса'): never {
  // Сообщения из RAISE EXCEPTION в SQL приходят как есть — показываем пользователю
  throw new Error(error?.message || fallback);
}

async function rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {});
  if (error) fail(error);
  return data as T;
}

/** Разбор пути вида /operations/stock/abc?take=5 */
function parse(path: string) {
  const [p, qs] = path.split('?');
  const parts = p.replace(/^\/+/, '').split('/');
  const query = new URLSearchParams(qs || '');
  return { parts, query };
}

export async function apiFetch<T = any>(path: string, opts: FetchOpts = {}): Promise<T> {
  const method = (opts.method || 'GET').toUpperCase();
  const { parts, query } = parse(path);
  const body: any = opts.body ?? {};
  const [head, a, b] = parts;

  // ---------- Пользователь и профиль ----------
  if (head === 'auth' && a === 'me') {
    if (method === 'PATCH') return rpc('update_my_job_title', { p_job_title: body.jobTitle ?? null });
    return rpc('me');
  }

  // ---------- Дашборд, объекты, номенклатура ----------
  if (head === 'dashboard') return rpc('dashboard');

  if (head === 'sites') {
    if (method === 'GET' && !a) return rpc('sites_grouped');
    if (method === 'GET' && a) return rpc('site_detail', { p_site: a });
    if (method === 'POST')
      return rpc('create_site', { p_name: body.name, p_type: body.type ?? 'WELL', p_district: body.district ?? null });
    if (method === 'PATCH')
      return rpc('site_update', {
        p_site: a,
        p_name: body.name ?? null,
        p_type: body.type ?? null,
        p_district: body.district ?? null,
      });
    if (method === 'DELETE') return rpc('site_delete', { p_site: a });
  }

  if (head === 'districts') {
    const { data, error } = await supabase.from('District').select('id,name').order('name');
    if (error) fail(error);
    return data as T;
  }

  if (head === 'positions') {
    if (a && b === 'card') return rpc('position_card', { p_position: a });
    return rpc('positions_list');
  }

  if (head === 'report' && a === 'objects') return rpc('report_objects');

  // ---------- Операции ----------
  if (head === 'operations') {
    if (method === 'GET' && !a)
      return rpc('operations_journal', {
        p_type: query.get('type') || null,
        p_category: query.get('category') || null,
        p_site: query.get('siteId') || null,
        p_search: query.get('search') || null,
        p_take: Number(query.get('take')) || 300,
      });
    if (a === 'form-data') return rpc('form_data');
    if (a === 'stock' && b) return rpc('stock_of', { p_position: b });
    if (method === 'POST' && a === 'move')
      return rpc('op_move', {
        p_position: body.positionId,
        p_from_site: body.fromSiteId,
        p_to_site: body.toSiteId,
        p_quantity: body.quantity,
        p_comment: body.comment ?? null,
      });
    if (method === 'POST' && a === 'well-transfer')
      return rpc('op_well_transfer', {
        p_site: body.siteId,
        p_position: body.positionId,
        p_direction: body.direction,
        p_quantity: body.quantity,
        p_comment: body.comment ?? null,
      });
    if (method === 'POST' && a === 'writeoff')
      return rpc('op_writeoff', {
        p_position: body.positionId,
        p_site: body.siteId,
        p_bucket: body.bucket,
        p_quantity: body.quantity,
        p_comment: body.comment ?? '',
      });
    if (method === 'POST' && a === 'adjust')
      return rpc('op_adjust', {
        p_position: body.positionId,
        p_site: body.siteId,
        p_bucket: body.bucket,
        p_new_quantity: body.newQuantity,
        p_comment: body.comment ?? null,
      });
    if (method === 'POST' && a === 'initial')
      return rpc('op_add_equipment', {
        p_site: body.siteId,
        p_bucket: body.bucket,
        p_quantity: body.quantity,
        p_position: body.positionId ?? null,
        p_category: body.newPosition?.category ?? null,
        p_display_name: body.newPosition?.displayName ?? null,
        p_size: body.newPosition?.size ?? null,
        p_thread: body.newPosition?.thread ?? null,
        p_comment: body.comment ?? null,
      });
    if (method === 'POST' && a === 'site')
      return rpc('create_site', { p_name: body.name, p_type: body.type ?? 'WELL', p_district: body.districtId ?? null });
    if (method === 'POST' && b === 'reverse') return rpc('op_reverse', { p_operation: a });
  }

  // ---------- Единицы с инвентарными номерами ----------
  if (head === 'units') {
    if (method === 'GET' && !a) {
      const list = await rpc<any[]>('units_list');
      const cat = query.get('category');
      return (cat ? list.filter((u) => u.category === cat) : list) as T;
    }
    if (a === 'over-limit') {
      const list = await rpc<any[]>('units_list');
      return list.filter((u) => u.overLimit) as T;
    }
    if (method === 'POST' && b === 'move') return rpc('unit_move', { p_unit: a, p_target: body.target });
    if (method === 'POST' && b === 'reset-trips') return rpc('unit_reset_trips', { p_unit: a });
  }

  // ---------- Пользователи ----------
  if (head === 'users') {
    if (method === 'GET') {
      const { data, error } = await supabase.from('User').select('*').order('name');
      if (error) fail(error);
      return data as T;
    }
    if (method === 'PATCH')
      return rpc('user_update', {
        p_user: a,
        p_role: body.role ?? null,
        p_status: body.status ?? null,
        p_job_title: body.jobTitle ?? null,
      });
  }

  if (head === 'login-logs') {
    const { data, error } = await supabase
      .from('LoginLog')
      .select('*')
      .order('createdAt', { ascending: false })
      .limit(200);
    if (error) fail(error);
    return data as T;
  }

  // ---------- Настройки ----------
  if (head === 'settings') {
    if (method === 'PATCH') return rpc('settings_update', { p_settings: body.settings ?? body });
    return rpc('settings_get');
  }

  // ---------- Обращения (баги/жалобы) ----------
  if (head === 'tickets') {
    if (method === 'POST' && a === 'mark-read') return rpc('tickets_mark_read');
    if (method === 'POST' && !a) return rpc('ticket_create', { p_type: body.type, p_message: body.message });
    if (a === 'summary') return rpc('tickets_summary');
    if (method === 'PATCH' && a) {
      const patch: any = { status: body.status };
      if (body.status === 'RESOLVED') patch.resolvedAt = new Date().toISOString();
      else patch.resolvedAt = null;
      const { data, error } = await supabase.from('Ticket').update(patch).eq('id', a).select().single();
      if (error) fail(error);
      return data as T;
    }
    const { data, error } = await supabase
      .from('Ticket')
      .select('*')
      .order('createdAt', { ascending: false })
      .limit(200);
    if (error) fail(error);
    return data as T;
  }

  throw new Error(`Неизвестный запрос: ${method} ${path}`);
}

export const apiPost = <T = any>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'POST', body });
export const apiPatchJson = <T = any>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'PATCH', body });

/** В версии на Supabase токен подставляет сам клиент — заглушка для совместимости. */
export function setApiTokenProvider(_fn: (() => Promise<string>) | null) {}
