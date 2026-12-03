/**
 * D' UNA — Servicio del "Recorrido del viaje" (2026-11-23).
 *
 * Datos: public/data/gtfs-route-stops.json (paradas oficiales del GTFS
 * de TransMilenio, construido por otro agente) y
 * public/data/gtfs-stop-addresses.json (direcciones aproximadas, solo
 * H27/Z8/B18; una parada puede NO tener dirección).
 *
 * Honestidad: el GTFS oficial NO trae la dirección de los paraderos.
 * La dirección solo se muestra cuando viene del JSON de direcciones,
 * de la caché local o de una geocodificación inversa de Nominatim
 * (OpenStreetMap) bajo demanda; si no hay, la UI muestra solo nombre
 * y código y NUNCA inventa una dirección. Si el JSON de paradas no
 * carga, getJourney devuelve null y el panel lo dice claro.
 *
 * Nominatim (política oficial): máximo 1 petición/segundo, cachear
 * resultados. Este servicio lo cumple con un intervalo mínimo de
 * 1.100 ms entre peticiones y caché en memoria + localStorage.
 * Nota: en el navegador no se puede fijar la cabecera User-Agent
 * (el navegador la controla y la descarta); la identificación se
 * hace con el Referer de la app. La cabecera se envía igualmente
 * para los entornos donde sí se respeta.
 */

export interface RouteStop {
  /** Código oficial del paradero, tal como lo muestra el bus. */
  stop_id: string;
  /** Código corto del paradero (suele coincidir con stop_id). */
  code: string;
  /** Nombre oficial del paradero (GTFS). */
  name: string;
  lat: number;
  lon: number;
}

export interface RouteDirection {
  /** "0" o "1" (sentido GTFS). */
  id: string;
  /** p. ej. "hacia Portal Tunal". */
  label: string;
  stops: RouteStop[];
}

export interface RouteJourney {
  route_id: string;
  short_name: string;
  long_name: string;
  directions: RouteDirection[];
}

export interface RouteStopsFile {
  generated: string;
  source: string;
  count: number;
  routes: Record<string, RouteJourney>;
}

export interface StopAddressEntry {
  address: string;
  /** true: dirección aproximada (geocodificación inversa). */
  approx: boolean;
}

export interface StopAddressesFile {
  addresses: Record<string, StopAddressEntry>;
}

export type JourneyPositionSource = 'bus' | 'gps';

export interface JourneyPosition {
  lat: number;
  lon: number;
  source: JourneyPositionSource;
}

export interface JourneyProgress {
  /**
   * Índice de la parada más cercana a la posición (la parada en la
   * que vas / a la que estás llegando). null sin posición.
   */
  currentIndex: number | null;
  /**
   * Índice de la próxima parada (la siguiente a la más cercana).
   * null sin posición o cuando ya vas en la última parada.
   */
  nextIndex: number | null;
  /** Paradas ya pasadas (las anteriores a la más cercana). 0 sin posición. */
  passedCount: number;
}

const ROUTE_STOPS_URL = '/data/gtfs-route-stops.json';
const STOP_ADDRESSES_URL = '/data/gtfs-stop-addresses.json';
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';
/** Clave de localStorage para las direcciones geocodificadas. */
export const STOP_ADDRESS_CACHE_KEY = 'duna_stop_addr_v1';
/** Intervalo mínimo entre peticiones a Nominatim (política: 1 req/s). */
const MIN_INTERVAL_MS = 1100;
const NOMINATIM_TIMEOUT_MS = 6000;
const EARTH_RADIUS_M = 6371000;

// ---- Carga de paradas por ruta (fetch + caché en memoria) -----------

let routeStopsCache: RouteStopsFile | null = null;
let routeStopsPromise: Promise<RouteStopsFile | null> | null = null;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseRouteStop(raw: unknown): RouteStop | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const lat = r.lat;
  const lon = r.lon;
  if (!isFiniteNumber(lat) || !isFiniteNumber(lon)) return null;
  const stopId = typeof r.stop_id === 'string' ? r.stop_id : '';
  const code = typeof r.code === 'string' && r.code ? r.code : stopId;
  const name = typeof r.name === 'string' && r.name ? r.name : code;
  if (!stopId) return null;
  return { stop_id: stopId, code, name, lat, lon };
}

