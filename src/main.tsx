import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerServiceWorker } from './utils/serviceWorkerRegistration';
import { seedOfflineTransitCache, checkGtfsDataCache } from './utils/offlineTransitCache';
import { checkGtfsDataUpdate } from './services/gtfsDataService';

// Initialize offline cache for instant access without data
seedOfflineTransitCache();

// Confirma si el catálogo GTFS de Bogotá (669 rutas + 8.180 paradas)
// ya está en el precache del SW y deja el flag en localStorage, para
// que el texto del conteo offline sea el real y no una promesa. En la
// primera visita el SW aún puede estar precacheando: el flag queda en
// falso hasta que la confirmación lo ponga en verdadero.
checkGtfsDataCache().catch(() => {});

// Rutas al día sin Play Store: revisa el manifiesto GTFS máximo
// 1 vez al día; si hay versión nueva la descarga y la deja guardada
// para el próximo arranque. Sin red no pasa nada.
checkGtfsDataUpdate().catch(() => {});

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

