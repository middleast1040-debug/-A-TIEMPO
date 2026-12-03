/**
 * D' UNA — Viajes cancelados y desvíos visibles (Fase: alertas GTFS-RT).
 *
 * Cliente de alertas/cancelaciones de TransMilenio. Descarga y decodifica
 * los feeds OFICIALES GTFS-Realtime:
 *   - https://gtfs.transmilenio.gov.co/tripupdates.pb  (viajes cancelados)
 *   - https://gtfs.transmilenio.gov.co/alerts.pb       (avisos / desvíos)
 *
 * VERIFICADO EN VIVO 2026-11-23 09:55 -05 (Bogotá), con peticiones reales
 * desde la VM (curl + gtfs-realtime-bindings 2.2.0):
 *   - tripupdates.pb: HTTP 200, 8.061.174 bytes, 78.296 entidades.
 *     1.618 TripUpdate con trip.schedule_relationship = CANCELED (2,1 %),
 *     76.274 SCHEDULED y 404 ADDED. TODOS los cancelados traen trip_id,
 *     route_id, start_time y start_date útiles (ej. trip "BC29D0008.3.12738",
 *     route_id 12738, salida 06:26:30 del 2026-11-23; 426 route_id distintos;
 *     la ruta con más cancelados ese día fue 13669 = "6-1", con 20).
 *   - alerts.pb: HTTP 200, 55.981 bytes, 230 ServiceAlert. TODAS con
 *     cause = UNKNOWN_CAUSE y effect = DETOUR, con texto (header y
 *     description) y informed_entity con route_id (114 rutas distintas).
 *     Ejemplo real: header "obras acueducto fontibon", description
 *     "Novedad en la operacion en linea 10330\433A06_TM_IED Costa Rica
 *     \325A06_TM_Br. La Cabaña Fontibón".
 *   - LÍMITE HONESTO 1: tripupdates.pb NO trae stop_time_update (0 en todo
 *     el feed): no hay retrasos por parada ni paradas saltadas (SKIPPED).
 *     Los "desvíos" solo se conocen por alerts.pb (effect DETOUR).
 *   - LÍMITE HONESTO 2: en el momento de la verificación, 0 de las 230
 *     alertas estaban VIGENTES según su active_period (46 vencieron hace
 *     <1 h, 117 hace 1–6 h, 67 hace >6 h; la más fresca venció 14:50:39Z,
 *     6 min antes de la consulta). El feed conserva avisos vencidos con
 *     ventanas cortísimas (hasta 2 s). Por eso este servicio filtra por
 *     active_period: un banner solo se muestra si la alerta está vigente
 *     AHORA. En la práctica el banner aparecerá poco; eso es lo que el
 *     feed oficial dice, no un fallo de la app.
 *
 * HAS_REAL_CANCELLATION_DATA = true: el feed SÍ trae cancelaciones reales
 * con contenido. Si algún día el feed dejara de traerlas, este flag debe
 * pasar a false y getCancelledTrips() devolverá lista vacía con error
 * documentado — nunca datos inventados.
 *
 * CORS: el feed no envía cabeceras CORS; en el navegador web el fetch
 * directo puede fallar aunque la URL sea correcta (en Capacitor nativo y
 * en Node/curl funciona). Para la web, la vía es un proxy mismo origen
 * (p. ej. /api/tripupdates y /api/alerts, como /api/vehicles.ts) y
 * apuntar las URLs con VITE_GTFS_RT_TRIPUPDATES_URL /
 * VITE_GTFS_RT_ALERTS_URL o con setServiceAlertsFeedUrls().
 * Si el feed falla, se devuelve lista vacía + error, nunca datos
 * inventados.
 */

import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import {
  CODE_TO_ROUTE_IDS_ALL,
  routeCodeForId,
  routeLongNameForId,
} from '../data/gtfsRoutesAll';

