/**
 * D' UNA — Geocodificación (Fase 1, 2026-11-20).
 *
 * API: Nominatim de OpenStreetMap (https://nominatim.openstreetmap.org):
 * gratis, sin clave, cobertura mundial incluida Colombia.
 * Reglas de uso de Nominatim (política oficial): máximo 1 petición/segundo,
 * sin autocompletado en cada tecla, cachear resultados. Este servicio las
 * cumple en el cliente:
 * - Cola con intervalo mínimo de 1.100 ms entre peticiones.
 * - Debounce: la UI espera a que el usuario pare de escribir.
 * - Cache en memoria (10 min, máx. 50 entradas).
 * - AbortController: una búsqueda nueva cancela la anterior.
 *
 * Nota: en el navegador no se puede fijar la cabecera User-Agent (el
 * navegador la controla). La identificación se hace con el parámetro
 * `email` opcional si se configura VITE_NOMINATIM_EMAIL en .env
 * (recomendado por la política de Nominatim, nunca obligatorio).
 * Límite: solo Colombia (countrycodes=co) para que "¿A dónde vas?"
 * no devuelva lugares de otros países.
 */

export interface PlaceResult {
  /** Nombre corto que se muestra (p. ej. "Parque de la 93"). */
  name: string;
  /** Nombre completo que devuelve Nominatim. */
  displayName: string;
  lat: number;
  lon: number;
  /** Tipo OSM: amenity, place, highway, tourism... */
  type: string;
  importance: number;
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
/** Intervalo mínimo entre peticiones a Nominatim (política: 1 req/s). */
const MIN_INTERVAL_MS = 1100;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 50;

/**
 * Área de cada ciudad (lon_min,lat_min,lon_max,lat_max) para que Nominatim
 * priorice resultados cercanos: sin viewbox, "Parque 93" puede devolver
 * primero un parque de Montería. No es un límite estricto (bounded=0):
 * solo ordena mejor; lugares fuera del área aún pueden aparecer.
 */
export const CITY_VIEWBOXES: Record<string, string> = {
  bogota: '-74.25,4.45,-73.95,4.85',
  medellin: '-75.75,6.05,-75.45,6.45',
  cali: '-76.65,3.25,-76.45,3.55',
  barranquilla: '-74.95,10.85,-74.65,11.05',
  bucaramanga: '-73.25,6.95,-72.95,7.25',
  cartagena: '-75.65,10.25,-75.35,10.55',
  pereira: '-75.85,4.65,-75.55,4.95',
};

interface CacheEntry {
  atMs: number;
  value: PlaceResult[];
}
const cache = new Map<string, CacheEntry>();
let lastRequestAtMs = 0;
let inFlight: Promise<PlaceResult[]> | null = null;
let currentAbort: AbortController | null = null;

function nominatimEmail(): string | undefined {
  let metaEnv: Record<string, string | undefined> | undefined;
  try {
    metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  } catch {
    metaEnv = undefined;
  }
  const value = metaEnv?.VITE_NOMINATIM_EMAIL;
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toFiniteNumber(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Busca lugares/barrios en Colombia por texto. Devuelve [] si el texto
 * es muy corto o si Nominatim no responde (nunca lanza: la UI solo
 * muestra los resultados locales en ese caso). `viewbox` prioriza
 * resultados cerca de la ciudad (ver CITY_VIEWBOXES).
 *
 * Nota: Nominatim rechaza (403) peticiones sin User-Agent identificable.
 * En el navegador el fetch envía el User-Agent del navegador y el
 * Referer de la app, por lo que funciona; en Node con el UA por defecto
 * de undici devuelve 403 y este servicio devuelve [] (fallback local).
 */
export async function searchPlaces(query: string, limit = 5, viewbox?: string): Promise<PlaceResult[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const key = `${q.toLowerCase()}|${limit}|${viewbox ?? ''}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.atMs < CACHE_TTL_MS) return cached.value;

  // Una sola petición en vuelo: si llega otra búsqueda, se espera su turno
  // (la cola respeta el intervalo mínimo de Nominatim).
  if (inFlight) {
    try {
      await inFlight;
    } catch {
      // La petición anterior falló; se sigue con la nueva.
    }
  }

  const run = (async (): Promise<PlaceResult[]> => {
    const waitMs = MIN_INTERVAL_MS - (Date.now() - lastRequestAtMs);
    if (waitMs > 0) await sleep(waitMs);
    currentAbort?.abort();
    const controller = new AbortController();
    currentAbort = controller;
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const params = new URLSearchParams({
        format: 'json',
        addressdetails: '1',
        limit: String(Math.min(8, Math.max(1, limit))),
        countrycodes: 'co',
        q,
      });
      const email = nominatimEmail();
      if (email) params.set('email', email);
      if (viewbox) params.set('viewbox', viewbox);
      lastRequestAtMs = Date.now();
      const res = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as Array<Record<string, unknown>>;
      if (!Array.isArray(data)) return [];
      const results: PlaceResult[] = [];
      for (const item of data) {
        const lat = toFiniteNumber(item.lat);
        const lon = toFiniteNumber(item.lon);
        if (lat === undefined || lon === undefined) continue;
        const name =
          typeof item.name === 'string' && item.name
            ? item.name
            : String(item.display_name ?? '').split(',')[0] || q;
        results.push({
          name,
          displayName: String(item.display_name ?? name),
          lat,
          lon,
          type: String(item.type ?? item.class ?? 'place'),
          importance: toFiniteNumber(item.importance) ?? 0,
        });
      }
      cache.set(key, { atMs: Date.now(), value: results });
      if (cache.size > MAX_CACHE_ENTRIES) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      return results;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
      if (currentAbort === controller) currentAbort = null;
    }
  })();

  inFlight = run;
  try {
    return await run;
  } finally {
    if (inFlight === run) inFlight = null;
  }
}

/**
 * Búsqueda local (sin red) sobre las estaciones que la app ya conoce.
 * Es el fallback instantáneo mientras Nominatim responde o si falla.
 */
export function searchLocalStations(query: string, stations: string[], limit = 5): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return stations.filter((s) => s.toLowerCase().includes(q)).slice(0, limit);
}

/**
 * Geocodificación inversa (Fase 5): dirección aproximada de unas
 * coordenadas, con Nominatim (OpenStreetMap, gratis, sin clave).
 * El GTFS oficial NO trae la dirección de los paraderos, así que esta
 * es la única forma honesta de mostrarla: siempre se etiqueta como
 * "Dirección aproximada · OpenStreetMap" y, si Nominatim falla,
 * devuelve null (la UI muestra solo nombre + código, nunca inventa
 * una dirección). Respeta la política de Nominatim: máximo 1 req/s,
 * cache en memoria 10 min.
 */
const REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';
const reverseCache = new Map<string, { atMs: number; value: string | null }>();
let lastReverseAtMs = 0;

export async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
  const cached = reverseCache.get(key);
  if (cached && Date.now() - cached.atMs < CACHE_TTL_MS) return cached.value;
  const waitMs = MIN_INTERVAL_MS - (Date.now() - lastReverseAtMs);
  if (waitMs > 0) await sleep(waitMs);
  try {
    const params = new URLSearchParams({
      format: 'json',
      addressdetails: '1',
      zoom: '18',
      lat: String(lat),
      lon: String(lon),
    });
    const email = nominatimEmail();
    if (email) params.set('email', email);
    lastReverseAtMs = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(`${REVERSE_URL}?${params.toString()}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { display_name?: unknown; address?: Record<string, unknown> };
      const addr = data.address ?? {};
      const road = typeof addr.road === 'string' ? addr.road : '';
      const house = typeof addr.house_number === 'string' ? addr.house_number : '';
      const suburb = typeof addr.suburb === 'string' ? addr.suburb : typeof addr.neighbourhood === 'string' ? addr.neighbourhood : '';
      const city = typeof addr.city === 'string' ? addr.city : typeof addr.town === 'string' ? addr.town : '';
      const parts = [road + (house ? ` ${house}` : ''), suburb, city].map((p) => p.trim()).filter(Boolean);
      const value = parts.length > 0 ? parts.join(', ') : typeof data.display_name === 'string' ? data.display_name : null;
      reverseCache.set(key, { atMs: Date.now(), value });
      if (reverseCache.size > MAX_CACHE_ENTRIES) {
        const oldest = reverseCache.keys().next().value;
        if (oldest) reverseCache.delete(oldest);
      }
      return value;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

/**
 * Debounce genérico para el campo "¿A dónde vas?": ejecuta `fn` solo
 * cuando pasan `delayMs` sin una nueva llamada. Devuelve una función
 * cancelable con `.cancel()`.
 */
export function createDebouncedSearch(
  fn: (query: string) => Promise<PlaceResult[]>,
  delayMs = 400,
): (query: string) => Promise<PlaceResult[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectPending: ((reason: Error) => void) | undefined;
  const debounced = (query: string): Promise<PlaceResult[]> => {
    if (timer) {
      clearTimeout(timer);
      rejectPending?.(new Error('debounced'));
    }
    return new Promise<PlaceResult[]>((resolve, reject) => {
      rejectPending = reject;
      timer = setTimeout(() => {
        rejectPending = undefined;
        fn(query).then(resolve, reject);
      }, delayMs);
    });
  };
  return debounced;
}
