/**
 * D' UNA — Avisos de líneas seguidas (2026-11-23).
 *
 * Vigila las líneas que el usuario sigue (`followedLinesService.ts`)
 * contra el feed OFICIAL GTFS-Realtime de TransMilenio y avisa SOLO
 * cuando aparece algo nuevo para una de esas líneas: retraso,
 * cancelación o desvío. Nada de cuentas, nada de backend propio.
 *
 * Fuentes (verificadas HTTP 200 en `api/vehicles.ts`):
 * - https://gtfs.transmilenio.gov.co/alerts.pb (ServiceAlerts)
 * - https://gtfs.transmilenio.gov.co/tripupdates.pb (TripUpdates)
 *
 * Reglas de honestidad (las mismas de toda la app):
 * - Un aviso solo existe si viene del feed real o de un cálculo local
 *   etiquetado como estimado. Aquí NO hay cálculo estimado: sin feed,
 *   no hay avisos (`source: 'estimado'`, lista vacía). Nunca se inventa
 *   un retraso ni una cancelación.
 * - El texto del aviso es el texto OFICIAL del feed (headerText /
 *   descriptionText) o, para TripUpdates, el retraso en minutos que
 *   trae el propio feed. El destino es el route_long_name OFICIAL del
 *   GTFS. El letrero exacto del bus (trip_headsign) está vacío en el
 *   GTFS oficial y NO se muestra como si fuera oficial.
 * - CORS: el feed NO envía cabeceras CORS, así que el fetch directo
 *   desde el navegador (PWA web) falla igual que en `liveTransitService`
 *   y el estado queda en `feed_error_red` sin avisos falsos. En la app
 *   nativa (Capacitor) el fetch directo sí funciona, y desplegada en
 *   Vercel la vía correcta es un proxy como `/api/vehicles`. Por eso
 *   la vigilancia solo corre mientras la app está abierta: es el aviso
 *   LOCAL. El push de verdad (FCM) ya tiene proyecto Firebase y registro
 *   nativo del teléfono; los tópicos por línea están preparados abajo
 *   pero NO se suscribe nada hoy: no hay servidor que publique y el
 *   plugin no expone suscripción a tópicos.
 * - Deduplicación: cada aviso tiene id estable del feed y solo se
 *   notifica la PRIMERA vez que aparece (ids vistos en localStorage).
 *   Si el aviso sigue activo en el siguiente chequeo, se sigue viendo
 *   en el panel pero no vuelve a vibrar ni a notificar.
 * - El feed TripUpdates es grande (~8,8 MB) y no admite filtro por
 *   ruta en el servidor: se descarga entero y se filtra en local por
 *   los route_id seguidos. Por eso el intervalo es 60 s y hay caché:
 *   un chequeo dentro de los 60 s devuelve el último estado sin
 *   volver a descargar nada.
 */

import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import {
  getFollowedLines,
  getFollowedRouteIds,
  normalizeRouteCode,
} from './followedLinesService';
import { isPushConfigured, requestPushSetup } from './pushAlertsService';
import { routeLongNameForId } from '../data/gtfsRoutesAll';
import { vibrateForAlert, ALERT_VIBRATION_PATTERN } from '../utils/a11ySettings';

/** Cada cuánto se revisa el feed (ms). */
export const LINE_ALERTS_CHECK_INTERVAL_MS = 60_000;
/** Retraso mínimo para avisar desde TripUpdates (10 min, en segundos). */
export const TRIP_UPDATE_DELAY_THRESHOLD_SECONDS = 600;

const GTFS_RT_BASE_URL = 'https://gtfs.transmilenio.gov.co';
/** Ids de avisos ya notificados (localStorage, para no spamear). */
const SEEN_ALERT_IDS_KEY = 'duna_lineas_seguidas_avisos_vistos_v1';
const MAX_SEEN_ALERT_IDS = 200;

export type LineAlertKind = 'retraso' | 'cancelacion' | 'desvio' | 'aviso';
export type LineAlertSource = 'en_vivo' | 'estimado';

