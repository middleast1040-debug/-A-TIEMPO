/**
 * D' UNA — Función 1: "¿Qué sale ahora cerca de mí?" (2026-11-23).
 *
 * Mejora el GPS que ya tenía la app (gpsTransitLocator, solo 10 paradas
 * curadas; App.tsx handleNearby) usando los 8.171 paraderos OFICIALES
 * del GTFS vía officialStopsService, más las rutas que paran en cada
 * uno (public/data/gtfs-stop-routes.json).
 *
 * MATIZ DE LOS ANDENES (verificado): una estación está repartida en
 * varios códigos de andén. P. ej. Calle 100 tiene 4 códigos y el
 * 165A03_TM solo lista 3 rutas zonales, mientras las troncales
 * (incl. Z8) paran en el andén 165B03_TM. Por eso aquí NO se usan
 * solo las rutas del paradero más cercano: se FUSIONAN las rutas de
 * TODOS los paraderos oficiales a menos de 150 m de la posición
 * (misma estación, distintos andenes) y se muestra el nombre del
 * paradero más cercano. Si a 150 m no hay rutas registradas, se
 * amplía a 300 m y se dice ("a 300 m"). Nunca se inventan rutas:
 * si el JSON no carga o no hay paradas cerca, se devuelve el motivo.
 *
 * Este servicio NO calcula salidas: solo propone la parada. El
 * tablero (calculateDeparture) sigue calculando con el origen que
 * el padre le pase.
 */

import {
  loadOfficialStops,
  findNearestOfficialStop,
  type OfficialStop,
} from './officialStopsService';
import { calculateHaversineDistanceMeters } from '../utils/gpsTransitLocator';

/** Radio base: andenes de la misma estación. */
export const NEARBY_RADIUS_M = 150;
/** Radio ampliado cuando a 150 m no hay rutas registradas. */
export const NEARBY_EXPANDED_RADIUS_M = 300;
/** Velocidad a pie: 80 m/min ≈ 4,8 km/h. */
export const WALKING_SPEED_M_PER_MIN = 80;

/** Motivo honesto por el que no se pudo proponer una parada. */
export type NearbyFailureReason = 'sin_gps' | 'sin_datos' | 'sin_paradas';

export interface NearestStopWithRoutes {
  /** Paradero oficial más cercano (nombre y código tal como los muestra el bus). */
  stop: OfficialStop & { distanceM: number };
  /** Minutos a pie hasta el paradero (ceil(distancia / 80)). */
  walkingMinutes: number;
  /** Rutas que paran en los andenes cercanos, sin duplicados, ordenadas. */
  routes: string[];
  /** Radio que se usó para fusionar los andenes: 150 m, o 300 m si se amplió. */
  radiusM: 150 | 300;
  /** true cuando hubo que ampliar a 300 m porque a 150 m no había rutas. */
  expanded: boolean;
}

export type NearbyResult =
  | { ok: true; data: NearestStopWithRoutes }
  | { ok: false; reason: NearbyFailureReason };

/** "a 1 min a pie" / "a 3 min a pie" / "estás en la parada". */
export function formatWalking(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return 'estás en la parada';
  if (minutes === 1) return 'a 1 min a pie';
  return `a ${minutes} min a pie`;
}

// ---- Carga de rutas por paradero (fetch + caché en memoria) -----------

type StopRoutesMap = Record<string, string[]>;

let stopRoutesCache: StopRoutesMap | null = null;
let stopRoutesPromise: Promise<StopRoutesMap> | null = null;

/**
 * Carga public/data/gtfs-stop-routes.json una sola vez por sesión.
 * Devuelve {} si no carga: el llamador lo dice, nunca inventa rutas.
 */
export async function loadStopRoutes(): Promise<StopRoutesMap> {
  if (stopRoutesCache) return stopRoutesCache;
  if (stopRoutesPromise) return stopRoutesPromise;
  stopRoutesPromise = (async (): Promise<StopRoutesMap> => {
    try {
      const res = await fetch('/data/gtfs-stop-routes.json');
      if (!res.ok) return {};
      const data: unknown = await res.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
      const clean: StopRoutesMap = {};
      for (const [code, routes] of Object.entries(data as Record<string, unknown>)) {
        if (!Array.isArray(routes)) continue;
        const list = routes.filter((r): r is string => typeof r === 'string' && r.length > 0);
        if (list.length > 0) clean[code] = list;
      }
      stopRoutesCache = clean;
      return clean;
    } catch {
      return {};
    }
  })();
  return stopRoutesPromise;
}

/** Rutas de un paradero por su código oficial, o [] si no hay registro. */
export async function getRoutesForStop(stopCode: string): Promise<string[]> {
  try {
    const map = await loadStopRoutes();
    return [...(map[stopCode] ?? [])];
  } catch {
    return [];
  }
}

// ---- Parada más cercana con sus rutas ---------------------------------

/**
 * Paradero oficial más cercano a (lat, lon) con las rutas fusionadas
 * de todos los andenes a menos de 150 m (o 300 m si a 150 m no hay
 * rutas registradas). Nunca rompe la app: ante cualquier fallo
 * devuelve { ok: false, reason }.
 *
 * - 'sin_gps': coordenadas inválidas (sin posición).
 * - 'sin_datos': no cargaron los paraderos oficiales ni las rutas.
 * - 'sin_paradas': no hay ningún paradero oficial a menos de 300 m.
 */
export async function getNearestStopWithRoutes(
  lat: number,
  lon: number,
): Promise<NearbyResult> {
  try {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return { ok: false, reason: 'sin_gps' };
    }

    const [nearest, stops, routesMap] = await Promise.all([
      findNearestOfficialStop(lat, lon),
      loadOfficialStops(),
      loadStopRoutes(),
    ]);

    if (!nearest || stops.length === 0) {
      return { ok: false, reason: 'sin_datos' };
    }

    // Fusión de andenes: todos los paraderos oficiales dentro del
    // radio, no solo el más cercano. El nombre que se muestra es el
    // del paradero más cercano; las rutas son la unión de todos.
    const mergeRoutesWithin = (radiusM: number): string[] => {
      const merged = new Set<string>();
      for (const stop of stops) {
        const d = calculateHaversineDistanceMeters(lat, lon, stop.lat, stop.lon);
        if (d <= radiusM) {
          for (const route of routesMap[stop.code] ?? []) merged.add(route);
        }
      }
      return [...merged].sort((a, b) =>
        a.localeCompare(b, 'es-CO', { numeric: true, sensitivity: 'base' }),
      );
    };

    let routes = mergeRoutesWithin(NEARBY_RADIUS_M);
    let radiusM: 150 | 300 = 150;
    let expanded = false;
    if (routes.length === 0) {
      routes = mergeRoutesWithin(NEARBY_EXPANDED_RADIUS_M);
      radiusM = 300;
      expanded = true;
    }

    // Sin ningún paradero oficial a 300 m: no hay parada que proponer.
    const nearestDistanceM = nearest.distanceM;
    if (nearestDistanceM > NEARBY_EXPANDED_RADIUS_M && routes.length === 0) {
      return { ok: false, reason: 'sin_paradas' };
    }

    const walkingMinutes =
      nearestDistanceM <= 0 ? 0 : Math.ceil(nearestDistanceM / WALKING_SPEED_M_PER_MIN);

    return {
      ok: true,
      data: {
        stop: nearest,
        walkingMinutes,
        routes,
        radiusM,
        expanded,
      },
    };
  } catch {
    return { ok: false, reason: 'sin_datos' };
  }
}