function parseRouteStopsFile(data: unknown): RouteStopsFile | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  const rawRoutes = d.routes;
  if (!rawRoutes || typeof rawRoutes !== 'object' || Array.isArray(rawRoutes)) return null;
  const routes: Record<string, RouteJourney> = {};
  for (const [key, rawRoute] of Object.entries(rawRoutes as Record<string, unknown>)) {
    if (!rawRoute || typeof rawRoute !== 'object' || Array.isArray(rawRoute)) continue;
    const rr = rawRoute as Record<string, unknown>;
    const rawDirections = rr.directions;
    if (!Array.isArray(rawDirections)) continue;
    const directions: RouteDirection[] = [];
    for (const rawDir of rawDirections) {
      if (!rawDir || typeof rawDir !== 'object' || Array.isArray(rawDir)) continue;
      const rd = rawDir as Record<string, unknown>;
      const rawStops = rd.stops;
      if (!Array.isArray(rawStops)) continue;
      const stops: RouteStop[] = [];
      for (const rawStop of rawStops) {
        const stop = parseRouteStop(rawStop);
        if (stop) stops.push(stop);
      }
      if (stops.length === 0) continue;
      directions.push({
        id: typeof rd.id === 'string' ? rd.id : String(directions.length),
        label: typeof rd.label === 'string' ? rd.label : '',
        stops,
      });
    }
    if (directions.length === 0) continue;
    routes[key] = {
      route_id: typeof rr.route_id === 'string' ? rr.route_id : '',
      short_name: typeof rr.short_name === 'string' ? rr.short_name : key,
      long_name: typeof rr.long_name === 'string' ? rr.long_name : '',
      directions,
    };
  }
  return {
    generated: typeof d.generated === 'string' ? d.generated : '',
    source: typeof d.source === 'string' ? d.source : '',
    count: isFiniteNumber(d.count) ? d.count : Object.keys(routes).length,
    routes,
  };
}

/**
 * Carga public/data/gtfs-route-stops.json una sola vez por sesión.
 * Devuelve null si el archivo no existe o no se puede leer: el
 * llamador debe decirlo, nunca inventar paradas.
 */
export async function loadRouteStops(): Promise<RouteStopsFile | null> {
  if (routeStopsCache) return routeStopsCache;
  if (routeStopsPromise) return routeStopsPromise;
  routeStopsPromise = (async (): Promise<RouteStopsFile | null> => {
    try {
      const res = await fetch(ROUTE_STOPS_URL);
      if (!res.ok) return null;
      const data: unknown = await res.json();
      const parsed = parseRouteStopsFile(data);
      if (parsed) routeStopsCache = parsed;
      return parsed;
    } catch {
      return null;
    }
  })();
  return routeStopsPromise;
}

export interface JourneyResult {
  route: RouteJourney;
  direction: RouteDirection;
}

/**
 * Recorrido de una ruta con uno de sus sentidos. `directionId` elige
 * el sentido ("0" o "1"); sin él se usa el primer sentido. Devuelve
 * null si no hay datos del recorrido para esa ruta (archivo sin
 * cargar, ruta sin sentidos o sentido inexistente).
 */
export async function getJourney(
  routeCode: string,
  directionId?: string,
): Promise<JourneyResult | null> {
  const code = routeCode.trim().toUpperCase();
  if (!code) return null;
  const file = await loadRouteStops();
  if (!file) return null;
  const route =
    file.routes[code] ??
    Object.values(file.routes).find(
      (r) => r.short_name.trim().toUpperCase() === code,
    );
  if (!route || route.directions.length === 0) return null;
  const direction =
    directionId !== undefined
      ? route.directions.find((d) => d.id === directionId)
      : undefined;
  const chosen = direction ?? route.directions[0];
  if (!chosen) return null;
  return { route, direction: chosen };
}

export interface TripJourneyStops {
  /** Parada de origen del viaje, si se encontró en el recorrido. */
  origin?: RouteStop;
  /** Parada de destino del viaje, si se encontró en el recorrido. */
  destination?: RouteStop;
  /** Todas las paradas del sentido elegido (para dibujar el viaje). */
  stops: RouteStop[];
}

/**
 * Paradas del recorrido para un viaje origen → destino (2026-11-28,
 * mapa B18): la lista curada de 10 paradas no cubre los terminales de
 * la mayoría de rutas, así que el mapa resolvía el origen/destino con
 * las coordenadas del viaje ANTERIOR (ruta obsoleta, sin pines ni
 * encuadre). Se busca el sentido de la ruta que contiene el origen
 * antes que el destino; si no hay coincidencia, null (el llamador
 * conserva su lista curada y nunca inventa paradas).
 */
