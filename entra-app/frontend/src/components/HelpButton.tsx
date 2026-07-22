'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { apiPost } from '@/lib/apiClient';

/** Плавающая кнопка помощи: отправка сообщения об ошибке или жалобы. Доступна всем. */
export default function HelpButton() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<'BUG' | 'COMPLAINT'>('BUG');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  const close = () => {
    setOpen(false);
    setTimeout(() => {
      setMessage('');
      setErr('');
      setDone(false);
      setType('BUG');
    }, 200);
  };

  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      await apiPost('/tickets', { type, message: message.trim() });
      setDone(true);
    } catch (e: any) {
      setErr(e.message || 'Не удалось отправить');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button className="help-fab" onClick={() => setOpen(true)} title="Помощь · сообщить об ошибке или жалобе">
        ?
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="imodal-bg" onClick={close}>
            <div className="imodal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
              <div className="imodal-head">
                <strong>🛟 Помощь и обратная связь</strong>
                <button className="btn light" style={{ background: '#eee', color: '#333' }} onClick={close}>✕</button>
              </div>
              <div className="imodal-body">
                {done ? (
                  <div style={{ textAlign: 'center', padding: '18px 8px' }}>
                    <div style={{ fontSize: 40 }}>✅</div>
                    <h3 style={{ margin: '10px 0 4px' }}>Спасибо!</h3>
                    <div className="muted">Обращение отправлено администратору.</div>
                    <button className="btn" style={{ marginTop: 18 }} onClick={close}>Закрыть</button>
                  </div>
                ) : (
                  <>
                    {err && <div className="err-box">{err}</div>}
                    <div className="field">
                      <label>Тип обращения</label>
                      <div className="cat-tabs">
                        <button type="button" className={'cat-btn' + (type === 'BUG' ? ' active' : '')} onClick={() => setType('BUG')}>
                          🐞 Ошибка / баг
                        </button>
                        <button type="button" className={'cat-btn' + (type === 'COMPLAINT' ? ' active' : '')} onClick={() => setType('COMPLAINT')}>
                          📣 Жалоба
                        </button>
                      </div>
                    </div>
                    <div className="field">
                      <label>Опишите проблему</label>
                      <textarea
                        className="full"
                        rows={5}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder={type === 'BUG' ? 'Что не работает, на каком экране, что ожидали…' : 'Что вас не устраивает…'}
                      />
                    </div>
                    <div className="toolbar">
                      <button className="btn" disabled={busy || !message.trim()} onClick={submit}>
                        {busy ? 'Отправка…' : 'Отправить'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
