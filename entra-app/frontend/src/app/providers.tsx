'use client';
import { useEffect, useState } from 'react';
import { PublicClientApplication } from '@azure/msal-browser';
import { MsalProvider } from '@azure/msal-react';
import { msalConfig } from '@/authConfig';
import { I18nProvider } from '@/lib/i18n';

const DEV_MODE = process.env.NEXT_PUBLIC_DEV_MODE === 'true';

function MsalWrapper({ children }: { children: React.ReactNode }) {
  const [pca] = useState(() => new PublicClientApplication(msalConfig));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await pca.initialize();
        const result = await pca.handleRedirectPromise();
        if (result?.account) pca.setActiveAccount(result.account);
        else {
          const acc = pca.getAllAccounts()[0];
          if (acc) pca.setActiveAccount(acc);
        }
      } catch (e) {
        console.error('MSAL init error', e);
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [pca]);

  if (!ready) return <div className="center muted">Загрузка…</div>;
  return <MsalProvider instance={pca}>{children}</MsalProvider>;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  // В режиме разработки MSAL не инициализируем — вход через Microsoft пропускается.
  return <I18nProvider>{DEV_MODE ? <>{children}</> : <MsalWrapper>{children}</MsalWrapper>}</I18nProvider>;
}
