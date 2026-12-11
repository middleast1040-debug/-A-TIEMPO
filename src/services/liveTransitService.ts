/**
 * D' UNA — Servicio de tránsito en vivo (Fase 1, 2026-11-20; decodificador Fase 3).
 *
 * Objetivo: intentar leer posiciones REALES de TransMilenio (GTFS-Realtime)
 * y, solo si llegan datos reales, marcar la llegada como EN VIVO.
 * Si no hay datos reales, la app sigue con el horario ESTIMADO de siempre.
 * Nunca se inventa un "en vivo".
 *
 * Fuentes verificadas (ver research_notes/nuzun-apis-gratuitas-mundial-20261120-2202/report.md
 * y verificación Fase 3, 2026-11-20, en INTEGRACION-APIS-FASE3.md):
 * - TransMilenio publica GTFS-Realtime oficial, gratis y sin clave, en el
 *   dominio gtfs.transmilenio.gov.co (anunciado 4-nov-2026, CC BY-SA 4.0).
 *   Verificado en vivo 2026-11-20: https://gtfs.transmilenio.gov.co/ responde
 *   ("GTFS - Transmilenio") y docs/arquitectura.md del proyecto
 *   transmilenio-mcp (PRestrepo2312/transmilenio-mcp, leído en vivo)
 *   muestra bajo ese dominio los archivos positions.pb, tripupdates.pb y
 *   alerts.pb. La URL completa de cada feed (p. ej. la de positions.pb)
 *   NO se verificó con un fetch en vivo, así que NO hay ninguna URL de
 *   endpoint hardcodeada: la URL COMPLETA del feed se configura con la
 *   variable de entorno VITE_GTFS_RT_URL (ver .env.example).
 *   OJO CORS: el mismo docs/arquitectura.md advierte que el feed NO envía
 *   cabeceras CORS ("Versión del mapa para GitHub Pages con un proxy CORS"),
 *   así que un fetch directo desde el navegador fallará aunque la URL sea
 *   correcta: en la PWA la vía práctica es el proxy /api/vehicles (función
 *   serverless de Vercel, Fase 4) o Croma API. La URL del feed quedó
 *   VERIFICADA en vivo en Fase 4 (positions.pb → 7.115 vehículos).
 * - El feed GTFS-RT da POSICIÓN, no ETA: la llegada se calcula aquí
 *   interpolando la distancia del bus a la parada (haversine) con una
 *   velocidad media configurable. Es una ETA aproximada, no oficial.
 * - Alternativa limpia (REST JSON, sin protobuf): Croma API, clave gratis.
 *   Verificado en vivo 2026-11-20 en docs.usecroma.com: POST
 *   /co/transmilenio/vehicles/v1 (base https://api.croma.run según el
 *   README de croma-labs/transmilenio-live), con body JSON {route, page,
 *   per_page} y respuesta vehicles[] {vehicle_id, latitude, longitude,
 *   speed_kmh, route_id, route_code, ...}. Sin clave configurada no se llama.
 *
 * Decodificador (Fase 3): gtfs-realtime-bindings 2.2.0 instalado. Si el
 * endpoint responde protobuf, ya se decodifica de verdad con
 * transit_realtime.FeedMessage.decode(); si la decodificación falla, se
 * devuelve `estimado` con reason 'gtfs_rt_decode_error' (nunca se inventa
 * una posición). `needsDecoder` queda en el estado solo por compatibilidad:
 * con el decodificador instalado siempre es false.
 */

export type LiveSource = 'en_vivo' | 'estimado';

// Decodificador GTFS-Realtime (Fase 3): gtfs-realtime-bindings 2.2.0,
// clases oficiales de MobilityData generadas desde gtfs-realtime.proto.
// OJO: el paquete es CommonJS (module.exports = $root con la clave
// transit_realtime) y NO expone un export nombrado en ESM: hay que usar
// el import por defecto y acceder a .transit_realtime. Un
// `import { transit_realtime }` compila en tsc pero revienta en runtime
// (ERR_MODULE_NOT_FOUND / SyntaxError: does not provide an export named).
import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import { routeCodeForId, routeLongNameForId } from '../data/gtfsRoutesAll';

