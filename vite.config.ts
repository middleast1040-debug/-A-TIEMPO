import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  const appUrl = process.env.APP_URL ? new URL(process.env.APP_URL) : null;
  const isHmrDisabled = process.env.DISABLE_HMR === 'true';

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        // Un solo manifiesto: public/manifest.json (D' UNA). manifest:false
        // evita que el plugin genere manifest.webmanifest con datos por
        // defecto. injectRegister:null evita el registro automático del SW:
        // el único registro lo hace main.tsx -> serviceWorkerRegistration.
        manifest: false,
        injectRegister: null,
        devOptions: {
          enabled: false,
        },
        includeAssets: ['favicon.svg', 'icon.svg', 'icon-192.png', 'icon-512.png', 'manifest.json'],
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          // Los JSON de datos de Bogotá se precachean junto con el resto:
          // gtfs-route-stops.json (4,5 MB, 667 rutas) cabe en el límite
          // de 6 MB y bogota-stops.json (500 KB, 8.171 paradas) también.
          // Precache (no runtimeCaching): se descargan en la instalación
          // del SW en la primera visita con red, así quedan disponibles
          // sin conexión aunque el usuario nunca haya buscado nada.
          // El fetch de gtfsCatalogService.ts / officialStopsService.ts
          // no cambia: el SW lo sirve desde caché cuando no hay red.
          globPatterns: [
            '**/*.{js,css,html,svg,png,ico,woff2}',
            'data/gtfs-route-stops-*.json',
            'data/bogota-stops.json',
            // Motor offline del planeador (2026-12-19): conexiones
            // verificadas GTFS sin conexión.
            'data/gtfs-planner.json',
          ],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp)$/,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'static-assets-cache',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname ?? '.', '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      strictPort: true,
      cors: true,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: isHmrDisabled
        ? false
        : appUrl
          ? {
              protocol: appUrl.protocol === 'https:' ? 'wss' : 'ws',
              host: appUrl.hostname,
              clientPort: appUrl.port ? Number(appUrl.port) : (appUrl.protocol === 'https:' ? 443 : 80),
            }
          : true,
      ws: isHmrDisabled
        ? (false as const)
        : appUrl
          ? {
              protocol: appUrl.protocol === 'https:' ? 'wss' : 'ws',
              host: appUrl.hostname,
              clientPort: appUrl.port ? Number(appUrl.port) : (appUrl.protocol === 'https:' ? 443 : 80),
            }
          : undefined,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: isHmrDisabled ? null : {},
    },
    preview: {
      port: 4173,
      host: '127.0.0.1',
      strictPort: true,
    },
  };
});

