'use client';
import { useEffect, useState } from 'react';
import { PublicClientApplication } from '@azure/msal-browser';
import { MsalProvider } from '@azure/msal-react';
import { msalConfig } from '@/authConfig';

const pca = new PublicClientApplication(msalConfig);

export default function Providers({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await pca.initialize();
        const result = await pca.handleRedirectPromise();
        if (result?.account) {
          pca.setActiveAccount(result.account);
        } else {
          const acc = pca.getAllAccounts()[0];
          if (acc) pca.setActiveAccount(acc);
        }
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error('MSAL init error', e);
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  if (!ready) return <div className="center muted">Загрузка…</div>;
  return <MsalProvider instance={pca}>{children}</MsalProvider>;
}