export async function getJourneyStopsForTrip(
  routeCode: string,
  originName: string,
  destName: string,
): Promise<TripJourneyStops | null> {
  const code = routeCode.trim().toUpperCase();
  if (!code) return null;
  const file = await loadRouteStops();
  if (!file) return null;
  const route =
    file.routes[code] ??
    Object.values(file.routes).find(
      (r) => r.short_name.trim().toUpperCase() === code,
    );
  if (!route || route.directions.length === 0) return null;
  const matchIdx = (stops: RouteStop[], name: string): number => {
    const term = name.trim().toLowerCase();
    if (!term) return -1;
    return stops.findIndex((s) => s.name.toLowerCase().includes(term));
  };
  let best: {
    direction: RouteDirection;
    originIdx: number;
    destIdx: number;
  } | null = null;
  for (const direction of route.directions) {
    const originIdx = matchIdx(direction.stops, originName);
    const destIdx = matchIdx(direction.stops, destName);
    // Sentido correcto: el origen va antes que el destino.
    if (originIdx >= 0 && destIdx > originIdx) {
      best = { direction, originIdx, destIdx };
      break;
    }
    if (!best && originIdx >= 0 && destIdx >= 0) {
      best = { direction, originIdx, destIdx };
    } else if (!best && (originIdx >= 0 || destIdx >= 0)) {
      best = { direction, originIdx, destIdx };
    }
  }
  if (!best) return null;
  return {
    origin:
      best.originIdx >= 0 ? best.direction.stops[best.originIdx] : undefined,
    destination:
      best.destIdx >= 0 ? best.direction.stops[best.destIdx] : undefined,
    stops: best.direction.stops,
  };
}

// ---- Distancias y progreso -------------------------------------------

/** Distancia en metros entre dos coordenadas (fórmula de haversine). */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Índice de la parada más cercana a (lat, lon), o null si no hay
 * paradas o las coordenadas no son válidas.
 */
export function findNearestStopIndex(
  stops: RouteStop[],
  lat: number,
  lon: number,
): number | null {
  if (stops.length === 0) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let bestIndex: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < stops.length; i += 1) {
    const stop = stops[i];
    if (!stop) continue;
    const d = haversineDistanceMeters(lat, lon, stop.lat, stop.lon);
    if (d < bestDistance) {
      bestDistance = d;
      bestIndex = i;
    }
  }
  return bestIndex;
}

/**
 * Progreso del viaje a partir de la parada más cercana a la posición.
 *
 * - Sin posición (null): { currentIndex: null, nextIndex: null,
 *   passedCount: 0 } — la lista se muestra completa, sin progreso.
 * - Con posición: la parada más cercana es la actual (currentIndex);
 *   las anteriores a ella están pasadas (passedCount = currentIndex)
 *   y la siguiente a ella es la próxima parada (nextIndex), salvo
 *   que ya vayas en la última parada (nextIndex null).
 */
export function computeProgress(
  stops: RouteStop[],
  position: JourneyPosition | null | undefined,
): JourneyProgress {
  if (!position || stops.length === 0) {
    return { currentIndex: null, nextIndex: null, passedCount: 0 };
  }
  const currentIndex = findNearestStopIndex(stops, position.lat, position.lon);
  if (currentIndex === null) {
    return { currentIndex: null, nextIndex: null, passedCount: 0 };
  }
  const nextIndex = currentIndex + 1 < stops.length ? currentIndex + 1 : null;
  return { currentIndex, nextIndex, passedCount: currentIndex };
}

// ---- Direcciones de paradas ------------------------------------------

let stopAddressesCache: Record<string, StopAddressEntry> | null = null;
let stopAddressesPromise: Promise<Record<string, StopAddressEntry>> | null = null;

/**
 * Carga public/data/gtfs-stop-addresses.json una sola vez por sesión.
 * Devuelve {} si no carga: la UI muestra solo nombre y código.
 */
