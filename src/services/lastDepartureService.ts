/**
 * D' UNA — FUNCIÓN 2: Último bus del día + conexión ajustada (2026-11-23).
 *
 * HONESTIDAD PRIMERO — léeme antes de cambiar este archivo:
 * - La última salida de cada ruta es HORARIO OFICIAL GTFS
 *   (public/data/gtfs-last-departures.json, 667 rutas, generado del feed
 *   oficial): por ruta y tipo de día (lun–vie / sábado / domingo), la
 *   última salida del día en minutos desde las 00:00 y su etiqueta
 *   ("8:00 p. m."). `min` puede pasar de 1440 (p. ej. 1470 = 12:30 a. m.
 *   del día siguiente: es el último servicio del día, que cruza la
 *   medianoche).
 * - La próxima salida que se compara contra ese horario es una
 *   ESTIMACIÓN por frecuencia (calculateDeparture: headway teórico, no
 *   horario ni GPS en vivo). Por eso "es_ultimo" es un aviso ("la
 *   próxima salida estimada cae cerca de la última oficial"), no una
 *   certeza de que ese bus exista.
 * - Sin datos (ruta sin entrada, día sin entrada, JSON sin cargar o
 *   fetch fallido) el servicio guarda SILENCIO: devuelve null /
 *   'sin_datos' y la UI no muestra nada. NUNCA se inventa un horario.
 *   En particular, H27 solo tiene 'weekday' en el JSON (en este feed no
 *   corre fin de semana): sábado y domingo devuelven null, no un
 *   horario inventado.
 * - Hora local America/Bogota (UTC-5 fijo, Colombia no tiene horario
 *   de verano). El tipo de día se calcula con la fecha en Bogotá, no
 *   con la zona horaria del dispositivo.
 * - Limitación conocida: pasada la medianoche, el último servicio del
 *   día anterior que cruza las 00:00 (min > 1440) ya no se consulta: se
 *   usa la entrada del nuevo día. Es un borde menor (madrugada) y se
 *   deja así antes que inventar.
 */

import { holidayOn } from '../data/colombiaHolidays';

export interface LastDepartureEntry {
  /** Minutos desde las 00:00 del día de servicio (puede ser > 1440). */
  min: number;
  /** Etiqueta tal como viene del GTFS, p. ej. "8:00 p. m.". */
  label: string;
}

export type DayKind = 'weekday' | 'saturday' | 'sunday';

export type LastDeparturesData = Record<string, Partial<Record<DayKind, LastDepartureEntry>>>;

export type LastBusStatus = 'sin_datos' | 'es_ultimo' | 'ya_paso' | 'normal';

/** Hueco máximo para considerar una conexión "ajustada": 5 minutos. */
export const TIGHT_CONNECTION_MS = 5 * 60 * 1000;

const DATA_URL = '/data/gtfs-last-departures.json';
const BOGOTA_TZ = 'America/Bogota';
/** Bogotá es UTC-5 todo el año (sin horario de verano). */
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;

let cache: LastDeparturesData | null = null;
let inflight: Promise<LastDeparturesData> | null = null;

/**
 * Carga el JSON de últimas salidas (una sola vez; caché en memoria).
 * Si no carga (red, 404, JSON inválido), devuelve {} sin lanzar: el
 * resto del servicio guarda silencio en vez de inventar horarios.
 */
export async function loadLastDepartures(): Promise<LastDeparturesData> {
  if (cache) return cache;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch(DATA_URL);
      if (!res.ok) return {};
      const data = (await res.json()) as unknown;
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
      cache = data as LastDeparturesData;
      return cache;
    } catch {
      return {};
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Solo para pruebas: permite sembrar datos sin fetch. */
export function __setLastDeparturesForTests(data: LastDeparturesData | null): void {
  cache = data;
}

function bogotaParts(nowMs: number): { year: number; month: number; day: number; dayOfWeek: number } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: BOGOTA_TZ,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
  const parts = fmt.formatToParts(new Date(nowMs));
  const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const year = get('year');
  const month = get('month');
  const day = get('day');
  // Día de la semana desde la fecha civil (Bogotá no tiene DST).
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { year, month, day, dayOfWeek };
}

function dayKindFor(nowMs: number): DayKind {
  const { year, month, day, dayOfWeek } = bogotaParts(nowMs);
  // Festivo entre semana (p. ej. martes 8 dic 2026): el Sistema opera
  // con horario de domingo, así que se consulta la entrada 'sunday'
  // del GTFS. El GTFS no distingue festivo de domingo (ver
  // colombiaHolidays.ts): es el horario general publicado, etiquetado
  // como tal en la UI, no una confirmación por ruta.
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (holidayOn(iso)) return 'sunday';
  if (dayOfWeek === 0) return 'sunday';
  if (dayOfWeek === 6) return 'saturday';
  return 'weekday';
}

/** Inicio del día (00:00) en Bogotá, en ms absolutos. */
function startOfBogotaDayMs(nowMs: number): number {
  const { year, month, day } = bogotaParts(nowMs);
  return Date.UTC(year, month - 1, day) + BOGOTA_OFFSET_MS;
}

