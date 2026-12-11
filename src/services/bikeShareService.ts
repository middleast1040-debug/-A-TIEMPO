/**
 * D' UNA — Bici pública Bogotá, Tembici (Fase 2, preparado, NO activo).
 *
 * Verificado en la investigación 2026-11-20:
 * - Tembici opera la bici pública de Bogotá desde 2022 (~300 estaciones,
 *   ~3.300 bicis) y publica sus datos en GBFS (General Bikeshare Feed
 *   Specification) en *.publicbikesystem.net, sin clave.
 *
 * PERO la URL exacta del feed de Bogotá (subdominio/host del gbfs.json)
 * NO está verificada. NO hay ninguna URL hardcodeada en este archivo:
 * la URL COMPLETA del gbfs.json se configura con VITE_GBFS_BOGOTA_URL
 * (ver .env.example). Sin ella, el servicio devuelve available:false y
 * la app no muestra nada de bicis: no se promete lo que no se verificó.
 *
 * GBFS es estándar: gbfs.json lista los feeds (station_information y
 * station_status); este servicio los cruza y devuelve las estaciones
 * más cercanas con bicis disponibles.
 */

export interface BikeStation {
  stationId: string;
  name: string;
  lat: number;
  lon: number;
  bikesAvailable: number;
  docksAvailable: number;
  distanceKm: number;
}

export interface BikeShareResult {
  available: boolean;
  stations: BikeStation[];
  /** Nota honesta para la UI / el log. */
  note: string;
}

const FETCH_TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 5 * 60 * 1000;

function readEnv(key: string): string | undefined {
  try {
    const metaEnv = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    ).env;
    return metaEnv?.[key] || undefined;
  } catch {
    return undefined;
  }
}

function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface BikeCacheEntry {
  atMs: number;
  value: BikeShareResult;
}
const bikeCache = new Map<string, BikeCacheEntry>();

/** Extrae la lista de feeds de un gbfs.json (v2 y v3). */
type GbfsFeed = { name?: string; url?: string };
function gbfsFeeds(gbfs: unknown): GbfsFeed[] {
  const data = (gbfs as { data?: Record<string, unknown> })?.data;
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.feeds)) return data.feeds as GbfsFeed[];
  const en = data.en as { feeds?: GbfsFeed[] } | undefined;
  return Array.isArray(en?.feeds) ? en.feeds : [];
}

/**
 * Estaciones de bici pública cerca de una coordenada (máx. 5, a menos
 * de maxKm). Sin VITE_GBFS_BOGOTA_URL devuelve available:false.
 * Cache en memoria: 5 min. Fallo silencioso, nunca rompe la app.
 */
export async function getNearbyBikeStations(
  lat: number,
  lon: number,
  maxKm = 3,
): Promise<BikeShareResult> {
  const unavailable: BikeShareResult = {
    available: false,
    stations: [],
    note: 'Bici pública no disponible (falta la URL verificada del feed GBFS de Bogotá).',
  };
  const gbfsUrl = readEnv('VITE_GBFS_BOGOTA_URL');
  if (!gbfsUrl) return unavailable;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return unavailable;

  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = bikeCache.get(key);
  if (cached && Date.now() - cached.atMs < CACHE_TTL_MS) return cached.value;

  try {
    const gbfsRes = await fetchWithTimeout(gbfsUrl);
    if (!gbfsRes.ok) return unavailable;
    const feeds = gbfsFeeds(await gbfsRes.json());
    const infoUrl = feeds.find((f) => f.name === 'station_information')?.url;
    const statusUrl = feeds.find((f) => f.name === 'station_status')?.url;
    if (!infoUrl || !statusUrl) return unavailable;

    const [infoRes, statusRes] = await Promise.all([
      fetchWithTimeout(infoUrl),
      fetchWithTimeout(statusUrl),
    ]);
    if (!infoRes.ok || !statusRes.ok) return unavailable;
    const info = (await infoRes.json()) as {
      data?: { stations?: Array<{ station_id?: string; name?: string; lat?: number; lon?: number }> };
    };
    const status = (await statusRes.json()) as {
      data?: { stations?: Array<{ station_id?: string; num_bikes_available?: number; num_docks_available?: number }> };
    };
    const statusById = new Map<string, { bikes: number; docks: number }>();
    for (const s of status.data?.stations ?? []) {
      if (s.station_id) {
        statusById.set(s.station_id, {
          bikes: Number(s.num_bikes_available ?? 0),
          docks: Number(s.num_docks_available ?? 0),
        });
      }
    }
    const stations: BikeStation[] = [];
    for (const s of info.data?.stations ?? []) {
      if (!s.station_id || !Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
      const distanceKm = haversineKm(lat, lon, s.lat as number, s.lon as number);
      if (distanceKm > maxKm) continue;
      const st = statusById.get(s.station_id) ?? { bikes: 0, docks: 0 };
      stations.push({
        stationId: s.station_id,
        name: s.name ?? 'Estación de bicis',
        lat: s.lat as number,
        lon: s.lon as number,
        bikesAvailable: st.bikes,
        docksAvailable: st.docks,
        distanceKm: Math.round(distanceKm * 10) / 10,
      });
    }
    stations.sort((a, b) => a.distanceKm - b.distanceKm);
    const value: BikeShareResult = {
      available: true,
      stations: stations.slice(0, 5),
      note:
        stations.length > 0
          ? `${stations.length} estación(es) de bici pública cerca.`
          : 'Sin estaciones de bici pública cerca.',
    };
    bikeCache.set(key, { atMs: Date.now(), value });
    return value;
  } catch {
    return unavailable;
  }
}