export interface LiveVehicle {
  vehicleId: string;
  /** Código del bus tal como viene en el feed (p. ej. "Z10-7367"). Solo el código, nunca el nombre del operador. */
  label?: string;
  /** Placa del bus (p. ej. "KYR819"). */
  licensePlate?: string;
  routeId?: string;
  routeCode?: string;
  /** Destino oficial de la ruta (route_long_name del GTFS, p. ej. "Terminal Norte"). */
  routeLongName?: string;
  lat: number;
  lon: number;
  speedKmh?: number;
  timestampMs: number;
}

export interface LiveArrival {
  routeId: string;
  routeCode: string;
  destination: string;
  /** Minutos estimados hasta que el bus llegue a la parada. */
  etaMinutes: number;
  source: LiveSource;
  /** Distancia del bus más cercano a la parada, si se conoce. */
  vehicleDistanceKm?: number;
  vehicleId?: string;
}

export interface LiveStatus {
  /** ¿Hay algún proveedor real configurado (proxy, GTFS-RT o Croma)? */
  configured: boolean;
  provider: 'proxy' | 'gtfs-rt' | 'croma' | null;
  /** ¿Falta el decodificador protobuf para leer el feed GTFS-RT? */
  needsDecoder: boolean;
  /** Motivo legible del último intento (para depurar, no para la UI). */
  lastReason: string;
  lastCheckedMs: number | null;
}

export interface LiveVehiclesResult {
  source: LiveSource;
  vehicles: LiveVehicle[];
  reason: string;
  needsDecoder: boolean;
  /** Proveedor que devolvió los datos (proxy = función /api/vehicles). */
  provider?: 'proxy' | 'croma' | 'gtfs-rt';
}

const FETCH_TIMEOUT_MS = 5000;
/** Velocidad media supuesta para convertir distancia en minutos (Bogotá, troncal). */
const DEFAULT_AVG_SPEED_KMH = 20;
/** Velocidad mínima para no dividir entre cero ni prometer llegadas imposibles. */
const MIN_SPEED_KMH = 8;

