import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';

export const APP_UPDATE_EVENT = 'uber-app-updating';

let updateNotified = false;

function notifyUpdateAvailable(reason: string): void {
  if (updateNotified || typeof window === 'undefined') return;
  updateNotified = true;
  try {
    window.dispatchEvent(
      new CustomEvent(APP_UPDATE_EVENT, {
        detail: { reason },
      })
    );
  } catch {
    // Ignore event dispatch error
  }
}

export function initAutoUpdater(): void {
  if (typeof window === 'undefined') return;
  if (Capacitor.isNativePlatform()) return;

  // In dev/preview, unregister any stale Service Worker so it never forces reloads
  if (import.meta.env.DEV) {
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          regs.forEach((r) => {
            void r.unregister().catch(() => {});
          });
        })
        .catch(() => {});
    }
    return;
  }

  registerSW({
    immediate: false,
    onNeedRefresh() {
      // Never force-reload mid-shift or mid-trip; notify passively instead
      notifyUpdateAvailable('sw-update-ready');
    },
  });
}