/** El feed oficial SÍ trae cancelaciones reales (verificado 2026-11-23). */
export const HAS_REAL_CANCELLATION_DATA = true;

/** Tiempo de vida de la caché en memoria (60 s, como pide la tarea). */
export const SERVICE_ALERTS_CACHE_MS = 60_000;

const DEFAULT_TRIPUPDATES_URL = 'https://gtfs.transmilenio.gov.co/tripupdates.pb';
const DEFAULT_ALERTS_URL = 'https://gtfs.transmilenio.gov.co/alerts.pb';
const FETCH_TIMEOUT_MS = 20_000;
const BOGOTA_TZ = 'America/Bogota';

function readEnv(key: string): string | undefined {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
    const value = meta.env?.[key];
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  } catch {
    return undefined;
  }
}

let tripUpdatesUrlOverride: string | undefined;
let alertsUrlOverride: string | undefined;

/**
 * Sobrescribe las URLs de los feeds (p. ej. para apuntar a un proxy mismo
 * origen /api/tripupdates y /api/alerts cuando el navegador bloquee el
 * fetch directo por CORS). Sin override se usan las URLs oficiales.
 */
export function setServiceAlertsFeedUrls(urls: {
  tripUpdates?: string;
  alerts?: string;
}): void {
  if (urls.tripUpdates) tripUpdatesUrlOverride = urls.tripUpdates;
  if (urls.alerts) alertsUrlOverride = urls.alerts;
}

function tripUpdatesUrl(): string {
  return (
    tripUpdatesUrlOverride ??
    readEnv('VITE_GTFS_RT_TRIPUPDATES_URL') ??
    DEFAULT_TRIPUPDATES_URL
  );
}

function alertsUrl(): string {
  return (
    alertsUrlOverride ?? readEnv('VITE_GTFS_RT_ALERTS_URL') ?? DEFAULT_ALERTS_URL
  );
}

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export interface CancelledTrip {
  /** trip_id GTFS, p. ej. "BC29D0008.3.12738". */
  tripId: string;
  /** route_id GTFS numérico, p. ej. "12738". */
  routeId: string;
  /** Código legible de la ruta ("H27", "6-1"), si está en el GTFS oficial. */
  routeCode?: string;
  /** Nombre largo / destino de la ruta, si está en el GTFS oficial. */
  routeLongName?: string;
  /** Hora de salida programada "HH:MM:SS" (hora de Bogotá). */
  startTime: string;
  /** Fecha del servicio "YYYYMMDD". */
  startDate: string;
  /** Minutos desde la medianoche (Bogotá) de la salida, para ordenar. */
  startMinutesOfDay: number;
  /** true si la salida cancelada aún no ha pasado (hora de Bogotá). */
  isUpcoming: boolean;
}

export interface ServiceAlert {
  /** id de la entidad en el feed (p. ej. "219957"). */
  id: string;
  /** Título oficial tal cual viene del feed (puede ser un código corto). */
  headerText: string;
  /** Descripción oficial tal cual viene del feed. */
  descriptionText: string;
  /**
   * Texto para mostrar: igual al oficial, solo con los separadores "\"
   * que el feed usa entre línea y paraderos convertidos en " · " para
   * que se lea. El texto original queda en descriptionText.
   */
  displayText: string;
  /** cause GTFS-RT (1 = UNKNOWN_CAUSE en todo el feed verificado). */
  cause: number;
  /** effect GTFS-RT (4 = DETOUR en todo el feed verificado). */
  effect: number;
  /** Etiqueta legible del efecto ("Desvío", "Sin servicio"...). */
  effectLabel: string;
  /** route_id afectados (informed_entity). */
  routeIds: string[];
  /** Códigos legibles de las rutas afectadas. */
  routeCodes: string[];
  /** stop_id afectados (informed_entity), si los trae. */
  stopIds: string[];
  /** Inicio de vigencia (ms epoch) o null si no trae active_period. */
  activeStartMs: number | null;
  /** Fin de vigencia (ms epoch) o null si no trae / no tiene fin. */
  activeEndMs: number | null;
  /** true si la alerta está vigente en el momento de la consulta. */
  isActive: boolean;
  /** URL oficial que trae la alerta (suele ser transmilenio.gov.co). */
  url?: string;
}