export interface LineAlert {
  /** Id estable del feed (entity.id o tripId): deduplica avisos. */
  id: string;
  routeCode: string;
  routeId?: string;
  kind: LineAlertKind;
  /** Título oficial del feed (o construido con datos del feed). */
  title: string;
  /** Texto oficial del feed (o retraso del feed, en minutos). */
  body: string;
  source: LineAlertSource;
  receivedMs: number;
}

export interface LineAlertsStatus {
  checkedMs: number | null;
  /** 'en_vivo' solo si al menos un feed se decodificó de verdad. */
  source: LineAlertSource;
  /** ¿Se pudo leer el feed en este chequeo? */
  available: boolean;
  /** Motivo legible del último intento (para depurar, no para afirmar). */
  reason: string;
  /** Avisos activos AHORA para las líneas seguidas. */
  alerts: LineAlert[];
}

export interface FollowedLinesCheckResult {
  status: LineAlertsStatus;
  /** Avisos que aparecen por primera vez en este chequeo (ya notificados). */
  newAlerts: LineAlert[];
}

function env(name: string): string | undefined {
  let metaEnv: Record<string, string | undefined> | undefined;
  try {
    metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  } catch {
    metaEnv = undefined;
  }
  const value = metaEnv?.[name]?.trim();
  return value ? value : undefined;
}

function feedBaseUrl(): string {
  const direct = env('VITE_GTFS_RT_URL');
  if (direct) {
    try {
      const url = new URL(direct);
      url.pathname = url.pathname.replace(/\/[^/]*$/, '');
      return url.toString().replace(/\/$/, '');
    } catch {
      return GTFS_RT_BASE_URL;
    }
  }
  return GTFS_RT_BASE_URL;
}

function alertsFeedUrl(): string {
  return env('VITE_GTFS_RT_ALERTS_URL') ?? `${feedBaseUrl()}/alerts.pb`;
}

function tripUpdatesFeedUrl(): string {
  return env('VITE_GTFS_RT_TRIPUPDATES_URL') ?? `${feedBaseUrl()}/tripupdates.pb`;
}

function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { headers: { Accept: 'application/x-protobuf' }, signal: controller.signal }).finally(() =>
    clearTimeout(timer),
  );
}

/* ------------------------------------------------------------------ */
/* Lectura tolerante del protobuf decodificado (uint64 = Long, enums   */
/* numéricos o por nombre, textos traducidos).                         */
/* ------------------------------------------------------------------ */

type LooseRecord = Record<string, unknown>;

