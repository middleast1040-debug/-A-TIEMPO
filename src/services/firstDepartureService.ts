/**
 * D' UNA — FUNCIÓN: Primera salida del día + ventana de operación (2026-11-25).
 *
 * Espejo de lastDepartureService.ts (misma forma, misma honestidad):
 * - La primera salida de cada ruta es HORARIO OFICIAL GTFS
 *   (public/data/gtfs-first-departures.json, 667 rutas, generado del feed
 *   oficial): por ruta y tipo de día (lun–vie / sábado / domingo), la
 *   primera salida del día en minutos desde las 00:00 y su etiqueta
 *   ("4:00 a. m."). `min` es la primera salida del día de servicio.
 * - Sin datos (ruta sin entrada, día sin entrada, JSON sin cargar o
 *   fetch fallido) el servicio guarda SILENCIO: devuelve null /
 *   'sin_datos' y la UI no muestra nada. NUNCA se inventa un horario.
 *   En particular, H27 solo tiene 'weekday' en el JSON (en este feed no
 *   corre fin de semana): sábado y domingo devuelven null, no un
 *   horario inventado.
 * - Hora local America/Bogota (UTC-5 fijo, Colombia no tiene horario
 *   de verano). El tipo de día se calcula con la fecha en Bogotá, no
 *   con la zona horaria del dispositivo.
 * - La lógica de zona horaria y tipo de día duplica el patrón exacto de
 *   lastDepartureService.ts (mismo comentario de honestidad, mismas
 *   funciones bogotaParts / dayKindFor / startOfBogotaDayMs) para no
 *   tocar el servicio de últimas salidas, que ya está verificado.
 *
 * EXCEPCIÓN CABLE (corregida 2026-11-25): gtfs-first-departures.json
 * traía para CABLE "6:00 a. m." (min 360) en los tres tipos de día como
 * PRIMERA salida, y gtfs-last-departures.json traía el mismo "6:00 a. m."
 * como ÚLTIMA (artefacto plantilla del GTFS: sus 14 viajes traen
 * stop_times idénticos 06:00→06:22). Ambos JSON ya traen el horario
 * publicado de TransMilenio (lun–sáb 4:30 a. m.–10:00 p. m.; domingos
 * y festivos 5:30 a. m.–9:00 p. m.). El código sigue usando
 * CABLE_HOURS de stopDetailService.ts como fuente única para el cable,
 * que coincide con el JSON corregido.
 */

import {
  getLastDeparture,
  type DayKind,
  type LastDepartureEntry,
} from './lastDepartureService';
import { CABLE_HOURS, CABLE_ROUTE_CODE } from './stopDetailService';
import { holidayOn } from '../data/colombiaHolidays';

export interface FirstDepartureEntry {
  /** Minutos desde las 00:00 del día de servicio. */
  min: number;
  /** Etiqueta tal como viene del GTFS, p. ej. "4:00 a. m.". */
  label: string;
}

export type FirstDeparturesData = Record<string, Partial<Record<DayKind, FirstDepartureEntry>>>;

export type FirstBusStatus = 'sin_datos' | 'antes_del_primero' | 'normal';

/** Ventana de operación de hoy: primera y última salida oficial. */
export interface OperationWindow {
  first: FirstDepartureEntry;
  last: LastDepartureEntry;
  dayKind: DayKind;
  /** true si hoy es festivo en Colombia (opera con horario de domingo). */
  isHoliday: boolean;
  /** Hora absoluta (ms) de la primera salida oficial de hoy. */
  firstMs: number;
  /** Hora absoluta (ms) de la última salida oficial de hoy. */
  lastMs: number;
}

const DATA_URL = '/data/gtfs-first-departures.json';
const BOGOTA_TZ = 'America/Bogota';
/** Bogotá es UTC-5 todo el año (sin horario de verano). */
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;

let cache: FirstDeparturesData | null = null;
let inflight: Promise<FirstDeparturesData> | null = null;

/**
 * Carga el JSON de primeras salidas (una sola vez; caché en memoria).
 * Si no carga (red, 404, JSON inválido), devuelve {} sin lanzar: el
 * resto del servicio guarda silencio en vez de inventar horarios.
 */