export interface CancelledTripsResult {
  trips: CancelledTrip[];
  /** Momento de la descarga (ms epoch). */
  fetchedAtMs: number;
  /** null si todo fue bien; si no, el motivo ('red' | 'http_XXX' | 'decode' | 'timeout'). */
  error: string | null;
}

export interface ServiceAlertsResult {
  alerts: ServiceAlert[];
  /** Momento de la descarga (ms epoch). */
  fetchedAtMs: number;
  /** null si todo fue bien; si no, el motivo ('red' | 'http_XXX' | 'decode' | 'timeout'). */
  error: string | null;
}

/* ------------------------------------------------------------------ */
/* Decodificación (exportada para poder probarla con tsx sin red)      */
/* ------------------------------------------------------------------ */

/** protobufjs decodifica los uint64 como Long ({toNumber()}), no number. */
function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
  }
  const maybeLong = value as { toNumber?: () => number } | null | undefined;
  if (maybeLong && typeof maybeLong.toNumber === 'function') {
    const n = maybeLong.toNumber();
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

interface DecodedTripUpdate {
  trip?: {
    tripId?: string;
    routeId?: string;
    startTime?: string;
    startDate?: string;
    scheduleRelationship?: number;
  };
}

interface DecodedAlert {
  cause?: number;
  effect?: number;
  headerText?: { translation?: Array<{ text?: string }> };
  descriptionText?: { translation?: Array<{ text?: string }> };
  url?: { translation?: Array<{ text?: string }> };
  informedEntity?: Array<{
    agencyId?: string;
    routeId?: string;
    stopId?: string;
    trip?: { tripId?: string; routeId?: string };
  }>;
  activePeriod?: Array<{ start?: unknown; end?: unknown }>;
}

interface DecodedFeed {
  entity?: Array<{
    id?: string;
    tripUpdate?: DecodedTripUpdate;
    alert?: DecodedAlert;
  }>;
}

function decodeFeed(buffer: ArrayBuffer): DecodedFeed {
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(
    new Uint8Array(buffer),
  );
  return feed as unknown as DecodedFeed;
}

function translatedText(
  field: { translation?: Array<{ text?: string }> } | undefined,
): string {
  const parts = (field?.translation ?? [])
    .map((t) => (typeof t.text === 'string' ? t.text : ''))
    .filter(Boolean);
  return parts.join(' ').trim();
}

/** Fecha de hoy en Bogotá como "YYYYMMDD". */
function bogotaTodayYmd(nowMs: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BOGOTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(nowMs));
  const get = (type: string): string =>
    parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}${get('month')}${get('day')}`;
}

/** Minutos desde la medianoche en Bogotá. */
function bogotaMinutesOfDay(nowMs: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BOGOTA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(nowMs));
  const get = (type: string): number =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

function startTimeToMinutes(startTime: string | undefined): number | undefined {
  if (!startTime) return undefined;
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(startTime.trim());
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return undefined;
  return h * 60 + min;
}

/**
 * Decodifica tripupdates.pb y devuelve los viajes CANCELED del servicio
 * de hoy (Bogotá), ordenados por hora de salida. Los viajes de otros días
 * (si los hubiera) se descartan: un cancelado de ayer no es un viaje de hoy.
 */
export function decodeCancelledTrips(
  buffer: ArrayBuffer,
  nowMs: number = Date.now(),
): CancelledTrip[] {
  const feed = decodeFeed(buffer);
  const todayYmd = bogotaTodayYmd(nowMs);
  const nowMinutes = bogotaMinutesOfDay(nowMs);
  const trips: CancelledTrip[] = [];
  // ScheduleRelationship.CANCELED = 3 en GTFS-Realtime.
  const CANCELED = 3;
  for (const entity of feed.entity ?? []) {
    const tu = entity.tripUpdate;
    const trip = tu?.trip;
    if (!trip || trip.scheduleRelationship !== CANCELED) continue;
    const tripId = typeof trip.tripId === 'string' ? trip.tripId : '';
    const routeId = trip.routeId != null ? String(trip.routeId) : '';
    const startTime = typeof trip.startTime === 'string' ? trip.startTime : '';
    const startDate = typeof trip.startDate === 'string' ? trip.startDate : '';
    const startMinutes = startTimeToMinutes(startTime);
    if (!tripId || !routeId || !startTime || !startDate || startMinutes === undefined) {
      continue;
    }
    if (startDate !== todayYmd) continue;
    trips.push({
      tripId,
      routeId,
      routeCode: routeCodeForId(routeId),
      routeLongName: routeLongNameForId(routeId),
      startTime,
      startDate,
      startMinutesOfDay: startMinutes,
      isUpcoming: startMinutes > nowMinutes,
    });
  }
  trips.sort((a, b) => a.startMinutesOfDay - b.startMinutesOfDay);
  return trips;
}

const EFFECT_LABELS: Record<number, string> = {
  1: 'Sin servicio',
  2: 'Servicio reducido',
  3: 'Retraso importante',
  4: 'Desvío',
  5: 'Parada adicional',
  6: 'Parada eliminada',
  7: 'Otro efecto',
  8: 'Sin efecto',
  9: 'Parada reubicada',
  10: 'Embarque modificado',
};

/**
 * Decodifica alerts.pb y devuelve TODAS las alertas del feed (vigentes y
 * vencidas), con isActive calculado según active_period en nowMs. El
 * consumidor (banner) solo muestra las vigentes; aquí no se oculta nada
 * para que la app pueda contar y auditar lo que el feed trae.
 */
export function decodeServiceAlerts(
  buffer: ArrayBuffer,
  nowMs: number = Date.now(),
): ServiceAlert[] {
  const feed = decodeFeed(buffer);
  const alerts: ServiceAlert[] = [];
  for (const entity of feed.entity ?? []) {
    const a = entity.alert;
    if (!a) continue;
    const headerText = translatedText(a.headerText);
    const descriptionText = translatedText(a.descriptionText);
    if (!headerText && !descriptionText) continue;
    const routeIds: string[] = [];
    const stopIds: string[] = [];
    for (const ie of a.informedEntity ?? []) {
      if (ie.routeId != null && String(ie.routeId)) routeIds.push(String(ie.routeId));
      if (ie.trip?.routeId != null && String(ie.trip.routeId)) {
        routeIds.push(String(ie.trip.routeId));
      }
      if (ie.stopId != null && String(ie.stopId)) stopIds.push(String(ie.stopId));
    }
    const uniqueRouteIds = [...new Set(routeIds)];
    const periods = a.activePeriod ?? [];
    let activeStartMs: number | null = null;
    let activeEndMs: number | null = null;
    let isActive = periods.length === 0; // Sin active_period = siempre vigente.
    for (const p of periods) {
      const startSec = toNumber(p.start);
      const endSec = toNumber(p.end);
      const startMs = startSec !== undefined ? startSec * 1000 : null;
      const endMs = endSec !== undefined ? endSec * 1000 : null;
      if (activeStartMs === null || (startMs !== null && startMs < activeStartMs)) {
        activeStartMs = startMs;
      }
      if (activeEndMs === null || (endMs !== null && endMs > activeEndMs)) {
        activeEndMs = endMs;
      }
      const afterStart = startMs === null || nowMs >= startMs;
      const beforeEnd = endMs === null || nowMs <= endMs;
      if (afterStart && beforeEnd) isActive = true;
    }
    const effect = typeof a.effect === 'number' ? a.effect : 0;
    const url = translatedText(a.url) || undefined;
    alerts.push({
      id: String(entity.id ?? `alert-${alerts.length}`),
      headerText,
      descriptionText,
      // El feed separa línea y paraderos con "\": solo se hace legible.
      displayText: (descriptionText || headerText).replace(/\\/g, ' · '),
      cause: typeof a.cause === 'number' ? a.cause : 0,
      effect,
      effectLabel: EFFECT_LABELS[effect] ?? 'Aviso',
      routeIds: uniqueRouteIds,
      routeCodes: uniqueRouteIds
        .map((id) => routeCodeForId(id))
        .filter((c): c is string => Boolean(c)),
      stopIds: [...new Set(stopIds)],
      activeStartMs,
      activeEndMs,
      isActive,
      url,
    });
  }
  return alerts;
}

/* ------------------------------------------------------------------ */
/* Parseo del JSON del proxy mismo origen (/api/tripupdates, /api/alerts) */
/* ------------------------------------------------------------------ */

/**
 * El proxy /api/tripupdates devuelve solo los cancelados en JSON pequeño
 * ({trips:[{tripId, routeId, startTime, startDate}]}), porque el .pb de
 * ~8 MB no cabe en la respuesta de una función Vercel (límite 4,5 MB).
 * Se aplica el mismo filtro que al protobuf: solo hoy (Bogotá) y con
 * todos los campos útiles. Un JSON con forma distinta se descarta entero
 * (nunca se inventa un viaje a partir de datos parciales).
 */
export function parseCancelledTripsJson(
  data: unknown,
  nowMs: number = Date.now(),
): CancelledTrip[] {
  const trips: CancelledTrip[] = [];
  if (!data || typeof data !== 'object') return trips;
  const raw = (data as { trips?: unknown }).trips;
  if (!Array.isArray(raw)) return trips;
  const todayYmd = bogotaTodayYmd(nowMs);
  const nowMinutes = bogotaMinutesOfDay(nowMs);
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const tripId = typeof rec.tripId === 'string' ? rec.tripId : '';
    const routeId = rec.routeId != null ? String(rec.routeId) : '';
    const startTime = typeof rec.startTime === 'string' ? rec.startTime : '';
    const startDate = typeof rec.startDate === 'string' ? rec.startDate : '';
    const startMinutes = startTimeToMinutes(startTime);
    if (!tripId || !routeId || !startTime || !startDate || startMinutes === undefined) continue;
    if (startDate !== todayYmd) continue;
    trips.push({
      tripId,
      routeId,
      routeCode: routeCodeForId(routeId),
      routeLongName: routeLongNameForId(routeId),
      startTime,
      startDate,
      startMinutesOfDay: startMinutes,
      isUpcoming: startMinutes > nowMinutes,
    });
  }
  trips.sort((a, b) => a.startMinutesOfDay - b.startMinutesOfDay);
  return trips;
}

/**
 * El proxy /api/alerts devuelve los avisos en JSON
 * ({alerts:[{id, headerText, descriptionText, cause, effect, routeIds,
 * stopIds, activePeriods:[{startMs, endMs}], url}]}). Se aplica la misma
 * lógica de vigencia que al protobuf: isActive según active_period.
 */
export function parseServiceAlertsJson(
  data: unknown,
  nowMs: number = Date.now(),
): ServiceAlert[] {
  const alerts: ServiceAlert[] = [];
  if (!data || typeof data !== 'object') return alerts;
  const raw = (data as { alerts?: unknown }).alerts;
  if (!Array.isArray(raw)) return alerts;
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const headerText = typeof rec.headerText === 'string' ? rec.headerText : '';
    const descriptionText = typeof rec.descriptionText === 'string' ? rec.descriptionText : '';
    if (!headerText && !descriptionText) continue;
    const routeIds = Array.isArray(rec.routeIds)
      ? [...new Set(rec.routeIds.map((v) => String(v)).filter(Boolean))]
      : [];
    const stopIds = Array.isArray(rec.stopIds)
      ? [...new Set(rec.stopIds.map((v) => String(v)).filter(Boolean))]
      : [];
    const periods = Array.isArray(rec.activePeriods) ? rec.activePeriods : [];
    let activeStartMs: number | null = null;
    let activeEndMs: number | null = null;
    let isActive = periods.length === 0; // Sin active_period = siempre vigente.
    for (const p of periods) {
      if (!p || typeof p !== 'object') continue;
      const pr = p as Record<string, unknown>;
      const startMs = typeof pr.startMs === 'number' ? pr.startMs : null;
      const endMs = typeof pr.endMs === 'number' ? pr.endMs : null;
      if (activeStartMs === null || (startMs !== null && startMs < activeStartMs)) {
        activeStartMs = startMs;
      }
      if (activeEndMs === null || (endMs !== null && endMs > activeEndMs)) {
        activeEndMs = endMs;
      }
      const afterStart = startMs === null || nowMs >= startMs;
      const beforeEnd = endMs === null || nowMs <= endMs;
      if (afterStart && beforeEnd) isActive = true;
    }
    const effect = typeof rec.effect === 'number' ? rec.effect : 0;
    const url = typeof rec.url === 'string' && rec.url ? rec.url : undefined;
    alerts.push({
      id: typeof rec.id === 'string' ? rec.id : `alert-${alerts.length}`,
      headerText,
      descriptionText,
      displayText: (descriptionText || headerText).replace(/\\/g, ' · '),
      cause: typeof rec.cause === 'number' ? rec.cause : 0,
      effect,
      effectLabel: EFFECT_LABELS[effect] ?? 'Aviso',
      routeIds,
      routeCodes: routeIds
        .map((id) => routeCodeForId(id))
        .filter((c): c is string => Boolean(c)),
      stopIds,
      activeStartMs,
      activeEndMs,
      isActive,
      url,
    });
  }
  return alerts;
}

/* ------------------------------------------------------------------ */
/* Descarga con caché de 60 s                                          */
/* ------------------------------------------------------------------ */

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: { Accept: 'application/x-protobuf' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function fetchErrorName(err: unknown): string {
  if (err instanceof Error && err.name === 'AbortError') return 'timeout';
  return 'red';
}

let cancelledCache: { at: number; result: CancelledTripsResult } | null = null;
let alertsCache: { at: number; result: ServiceAlertsResult } | null = null;

function isFresh(cachedAt: number): boolean {
  return Date.now() - cachedAt < SERVICE_ALERTS_CACHE_MS;
}

/**
 * Viajes cancelados de hoy (Bogotá), desde tripupdates.pb oficial.
 * Si el feed falla o no trae cancelaciones, devuelve lista vacía + error
 * (o error null con lista vacía si el feed respondió pero no hay
 * cancelados hoy). Nunca inventa viajes.
 */
export async function getCancelledTrips(): Promise<CancelledTripsResult> {
  if (cancelledCache && isFresh(cancelledCache.at)) return cancelledCache.result;
  const fetchedAtMs = Date.now();
  let result: CancelledTripsResult;
  try {
    const res = await fetchWithTimeout(tripUpdatesUrl(), FETCH_TIMEOUT_MS);
    if (!res.ok) {
      result = { trips: [], fetchedAtMs, error: `http_${res.status}` };
    } else {
      try {
        // El proxy mismo origen (/api/tripupdates) devuelve JSON; el feed
        // directo devuelve protobuf. Se distingue por el content-type.
        const contentType = res.headers.get('content-type') ?? '';
        const trips = contentType.includes('application/json')
          ? parseCancelledTripsJson(await res.json(), fetchedAtMs)
          : decodeCancelledTrips(await res.arrayBuffer(), fetchedAtMs);
        result = { trips, fetchedAtMs, error: null };
      } catch {
        result = { trips: [], fetchedAtMs, error: 'decode' };
      }
    }
  } catch (err) {
    result = { trips: [], fetchedAtMs, error: fetchErrorName(err) };
  }
  cancelledCache = { at: fetchedAtMs, result };
  return result;
}

/**
 * Viajes cancelados de hoy para una ruta (código legible, p. ej. "H27").
 * Si el código no tiene route_id en el GTFS oficial, devuelve lista vacía.
 */
export async function getCancelledTripsForRoute(
  routeCode: string,
): Promise<CancelledTripsResult> {
  const all = await getCancelledTrips();
  const routeIds = new Set(CODE_TO_ROUTE_IDS_ALL[routeCode] ?? []);
  if (routeIds.size === 0) {
    return { trips: [], fetchedAtMs: all.fetchedAtMs, error: all.error };
  }
  return {
    trips: all.trips.filter((t) => routeIds.has(t.routeId)),
    fetchedAtMs: all.fetchedAtMs,
    error: all.error,
  };
}

/**
 * Todas las alertas del feed (vigentes y vencidas). El banner solo muestra
 * las vigentes (isActive); las vencidas se devuelven para auditoría.
 */
export async function getServiceAlerts(): Promise<ServiceAlertsResult> {
  if (alertsCache && isFresh(alertsCache.at)) return alertsCache.result;
  const fetchedAtMs = Date.now();
  let result: ServiceAlertsResult;
  try {
    const res = await fetchWithTimeout(alertsUrl(), FETCH_TIMEOUT_MS);
    if (!res.ok) {
      result = { alerts: [], fetchedAtMs, error: `http_${res.status}` };
    } else {
      try {
        // El proxy mismo origen (/api/alerts) devuelve JSON; el feed
        // directo devuelve protobuf. Se distingue por el content-type.
        const contentType = res.headers.get('content-type') ?? '';
        const alerts = contentType.includes('application/json')
          ? parseServiceAlertsJson(await res.json(), fetchedAtMs)
          : decodeServiceAlerts(await res.arrayBuffer(), fetchedAtMs);
        result = { alerts, fetchedAtMs, error: null };
      } catch {
        result = { alerts: [], fetchedAtMs, error: 'decode' };
      }
    }
  } catch (err) {
    result = { alerts: [], fetchedAtMs, error: fetchErrorName(err) };
  }
  alertsCache = { at: fetchedAtMs, result };
  return result;
}

/** Solo las alertas VIGENTES ahora (las que el banner debe mostrar). */
export async function getActiveServiceAlerts(): Promise<ServiceAlertsResult> {
  const all = await getServiceAlerts();
  return {
    alerts: all.alerts.filter((a) => a.isActive),
    fetchedAtMs: all.fetchedAtMs,
    error: all.error,
  };
}

/**
 * Alertas VIGENTES que afectan a una ruta (código legible, p. ej. "H27").
 * Una alerta sin route_id en informed_entity no se asigna a ninguna ruta:
 * no se muestra en el banner de ruta (tampoco se inventa su alcance).
 */
export async function getAlertsForRoute(
  routeCode: string,
): Promise<ServiceAlertsResult> {
  const all = await getActiveServiceAlerts();
  const routeIds = new Set(CODE_TO_ROUTE_IDS_ALL[routeCode] ?? []);
  if (routeIds.size === 0) {
    return { alerts: [], fetchedAtMs: all.fetchedAtMs, error: all.error };
  }
  return {
    alerts: all.alerts.filter((a) => a.routeIds.some((id) => routeIds.has(id))),
    fetchedAtMs: all.fetchedAtMs,
    error: all.error,
  };
}

/** Limpia la caché en memoria (útil en pruebas). */
export function clearServiceAlertsCache(): void {
  cancelledCache = null;
  alertsCache = null;
}
