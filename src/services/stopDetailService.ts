/**
 * D' UNA — Pantalla "Detalle de paradero" (servicio, 2026-11-23).
 *
 * Resuelve UNA parada por código oficial o por nombre y devuelve TODAS
 * las rutas que pasan por ahí, cada una con su destino/headsign oficial
 * y su llegada: en vivo cuando el feed GTFS-Realtime la trae, o
 * estimada cuando no.
 *
 * Fuentes (todas oficiales, nada inventado):
 * - Paraderos: 8.171 oficiales del GTFS vía officialStopsService
 *   (public/data/bogota-stops.json).
 * - Rutas por paradero: public/data/gtfs-stop-routes.json vía
 *   nearbyService.getRoutesForStop / loadStopRoutes.
 * - Destinos y headsigns: public/data/gtfs-route-stops.json vía
 *   gtfsCatalogService (667 rutas, directions[].label oficial).
 * - Última salida oficial del día: public/data/gtfs-last-departures.json
 *   vía lastDepartureService.
 * - En vivo: liveTransitService.getLiveArrivals (proxy /api/vehicles →
 *   feed GTFS-Realtime). Solo se usa su resultado cuando source es
 *   'en_vivo': el fallback 'estimado' que devuelve sin datos reales
 *   lleva un ETA genérico de la app y aquí NO se muestra como minutos.
 *
 * MATIZ DE LOS ANDENES (igual que nearbyService): una estación está
 * repartida en varios códigos de andén. Por eso las rutas NO son solo
 * las del código resuelto: se FUSIONAN las rutas de TODOS los
 * paraderos oficiales a menos de 150 m de la parada (misma estación,
 * distintos andenes); si a 150 m no hay rutas registradas, se amplía
 * a 300 m y se dice. El nombre que se muestra es el de la parada
 * resuelta; `mergedStopCodes` deja ver qué andenes se fusionaron.
 *
 * TRANSMICABLE: las 4 estaciones del cable (Cable portal tunal,
 * Juan Pablo II, Manitas, Mirador del Paraiso) NO están en
 * bogota-stops.json ni en gtfs-stop-routes.json: solo existen en
 * gtfs-route-stops.json como paradas de la ruta CABLE (route_id C_1).
 * Por eso el cable se añade explícito: (a) sus estaciones se pueden
 * buscar por nombre/código y resuelven como parada; (b) si la parada
 * resuelta es una estación del cable, o está a menos de 150 m de una,
 * la ruta CABLE se incluye en la lista con modo "TransMiCable".
 * El tranvía NO existe en Bogotá: no se inventa ningún modo tranvía.
 *
 * HONESTIDAD DE LA LLEGADA (nunca se inventan horarios):
 * - 'en_vivo': vehículo real confirmado por el feed; ETA en minutos
 *   calculada desde su posición (la que da getLiveArrivals).
 * - 'estimado': sin vehículo en vivo. Solo se muestra si la ruta
 *   tiene última salida oficial publicada para hoy Y aún no pasó:
 *   se enseña "Horario estimado · último bus hoy {label}". El GTFS
 *   NO trae frecuencias (headway), así que NO se muestran minutos
 *   estimados: un número sería inventado.
 * - 'estimado' + serviceEnded: ya pasó la última salida oficial de
 *   hoy ("Ya salió el último bus de hoy").
 * - 'sin_horario': la ruta no tiene última salida publicada para
 *   hoy en gtfs-last-departures.json (p. ej. no corre ese día).
 *
 * EXCEPCIÓN CABLE (corregida 2026-11-25): gtfs-last-departures.json
 * traía para CABLE "6:00 a. m." (min 360) en los tres tipos de día como
 * ÚLTIMA salida (artefacto plantilla del GTFS); el JSON ya trae el
 * horario publicado de TransMilenio (lun–sáb 4:30 a. m.–10:00 p. m.;
 * domingos y festivos 5:30 a. m.–9:00 p. m., bogota.gov.co /
 * TransMilenio), que coincide con CABLE_HOURS. Para el cable se sigue
 * usando el horario publicado (CABLE_HOURS).
 */

