import { useEffect, useRef } from 'react';
import { useMsal } from '@azure/msal-react';

/** Автоматический выход после периода бездействия (по умолчанию 30 минут). */
export function useIdleLogout(minutes = 30) {
  const { instance } = useMsal();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const ms = minutes * 60 * 1000;
    const reset = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        instance.logoutRedirect().catch(() => {});
      }, ms);
    };
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      events.forEach((e) => window.removeEventListener(e, reset));
      if (timer.current) clearTimeout(timer.current);
    };
  }, [instance, minutes]);
}