export async function loadFirstDepartures(): Promise<FirstDeparturesData> {
  if (cache) return cache;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch(DATA_URL);
      if (!res.ok) return {};
      const data = (await res.json()) as unknown;
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
      cache = data as FirstDeparturesData;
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
export function __setFirstDeparturesForTests(data: FirstDeparturesData | null): void {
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

function bogotaIsoDate(nowMs: number): string {
  const { year, month, day } = bogotaParts(nowMs);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function dayKindFor(nowMs: number): DayKind {
  const { dayOfWeek } = bogotaParts(nowMs);
  // Festivo entre semana: horario de domingo (mismo criterio que
  // lastDepartureService; ver colombiaHolidays.ts).
  if (holidayOn(bogotaIsoDate(nowMs))) return 'sunday';
  if (dayOfWeek === 0) return 'sunday';
  if (dayOfWeek === 6) return 'saturday';
  return 'weekday';
}

/** Inicio del día (00:00) en Bogotá, en ms absolutos. */
function startOfBogotaDayMs(nowMs: number): number {
  const { year, month, day } = bogotaParts(nowMs);
  return Date.UTC(year, month - 1, day) + BOGOTA_OFFSET_MS;
}

/**
 * Etiqueta en español para minutos desde las 00:00, mismo formato que
 * trae el GTFS ("4:00 a. m.", "10:00 p. m."). Solo se usa para el
 * CABLE, cuyas etiquetas se construyen desde CABLE_HOURS (el JSON no
 * trae etiquetas válidas para él).
 */
export function formatMinutesLabel(min: number): string {
  const total = Math.max(0, Math.floor(min));
  const hour24 = Math.floor(total / 60) % 24;
  const minutes = total % 60;
  const period = hour24 < 12 ? 'a. m.' : 'p. m.';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`;
}

/** "entre semana" / "sábado" / "domingo" / "festivo…", para la franja de la UI. */
export function dayKindLabel(dayKind: DayKind, isHoliday: boolean = false): string {
  if (isHoliday) return 'festivo (horario de domingo)';
  if (dayKind === 'sunday') return 'domingo';
  if (dayKind === 'saturday') return 'sábado';
  return 'entre semana';
}

function lookupRoute(routeCode: string): Partial<Record<DayKind, FirstDepartureEntry>> | null {
  if (!cache || !routeCode) return null;
  const code = String(routeCode).trim();
  return cache[code] ?? cache[code.toUpperCase()] ?? null;
}

function isCable(routeCode: string): boolean {
  return String(routeCode).trim().toUpperCase() === CABLE_ROUTE_CODE;
}

/**
 * Primera salida oficial de la ruta para el tipo de día de `nowMs`
 * (hora local America/Bogota). Null si no hay datos: ruta sin entrada,
 * día sin entrada (p. ej. H27 en fin de semana) o JSON sin cargar.
 * CABLE: usa CABLE_HOURS (4:30 a. m. lun–sáb, 5:30 a. m. dom), el mismo
 * horario publicado que ya trae el JSON corregido (antes 6:00 a. m. falso).
 */
export function getFirstDeparture(
  routeCode: string,
  nowMs: number = Date.now(),
): FirstDepartureEntry | null {
  try {
    if (isCable(routeCode)) {
      const hours = CABLE_HOURS[dayKindFor(nowMs)];
      if (!hours) return null;
      return { min: hours.openMin, label: formatMinutesLabel(hours.openMin) };
    }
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
 * Hora absoluta (ms) de la primera salida oficial del día. Null sin datos.
 */
export function getFirstDepartureMs(routeCode: string, nowMs: number = Date.now()): number | null {
  const entry = getFirstDeparture(routeCode, nowMs);
  if (!entry) return null;
  try {
    return startOfBogotaDayMs(nowMs) + entry.min * 60 * 1000;
  } catch {
    return null;
  }
}

/**
 * Última salida oficial con la misma corrección CABLE que la primera:
 * para CABLE usa CABLE_HOURS.closeMin (10:00 p. m. lun–sáb, 9:00 p. m.
 * dom), el mismo horario publicado que ya trae gtfs-last-departures.json
 * corregido (antes 6:00 a. m. falso). Para el resto de rutas delega en
 * getLastDeparture.
 */
function getLastDepartureCableAware(
  routeCode: string,
  nowMs: number,
): LastDepartureEntry | null {
  if (isCable(routeCode)) {
    const hours = CABLE_HOURS[dayKindFor(nowMs)];
    if (!hours) return null;
    return { min: hours.closeMin, label: formatMinutesLabel(hours.closeMin) };
  }
  return getLastDeparture(routeCode, nowMs);
}

function getLastDepartureMsCableAware(routeCode: string, nowMs: number): number | null {
  const entry = getLastDepartureCableAware(routeCode, nowMs);
  if (!entry) return null;
  try {
    return startOfBogotaDayMs(nowMs) + entry.min * 60 * 1000;
  } catch {
    return null;
  }
}

/**
 * Estado de la primera salida de la ruta hoy:
 * - 'sin_datos': no hay primera salida oficial para esta ruta y este
 *   día (o el JSON no cargó). La UI no muestra nada.
 * - 'antes_del_primero': la hora actual es anterior a la primera
 *   salida oficial de hoy (el servicio aún no inicia).
 * - 'normal': el servicio ya inició hoy.
 */
export function getFirstBusStatus(
  routeCode: string,
  nowMs: number = Date.now(),
): FirstBusStatus {
  try {
    const firstAbsMs = getFirstDepartureMs(routeCode, nowMs);
    if (firstAbsMs === null) return 'sin_datos';
    if (nowMs < firstAbsMs) return 'antes_del_primero';
    return 'normal';
  } catch {
    return 'sin_datos';
  }
}

/**
 * Ventana de operación de hoy para la ruta: primera salida oficial
 * (este servicio) + última salida oficial (lastDepartureService) +
 * tipo de día. Null si falta CUALQUIER extremo (ruta o día sin datos
 * en alguno de los dos JSON): la UI muestra la franja solo con la
 * ventana completa, nunca a medias. CABLE usa CABLE_HOURS en ambos
 * extremos (nunca el 6:00 a. m. del JSON). La UI no necesita cargar
 * los dos JSON por separado: basta con loadFirstDepartures() y
 * loadLastDepartures() una vez y luego leer esta ventana.
 */
export function getOperationWindow(
  routeCode: string,
  nowMs: number = Date.now(),
): OperationWindow | null {
  try {
    const first = getFirstDeparture(routeCode, nowMs);
    const last = getLastDepartureCableAware(routeCode, nowMs);
    if (!first || !last) return null;
    const firstMs = getFirstDepartureMs(routeCode, nowMs);
    const lastMs = getLastDepartureMsCableAware(routeCode, nowMs);
    if (firstMs === null || lastMs === null) return null;
    return {
      first,
      last,
      dayKind: dayKindFor(nowMs),
      isHoliday: holidayOn(bogotaIsoDate(nowMs)) !== null,
      firstMs,
      lastMs,
    };
  } catch {
    return null;
  }
}