function env(name: string): string | undefined {
  // import.meta.env existe en Vite, pero no bajo Node/tsx: si no existe,
  // ninguna variable está configurada y el servicio usa el fallback honesto.
  let metaEnv: Record<string, string | undefined> | undefined;
  try {
    metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  } catch {
    metaEnv = undefined;
  }
  const value = metaEnv?.[name];
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/** URL COMPLETA del feed GTFS-RT VehiclePositions (con su ruta). Sin valor: no se intenta nada. */
export function getGtfsRtFeedUrl(): string | undefined {
  return env('VITE_GTFS_RT_URL');
}

/**
 * Base del proxy de buses en vivo (preparación 2026-11-28, SIN cambio
 * de comportamiento): VITE_LIVE_PROXY_URL es el origen del despliegue
 * de Vercel que sirve /api/vehicles, para que la app instalada (APK)
 * pueda pedir buses en vivo. Vacía = relativo al mismo origen, como
 * hoy. Sin valor por defecto: el despliegue solo se apunta cuando
 * Vercel se verifique tras subir el código a GitHub (el despliegue
 * viejo da 404 en /api/vehicles). Ver .env.example.
 */
export function liveProxyBase(): string {
  return (env('VITE_LIVE_PROXY_URL') ?? '').replace(/\/+$/, '');
}

/** URL del proxy para una consulta (misma forma que el relativo de hoy). */
export function liveVehiclesUrl(query: string): string {
  return `${liveProxyBase()}/api/vehicles?${query}`;
}

export function getLiveProvider(): LiveStatus['provider'] {
  if (env('VITE_CROMA_API_URL')) return 'croma';
  if (getGtfsRtFeedUrl()) return 'gtfs-rt';
  return null;
}

function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

/** Distancia en km entre dos coordenadas (haversine, mismo cálculo que gtfsColombiaService). */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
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

/**
 * ETA aproximada en minutos desde la posición del bus hasta la parada.
 * Nunca devuelve menos de 1 ni más de 120. Es una aproximación: no tiene
 * en cuenta semáforos, tráfico ni paradas intermedias.
 */
export function estimateEtaFromPosition(
  vehicleLat: number,
  vehicleLon: number,
  stopLat: number,
  stopLon: number,
  avgSpeedKmh: number = DEFAULT_AVG_SPEED_KMH,
): number {
  const distanceKm = haversineKm(vehicleLat, vehicleLon, stopLat, stopLon);
  const speed = Math.max(MIN_SPEED_KMH, Number.isFinite(avgSpeedKmh) ? avgSpeedKmh : DEFAULT_AVG_SPEED_KMH);
  const minutes = (distanceKm / speed) * 60;
  if (!Number.isFinite(minutes)) return 120;
  return Math.min(120, Math.max(1, Math.round(minutes)));
}

function toFiniteNumber(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Decodifica un FeedMessage GTFS-Realtime (protobuf) y devuelve los
 * vehículos con posición. Fase 3: usa gtfs-realtime-bindings.
 * - `vehicle.position.speed` viene en m/s en el feed → se convierte a km/h.
 * - `vehicle.timestamp` viene en segundos epoch → se convierte a ms.
 * - Entidades sin posición o con coordenadas no finitas se descartan,
 *   nunca se inventan. Se exporta para poder probarla con `tsx` sin red.
 */
/**
 * Segundos epoch (uint64) a milisegundos. protobufjs decodifica los
 * uint64 como objeto Long ({toNumber()}), no como number: hay que
 * soportar los dos, si no la hora real del bus se pierde y cae al
 * fallback de Date.now().
 */
function epochSecondsToMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value * 1000;
  const maybeLong = value as { toNumber?: () => number } | null | undefined;
  if (maybeLong && typeof maybeLong.toNumber === 'function') {
    const n = maybeLong.toNumber();
    if (Number.isFinite(n)) return n * 1000;
  }
  return Date.now();
}

export function decodeGtfsRtVehicles(buffer: ArrayBuffer): LiveVehicle[] {
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(buffer));
  const vehicles: LiveVehicle[] = [];
  for (const entity of feed.entity ?? []) {
    const v = entity.vehicle;
    if (!v?.position) continue;
    const lat = v.position.latitude;
    const lon = v.position.longitude;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const timestampMs = epochSecondsToMs(v.timestamp);
    // El feed trae algún vehículo aparcado con timestamp viejo: para
    // "en vivo" solo vale lo de los últimos 10 minutos (igual que el
    // proxy /api/vehicles.ts).
    if (Date.now() - timestampMs > 10 * 60 * 1000) continue;
    vehicles.push({
      vehicleId: String(v.vehicle?.id ?? entity.id ?? `gtfsrt-${vehicles.length}`),
      label: typeof v.vehicle?.label === 'string' && v.vehicle.label ? v.vehicle.label : undefined,
      licensePlate:
        typeof v.vehicle?.licensePlate === 'string' && v.vehicle.licensePlate
          ? v.vehicle.licensePlate
          : undefined,
      routeId: v.trip?.routeId ? String(v.trip.routeId) : undefined,
      routeCode: v.trip?.routeId ? routeCodeForId(String(v.trip.routeId)) : undefined,
      routeLongName: v.trip?.routeId ? routeLongNameForId(String(v.trip.routeId)) : undefined,
      lat,
      lon,
      speedKmh:
        typeof v.position.speed === 'number' && Number.isFinite(v.position.speed)
          ? v.position.speed * 3.6
          : undefined,
      timestampMs,
    });
  }
  return vehicles;
}

/**
 * Intenta leer vehículos reales por el proxy del mismo origen
 * (/api/vehicles, función serverless de Vercel, Fase 4). El proxy hace el
 * fetch al feed GTFS-RT del lado del servidor (sin CORS) y mapea el código
 * de ruta (H27) a sus routeId GTFS con la tabla oficial. Si el despliegue
 * no tiene /api/vehicles (vista previa local, 404) o el proxy falla, se
 * devuelve `estimado` y el llamador cae a Croma / GTFS-RT directo.
 * Con lat/lon de la parada, el proxy devuelve los buses más cercanos.
 */