function lookupRoute(routeCode: string): Partial<Record<DayKind, LastDepartureEntry>> | null {
  if (!cache || !routeCode) return null;
  const code = String(routeCode).trim();
  return cache[code] ?? cache[code.toUpperCase()] ?? null;
}

/**
 * Última salida oficial de la ruta para el tipo de día de `nowMs`
 * (hora local America/Bogota). Null si no hay datos: ruta sin entrada,
 * día sin entrada (p. ej. H27 en fin de semana) o JSON sin cargar.
 */
export function getLastDeparture(
  routeCode: string,
  nowMs: number = Date.now(),
): LastDepartureEntry | null {
  try {
    const rec = lookupRoute(routeCode);
    if (!rec) return null;
    const entry = rec[dayKindFor(nowMs)];
    if (!entry || !Number.isFinite(entry.min) || typeof entry.label !== 'string') return null;
    return entry;
  } catch {
    return null;
  }
}

/**
 * Hora absoluta (ms) de la última salida oficial del día. Null sin datos.
 * Si `min` > 1440, la hora cae pasada la medianoche (último servicio del
 * día que cruza a la madrugada siguiente).
 */
export function getLastDepartureMs(routeCode: string, nowMs: number = Date.now()): number | null {
  const entry = getLastDeparture(routeCode, nowMs);
  if (!entry) return null;
  try {
    return startOfBogotaDayMs(nowMs) + entry.min * 60 * 1000;
  } catch {
    return null;
  }
}

/**
 * Estado del último bus de la ruta, comparando la próxima salida
 * ESTIMADA por frecuencia (`nextDepartureMs`) con la última salida
 * OFICIAL del día:
 * - 'sin_datos': no hay última salida oficial para esta ruta y este día
 *   (o el JSON no cargó). La UI no muestra nada.
 * - 'ya_paso': la hora actual ya pasó la última salida oficial del día.
 * - 'es_ultimo': el último bus está cerca. Ventana: UNA frecuencia
 *   (`headwayMinutes`, 10 min si no se pasa). Se cumple si (a) la
 *   próxima salida estimada cae dentro de una frecuencia antes de la
 *   última oficial (o en ella), o (b) la última oficial sale dentro de
 *   una frecuencia desde ahora (red de seguridad: la estimación por
 *   frecuencia puede caer DESPUÉS de la última oficial — ese bus no
 *   existe — pero el último real aún no ha salido).
 * - 'normal': queda servicio con margen; no se muestra nada.
 */
export function getLastBusStatus(
  routeCode: string,
  nextDepartureMs: number,
  nowMs: number = Date.now(),
  headwayMinutes: number = 10,
): LastBusStatus {
  try {
    const lastAbsMs = getLastDepartureMs(routeCode, nowMs);
    if (lastAbsMs === null) return 'sin_datos';
    if (!Number.isFinite(nextDepartureMs)) return 'sin_datos';
    if (nowMs > lastAbsMs) return 'ya_paso';
    const headwayMs = Math.max(1, Number.isFinite(headwayMinutes) ? headwayMinutes : 10) * 60 * 1000;
    // (b) La última salida oficial está a menos de una frecuencia.
    if (lastAbsMs - nowMs <= headwayMs) return 'es_ultimo';
    // (a) La próxima salida estimada cae dentro de una frecuencia antes
    // de la última oficial (o es la última).
    if (nextDepartureMs >= lastAbsMs - headwayMs && nextDepartureMs <= lastAbsMs) {
      return 'es_ultimo';
    }
    return 'normal';
  } catch {
    return 'sin_datos';
  }
}

/**
 * ¿Ya pasó el último bus oficial de la ruta hoy? Lectura SÍNCRONA del
 * caché (una sola fuente de verdad con getLastBusStatus): true solo
 * cuando el JSON ya cargó Y la hora actual pasó la última salida
 * oficial del día. Antes de cargar, o sin datos para la ruta/día,
 * devuelve false: nunca se afirma que el servicio terminó sin datos.
 */
export function hasLastBusPassed(routeCode: string, nowMs: number = Date.now()): boolean {
  try {
    const lastAbsMs = getLastDepartureMs(routeCode, nowMs);
    return lastAbsMs !== null && nowMs > lastAbsMs;
  } catch {
    return false;
  }
}
/**
 * Hueco entre la llegada de un tramo y la salida del siguiente, en ms.
 * Null si alguna hora no es válida. El hueco puede ser negativo (la
 * conexión ya se perdió): eso NO es "ajustada", es perdida.
 */
export function getTightConnectionGapMs(
  arrivalMs: number,
  nextDepartureMs: number,
): number | null {
  if (!Number.isFinite(arrivalMs) || !Number.isFinite(nextDepartureMs)) return null;
  return nextDepartureMs - arrivalMs;
}

/** Una conexión es "ajustada" si el hueco es de 0 a menos de 5 minutos. */
export function isTightConnection(gapMs: number | null): boolean {
  return gapMs !== null && gapMs >= 0 && gapMs < TIGHT_CONNECTION_MS;
}

/** Texto exacto de la nota: "Conexión justa: 4 min para cambiar". */
export function formatTightConnection(gapMs: number): string {
  const mins = Math.round(gapMs / 60000);
  if (mins <= 0) return 'Conexión justa: menos de 1 min para cambiar';
  return `Conexión justa: ${mins} min para cambiar`;
}