import {
  loadOfficialStops,
  searchOfficialStops,
  type OfficialStop,
} from './officialStopsService';
import {
  loadStopRoutes,
  getRoutesForStop,
  NEARBY_RADIUS_M,
  NEARBY_EXPANDED_RADIUS_M,
} from './nearbyService';
import {
  loadCatalog,
  getRouteByCode,
  transitTypeForKind,
  type CatalogRoute,
  type CatalogRouteKind,
} from './gtfsCatalogService';
import { getLiveArrivals } from './liveTransitService';
import {
  loadLastDepartures,
  getLastDeparture,
  getLastDepartureMs,
} from './lastDepartureService';
import { calculateHaversineDistanceMeters } from '../utils/gpsTransitLocator';
import { holidayOn } from '../data/colombiaHolidays';
import type { TransitType } from '../types/transit';

/** Código de la ruta del cable en el GTFS oficial. */
export const CABLE_ROUTE_CODE = 'CABLE';
/** route_id GTFS oficial del cable. */
export const CABLE_ROUTE_ID = 'C_1';

/**
 * Horario PUBLICADO de TransMiCable (TransMilenio, vía bogota.gov.co):
 * lunes a sábado 4:30 a. m.–10:00 p. m.; domingos y festivos
 * 5:30 a. m.–9:00 p. m. Minutos desde las 00:00 de Bogotá.
 * Los festivos entre semana usan el horario de domingo/festivo
 * (calendario en data/colombiaHolidays.ts).
 */
export const CABLE_HOURS: Record<
  'weekday' | 'saturday' | 'sunday',
  { openMin: number; closeMin: number; label: string }
> = {
  weekday: { openMin: 270, closeMin: 1320, label: 'lun–sáb 4:30 a. m.–10:00 p. m.' },
  saturday: { openMin: 270, closeMin: 1320, label: 'lun–sáb 4:30 a. m.–10:00 p. m.' },
  sunday: { openMin: 330, closeMin: 1260, label: 'dom 5:30 a. m.–9:00 p. m.' },
};

/** Máximo de rutas a las que se les pregunta el en vivo en paralelo. */
export const MAX_LIVE_ROUTE_PROBES = 20;
/** ETA genérico que se le pasa a getLiveArrivals como "programada".
 * Solo alimenta su fallback 'estimado', que aquí se IGNORA: nunca se
 * muestra como minutos. Es el mismo genérico de 6 min que App.tsx ya
 * usaba (route.headwayMinutes ?? 6). */
const SCHEDULED_FALLBACK_MINUTES = 6;

/** Llegada de una ruta en esta parada. Ver cabecera: sin minutos inventados. */
export type StopRouteArrival =
  | {
      kind: 'en_vivo';
      etaMinutes: number;
      vehicleLabel?: string;
      vehicleDistanceKm?: number;
    }
  | {
      kind: 'estimado';
      /** Etiqueta oficial de la última salida de hoy ("11:00 p. m."), o null (cable: se usa su horario publicado). */
      lastDepartureLabel: string | null;
      /** true cuando ya pasó la última salida oficial de hoy (o el cable está fuera de su horario publicado). */
      serviceEnded: boolean;
    }
  | { kind: 'sin_horario' };

/** Una ruta que pasa por la parada, con destino y llegada. */
export interface StopRouteDetail {
  /** Código corto oficial (H27, B18, CABLE…). */
  code: string;
  /** route_id GTFS oficial. */
  routeId: string;
  /** long_name oficial ("Portal Tunal", "Terminal", "Tunal || Mirador del Paraiso"). */
  longName: string;
  /** Headsign oficial del sentido que para aquí ("hacia Terminal B - 4 ó 6"); si no se sabe el sentido, el long_name. */
  destination: string;
  /** true solo para la ruta CABLE (modo TransMiCable). */
  isCable: boolean;
  kind: CatalogRouteKind;
  transitType: TransitType;
  arrival: StopRouteArrival;
}

/** Detalle completo de una parada. */
export interface StopDetail {
  /** Parada resuelta (nombre y código oficiales tal como los muestra el bus). */
  stop: OfficialStop;
  /** Códigos de andén fusionados (incluido el de la parada resuelta). */
  mergedStopCodes: string[];
  /** Radio usado para fusionar los andenes: 150 m, o 300 m si se amplió. */
  radiusM: 150 | 300;
  /** true cuando hubo que ampliar a 300 m porque a 150 m no había rutas. */
  expanded: boolean;
  /** true cuando el CABLE se añadió por una estación del cable cercana (no por el dict de rutas por parada, donde no está). */
  cableAddedByProximity: boolean;
  /** Distancia en metros a la estación del cable más cercana, si se añadió por cercanía. */
  cableDistanceM?: number;
  /** Rutas que paran aquí, cable primero y luego en orden alfabético. */
  routes: StopRouteDetail[];
}

function normalizeForSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

type BogotaDayKind = 'weekday' | 'saturday' | 'sunday';

function bogotaDayKind(nowMs: number): BogotaDayKind {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  });
  const parts = fmt.formatToParts(new Date(nowMs));
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  const iso = `${get('year')}-${get('month').padStart(2, '0')}-${get('day').padStart(2, '0')}`;
  // Festivo entre semana: horario de domingo/festivo publicado.
  if (holidayOn(iso)) return 'sunday';
  const weekday = get('weekday');
  if (weekday === 'Sun') return 'sunday';
  if (weekday === 'Sat') return 'saturday';
  return 'weekday';
}

/** Minutos desde las 00:00 de Bogotá. */
function bogotaMinutesOfDay(nowMs: number): number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  });
  const parts = fmt.formatToParts(new Date(nowMs));
  const get = (type: string): number =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const hour = get('hour') % 24;
  return hour * 60 + get('minute');
}

// ---- Estaciones del TransMiCable (del catálogo GTFS) ------------------

let cableStationsCache: OfficialStop[] | null = null;
let cableStationsPromise: Promise<OfficialStop[]> | null = null;

/**
 * Las 4 estaciones del cable, sacadas de la ruta CABLE del catálogo
 * (dirección 0, sin duplicados: el GTFS repite Manitas y Juan Pablo II
 * porque el sentido 0 incluye el regreso). [] si el catálogo no carga.
 */
export async function getCableStations(): Promise<OfficialStop[]> {
  if (cableStationsCache) return cableStationsCache;
  if (cableStationsPromise) return cableStationsPromise;
  cableStationsPromise = (async (): Promise<OfficialStop[]> => {
    try {
      const cable = await getRouteByCode(CABLE_ROUTE_CODE);
      const stops = cable?.directions?.[0]?.stops ?? [];
      const seen = new Set<string>();
      const stations: OfficialStop[] = [];
      for (const s of stops) {
        if (!s.code || seen.has(s.code)) continue;
        seen.add(s.code);
        stations.push({ code: s.code, id: s.stopId, name: s.name, lat: s.lat, lon: s.lon });
      }
      cableStationsCache = stations;
      return stations;
    } catch {
      return [];
    }
  })();
  return cableStationsPromise;
}

/** ¿Es este código una estación del cable (cable_tunal, cable_jpablo…)? */
export function isCableStationCode(code: string): boolean {
  return code.trim().toLowerCase().startsWith('cable_');
}

// ---- Búsqueda y resolución de paradas ----------------------------------

/**
 * Busca paradas por código o nombre entre las 8.171 oficiales, MÁS las
 * 4 estaciones del cable (que no están en ese listado). Orden: estaciones
 * del cable que coincidan con la consulta primero, luego las oficiales
 * en el orden de searchOfficialStops. "cable", "transmicable" y "tunal"
 * devuelven las estaciones del cable.
 */
export async function searchStops(query: string, limit = 8): Promise<OfficialStop[]> {
  const q = normalizeForSearch(query);
  if (!q) return [];
  const [official, cableStations] = await Promise.all([
    searchOfficialStops(query, limit),
    getCableStations(),
  ]);
  const cableMatches = cableStations.filter((s) => {
    const name = normalizeForSearch(s.name);
    const code = normalizeForSearch(s.code);
    if (name.includes(q) || code.includes(q)) return true;
    // "cable" / "transmicable" → las 4 estaciones; "tunal" ya casa
    // por nombre ("Cable portal tunal"), pero se deja explícito.
    if (q === 'cable' || q === 'transmicable' || q === 'transmi cable') return true;
    return false;
  });
  const merged: OfficialStop[] = [];
  const seen = new Set<string>();
  for (const s of [...cableMatches, ...official]) {
    const key = s.code.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(s);
  }
  return merged.slice(0, limit);
}

/**
 * Resuelve UNA parada por su código oficial exacto (insensible a
 * mayúsculas) o por su nombre exacto. Null si no hay coincidencia
 * exacta: para coincidencias parciales usar searchStops().
 */