async function tryProxyVehicles(
  routeCode?: string,
  stopLat?: number,
  stopLon?: number,
): Promise<LiveVehiclesResult> {
  try {
    const params = new URLSearchParams();
    if (routeCode) params.set('route', routeCode);
    if (stopLat !== undefined && stopLon !== undefined) {
      params.set('lat', String(stopLat));
      params.set('lon', String(stopLon));
    }
    params.set('limit', '10');
    const res = await fetchWithTimeout(liveVehiclesUrl(params.toString()), {}, 6000);
    if (!res.ok) {
      return { source: 'estimado', vehicles: [], reason: `proxy_http_${res.status}`, needsDecoder: false, provider: 'proxy' };
    }
    const data: unknown = await res.json();
    const obj = data as Record<string, unknown>;
    if (obj?.available !== true || !Array.isArray(obj?.vehicles)) {
      return { source: 'estimado', vehicles: [], reason: 'proxy_no_disponible', needsDecoder: false, provider: 'proxy' };
    }
    const vehicles: LiveVehicle[] = [];
    for (const item of obj.vehicles as unknown[]) {
      const v = item as Record<string, unknown>;
      const lat = toFiniteNumber(v.lat);
      const lon = toFiniteNumber(v.lon);
      if (lat === undefined || lon === undefined) continue;
      vehicles.push({
        vehicleId: String(v.vehicleId ?? v.vehicle_id ?? `proxy-${vehicles.length}`),
        label: typeof v.label === 'string' && v.label ? v.label : undefined,
        licensePlate: typeof v.licensePlate === 'string' && v.licensePlate ? v.licensePlate : undefined,
        routeId: typeof v.routeId === 'string' ? v.routeId : undefined,
        routeCode: typeof v.routeCode === 'string' ? v.routeCode : routeCode,
        routeLongName: typeof v.routeLongName === 'string' ? v.routeLongName : undefined,
        lat,
        lon,
        speedKmh: toFiniteNumber(v.speedKmh),
        timestampMs: toFiniteNumber(v.timestampMs) ?? Date.now(),
      });
    }
    if (vehicles.length === 0) {
      return { source: 'estimado', vehicles: [], reason: 'proxy_sin_vehiculos', needsDecoder: false, provider: 'proxy' };
    }
    return { source: 'en_vivo', vehicles, reason: 'proxy_ok', needsDecoder: false, provider: 'proxy' };
  } catch (err) {
    const reason = err instanceof Error && err.name === 'AbortError' ? 'proxy_timeout' : 'proxy_error_red';
    return { source: 'estimado', vehicles: [], reason, needsDecoder: false, provider: 'proxy' };
  }
}

/**
 * Intenta leer vehículos reales de Croma API (REST JSON, clave gratis).
 * Verificado en vivo 2026-11-20 (docs.usecroma.com + README de
 * croma-labs/transmilenio-live): POST a {base}/co/transmilenio/vehicles/v1
 * con body JSON {route, page, per_page}; la base por defecto es
 * https://api.croma.run. VITE_CROMA_API_URL admite la base o la URL
 * completa del endpoint. Respuesta: vehicles[] con latitude/longitude/
 * speed_kmh/route_id/route_code. Si no reconoce ningún vehículo, devuelve
 * lista vacía en lugar de inventar datos.
 */
