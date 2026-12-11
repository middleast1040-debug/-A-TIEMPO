/**
 * D' UNA — Proxy en vivo /api/vehicles (Fase 4, 2026-11-20).
 *
 * Función serverless de Vercel (Node). El navegador NO puede leer el feed
 * GTFS-Realtime directo: gtfs.transmilenio.gov.co NO envía cabeceras CORS
 * (verificado 2026-11-20: la respuesta trae Cross-Origin-Resource-Policy:
 * same-origin y NINGÚN Access-Control-Allow-Origin). Este proxy hace el
 * fetch del lado del servidor (sin CORS) y devuelve JSON pequeño al cliente.
 *
 * Feed VERIFICADO en vivo 2026-11-20 (curl desde servidor):
 * - https://gtfs.transmilenio.gov.co/positions.pb → HTTP 200, 824.932 bytes,
 *   decodifica a 7.115 vehículos reales, 659 rutas, timestamps frescos.
 * - https://gtfs.transmilenio.gov.co/tripupdates.pb → HTTP 200, 8,8 MB.
 * - https://gtfs.transmilenio.gov.co/alerts.pb → HTTP 200, 109 KB.
 * La URL por defecto es la verificada; se puede sobreescribir con la
 * variable de entorno del servidor GTFS_RT_URL (sin VITE_: nunca llega
 * al cliente). NO se hardcodea nada que no se haya verificado.
 *
 * Mapeo código→route_id: el feed solo trae routeId numéricos (H27 →
 * '14079'). Fase 5: mapa COMPLETO del GTFS oficial (1.057 rutas) en
 * ../src/data/gtfsRouteMap.ts (generado desde routes.txt: route_id → short_name y
 * long_name). Sin él, un bus como Z10-7367 (routeId 12951) no tendría
 * código de ruta legible (B907) ni destino oficial (Terminal Norte).
 * Códigos sin mapeo (C115, A8-1, B1, E21): no están en el GTFS oficial.
 *
 * Búsqueda por código de bus (Fase 5): GET /api/vehicles?vehicle=Z10-7367
 *   vehicle: código del bus tal como lo muestra el feed (label, p. ej.
 *   Z10-7367) o placa (KYR819). Coincidencia exacta de label primero,
 *   luego parcial de label, luego placa. Devuelve el vehículo con label,
 *   placa, routeCode, destino oficial (route_long_name) y posición.
 *   El nombre del operador concesionario NO viene en el feed GTFS
 *   (la agencia es genérica, p. ej. "Zonal-Urbano") y NO se devuelve.
 *   El letrero exacto del bus (trip_headsign) está VACÍO en el GTFS
 *   oficial (0 de 180.965 trips lo tienen, verificado 2026-11-20), así
 *   que el destino que se muestra es el route_long_name oficial.
 *
 * GET /api/vehicles?route=H27&lat=4.66&lon=-74.07&limit=10
 *   route: código de ruta (H27, Z8…) o routeId numérico. Sin route: todos.
 *   vehicle: código del bus (label, p. ej. Z10-7367) o placa (KYR819).
 *   lat/lon: si vienen, ordena por distancia y devuelve los más cercanos.
 *   limit: 1–500, por defecto 100 (5 si se busca por vehicle).
 *   source: auto (defecto) | gtfs-rt | croma.
 * Respuesta 200: {available:true, source, count, total, vehicles:[{
 *   routeId, routeCode?, routeLongName?, vehicleId, label?, licensePlate?,
 *   lat, lon, speedKmh?, bearing?, timestampMs}], fetchedAt, cached}
 * Errores: 502 {available:false, reason} — nunca se inventan vehículos.
 *
 * Croma (opcional, clave del servidor CROMA_API_KEY, nunca al cliente):
 * si el feed GTFS falla y hay clave, se intenta POST
 * {CROMA_API_URL}/co/transmilenio/vehicles/v1 {route, page, per_page}.
 *
 * Cache: la lista completa de vehículos se guarda en memoria 15 s
 * (el feed se regenera cada 60–75 s); el filtro por ruta/distancia se
 * aplica por petición. No hay persistencia entre invocaciones frías.
 */

