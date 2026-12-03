import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerServiceWorker } from './utils/serviceWorkerRegistration';
import { seedOfflineTransitCache, checkGtfsDataCache } from './utils/offlineTransitCache';

// Initialize offline cache for instant access without data
seedOfflineTransitCache();

// Confirma si el catálogo GTFS de Bogotá (667 rutas + 8.171 paradas)
// ya está en el precache del SW y deja el flag en localStorage, para
// que el texto del conteo offline sea el real y no una promesa. En la
// primera visita el SW aún puede estar precacheando: el flag queda en
// falso hasta que la confirmación lo ponga en verdadero.
checkGtfsDataCache().catch(() => {});

// Register Service Worker for PWA asset & runtime caching
registerServiceWorker({
  onSuccess: () => {
    console.info("[D' UNA PWA] Aplicación lista para uso sin conexión (Offline-Ready)");
  },
  onUpdate: () => {
    console.info("[D' UNA PWA] Nueva versión de rutas y horarios disponible");
  },
});

createRoot(document.getElementById('root')!).render(<App />);

