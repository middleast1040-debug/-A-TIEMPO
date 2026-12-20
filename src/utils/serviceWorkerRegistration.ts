/**
 * Service Worker registration and lifecycle management for PWA & Workbox caching.
 */

export interface SWRegistrationCallbacks {
  onSuccess?: (registration: ServiceWorkerRegistration) => void;
  onUpdate?: (registration: ServiceWorkerRegistration) => void;
  onError?: (error: Error) => void;
}

export function registerServiceWorker(callbacks: SWRegistrationCallbacks = {}): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  // Android (Capacitor): los archivos ya viajan en el APK. Un service
  // worker PWA aquí solo puede servir el bundle ANTERIOR tras actualizar
  // (pasó en la #26: se veía la interfaz vieja con TuLlave QR). Se
  // desregistra cualquiera que quede, se borran sus cachés y, si estaba
  // controlando la página, se recarga una sola vez ya sin él.
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.() === true) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    void (async () => {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((r) => r.unregister()));
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch { /* sin SW también funciona: todo va en el APK */ }
      if (hadController && !sessionStorage.getItem('duna_sw_purged')) {
        sessionStorage.setItem('duna_sw_purged', '1');
        window.location.reload();
      }
    })();
    return;
  }

  window.addEventListener('load', () => {
    // Vite-plugin-pwa outputs /sw.js in root or dev-sw.js
    const swUrl = '/sw.js';

    navigator.serviceWorker
      .register(swUrl)
      .then((registration) => {
        // Check for updates periodically
        registration.addEventListener('updatefound', () => {
          const installingWorker = registration.installing;
          if (installingWorker == null) return;

          installingWorker.onstatechange = () => {
            if (installingWorker.state === 'installed') {
              if (navigator.serviceWorker.controller) {
                // New content is available; please refresh.
                if (callbacks.onUpdate) callbacks.onUpdate(registration);
              } else {
                // Content is cached for offline use.
                if (callbacks.onSuccess) callbacks.onSuccess(registration);
              }
            }
          };
        });

        if (callbacks.onSuccess) callbacks.onSuccess(registration);
        // Prompt immediate update check
        registration.update().catch(() => {});
      })
      .catch((error) => {
        // Fallback for development if /sw.js is not generated yet
        console.info('[PWA] Service Worker registration handled:', error.message || error);
        if (callbacks.onError) callbacks.onError(error);
      });
  });
}

/**
 * Checks if the browser is currently running in standalone PWA installed mode.
 */
export function isPwaInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window.navigator as any).standalone === true ||
    document.referrer.includes('android-app://')
  );
}
