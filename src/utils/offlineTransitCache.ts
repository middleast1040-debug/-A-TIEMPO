import { COLOMBIA_SYSTEMS, TransitCitySystem } from '../data/colombiaTransit';
import { CATALOG_ROUTE_COUNT } from '../services/gtfsCatalogService';

const OFFLINE_CACHE_KEY = 'a_tiempo_offline_transit_v2';
const OFFLINE_CACHE_TIMESTAMP_KEY = 'a_tiempo_offline_sync_ts';

/**
 * Flag del catálogo GTFS de Bogotá en el caché del service worker.
 * NO guarda los datos (el JSON de 4,6 MB NO cabe en localStorage):
 * solo registra si los dos JSON ya están en el precache del SW,
 * confirmado leyendo la Cache Storage (ver checkGtfsDataCache).
 * Fuente de los conteos: gtfs-route-stops.json (667 rutas) y
 * bogota-stops.json (8.171 paradas), verificados contra los archivos.
 */
const GTFS_CACHE_FLAG_KEY = 'a_tiempo_offline_gtfs_v1';
export const GTFS_CATALOG_URL = '/data/gtfs-route-stops.json';
export const GTFS_STOPS_URL = '/data/bogota-stops.json';
/** Paraderos oficiales de Bogotá en bogota-stops.json (8.171). */
export const OFFICIAL_STOPS_COUNT = 8171;

export interface GtfsDataCacheStatus {
  /** El catálogo de 667 rutas está en el caché del SW. */
  catalogCached: boolean;
  /** Las 8.171 paradas están en el caché del SW. */
  stopsCached: boolean;
  /** Rutas reales cubiertas sin conexión (667 si el catálogo está). */
  routesCount: number;
  /** Paradas reales cubiertas sin conexión (8.171 si están). */
  stopsCount: number;
  /** Cuándo se confirmó por última vez (ms), o null si nunca. */
  checkedAt: number | null;
}

interface GtfsCacheFlag {
  catalog: boolean;
  stops: boolean;
  checkedAt: number;
}

function readGtfsCacheFlag(): GtfsCacheFlag | null {
  try {
    const raw = localStorage.getItem(GTFS_CACHE_FLAG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GtfsCacheFlag;
    if (typeof parsed.catalog !== 'boolean' || typeof parsed.stops !== 'boolean') return null;
    return parsed;
  } catch {
    return null;
  }
}

function flagToStatus(flag: GtfsCacheFlag | null): GtfsDataCacheStatus {
  return {
    catalogCached: flag?.catalog ?? false,
    stopsCached: flag?.stops ?? false,
    routesCount: flag?.catalog ? CATALOG_ROUTE_COUNT : 0,
    stopsCount: flag?.stops ? OFFICIAL_STOPS_COUNT : 0,
    checkedAt: flag?.checkedAt ?? null,
  };
}

/**
 * Confirma contra la Cache Storage si los dos JSON de Bogotá están en
 * el precache del service worker y guarda el resultado en el flag de
 * localStorage. Es la única fuente honesta del texto del conteo: si
 * el SW aún no terminó de precachear (primera visita), devuelve false
 * y la UI lo dice así en vez de prometer 667 rutas.
 */
export async function checkGtfsDataCache(): Promise<GtfsDataCacheStatus> {
  const previous = readGtfsCacheFlag();
  let status = flagToStatus(previous);
  try {
    if (typeof caches === 'undefined') return status;
    const names = await caches.keys();
    let catalog = false;
    let stops = false;
    for (const name of names) {
      const cache = await caches.open(name);
      if (!catalog && (await cache.match(GTFS_CATALOG_URL, { ignoreSearch: true }))) {
        catalog = true;
      }
      if (!stops && (await cache.match(GTFS_STOPS_URL, { ignoreSearch: true }))) {
        stops = true;
      }
      if (catalog && stops) break;
    }
    const flag: GtfsCacheFlag = { catalog, stops, checkedAt: Date.now() };
    try {
      localStorage.setItem(GTFS_CACHE_FLAG_KEY, JSON.stringify(flag));
    } catch {
      // Sin localStorage, el estado se pierde al cerrar: no se inventa.
    }
    status = flagToStatus(flag);
  } catch {
    // Cache Storage no legible: se usa el último flag confirmado.
  }
  return status;
}

/** Estado del catálogo GTFS según el último flag confirmado (síncrono). */
export function getGtfsDataCacheStatus(): GtfsDataCacheStatus {
  return flagToStatus(readGtfsCacheFlag());
}

export interface OfflineCacheData {
  version: string;
  timestamp: number;
  systems: Record<string, TransitCitySystem>;
  cachedRoutesCount: number;
}

/**
 * Seeds and initializes critical transit data into local persistent storage.
 * Ensures the app has full route and schedule availability even with zero network connectivity.
 */
export function seedOfflineTransitCache(): OfflineCacheData {
  try {
    const existing = localStorage.getItem(OFFLINE_CACHE_KEY);
    if (existing) {
      const parsed: OfflineCacheData = JSON.parse(existing);
      // If cache is valid and has systems, return it
      if (parsed && parsed.systems && Object.keys(parsed.systems).length > 0) {
        return parsed;
      }
    }
  } catch {
    // Continue to seed if corrupted
  }

  // Count total routes
  let totalRoutes = 0;
  Object.values(COLOMBIA_SYSTEMS).forEach((sys) => {
    totalRoutes += sys.routes?.length || 0;
  });

  const cachePayload: OfflineCacheData = {
    version: '2.4.0',
    timestamp: Date.now(),
    systems: COLOMBIA_SYSTEMS,
    cachedRoutesCount: totalRoutes,
  };

  try {
    localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(cachePayload));
    localStorage.setItem(OFFLINE_CACHE_TIMESTAMP_KEY, Date.now().toString());
  } catch (err) {
    console.warn('[OfflineTransitCache] Storage write error (likely quota):', err);
  }

  return cachePayload;
}