export async function resolveStop(query: string): Promise<OfficialStop | null> {
  const wanted = query.trim();
  if (!wanted) return null;
  const wantedLower = wanted.toLowerCase();
  const [stops, cableStations] = await Promise.all([
    loadOfficialStops(),
    getCableStations(),
  ]);
  for (const s of [...cableStations, ...stops]) {
    if (s.code.toLowerCase() === wantedLower) return s;
  }
  for (const s of [...cableStations, ...stops]) {
    if (s.name.trim().toLowerCase() === wantedLower) return s;
  }
  return null;
}

// ---- Llegadas ------------------------------------------------------------

/** Llegada en vivo de una ruta, o null si el feed no la trae ahora. */
async function liveArrivalFor(
  routeId: string,
  code: string,
  destination: string,
  stopLat: number,
  stopLon: number,
): Promise<StopRouteArrival | null> {
  try {
    const arrivals = await getLiveArrivals(
      routeId,
      code,
      destination,
      stopLat,
      stopLon,
      SCHEDULED_FALLBACK_MINUTES,
    );
    const first = arrivals[0];
    // Solo 'en_vivo' con vehículo real confirmado. El fallback
    // 'estimado' de getLiveArrivals lleva un ETA genérico: se ignora
    // aquí y la ruta cae al camino estimado honesto de abajo.
    if (!first || first.source !== 'en_vivo') return null;
    return {
      kind: 'en_vivo',
      etaMinutes: first.etaMinutes,
      vehicleLabel: first.vehicleId,
      vehicleDistanceKm: first.vehicleDistanceKm,
    };
  } catch {
    return null;
  }
}

/**
 * Llegada estimada honesta de una ruta (sin vehículo en vivo).
 * - CABLE: horario publicado (ver cabecera: su última salida del
 *   JSON, "6:00 a. m.", contradice el horario publicado y NO se usa).
 * - Resto: última salida oficial de hoy. Sin entrada para hoy →
 *   'sin_horario'. Pasada la última salida → serviceEnded.
 */
function estimatedArrivalFor(code: string, nowMs: number): StopRouteArrival {
  if (code.toUpperCase() === CABLE_ROUTE_CODE) {
    const hours = CABLE_HOURS[bogotaDayKind(nowMs)];
    const nowMin = bogotaMinutesOfDay(nowMs);
    const inService = nowMin >= hours.openMin && nowMin < hours.closeMin;
    return {
      kind: 'estimado',
      lastDepartureLabel: null,
      serviceEnded: !inService,
    };
  }
  const entry = getLastDeparture(code, nowMs);
  if (!entry) return { kind: 'sin_horario' };
  const lastMs = getLastDepartureMs(code, nowMs);
  return {
    kind: 'estimado',
    lastDepartureLabel: entry.label,
    serviceEnded: lastMs !== null && nowMs > lastMs,
  };
}

// ---- Detalle completo ----------------------------------------------------

/**
 * Detalle de una parada: TODAS las rutas que paran ahí (fusión de
 * andenes a 150/300 m + CABLE si hay estación del cable cerca), cada
 * una con destino/headsign oficial y llegada en vivo o estimada.
 * Nunca inventa rutas ni horarios: sin datos, la ruta queda como
 * 'sin_horario' y la lista puede venir vacía.
 */
