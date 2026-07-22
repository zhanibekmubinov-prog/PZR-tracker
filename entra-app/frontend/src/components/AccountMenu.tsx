'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMsal } from '@azure/msal-react';
import { apiFetch, apiPatchJson } from '@/lib/apiClient';

const DEV_MODE = process.env.NEXT_PUBLIC_DEV_MODE === 'true';

interface Me {
  name: string;
  email: string;
  role: string;
  jobTitle: string | null;
  department: string | null;
  photoBase64: string | null;
}

const ROLE_LABEL: Record<string, string> = {
  ADMINISTRATOR: 'Администратор',
  OPERATOR: 'Оператор',
  VIEWER: 'Просмотр',
};

/** Блок аккаунта внизу сайдбара. В боевом режиме — с выходом через Microsoft. */
export default function AccountMenu() {
  if (DEV_MODE) return <AccountInner logout={null} />;
  return <AccountMsal />;
}

function AccountMsal() {
  const { instance } = useMsal();
  const logout = () => instance.logoutRedirect().catch(() => {});
  return <AccountInner logout={logout} />;
}

function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase())
      .join('') || '?'
  );
}

function AccountInner({ logout }: { logout: (() => void) | null }) {
  const [me, setMe] = useState<Me | null>(null);
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [jobDraft, setJobDraft] = useState('');
  const [savingJob, setSavingJob] = useState(false);
  const [jobMsg, setJobMsg] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiFetch<Me>('/auth/me')
      .then((u) => {
        setMe(u);
        setJobDraft(u.jobTitle || '');
      })
      .catch(() => {});
  }, []);

  const saveJob = async () => {
    setSavingJob(true);
    setJobMsg('');
    try {
      const updated = await apiPatchJson<Me>('/auth/me', { jobTitle: jobDraft.trim() });
      setMe(updated);
      setJobDraft(updated.jobTitle || '');
      setJobMsg('Сохранено');
    } catch (e: any) {
      setJobMsg(e.message || 'Ошибка');
    } finally {
      setSavingJob(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  if (!me) return null;

  const initials = initialsOf(me.name);
  const roleLabel = ROLE_LABEL[me.role] ?? me.role;
  const avatar = (cls = '') =>
    me.photoBase64 ? (
      <img src={me.photoBase64} alt="" className={'acct-ava ' + cls} />
    ) : (
      <span className={'acct-ava ' + cls}>{initials}</span>
    );

  return (
    <div className="acct" ref={ref}>
      {open && (
        <div className="acct-pop">
          <div className="acct-pop-head">
            {avatar('lg')}
            <div className="acct-pop-info">
              <div className="acct-fullname">{me.name}</div>
              <div className="acct-email">{me.email}</div>
              <span className="acct-role">{roleLabel}</span>
            </div>
          </div>
          <button
            className="acct-item"
            onClick={() => {
              setProfileOpen(true);
              setOpen(false);
            }}
          >
            <span className="acct-item-ic" aria-hidden>◍</span> Профиль
          </button>
          {logout && (
            <button className="acct-item danger" onClick={logout}>
              <span className="acct-item-ic" aria-hidden>⎋</span> Выйти
            </button>
          )}
        </div>
      )}

      <button className="acct-btn" onClick={() => setOpen((o) => !o)}>
        {avatar()}
        <span className="acct-name">{me.name}</span>
        <span className="acct-caret" aria-hidden>{open ? '▾' : '▴'}</span>
      </button>

      {profileOpen && typeof document !== 'undefined' &&
        createPortal(
        <div className="imodal-bg" onClick={() => setProfileOpen(false)}>
          <div className="imodal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="imodal-head">
              <strong>Профиль</strong>
              <button className="btn light" style={{ background: '#eee', color: '#333' }} onClick={() => setProfileOpen(false)}>✕</button>
            </div>
            <div className="imodal-body">
              <div className="acct-profile-top">
                {avatar('xl')}
                <div>
                  <div className="acct-fullname" style={{ fontSize: 16 }}>{me.name}</div>
                  <span className="acct-role">{roleLabel}</span>
                </div>
              </div>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Должность</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="full"
                    value={jobDraft}
                    onChange={(e) => {
                      setJobDraft(e.target.value);
                      setJobMsg('');
                    }}
                    placeholder="Укажите свою должность"
                    onKeyDown={(e) => e.key === 'Enter' && saveJob()}
                  />
                  <button className="btn sm" disabled={savingJob || jobDraft.trim() === (me.jobTitle || '')} onClick={saveJob}>
                    {savingJob ? '…' : 'Сохранить'}
                  </button>
                </div>
                {jobMsg && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{jobMsg}</div>}
              </div>
              <table className="acct-profile-tbl">
                <tbody>
                  <tr>
                    <td>Почта</td>
                    <td>{me.email}</td>
                  </tr>
                  {me.department && (
                    <tr>
                      <td>Подразделение</td>
                      <td>{me.department}</td>
                    </tr>
                  )}
                  <tr>
                    <td>Роль</td>
                    <td>{roleLabel}</td>
                  </tr>
                </tbody>
              </table>
              {logout && (
                <button className="login-submit" style={{ marginTop: 18 }} onClick={logout}>
                  Выйти из аккаунта
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