/**
 * Retrieves the local cached transit system by ID.
 * Falls back to in-memory COLOMBIA_SYSTEMS if storage isn't populated.
 */
export function getOfflineTransitSystem(cityId: string): TransitCitySystem {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    if (raw) {
      const data: OfflineCacheData = JSON.parse(raw);
      if (data?.systems?.[cityId]) {
        return data.systems[cityId];
      }
    }
  } catch (err) {
    console.warn('[OfflineTransitCache] Error reading cached system:', err);
  }
  return COLOMBIA_SYSTEMS[cityId] || COLOMBIA_SYSTEMS.bogota;
}

/**
 * Returns cache diagnostics (timestamp, route count, systems available).
 * routesCount = rutas curadas en localStorage (23). El catálogo GTFS de
 * Bogotá (667 rutas + 8.171 paradas) va aparte en gtfsCatalogCached /
 * gtfsStopsCached: solo se cuenta cuando checkGtfsDataCache lo confirmó
 * en el caché del SW, nunca por suposición.
 */
export function getOfflineCacheStatus(): {
  isCached: boolean;
  timestamp: number | null;
  routesCount: number;
  lastSyncFormatted: string;
  gtfsCatalogCached: boolean;
  gtfsStopsCached: boolean;
  gtfsRoutesCount: number;
  gtfsStopsCount: number;
  gtfsCheckedAt: number | null;
} {
  const gtfs = getGtfsDataCacheStatus();
  const base = {
    gtfsCatalogCached: gtfs.catalogCached,
    gtfsStopsCached: gtfs.stopsCached,
    gtfsRoutesCount: gtfs.routesCount,
    gtfsStopsCount: gtfs.stopsCount,
    gtfsCheckedAt: gtfs.checkedAt,
  };
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    if (raw) {
      const data: OfflineCacheData = JSON.parse(raw);
      const ts = data.timestamp || Date.now();
      return {
        isCached: true,
        timestamp: ts,
        // Total real contado desde COLOMBIA_SYSTEMS: 6+5+4+3+2+2+1 = 23
        // rutas curadas de todas las ciudades (el 42 anterior era falso).
        routesCount: data.cachedRoutesCount || 23,
        lastSyncFormatted: new Date(ts).toLocaleDateString('es-CO', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
        ...base,
      };
    }
  } catch {
    // Ignore
  }

  return {
    isCached: false,
    timestamp: null,
    routesCount: 0,
    lastSyncFormatted: 'No sincronizado',
    ...base,
  };
}

/**
 * Force refresh the local transit cache with the freshest data.
 */
export function syncOfflineTransitCache(): OfflineCacheData {
  let totalRoutes = 0;
  Object.values(COLOMBIA_SYSTEMS).forEach((sys) => {
    totalRoutes += sys.routes?.length || 0;
  });

  const cachePayload: OfflineCacheData = {
    version: '2.4.0',
    timestamp: Date.now(),
    systems: COLOMBIA_SYSTEMS,
    cachedRoutesCount: totalRoutes,
  };

  try {
    localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(cachePayload));
    localStorage.setItem(OFFLINE_CACHE_TIMESTAMP_KEY, Date.now().toString());
  } catch (e) {
    console.warn('[OfflineTransitCache] Force sync error:', e);
  }

  return cachePayload;
}