export async function getStopDetail(
  stop: OfficialStop,
  nowMs: number = Date.now(),
): Promise<StopDetail> {
  const [stops, routesMap] = await Promise.all([
    loadOfficialStops(),
    loadStopRoutes(),
    loadLastDepartures(),
  ]);

  // Fusión de andenes: rutas de todos los paraderos oficiales dentro
  // del radio (misma estación, distintos códigos), como nearbyService.
  const mergeWithin = (
    radiusM: number,
  ): { codes: string[]; routes: Set<string> } => {
    const codes: string[] = [];
    const routes = new Set<string>();
    for (const s of stops) {
      const d = calculateHaversineDistanceMeters(stop.lat, stop.lon, s.lat, s.lon);
      if (d <= radiusM) {
        codes.push(s.code);
        for (const r of routesMap[s.code] ?? []) routes.add(r);
      }
    }
    // La parada resuelta siempre cuenta como andén, aunque no esté en
    // el listado oficial (estaciones del cable): sus rutas directas.
    if (!codes.includes(stop.code)) {
      codes.push(stop.code);
      for (const r of routesMap[stop.code] ?? []) routes.add(r);
    }
    return { codes, routes };
  };

  let merged = mergeWithin(NEARBY_RADIUS_M);
  let radiusM: 150 | 300 = 150;
  let expanded = false;
  if (merged.routes.size === 0) {
    merged = mergeWithin(NEARBY_EXPANDED_RADIUS_M);
    radiusM = 300;
    expanded = true;
  }

  // TransMiCable: el cable no está en gtfs-stop-routes.json, así que se
  // añade si la parada ES una estación del cable o está a menos de
  // 150 m de una (mismo intercambiador, p. ej. Portal Tunal).
  const cableStations = await getCableStations();
  let cableAddedByProximity = false;
  let cableDistanceM: number | undefined;
  let nearestCableM = Number.POSITIVE_INFINITY;
  for (const station of cableStations) {
    const d = calculateHaversineDistanceMeters(stop.lat, stop.lon, station.lat, station.lon);
    if (d < nearestCableM) nearestCableM = d;
  }
  const isCableStation = isCableStationCode(stop.code);
  if (isCableStation || nearestCableM <= NEARBY_RADIUS_M) {
    merged.routes.add(CABLE_ROUTE_CODE);
    cableAddedByProximity = true;
    cableDistanceM = Math.round(nearestCableM);
  }

  const routeCodes = [...merged.routes];
  // Cable primero; luego alfabético con números en orden natural.
  routeCodes.sort((a, b) => {
    if (a === CABLE_ROUTE_CODE) return -1;
    if (b === CABLE_ROUTE_CODE) return 1;
    return a.localeCompare(b, 'es-CO', { numeric: true, sensitivity: 'base' });
  });

  const byCode = new Map<string, CatalogRoute>();
  for (const entry of await loadCatalog()) byCode.set(entry.code, entry);

  // Destino/headsign: el sentido cuya lista de paradas incluye alguno
  // de los andenes fusionados; si ninguno lo incluye, el sentido 0.
  const destinationFor = (entry: CatalogRoute | undefined, fallback: string): string => {
    if (!entry) return fallback;
    const mergedSet = new Set(merged.codes);
    for (const direction of entry.directions) {
      if (direction.stops.some((s) => mergedSet.has(s.code))) {
        return direction.label || entry.longName;
      }
    }
    return entry.directions[0]?.label || entry.longName;
  };

  // En vivo en paralelo, acotado: el resto va directo a estimado.
  const liveTargets = routeCodes.slice(0, MAX_LIVE_ROUTE_PROBES);
  const liveByCode = new Map<string, StopRouteArrival>();
  await Promise.all(
    liveTargets.map(async (code) => {
      const entry = byCode.get(code);
      const destination = destinationFor(entry, entry?.longName ?? code);
      const live = await liveArrivalFor(
        entry?.routeId ?? '',
        code,
        destination,
        stop.lat,
        stop.lon,
      );
      if (live) liveByCode.set(code, live);
    }),
  );

  const routes: StopRouteDetail[] = routeCodes.map((code) => {
    const entry = byCode.get(code);
    const longName = entry?.longName ?? code;
    const isCable = code === CABLE_ROUTE_CODE;
    // El catálogo ya trae la clasificación verificada por paradas
    // (classifyCatalogRoute); no se reclasifica aquí.
    const kind: CatalogRouteKind = entry?.kind ?? 'zonal';
    return {
      code,
      routeId: entry?.routeId ?? (isCable ? CABLE_ROUTE_ID : ''),
      longName,
      destination: destinationFor(entry, longName),
      isCable,
      kind,
      transitType: transitTypeForKind(kind, code),
      arrival: liveByCode.get(code) ?? estimatedArrivalFor(code, nowMs),
    };
  });

  return {
    stop,
    mergedStopCodes: merged.codes,
    radiusM,
    expanded,
    cableAddedByProximity,
    cableDistanceM,
    routes,
  };
}

/**
 * Atajo: resuelve la parada por código o nombre exacto y devuelve su
 * detalle. Null si no hay coincidencia exacta (usar searchStops para
 * sugerencias). La ruta directa getRoutesForStop sigue disponible en
 * nearbyService para quien solo quiera los códigos.
 */
export async function getStopDetailByQuery(
  query: string,
  nowMs: number = Date.now(),
): Promise<StopDetail | null> {
  const stop = await resolveStop(query);
  if (!stop) return null;
  return getStopDetail(stop, nowMs);
}

export { getRoutesForStop };