export async function loadStopAddresses(): Promise<Record<string, StopAddressEntry>> {
  if (stopAddressesCache) return stopAddressesCache;
  if (stopAddressesPromise) return stopAddressesPromise;
  stopAddressesPromise = (async (): Promise<Record<string, StopAddressEntry>> => {
    try {
      const res = await fetch(STOP_ADDRESSES_URL);
      if (!res.ok) return {};
      const data: unknown = await res.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
      const raw = (data as Record<string, unknown>).addresses;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
      const clean: Record<string, StopAddressEntry> = {};
      for (const [stopId, entry] of Object.entries(raw as Record<string, unknown>)) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const e = entry as Record<string, unknown>;
        if (typeof e.address !== 'string' || !e.address.trim()) continue;
        clean[stopId] = { address: e.address.trim(), approx: e.approx === true };
      }
      stopAddressesCache = clean;
      return clean;
    } catch {
      return {};
    }
  })();
  return stopAddressesPromise;
}

/** Dirección de una parada según el JSON o la caché local, o null. */
export async function getStopAddress(stopId: string): Promise<string | null> {
  const id = stopId.trim();
  if (!id) return null;
  const fromFile = (await loadStopAddresses())[id];
  if (fromFile) return fromFile.address;
  const fromLocal = readLocalAddressCache()[id];
  return fromLocal ?? null;
}

// ---- Geocodificación inversa bajo demanda (Nominatim) ----------------

function readLocalAddressCache(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STOP_ADDRESS_CACHE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) clean[k] = v.trim();
    }
    return clean;
  } catch {
    return {};
  }
}

function writeLocalAddressCache(stopId: string, address: string): void {
  try {
    const cache = readLocalAddressCache();
    cache[stopId] = address;
    localStorage.setItem(STOP_ADDRESS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Almacenamiento no disponible (modo privado, etc.): se sigue
    // sin caché, la dirección simplemente se vuelve a pedir.
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let lastReverseAtMs = 0;
/** Cola que serializa las peticiones para respetar 1 req/s. */
let reverseQueue: Promise<string | null> = Promise.resolve(null);

function formatReverseAddress(data: {
  display_name?: unknown;
  address?: Record<string, unknown>;
}): string | null {
  const addr = data.address ?? {};
  const road = typeof addr.road === 'string' ? addr.road : '';
  const house = typeof addr.house_number === 'string' ? addr.house_number : '';
  const suburb =
    typeof addr.suburb === 'string'
      ? addr.suburb
      : typeof addr.neighbourhood === 'string'
        ? addr.neighbourhood
        : '';
  const city =
    typeof addr.city === 'string'
      ? addr.city
      : typeof addr.town === 'string'
        ? addr.town
        : typeof addr.municipality === 'string'
          ? addr.municipality
          : '';
  const parts = [road + (house ? ` ${house}` : ''), suburb, city]
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return typeof data.display_name === 'string' && data.display_name
    ? data.display_name
    : null;
}

/**
 * Dirección aproximada de una parada por geocodificación inversa
 * (Nominatim / OpenStreetMap), SOLO bajo demanda. Orden de búsqueda:
 * caché local → JSON de direcciones → Nominatim (1 req/s). Guarda el
 * resultado en localStorage (clave duna_stop_addr_v1). Devuelve null
 * si no hay dirección o si Nominatim falla: la UI muestra solo
 * nombre y código, nunca inventa una dirección.
 */
export async function reverseGeocodeCached(
  stopId: string,
  lat: number,
  lon: number,
): Promise<string | null> {
  const id = stopId.trim();
  if (!id || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const fromLocal = readLocalAddressCache()[id];
  if (fromLocal) return fromLocal;
  const fromFile = (await loadStopAddresses())[id];
  if (fromFile) return fromFile.address;

  const task = reverseQueue.then(async (): Promise<string | null> => {
    // La caché pudo llenarse mientras se esperaba el turno.
    const cached = readLocalAddressCache()[id];
    if (cached) return cached;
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
      lastReverseAtMs = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), NOMINATIM_TIMEOUT_MS);
      try {
        const res = await fetch(`${NOMINATIM_REVERSE_URL}?${params.toString()}`, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            // En el navegador esta cabecera la controla el navegador y
            // se descarta; se envía para los entornos que la respetan.
            'User-Agent': "D' UNA",
          },
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          display_name?: unknown;
          address?: Record<string, unknown>;
        };
        const address = formatReverseAddress(data);
        if (address) writeLocalAddressCache(id, address);
        return address;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return null;
    }
  });
  // La cola nunca se rompe por un fallo: el siguiente turno espera
  // igualmente su turno aunque este haya devuelto null.
  reverseQueue = task.then(
    () => null,
    () => null,
  );
  return task;
}