// @types/node no está en "types" del tsconfig (solo vite/client), así que
// se declara el mínimo de process.env que usa esta función.
declare const process: { env: Record<string, string | undefined> };

// gtfs-realtime-bindings es CommonJS (module.exports = $root): hay que
// usar el import por defecto y .transit_realtime, igual que en el cliente
// (ver liveTransitService.ts, Fase 3).
import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
// El mapa de rutas NO se importa como módulo: ni el import estático
// (500 FUNCTION_INVOCATION_FAILED al cargar, 2026-11-29) ni el
// dinámico (no cargaba, routeMap 'no_disponible') funcionan en Vercel
// — el módulo no queda cargable en el bundle de la función. El mapa
// vive como JSON estático en public/data/gtfs-route-map.json (siempre
// publicado por Vercel) y se carga por HTTP desde el mismo despliegue,
// con lectura del disco como fallback local. Si la carga falla, la
// función sigue sirviendo buses (el código se trata como routeId
// directo) y la respuesta lo marca con routeMap: 'no_disponible'.
import fs from 'node:fs';

/** Tipos mínimos de Vercel (sin instalar @vercel/node). */
interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
}
interface VercelResponse {
  status(code: number): VercelResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

export interface ProxyVehicle {
  routeId?: string;
  routeCode?: string;
  /** Destino oficial de la ruta (route_long_name del GTFS, p. ej. "Terminal Norte"). */
  routeLongName?: string;
  vehicleId: string;
  /** Código del bus tal como viene en el feed (p. ej. "Z10-7367"). Solo el código, nunca el nombre del operador. */
  label?: string;
  /** Placa del bus (p. ej. "KYR819"). */
  licensePlate?: string;
  lat: number;
  lon: number;
  speedKmh?: number;
  /** Rumbo del bus en grados (0–359, 0 = norte). Solo si el feed GTFS-Realtime trae `bearing`; si no lo trae, el campo se omite y el cliente usa 0 (nunca se inventa un rumbo). */
  bearing?: number;
  timestampMs: number;
}

/** URL verificada del feed VehiclePositions (ver cabecera del archivo). */
const DEFAULT_FEED_URL = 'https://gtfs.transmilenio.gov.co/positions.pb';
const DEFAULT_CROMA_BASE = 'https://api.croma.run';
const FETCH_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 15_000;
const MAX_LIMIT = 500;

/** Código de ruta → route_id GTFS (mapa COMPLETO, Fase 5, generado desde routes.txt). Se llena con loadRouteMap() antes de usarlo. */
let ROUTE_IDS: Record<string, string[]> = {};
let ROUTE_ID_TO_CODE: Record<string, string> = {};
let ROUTE_ID_TO_LONG_NAME: Record<string, string> = {};
/** true cuando el mapa se cargó bien; false si falló (se sigue sirviendo sin él). */
let routeMapOk = false;
/** Último intento de carga (ms). Un fallo NO se fija para siempre: se
 * reintenta si pasaron más de 30 s, porque el primer intento puede
 * correr antes de que el asset estático termine de propagarse y la
 * instancia tibia seguiría devolviendo no_disponible. */
let routeMapLastTryMs = 0;
let routeMapLastError = '';
const ROUTE_MAP_RETRY_MS = 30_000;
/** Dominio del despliegue, por si el header host no llega. */
const ROUTE_MAP_FALLBACK_HOST = 'a-tiempo-colombia.vercel.app';

function assignRouteMap(j: {
  codeToRouteIds?: Record<string, string[]>;
  routeIdToCode?: Record<string, string>;
  routeIdToLongName?: Record<string, string>;
}): boolean {
  if (!j.codeToRouteIds || !j.routeIdToCode || !j.routeIdToLongName) return false;
  ROUTE_IDS = j.codeToRouteIds;
  ROUTE_ID_TO_CODE = j.routeIdToCode;
  ROUTE_ID_TO_LONG_NAME = j.routeIdToLongName;
  return true;
}

/** Carga perezosa del mapa de rutas (una vez por instancia; reintenta si el último fallo tiene más de 30 s). */
async function loadRouteMap(req: VercelRequest): Promise<boolean> {
  if (routeMapOk) return true;
  const now = Date.now();
  if (routeMapLastTryMs && now - routeMapLastTryMs < ROUTE_MAP_RETRY_MS) return false;
  routeMapLastTryMs = now;
  // 1) Desde el mismo despliegue: el JSON es un asset estático de public/.
  try {
    const host = (req.headers as Record<string, string | string[] | undefined> | undefined)?.host;
    const hostStr = (Array.isArray(host) ? host[0] : host) || ROUTE_MAP_FALLBACK_HOST;
    const res = await fetch(`https://${hostStr}/data/gtfs-route-map.json`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      routeMapLastError = `fetch ${res.status} ${hostStr}`;
    } else if (assignRouteMap(await res.json())) {
      routeMapOk = true;
      return true;
    } else {
      routeMapLastError = 'json sin las 3 claves';
    }
  } catch (e) {
    routeMapLastError = e instanceof Error ? e.message : String(e);
  }
  // 2) Fallback local (desarrollo / pruebas): leer el JSON del disco
  // (ruta relativa al directorio del proyecto).
  try {
    if (assignRouteMap(JSON.parse(fs.readFileSync('public/data/gtfs-route-map.json', 'utf8')))) {
      routeMapOk = true;
      return true;
    }
  } catch (e) {
    if (!routeMapLastError) routeMapLastError = e instanceof Error ? e.message : String(e);
  }
  routeMapOk = false;
  return false;
}

function firstQueryValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

function parseNumber(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** uint64 de protobufjs (Long) o number → milisegundos epoch. */
function epochSecondsToMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value * 1000;
  const maybeLong = value as { toNumber?: () => number } | null | undefined;
  if (maybeLong && typeof maybeLong.toNumber === 'function') {
    const n = maybeLong.toNumber();
    if (Number.isFinite(n)) return n * 1000;
  }
  return Date.now();
}

function decodeFeed(buffer: ArrayBuffer): ProxyVehicle[] {
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(buffer));
  const vehicles: ProxyVehicle[] = [];
  for (const entity of feed.entity ?? []) {
    const v = entity.vehicle;
    if (!v?.position) continue;
    const lat = v.position.latitude;
    const lon = v.position.longitude;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const routeId = v.trip?.routeId ? String(v.trip.routeId) : undefined;
    const timestampMs = epochSecondsToMs(v.timestamp);
    // El feed trae algún vehículo aparcado con timestamp viejo: para
    // "en vivo" solo vale lo de los últimos 10 minutos.
    if (Date.now() - timestampMs > 10 * 60 * 1000) continue;
    vehicles.push({
      routeId,
      routeCode: routeId ? ROUTE_ID_TO_CODE[routeId] : undefined,
      routeLongName: routeId ? ROUTE_ID_TO_LONG_NAME[routeId] : undefined,
      vehicleId: String(v.vehicle?.id ?? entity.id ?? `gtfsrt-${vehicles.length}`),
      label: typeof v.vehicle?.label === 'string' && v.vehicle.label ? v.vehicle.label : undefined,
      licensePlate:
        typeof v.vehicle?.licensePlate === 'string' && v.vehicle.licensePlate
          ? v.vehicle.licensePlate
          : undefined,
      lat,
      lon,
      speedKmh:
        typeof v.position.speed === 'number' && Number.isFinite(v.position.speed)
          ? v.position.speed * 3.6
          : undefined,
      bearing:
        typeof v.position.bearing === 'number' && Number.isFinite(v.position.bearing)
          ? ((v.position.bearing % 360) + 360) % 360
          : undefined,
      timestampMs,
    });
  }
  return vehicles;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

let cache: { at: number; vehicles: ProxyVehicle[] } | null = null;

async function fetchGtfsRtVehicles(): Promise<{ vehicles: ProxyVehicle[]; cached: boolean }> {
  const now = Date.now();
  if (cache && now - cache.at < CACHE_TTL_MS) return { vehicles: cache.vehicles, cached: true };
  const feedUrl = (process.env.GTFS_RT_URL ?? '').trim() || DEFAULT_FEED_URL;
  const res = await fetchWithTimeout(feedUrl, {
    headers: { Accept: 'application/x-protobuf', 'User-Agent': 'DUNA/0.1 (+https://a-tiempo-colombia.vercel.app)' },
  });
  if (!res.ok) throw new Error(`gtfs_rt_http_${res.status}`);
  const buffer = await res.arrayBuffer();
  const vehicles = decodeFeed(buffer);
  cache = { at: now, vehicles };
  return { vehicles, cached: false };
}

function toFiniteNumber(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(n) ? n : undefined;
}

async function fetchCromaVehicles(routeCode?: string): Promise<ProxyVehicle[]> {
  const apiKey = (process.env.CROMA_API_KEY ?? '').trim();
  if (!apiKey) throw new Error('croma_sin_clave');
  const base = (process.env.CROMA_API_URL ?? '').trim() || DEFAULT_CROMA_BASE;
  const endpoint = base.includes('/vehicles/v1')
    ? base
    : `${base.replace(/\/$/, '')}/co/transmilenio/vehicles/v1`;
  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ ...(routeCode ? { route: routeCode } : {}), page: 1, per_page: 100 }),
    },
    5000,
  );
  if (!res.ok) throw new Error(`croma_http_${res.status}`);
  const data: unknown = await res.json();
  const list: unknown[] = Array.isArray((data as Record<string, unknown>)?.vehicles)
    ? ((data as Record<string, unknown>).vehicles as unknown[])
    : Array.isArray(data)
      ? data
      : [];
  const vehicles: ProxyVehicle[] = [];
  for (const item of list) {
    const v = item as Record<string, unknown>;
    const lat = toFiniteNumber(v.latitude ?? v.lat);
    const lon = toFiniteNumber(v.longitude ?? v.lon ?? v.lng);
    if (lat === undefined || lon === undefined) continue;
    const routeId = typeof v.route_id === 'string' ? v.route_id : undefined;
    vehicles.push({
      routeId,
      routeCode: typeof v.route_code === 'string' ? v.route_code : routeCode ?? (routeId ? ROUTE_ID_TO_CODE[routeId] : undefined),
      routeLongName: routeId ? ROUTE_ID_TO_LONG_NAME[routeId] : undefined,
      vehicleId: String(v.vehicle_id ?? v.id ?? `croma-${vehicles.length}`),
      label: typeof v.label === 'string' && v.label ? v.label : typeof v.vehicle_code === 'string' ? v.vehicle_code : undefined,
      licensePlate: typeof v.license_plate === 'string' && v.license_plate ? v.license_plate : typeof v.plate === 'string' ? v.plate : undefined,
      lat,
      lon,
      speedKmh: toFiniteNumber(v.speed_kmh ?? v.speed),
      timestampMs: (() => {
        const raw = v.reported_at;
        if (typeof raw === 'number' && Number.isFinite(raw)) return raw * 1000;
        if (typeof raw === 'string') {
          const parsed = Date.parse(raw);
          return Number.isFinite(parsed) ? parsed : Date.now();
        }
        return Date.now();
      })(),
    });
  }
  return vehicles;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.status(405).json({ available: false, reason: 'metodo_no_permitido' });
    return;
  }
  const q = req.query;
  const routeParam = firstQueryValue(q.route)?.trim();
  const vehicleParam = firstQueryValue(q.vehicle)?.trim();
  const lat = parseNumber(firstQueryValue(q.lat));
  const lon = parseNumber(firstQueryValue(q.lon));
  const limitRaw = parseNumber(firstQueryValue(q.limit));
  const source = (firstQueryValue(q.source) ?? 'auto').trim().toLowerCase();

  if (vehicleParam !== undefined && (vehicleParam.length > 20 || !/^[A-Za-z0-9-]+$/.test(vehicleParam))) {
    res.status(400).json({ available: false, reason: 'codigo_bus_invalido' });
    return;
  }

  if ((lat !== undefined && (lat < -90 || lat > 90)) || (lon !== undefined && (lon < -180 || lon > 180))) {
    res.status(400).json({ available: false, reason: 'coordenadas_invalidas' });
    return;
  }
  if ((lat === undefined) !== (lon === undefined)) {
    res.status(400).json({ available: false, reason: 'lat_lon_incompletos' });
    return;
  }
  if (routeParam !== undefined && routeParam.length > 20) {
    res.status(400).json({ available: false, reason: 'ruta_invalida' });
    return;
  }
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.floor(limitRaw ?? (vehicleParam ? 5 : 100))));

  // Mapa de rutas (perezoso, ver arriba): se carga antes de resolver
  // el filtro y de decodificar, para que routeCode/destino salgan bien.
  // El mapa se carga perezoso (ver cabecera): si falla, se sirve sin él.
  const routeMapLoaded = await loadRouteMap(req);

  // Resolver el filtro de ruta: código (H27) → routeIds, o routeId directo.
  let routeIds: string[] | undefined;
  let routeCode: string | undefined;
  if (routeParam) {
    const upper = routeParam.toUpperCase();
    routeIds = ROUTE_IDS[upper];
    if (routeIds) {
      routeCode = upper;
    } else {
      // routeId numérico directo (o código sin mapeo: no se inventa nada,
      // se filtra por igualdad y el resultado puede ser vacío).
      routeIds = [routeParam];
    }
  }

  let vehicles: ProxyVehicle[] = [];
  let provider: 'gtfs-rt' | 'croma' = 'gtfs-rt';
  let cached = false;
  let lastError = '';
  try {
    if (source === 'croma') {
      vehicles = await fetchCromaVehicles(routeCode ?? routeParam);
      provider = 'croma';
    } else {
      const result = await fetchGtfsRtVehicles();
      vehicles = result.vehicles;
      cached = result.cached;
    }
  } catch (err) {
    lastError = err instanceof Error ? err.message : 'gtfs_rt_error_red';
    // Fallback a Croma solo si hay clave configurada en el servidor.
    if (source !== 'croma' && (process.env.CROMA_API_KEY ?? '').trim()) {
      try {
        vehicles = await fetchCromaVehicles(routeCode ?? routeParam);
        provider = 'croma';
      } catch (cromaErr) {
        res.status(502).json({ available: false, reason: lastError, cromaReason: cromaErr instanceof Error ? cromaErr.message : 'croma_error_red' });
        return;
      }
    } else {
      res.status(502).json({ available: false, reason: lastError });
      return;
    }
  }

  const total = vehicles.length;
  if (routeIds) {
    vehicles = vehicles.filter((v) => v.routeId !== undefined && routeIds.includes(v.routeId));
  }
  if (vehicleParam) {
    // Búsqueda por código de bus (Fase 5): solo el código, nunca el operador.
    // Orden: label exacto → label parcial → placa exacta → placa parcial → id interno.
    const needle = vehicleParam.toUpperCase();
    const rank = (v: ProxyVehicle): number => {
      const label = (v.label ?? '').toUpperCase();
      const plate = (v.licensePlate ?? '').toUpperCase();
      if (label === needle) return 0;
      if (label.includes(needle)) return 1;
      if (plate === needle) return 2;
      if (plate.includes(needle)) return 3;
      if (v.vehicleId.toUpperCase() === needle) return 4;
      return -1;
    };
    vehicles = vehicles
      .map((v) => ({ v, r: rank(v) }))
      .filter(({ r }) => r >= 0)
      .sort((a, b) => a.r - b.r || b.v.timestampMs - a.v.timestampMs)
      .map(({ v }) => v);
  }
  if (lat !== undefined && lon !== undefined) {
    vehicles = vehicles
      .map((v) => ({ v, d: haversineKm(lat, lon, v.lat, v.lon) }))
      .sort((a, b) => a.d - b.d)
      .map(({ v }) => v);
  }
  vehicles = vehicles.slice(0, limit);

  res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
  res.status(200).json({
    available: true,
    source: provider,
    count: vehicles.length,
    total,
    vehicles,
    fetchedAt: new Date().toISOString(),
    cached,
    routeMap: routeMapLoaded ? 'ok' : 'no_disponible',
    // Diagnóstico temporal: ?debug=1 muestra por qué no cargó el mapa.
    ...(q.debug === '1' && !routeMapLoaded ? { routeMapError: routeMapLastError } : {}),
  });
}
