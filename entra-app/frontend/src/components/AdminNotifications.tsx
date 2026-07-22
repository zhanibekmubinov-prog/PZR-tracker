'use client';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch, apiPost, apiPatchJson } from '@/lib/apiClient';

interface Ticket {
  id: string;
  type: 'BUG' | 'COMPLAINT';
  message: string;
  status: 'OPEN' | 'RESOLVED';
  readByAdmin: boolean;
  userName: string | null;
  userEmail: string;
  createdAt: string;
}

const TYPE_LABEL: Record<string, string> = { BUG: '🐞 Ошибка', COMPLAINT: '📣 Жалоба' };
const dt = (s: string) => new Date(s).toLocaleString('ru-RU');

/** Колокольчик уведомлений администратора: жалобы и баги от пользователей. */
export default function AdminNotifications() {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(false);

  const loadSummary = useCallback(() => {
    apiFetch('/tickets/summary').then((s) => setUnread(s.unread || 0)).catch(() => {});
  }, []);

  useEffect(() => {
    loadSummary();
    const id = setInterval(loadSummary, 30000); // опрос раз в 30 сек
    return () => clearInterval(id);
  }, [loadSummary]);

  const openPanel = async () => {
    setOpen(true);
    setLoading(true);
    try {
      const list = await apiFetch('/tickets');
      setTickets(list);
      // отметить прочитанными
      if (unread > 0) {
        await apiPost('/tickets/mark-read');
        setUnread(0);
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  const resolve = async (t: Ticket) => {
    const next = t.status === 'RESOLVED' ? 'OPEN' : 'RESOLVED';
    try {
      await apiPatchJson(`/tickets/${t.id}`, { status: next });
      setTickets((ts) => ts.map((x) => (x.id === t.id ? { ...x, status: next as Ticket['status'] } : x)));
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      <button className="notif-bell" onClick={openPanel} title="Обращения пользователей">
        <span aria-hidden>🔔</span>
        {unread > 0 && <span className="notif-badge">{unread > 99 ? '99+' : unread}</span>}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="imodal-bg" onClick={() => setOpen(false)}>
            <div className="imodal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
              <div className="imodal-head">
                <strong>🔔 Обращения пользователей</strong>
                <button className="btn light" style={{ background: '#eee', color: '#333' }} onClick={() => setOpen(false)}>✕</button>
              </div>
              <div className="imodal-body">
                {loading ? (
                  <div className="muted">Загрузка…</div>
                ) : tickets.length === 0 ? (
                  <div className="muted" style={{ textAlign: 'center', padding: 20 }}>Обращений пока нет</div>
                ) : (
                  tickets.map((t) => (
                    <div key={t.id} className={'notif-item' + (t.status === 'RESOLVED' ? ' resolved' : '')}>
                      <div className="notif-item-head">
                        <span className={'notif-type ' + t.type.toLowerCase()}>{TYPE_LABEL[t.type]}</span>
                        <span className="muted" style={{ fontSize: 12 }}>{dt(t.createdAt)}</span>
                      </div>
                      <div className="notif-msg">{t.message}</div>
                      <div className="notif-item-foot">
                        <span className="muted" style={{ fontSize: 12 }}>
                          {t.userName || t.userEmail} · {t.userEmail}
                        </span>
                        <button className="btn ghost sm" onClick={() => resolve(t)}>
                          {t.status === 'RESOLVED' ? 'Вернуть в работу' : '✓ Решено'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