function asRecord(value: unknown): LooseRecord | null {
  return typeof value === 'object' && value !== null ? (value as LooseRecord) : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const maybeLong = value as { toNumber?: () => number } | null | undefined;
  if (maybeLong && typeof maybeLong.toNumber === 'function') {
    const n = maybeLong.toNumber();
    if (Number.isFinite(n)) return n;
  }
  if (typeof value === 'string') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function epochSecondsToMs(value: unknown): number {
  const n = toNumber(value);
  return n === undefined ? Date.now() : n * 1000;
}

/** Texto de un TranslatedString: prefiere español, si no el primero. */
function translatedText(value: unknown): string {
  const record = asRecord(value);
  const translations = asArray(record?.translation);
  let fallback = '';
  for (const item of translations) {
    const t = asRecord(item);
    const text = typeof t?.text === 'string' ? t.text.trim() : '';
    if (!text) continue;
    if (!fallback) fallback = text;
    if (typeof t?.language === 'string' && t.language.toLowerCase().startsWith('es')) return text;
  }
  return fallback;
}

/**
 * Efecto GTFS-RT (Alert.Effect del proto: NO_SERVICE=1,
 * REDUCED_SERVICE=2, SIGNIFICANT_DELAYS=3, DETOUR=4,
 * ADDITIONAL_SERVICE=5, MODIFIED_SERVICE=6, OTHER_EFFECT=7,
 * UNKNOWN_EFFECT=8, STOP_MOVED=9, NO_EFFECT=10). El decodificador
 * puede devolver el número o el nombre: se aceptan los dos.
 */
function effectToKind(effect: unknown): LineAlertKind {
  const byName: Record<string, LineAlertKind> = {
    NO_SERVICE: 'cancelacion',
    DETOUR: 'desvio',
    SIGNIFICANT_DELAYS: 'retraso',
    REDUCED_SERVICE: 'retraso',
    MODIFIED_SERVICE: 'retraso',
    STOP_MOVED: 'desvio',
  };
  if (typeof effect === 'string') return byName[effect] ?? 'aviso';
  const n = toNumber(effect);
  if (n === 1) return 'cancelacion';
  if (n === 4 || n === 9) return 'desvio';
  if (n === 2 || n === 3 || n === 6) return 'retraso';
  return 'aviso';
}

function kindLabel(kind: LineAlertKind): string {
  if (kind === 'cancelacion') return 'Viaje cancelado';
  if (kind === 'desvio') return 'Desvío';
  if (kind === 'retraso') return 'Retraso';
  return 'Aviso oficial';
}

/** ¿El aviso está vigente ahora? Sin activePeriod se da por vigente. */
function alertIsActiveNow(alert: LooseRecord, nowMs: number): boolean {
  const periods = asArray(alert.activePeriod);
  if (periods.length === 0) return true;
  for (const item of periods) {
    const period = asRecord(item);
    if (!period) continue;
    const startMs = period.start === undefined ? undefined : epochSecondsToMs(period.start);
    const endMs = period.end === undefined ? undefined : epochSecondsToMs(period.end);
    if ((startMs === undefined || nowMs >= startMs) && (endMs === undefined || nowMs <= endMs)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Decodificación de los dos feeds, filtrada por route_id seguidos.   */
/* ------------------------------------------------------------------ */

function decodeAlertsFeed(
  buffer: ArrayBuffer,
  followedRouteIds: Set<string>,
  routeCodeById: Map<string, string>,
  nowMs: number,
): LineAlert[] {
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(buffer));
  const alerts: LineAlert[] = [];
  for (const entity of asArray((feed as unknown as LooseRecord).entity)) {
    const record = asRecord(entity);
    if (!record) continue;
    const alert = asRecord(record.alert);
    if (!alert) continue;
    const informed = asArray(alert.informedEntity);
    // Solo avisos dirigidos a una ruta seguida (los de toda la agencia
    // no se asignan a ninguna línea: avisar de todos sería spam).
    const matchedRouteIds = informed
      .map((item) => {
        const routeId = asRecord(item)?.routeId;
        return typeof routeId === 'string' ? routeId : undefined;
      })
      .filter((id): id is string => !!id && followedRouteIds.has(id));
    if (matchedRouteIds.length === 0) continue;
    if (!alertIsActiveNow(alert, nowMs)) continue;
    const routeId = matchedRouteIds[0];
    const routeCode = routeCodeById.get(routeId) ?? routeId;
    const kind = effectToKind(alert.effect);
    const title = translatedText(alert.headerText) || `${kindLabel(kind)} · Línea ${routeCode}`;
    const body = translatedText(alert.descriptionText) || title;
    const id = typeof record.id === 'string' && record.id ? `alert-${record.id}` : `alert-${routeId}-${title}`;
    alerts.push({ id, routeCode, routeId, kind, title, body, source: 'en_vivo', receivedMs: nowMs });
  }
  return alerts;
}

function decodeTripUpdatesFeed(
  buffer: ArrayBuffer,
  followedRouteIds: Set<string>,
  routeCodeById: Map<string, string>,
  nowMs: number,
): LineAlert[] {
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(new Uint8Array(buffer));
  const alerts: LineAlert[] = [];
  for (const entity of asArray((feed as unknown as LooseRecord).entity)) {
    const record = asRecord(entity);
    if (!record) continue;
    const update = asRecord(record.tripUpdate);
    if (!update) continue;
    const trip = asRecord(update.trip);
    const routeId = typeof trip?.routeId === 'string' ? trip.routeId : undefined;
    if (!routeId || !followedRouteIds.has(routeId)) continue;
    const routeCode = routeCodeById.get(routeId) ?? routeId;
    const tripId = typeof trip?.tripId === 'string' ? trip.tripId : String(record.id ?? 'sin-id');
    const destination = routeLongNameForId(routeId);
    const destSuffix = destination ? ` hacia ${destination}` : '';

    // ScheduleRelationship del proto: SCHEDULED=0, ADDED=1,
    // UNSCHEDULED=2, CANCELED=3, DUPLICATED=4, DELETED=5.
    const rel = trip?.scheduleRelationship;
    const relNum = typeof rel === 'string' ? (rel === 'CANCELED' ? 3 : undefined) : toNumber(rel);
    if (relNum === 3 || relNum === 5) {
      alerts.push({
        id: `tu-cancel-${tripId}`,
        routeCode,
        routeId,
        kind: 'cancelacion',
        title: `Viaje cancelado · Línea ${routeCode}`,
        body: `TransMilenio canceló un viaje de la línea ${routeCode}${destSuffix} (en vivo, feed oficial).`,
        source: 'en_vivo',
        receivedMs: nowMs,
      });
      continue;
    }

    // Retraso: el mayor delay del viaje (nivel de viaje o de parada),
    // en segundos. Solo se avisa a partir de 10 minutos.
    let maxDelaySeconds = toNumber(update.delay) ?? 0;
    for (const stopUpdate of asArray(update.stopTimeUpdate)) {
      const stop = asRecord(stopUpdate);
      const arrivalDelay = toNumber(asRecord(stop?.arrival)?.delay) ?? 0;
      const departureDelay = toNumber(asRecord(stop?.departure)?.delay) ?? 0;
      maxDelaySeconds = Math.max(maxDelaySeconds, arrivalDelay, departureDelay);
    }
    if (maxDelaySeconds >= TRIP_UPDATE_DELAY_THRESHOLD_SECONDS) {
      const minutes = Math.round(maxDelaySeconds / 60);
      alerts.push({
        id: `tu-delay-${tripId}`,
        routeCode,
        routeId,
        kind: 'retraso',
        title: `Retraso de ~${minutes} min · Línea ${routeCode}`,
        body: `Un viaje de la línea ${routeCode}${destSuffix} lleva ~${minutes} min de retraso (en vivo, feed oficial).`,
        source: 'en_vivo',
        receivedMs: nowMs,
      });
    }
  }
  return alerts;
}

/* ------------------------------------------------------------------ */
/* Ids ya vistos (deduplicación) y aviso local.                        */
/* ------------------------------------------------------------------ */

function readSeenIds(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_ALERT_IDS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function writeSeenIds(ids: string[]): void {
  try {
    localStorage.setItem(SEEN_ALERT_IDS_KEY, JSON.stringify(ids.slice(-MAX_SEEN_ALERT_IDS)));
  } catch {
    // Sin almacenamiento: se puede repetir un aviso en la próxima sesión.
  }
}

function isNativeApp(): boolean {
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return cap?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

function hashId(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 2147483647;
}

/**
 * Aviso LOCAL por un aviso nuevo: notificación web (si hay permiso),
 * vibración (si el usuario la tiene activada en Ajustes) y, en la app
 * nativa, LocalNotifications de Capacitor. Nunca lanza: si un canal
 * falla, los demás siguen intentándolo.
 */
async function notifyLineAlertLocally(alert: LineAlert): Promise<void> {
  const title = `D' UNA · Línea ${alert.routeCode}`;
  const body = `${alert.title}. ${alert.body}`;
  try {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      const notification = new Notification(title, {
        body,
        tag: `duna-linea-${alert.id}`,
        lang: 'es',
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    }
  } catch {
    // Sin permiso o sin soporte: la alerta sigue visible en el panel.
  }
  vibrateForAlert(ALERT_VIBRATION_PATTERN);
  if (isNativeApp()) {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.schedule({
        notifications: [
          {
            title,
            body,
            id: hashId(alert.id),
            schedule: { at: new Date(Date.now() + 1000) },
          },
        ],
      });
    } catch {
      // En web o sin plugin: el aviso web + la vibración ya cubren.
    }
  }
}

/* ------------------------------------------------------------------ */
/* Chequeo con caché (60 s) y vigilancia periódica.                    */
/* ------------------------------------------------------------------ */

let lastStatus: LineAlertsStatus | null = null;
let lastCheckMs = 0;
let watcherTimer: ReturnType<typeof setInterval> | null = null;

/** Último estado conocido (caché). Sin chequeo previo: null. */
export function getLineAlertsStatus(): LineAlertsStatus | null {
  return lastStatus ? { ...lastStatus, alerts: [...lastStatus.alerts] } : null;
}

/** Avisos activos para las líneas seguidas, del último chequeo. */
export function getActiveAlertsForFollowedLines(): LineAlert[] {
  return lastStatus ? [...lastStatus.alerts] : [];
}

/**
 * Revisa alerts.pb + tripupdates.pb para las líneas seguidas.
 * Con caché de 60 s: dentro del intervalo devuelve el último estado
 * sin descargar nada (salvo `force: true`). Los avisos nuevos se
 * notifican en local (web + vibración + Capacitor si está disponible)
 * y se devuelven en `newAlerts`.
 */
export async function checkFollowedLines(options?: { force?: boolean }): Promise<FollowedLinesCheckResult> {
  const nowMs = Date.now();
  const followed = getFollowedLines();
  if (followed.length === 0) {
    const status: LineAlertsStatus = {
      checkedMs: nowMs,
      source: 'estimado',
      available: false,
      reason: 'sin_lineas_seguidas',
      alerts: [],
    };
    lastStatus = status;
    lastCheckMs = nowMs;
    return { status, newAlerts: [] };
  }
  if (!options?.force && lastStatus && nowMs - lastCheckMs < LINE_ALERTS_CHECK_INTERVAL_MS) {
    return { status: { ...lastStatus, alerts: [...lastStatus.alerts] }, newAlerts: [] };
  }

  const followedRouteIds = new Set(getFollowedRouteIds());
  const routeCodeById = new Map<string, string>();
  for (const line of followed) {
    for (const id of line.routeIds) routeCodeById.set(id, line.routeCode);
  }
  // Códigos sin route_id (C115, A8-1, B1, E21): no hay nada que filtrar
  // en el feed; el panel lo dice, aquí simplemente no aportan avisos.
  const noGtfsMapping = followed.every((line) => line.routeIds.length === 0);

  const [alertsResult, tripUpdatesResult] = await Promise.allSettled([
    fetchWithTimeout(alertsFeedUrl()).then(async (res) => {
      if (!res.ok) throw new Error(`alerts_http_${res.status}`);
      return decodeAlertsFeed(await res.arrayBuffer(), followedRouteIds, routeCodeById, nowMs);
    }),
    fetchWithTimeout(tripUpdatesFeedUrl()).then(async (res) => {
      if (!res.ok) throw new Error(`tripupdates_http_${res.status}`);
      return decodeTripUpdatesFeed(await res.arrayBuffer(), followedRouteIds, routeCodeById, nowMs);
    }),
  ]);

  const alerts: LineAlert[] = [];
  const failures: string[] = [];
  if (alertsResult.status === 'fulfilled') alerts.push(...alertsResult.value);
  else failures.push(alertsResult.reason instanceof Error ? alertsResult.reason.message : 'alerts_error');
  if (tripUpdatesResult.status === 'fulfilled') alerts.push(...tripUpdatesResult.value);
  else failures.push(tripUpdatesResult.reason instanceof Error ? tripUpdatesResult.reason.message : 'tripupdates_error');

  const available = failures.length < 2 && !noGtfsMapping;
  const reason = noGtfsMapping
    ? 'sin_mapeo_gtfs'
    : failures.length === 0
      ? 'feed_ok'
      : failures.length === 2
        ? 'feed_error_red'
        : `feed_parcial_${failures.join('_')}`;

  // Deduplicar por id (una línea puede aparecer en los dos feeds).
  const unique = new Map<string, LineAlert>();
  for (const alert of alerts) {
    if (!unique.has(alert.id)) unique.set(alert.id, alert);
  }
  const activeAlerts = [...unique.values()].sort((a, b) => a.routeCode.localeCompare(b.routeCode));

  // Avisos nuevos: solo los que no se han notificado antes.
  const seen = new Set(readSeenIds());
  const newAlerts = activeAlerts.filter((alert) => !seen.has(alert.id));
  if (newAlerts.length > 0) {
    writeSeenIds([...readSeenIds(), ...newAlerts.map((alert) => alert.id)]);
    for (const alert of newAlerts) {
      await notifyLineAlertLocally(alert);
    }
  }

  const status: LineAlertsStatus = {
    checkedMs: nowMs,
    // Sin feed no hay "en vivo": si el feed falló, los avisos que se
    // muestran son los del último chequeo válido, no datos nuevos.
    source: available ? 'en_vivo' : 'estimado',
    available,
    reason,
    alerts: available ? activeAlerts : (lastStatus?.alerts ?? []),
  };
  lastStatus = status;
  lastCheckMs = nowMs;
  return { status, newAlerts };
}

/**
 * Vigilancia periódica (cada 60 s) mientras la app está abierta.
 * Llama a `onNewAlerts` solo cuando aparecen avisos nuevos para una
 * línea seguida. Devuelve una función para detenerla. Si ya había una
 * vigilancia en marcha, se reemplaza (no se acumulan intervalos).
 */
export function startFollowedLinesWatcher(
  onNewAlerts: (newAlerts: LineAlert[], status: LineAlertsStatus) => void,
  intervalMs: number = LINE_ALERTS_CHECK_INTERVAL_MS,
): () => void {
  stopFollowedLinesWatcher();
  void checkFollowedLines().then(({ status, newAlerts }) => {
    if (newAlerts.length > 0) onNewAlerts(newAlerts, status);
  });
  watcherTimer = setInterval(() => {
    void checkFollowedLines().then(({ status, newAlerts }) => {
      if (newAlerts.length > 0) onNewAlerts(newAlerts, status);
    });
  }, Math.max(15_000, intervalMs));
  return stopFollowedLinesWatcher;
}

/** Detiene la vigilancia periódica (si la había). */
export function stopFollowedLinesWatcher(): void {
  if (watcherTimer !== null) {
    clearInterval(watcherTimer);
    watcherTimer = null;
  }
}

/* ------------------------------------------------------------------ */
/* FCM por línea (preparado, NO suscrito: Firebase no existe aún).     */
/* ------------------------------------------------------------------ */

/**
 * Tópico FCM de una línea, p. ej. H27 → "linea-h27". Nombres de tópico
 * FCM: [a-zA-Z0-9-_.~%]+; los códigos de línea ya cumplen, se pasa a
 * minúsculas por convención.
 */
export function getFcmTopicForRouteCode(routeCode: string): string {
  const clean = normalizeRouteCode(routeCode)
    .toLowerCase()
    .replace(/[^a-z0-9-_.~%]/g, '-');
  return `linea-${clean}`;
}

/**
 * Tópicos FCM de las líneas seguidas, para suscribirlos CUANDO exista
 * un servidor que publique. Hoy NO suscribe nada: no hay servidor y
 * esta función solo calcula los nombres. El servidor (Firebase Functions
 * o equivalente) publicará en `linea-<codigo>` cada aviso de esa línea.
 */
export function getFcmTopicsForFollowedLines(): string[] {
  return getFollowedLines().map((line) => getFcmTopicForRouteCode(line.routeCode));
}

/** Estado del push por línea: configurado, tópicos y qué falta. */
export function getLinePushStatus(): { configured: boolean; topics: string[]; missingStep: string } {
  const setup = requestPushSetup();
  return {
    configured: setup.configured && isPushConfigured(),
    topics: getFcmTopicsForFollowedLines(),
    missingStep: setup.missingStep,
  };
}