async function tryCromaVehicles(routeCode?: string): Promise<LiveVehiclesResult> {
  const configuredUrl = env('VITE_CROMA_API_URL');
  const apiKey = env('VITE_CROMA_API_KEY');
  if (!configuredUrl) {
    return { source: 'estimado', vehicles: [], reason: 'sin_configurar', needsDecoder: false };
  }
  const endpoint = configuredUrl.includes('/vehicles/v1')
    ? configuredUrl
    : `${configuredUrl.replace(/\/$/, '')}/co/transmilenio/vehicles/v1`;
  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        ...(routeCode ? { route: routeCode } : {}),
        page: 1,
        per_page: 100,
      }),
    });
    if (!res.ok) {
      return { source: 'estimado', vehicles: [], reason: `croma_http_${res.status}`, needsDecoder: false };
    }
    const data: unknown = await res.json();
    const list: unknown[] = Array.isArray((data as Record<string, unknown>)?.vehicles)
      ? ((data as Record<string, unknown>).vehicles as unknown[])
      : Array.isArray(data)
        ? data
        : [];
    const vehicles: LiveVehicle[] = [];
    for (const item of list) {
      const v = item as Record<string, unknown>;
      const lat = toFiniteNumber(v.latitude ?? v.lat);
      const lon = toFiniteNumber(v.longitude ?? v.lon ?? v.lng);
      if (lat === undefined || lon === undefined) continue;
      vehicles.push({
        vehicleId: String(v.vehicle_id ?? v.id ?? `croma-${vehicles.length}`),
        routeId: typeof v.route_id === 'string' ? v.route_id : undefined,
        routeCode: typeof v.route_code === 'string' ? v.route_code : routeCode,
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
    if (vehicles.length === 0) {
      return { source: 'estimado', vehicles: [], reason: 'croma_sin_vehiculos', needsDecoder: false };
    }
    return { source: 'en_vivo', vehicles, reason: 'croma_ok', needsDecoder: false };
  } catch (err) {
    const reason = err instanceof Error && err.name === 'AbortError' ? 'croma_timeout' : 'croma_error_red';
    return { source: 'estimado', vehicles: [], reason, needsDecoder: false };
  }
}

/**
 * Intenta leer el feed GTFS-Realtime de TransMilenio.
 * Solo se llama si VITE_GTFS_RT_URL tiene la URL completa del feed
 * (ver .env.example: la ruta exacta NO está verificada con un fetch en
 * vivo; los archivos positions.pb / tripupdates.pb / alerts.pb bajo
 * gtfs.transmilenio.gov.co están documentados en docs/arquitectura.md
 * del proyecto transmilenio-mcp).
 * Fase 3: el feed protobuf YA se decodifica con gtfs-realtime-bindings.
 * Si el endpoint responde JSON (proxy), se lee como JSON. Si la
 * decodificación falla, devuelve `estimado` (nunca inventa posiciones).
 * Nota CORS: el feed no envía cabeceras CORS, así que en el navegador
 * el fetch directo puede fallar aunque la URL sea correcta; en ese caso
 * la vía práctica es Croma API o un proxy (ver reason 'gtfs_rt_error_red').
 */
async function tryGtfsRtVehicles(): Promise<LiveVehiclesResult> {
  const feedUrl = getGtfsRtFeedUrl();
  if (!feedUrl) {
    return { source: 'estimado', vehicles: [], reason: 'sin_configurar', needsDecoder: false };
  }
  try {
    const res = await fetchWithTimeout(feedUrl, { headers: { Accept: 'application/x-protobuf' } });
    if (!res.ok) {
      return { source: 'estimado', vehicles: [], reason: `gtfs_rt_http_${res.status}`, needsDecoder: false };
    }
    const contentType = res.headers.get('content-type') ?? '';
    // Un proxy JSON del feed sí se puede leer (mismo esquema tolerante que Croma).
    if (contentType.includes('json')) {
      const data: unknown = await res.json();
      const list: unknown[] = Array.isArray(data) ? data : [];
      const vehicles: LiveVehicle[] = [];
      for (const item of list) {
        const v = item as Record<string, unknown>;
        const lat = toFiniteNumber(v.lat ?? v.latitude);
        const lon = toFiniteNumber(v.lon ?? v.longitude ?? v.lng);
        if (lat === undefined || lon === undefined) continue;
        vehicles.push({
          vehicleId: String(v.id ?? v.vehicle_id ?? `gtfsrt-${vehicles.length}`),
          lat,
          lon,
          timestampMs: Date.now(),
        });
      }
      if (vehicles.length === 0) {
        return { source: 'estimado', vehicles: [], reason: 'gtfs_rt_sin_vehiculos', needsDecoder: false };
      }
      return { source: 'en_vivo', vehicles, reason: 'gtfs_rt_ok', needsDecoder: false };
    }
    // Protobuf binario: decodificar de verdad (Fase 3).
    const buffer = await res.arrayBuffer();
    let vehicles: LiveVehicle[];
    try {
      vehicles = decodeGtfsRtVehicles(buffer);
    } catch {
      return { source: 'estimado', vehicles: [], reason: 'gtfs_rt_decode_error', needsDecoder: false };
    }
    if (vehicles.length === 0) {
      return { source: 'estimado', vehicles: [], reason: 'gtfs_rt_sin_vehiculos', needsDecoder: false };
    }
    return { source: 'en_vivo', vehicles, reason: 'gtfs_rt_ok', needsDecoder: false };
  } catch (err) {
    const reason = err instanceof Error && err.name === 'AbortError' ? 'gtfs_rt_timeout' : 'gtfs_rt_error_red';
    return { source: 'estimado', vehicles: [], reason, needsDecoder: false };
  }
}

/** Intenta leer posiciones reales, en este orden (Fase 4):
 * 1) proxy /api/vehicles (mismo origen, sin CORS; funciona en Vercel sin
 *    claves, con el feed GTFS-RT verificado y el mapeo de rutas oficial);
 * 2) Croma directo (si hay VITE_CROMA_API_URL);
 * 3) GTFS-RT directo (si hay VITE_GTFS_RT_URL; en el navegador suele
 *    fallar por CORS, por eso el proxy va primero).
 * Sin proxy ni variables configuradas → `estimado` (nunca se inventa). */
export async function fetchLiveVehicles(
  routeCode?: string,
  stopLat?: number,
  stopLon?: number,
): Promise<LiveVehiclesResult> {
  const proxy = await tryProxyVehicles(routeCode, stopLat, stopLon);
  if (proxy.source === 'en_vivo') return proxy;
  const provider = getLiveProvider();
  if (!provider) {
    return { source: 'estimado', vehicles: [], reason: proxy.reason, needsDecoder: false, provider: 'proxy' };
  }
  if (provider === 'croma') return tryCromaVehicles(routeCode);
  return tryGtfsRtVehicles();
}

export interface LiveVehicleByCodeResult {
  source: LiveSource;
  /** El bus encontrado (el primero, el de coincidencia más exacta), o null si no está en vivo ahora. */
  vehicle: LiveVehicle | null;
  reason: string;
  provider?: 'proxy' | 'croma' | 'gtfs-rt';
}

/**
 * Busca UN bus por su código (Fase 5, p. ej. "Z10-7367") o por su placa
 * (p. ej. "KYR819") en el proxy /api/vehicles. Solo el código del bus:
 * el nombre del operador NO viene en el feed y NO se muestra.
 * Sin proxy desplegado (vista previa local) devuelve `estimado` con el
 * motivo, nunca un bus inventado.
 */
export async function fetchLiveVehicleByCode(code: string): Promise<LiveVehicleByCodeResult> {
  const query = code.trim().toUpperCase();
  if (!query || !/^[A-Z0-9-]+$/.test(query) || query.length > 20) {
    return { source: 'estimado', vehicle: null, reason: 'codigo_invalido' };
  }
  try {
    const params = new URLSearchParams({ vehicle: query, limit: '5' });
    const res = await fetchWithTimeout(liveVehiclesUrl(params.toString()), {}, 6000);
    if (!res.ok) {
      return { source: 'estimado', vehicle: null, reason: `proxy_http_${res.status}`, provider: 'proxy' };
    }
    const data: unknown = await res.json();
    const obj = data as Record<string, unknown>;
    if (obj?.available !== true || !Array.isArray(obj?.vehicles)) {
      return { source: 'estimado', vehicle: null, reason: 'proxy_no_disponible', provider: 'proxy' };
    }
    const list = obj.vehicles as Array<Record<string, unknown>>;
    if (list.length === 0) {
      return { source: 'estimado', vehicle: null, reason: 'bus_no_encontrado', provider: 'proxy' };
    }
    const v = list[0];
    const lat = toFiniteNumber(v.lat);
    const lon = toFiniteNumber(v.lon);
    if (lat === undefined || lon === undefined) {
      return { source: 'estimado', vehicle: null, reason: 'proxy_sin_posicion', provider: 'proxy' };
    }
    return {
      source: 'en_vivo',
      vehicle: {
        vehicleId: String(v.vehicleId ?? v.vehicle_id ?? 'desconocido'),
        label: typeof v.label === 'string' && v.label ? v.label : undefined,
        licensePlate: typeof v.licensePlate === 'string' && v.licensePlate ? v.licensePlate : undefined,
        routeId: typeof v.routeId === 'string' ? v.routeId : undefined,
        routeCode: typeof v.routeCode === 'string' ? v.routeCode : undefined,
        routeLongName: typeof v.routeLongName === 'string' ? v.routeLongName : undefined,
        lat,
        lon,
        speedKmh: toFiniteNumber(v.speedKmh),
        timestampMs: toFiniteNumber(v.timestampMs) ?? Date.now(),
      },
      reason: 'proxy_ok',
      provider: 'proxy',
    };
  } catch (err) {
    const reason = err instanceof Error && err.name === 'AbortError' ? 'proxy_timeout' : 'proxy_error_red';
    return { source: 'estimado', vehicle: null, reason, provider: 'proxy' };
  }
}

let lastStatus: LiveStatus = {
  configured: false,
  provider: null,
  needsDecoder: false,
  lastReason: 'sin_configurar',
  lastCheckedMs: null,
};

/** Estado del último intento (para la UI: solo informativo, nunca afirma "en vivo" sin datos).
 * Si ya hubo un intento, se devuelve tal cual (incluido el proxy, que no
 * depende de variables de entorno); si no, se deduce de la configuración. */
export function getLiveStatus(): LiveStatus {
  if (lastStatus.lastCheckedMs !== null) return { ...lastStatus };
  return { ...lastStatus, configured: getLiveProvider() !== null, provider: getLiveProvider() };
}

/**
 * Llegadas para una ruta y una parada.
 * - Con datos reales: ETA calculada desde la posición del bus más cercano.
 * - Sin datos reales: devuelve la ETA programada que se le pasa
 *   (scheduledEtaMinutes) marcada como `estimado`. Nunca marca en_vivo falso.
 */
export async function getLiveArrivals(
  routeId: string,
  routeCode: string,
  destination: string,
  stopLat: number | undefined,
  stopLon: number | undefined,
  scheduledEtaMinutes: number,
): Promise<LiveArrival[]> {
  const fallback: LiveArrival = {
    routeId,
    routeCode,
    destination,
    etaMinutes: Math.max(1, Math.round(scheduledEtaMinutes)),
    source: 'estimado',
  };
  const result = await fetchLiveVehicles(routeCode, stopLat, stopLon);
  lastStatus = {
    configured: result.source === 'en_vivo' || getLiveProvider() !== null,
    provider: result.provider ?? getLiveProvider(),
    needsDecoder: result.needsDecoder,
    lastReason: result.reason,
    lastCheckedMs: Date.now(),
  };
  if (result.source !== 'en_vivo' || result.vehicles.length === 0) return [fallback];
  if (stopLat === undefined || stopLon === undefined) return [fallback];

  let nearest: LiveVehicle | undefined;
  let nearestKm = Number.POSITIVE_INFINITY;
  for (const vehicle of result.vehicles) {
    const d = haversineKm(vehicle.lat, vehicle.lon, stopLat, stopLon);
    if (d < nearestKm) {
      nearestKm = d;
      nearest = vehicle;
    }
  }
  if (!nearest) return [fallback];
  return [
    {
      routeId,
      routeCode,
      destination,
      etaMinutes: estimateEtaFromPosition(nearest.lat, nearest.lon, stopLat, stopLon, nearest.speedKmh),
      source: 'en_vivo',
      vehicleDistanceKm: Math.round(nearestKm * 10) / 10,
      vehicleId: nearest.vehicleId,
    },
  ];
}
