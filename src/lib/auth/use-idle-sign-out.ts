import { useEffect } from 'react';
import { env } from '@/lib/env';
import { authActions } from './auth-store';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/**
 * Inactivity protection for shared hospital devices (CHK 10). PROVISIONAL timeout (A-09).
 * On timeout the session is ended and all caches are cleared (not just a visual lock).
 */
export function useIdleSignOut(timeoutMinutes: number = env.idleTimeoutMinutes): void {
  useEffect(() => {
    const timeoutMs = timeoutMinutes * 60_000;
    let timer = window.setTimeout(expire, timeoutMs);
    function expire() {
      void authActions.signOut('idle');
    }
    function onActivity() {
      window.clearTimeout(timer);
      timer = window.setTimeout(expire, timeoutMs);
    }
    ACTIVITY_EVENTS.forEach((name) => {
      window.addEventListener(name, onActivity, { passive: true });
    });
    return () => {
      window.clearTimeout(timer);
      ACTIVITY_EVENTS.forEach((name) => {
        window.removeEventListener(name, onActivity);
      });
    };
  }, [timeoutMinutes]);
}
