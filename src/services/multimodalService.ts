/**
 * D' UNA — Rutas multimodales origen → destino (Fase: planeador).
 *
 * HONESTIDAD PRIMERO — léeme antes de cambiar este archivo:
 * - NO hay servidor OpenTripPlanner (OTP) desplegado. Mientras
 *   `VITE_OTP_URL` no esté configurada, `fetchOtpPlan` devuelve
 *   `{ ok: false, reason: 'otp_no_configurado' }` y NUNCA inventa
 *   itinerarios: la app cae a opciones ESTIMADAS con datos locales.
 * - Los datos GTFS locales de la app (gtfsColombiaService) tienen rutas
 *   (con frecuencia teórica) y paradas (con coordenadas), pero NO la
 *   tabla stop_times que dice qué ruta para en qué parada. Por eso el
 *   cálculo local es una ESTIMACIÓN por distancia + frecuencia, no una
 *   conexión real verificada: se estima el tiempo de viaje por la
 *   distancia en línea recta entre paradas (con factor de desvío) y la
 *   espera como la mitad de la frecuencia teórica. Toda opción local
 *   lleva `source: 'estimado'` y la UI debe mostrarlo así.
 * - Desde 2026-12-19 el motor OFFLINE (offlinePlannerService) resuelve
 *   conexiones verificadas contra la secuencia GTFS en el teléfono,
 *   sin servidor: esas opciones llevan `source: 'offline'`. El
 *   servidor OTP, cuando exista, añade caminata calle por calle y
 *   tiempo real (`source: 'otp'`).
 *
 * Identidad: azul rey + azul marino + amarillo solo como acento, Quicksand.
 */

import {
  GTFS_AGENCIES,
  findNearestGtfsStops,
  queryGtfsRoutes,
  queryGtfsStops,
  type GtfsRoute,
  type GtfsStop,
} from './gtfsColombiaService';

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export type TripSource = 'estimado' | 'otp' | 'offline';

export type TripOptionLabel = 'Más rápida' | 'Menos transbordos' | 'Caminar menos' | 'Más barata';

export interface PlanPoint {
  /** Nombre que se muestra (parada, lugar o dirección). */
  label: string;
  lat?: number;
  lon?: number;
  /** Si se conoce, la parada GTFS elegida. */
  stopId?: string;
}

export type TripLegKind = 'walk' | 'transit' | 'transfer';

/** Modo del tramo de transporte: bus o TransMiCable. No hay tranvía
 *  en Bogotá: ningún modo 'tram' existe ni se ofrece. */
export type TripLegMode = 'bus' | 'cable';

/** Parada exacta de abordaje o bajada: nombre oficial + código oficial. */
export interface BoardingStopInfo {
  name: string;
  code: string;
  lat?: number;
  lon?: number;
}

export interface TripLeg {
  kind: TripLegKind;
  /** Título del tramo, p. ej. "H27 hacia Portal Tunal". */
  label: string;
  /** Detalle, p. ej. "Aborda en Estación Calle 100 (CL100) · Baja en
   *  Portal Tunal (PA73460) · ~6 min en vehículo · espera estimada ~5 min". */
  detail?: string;
  /** Minutos estimados de este tramo. */
  minutes: number;
  /** Código de ruta (H27, B18, CABLE…), solo en tramos de bus/cable. */
  routeCode?: string;
  /** 'bus' por defecto; 'cable' solo para TransMiCable (CABLE). */
  mode?: TripLegMode;
  from?: string;
  to?: string;
  /** Código oficial de la parada de abordaje / bajada del tramo. */
  fromStopCode?: string;
  toStopCode?: string;
  fromStopId?: string;
  toStopId?: string;
}

export interface TripOption {
  id: string;
  label: TripOptionLabel;
  /** Tiempo total puerta a puerta, en minutos. */
  totalMinutes: number;
  transfers: number;
  walkMinutes: number;
  /** Minutos dentro del vehículo (sin espera ni caminata). */
  rideMinutes: number;
  /** Espera estimada antes de abordar, en minutos. */
  waitMinutes: number;
  legs: TripLeg[];
  source: TripSource;
  /** Tarifa del viaje en COP (0 transbordo dentro de la ventana). */
  fareCop?: number;
  /** Nota honesta sobre cómo se calculó esta opción. */
  note?: string;
  /** Parada EXACTA de abordaje del primer bus/cable de la opción
   *  (nombre oficial + código oficial + coordenadas para verificar
   *  con el GPS si estás en la parada correcta). */
  boardingStop?: BoardingStopInfo;
  /** Parada EXACTA de bajada del último bus/cable de la opción. */
  alightingStop?: BoardingStopInfo;
  /** Hora de reloj de salida pedida (motor offline). */
  departureClock?: string;
  /** Hora de reloj de llegada según horario programado (motor
   *  offline): estimada, nunca en vivo. */
  arrivalClock?: string;
}

export interface RankedTripOptions {
  fastest: TripOption;
  fewestTransfers: TripOption;
  leastWalking: TripOption;
  /** La más barata: menor tarifa y, en empate, menor tiempo total.
   *  En Bogotá casi siempre empata con las demás (tarifa plana
   *  $3.550 y transbordo $0 dentro de la ventana): la UI lo explica
   *  en vez de inventar una diferencia. */
  cheapest: TripOption;
  /** Las opciones, en ese orden (puede haber menos si el origen y
   *  el destino son la misma parada: entonces solo hay opción a pie). */
  all: TripOption[];
  originStop: GtfsStop;
  destinationStop: GtfsStop;
}

export type OtpStatus = 'ok' | 'otp_no_configurado' | 'otp_error' | 'otp_sin_coordenadas';

export interface PlannedTrips {
  ranked: RankedTripOptions;
  source: TripSource;
  otpStatus: OtpStatus;
  otpMessage?: string;
}

export type OtpPlanResult =
  | { ok: true; ranked: RankedTripOptions }
  | { ok: false; reason: Exclude<OtpStatus, 'ok'>; message: string };

/* ------------------------------------------------------------------ */
/* Constantes de estimación (local, honesto: son supuestos visibles)   */
/* ------------------------------------------------------------------ */

/** Velocidad a pie: 4,8 km/h. */
const WALK_SPEED_KMH = 4.8;
/** Las calles no son rectas: la caminata real es ~30 % más larga. */
const WALK_DETOUR_FACTOR = 1.3;
/** El bus tampoco va en línea recta: ~35 % más que la distancia directa. */
const RIDE_DETOUR_FACTOR = 1.35;
/** Caminata dentro de la estación al hacer transbordo (como en la
 *  ruta de ejemplo: "Camina 3 min dentro de la estación"). */
const TRANSFER_WALK_MINUTES = 3;

/** Ventana de transbordo sin costo extra, en minutos (misma regla que
 *  TransferWindowWidget: Bogotá 125, Cali 100, resto 90). */
export const TRANSFER_WINDOW_MINUTES: Record<string, number> = {
  bogota: 125,
  cali: 100,
};

export function transferWindowMinutes(cityId: string): number {
  return TRANSFER_WINDOW_MINUTES[cityId] ?? 90;
}

export function fareForCity(cityId: string): number {
  return GTFS_AGENCIES[cityId]?.fare_cop ?? GTFS_AGENCIES.bogota.fare_cop;
}

/* ------------------------------------------------------------------ */
/* Geometría y estimación                                              */
/* ------------------------------------------------------------------ */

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
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function walkMinutesForKm(km: number): number {
  return Math.max(0, Math.round(((km * WALK_DETOUR_FACTOR) / WALK_SPEED_KMH) * 60));
}

/** "Estación Calle 100 (CL100)" — nombre oficial + código oficial.
 *  Sin código, solo el nombre: nunca se inventa un código. */
export function formatStopWithCode(name: string, code?: string): string {
  return code ? `${name} (${code})` : name;
}

/** Minutos a pie por distancia REAL en metros, a 80 m/min (4,8 km/h,
 *  la misma velocidad que `walkMinutesForKm` y que nearbyService).
 *  Siempre ESTIMADO hasta que exista OTP: la UI lo etiqueta así. */
export function walkMinutesForMeters(meters: number): number {
  if (!Number.isFinite(meters) || meters <= 0) return 0;
  return Math.ceil(meters / 80);
}

/* ------------------------------------------------------------------ */
/* TransMiCable (Bogotá, ruta CABLE del GTFS oficial)                  */
/*                                                                     */
/* Tunal ↔ Mirador del Paraíso, 4 estaciones (GTFS oficial,            */
/* public/data/gtfs-route-stops.json, ruta CABLE, route_id C_1):       */
/* Cable Portal Tunal, Juan Pablo II, Manitas y Mirador del Paraíso.   */
/* El código de cada estación es su stop_id oficial del GTFS           */
/* (cable_tunal, cable_jpablo, cable_manitas, cable_paraiso).          */
/* Solo se ofrece cuando origen y destino están cerca del cable        */
/* (ver `cableCandidate`): nunca se inventa un transbordo en cable.    */
/* El tranvía NO existe en Bogotá y no se ofrece en ningún caso.       */
/* ------------------------------------------------------------------ */

export const CABLE_STATIONS: GtfsStop[] = [
  { stop_id: 'cable_tunal', stop_code: 'cable_tunal', stop_name: 'Cable Portal Tunal', stop_lat: 4.56917, stop_lon: -74.13968, zone_id: 'Z_SUR', platform_code: 'TransMiCable', wheelchair_boarding: 1, city_id: 'bogota' },
  { stop_id: 'cable_jpablo', stop_code: 'cable_jpablo', stop_name: 'Juan Pablo II', stop_lat: 4.55579, stop_lon: -74.1474, zone_id: 'Z_SUR', platform_code: 'TransMiCable', wheelchair_boarding: 1, city_id: 'bogota' },
  { stop_id: 'cable_manitas', stop_code: 'cable_manitas', stop_name: 'Manitas', stop_lat: 4.55028, stop_lon: -74.150497, zone_id: 'Z_SUR', platform_code: 'TransMiCable', wheelchair_boarding: 1, city_id: 'bogota' },
  { stop_id: 'cable_paraiso', stop_code: 'cable_paraiso', stop_name: 'Mirador del Paraíso', stop_lat: 4.5501, stop_lon: -74.158897, zone_id: 'Z_SUR', platform_code: 'TransMiCable', wheelchair_boarding: 1, city_id: 'bogota' },
];

/** Espera estimada del cable: servicio continuo, ~3 min. */
const CABLE_WAIT_MINUTES = 3;
/** El cable va casi en línea recta: 3,4 km en ~10 min reales
 *  (Tunal ↔ Paraíso), ~20 km/h comercial. */
const CABLE_SPEED_KMH = 20;
const CABLE_DETOUR_FACTOR = 1.05;
/** Origen y destino deben estar a 1,5 km o menos de una estación del
 *  cable para que el cable tenga sentido frente al bus. */
const CABLE_MAX_ACCESS_KM = 1.5;

function nearestCableStation(lat: number, lon: number): { station: GtfsStop; distanceKm: number } {
  let best = CABLE_STATIONS[0];
  let bestKm = Number.POSITIVE_INFINITY;
  for (const station of CABLE_STATIONS) {
    const km = haversineKm(lat, lon, station.stop_lat, station.stop_lon);
    if (km < bestKm) {
      bestKm = km;
      best = station;
    }
  }
  return { station: best, distanceKm: bestKm };
}

function cableRideMinutes(from: GtfsStop, to: GtfsStop): number {
  const km = haversineKm(from.stop_lat, from.stop_lon, to.stop_lat, to.stop_lon);
  return Math.max(4, Math.round(((km * CABLE_DETOUR_FACTOR) / CABLE_SPEED_KMH) * 60));
}

function cableLeg(from: GtfsStop, to: GtfsStop, ride: number, wait: number): TripLeg {
  return {
    kind: 'transit',
    mode: 'cable',
    label: `CABLE hacia ${to.stop_name}`,
    detail: `TransMiCable · Aborda en ${formatStopWithCode(from.stop_name, from.stop_code)} · Baja en ${formatStopWithCode(to.stop_name, to.stop_code)} · ~${ride} min en cabina · espera estimada ~${wait} min`,
    minutes: ride,
    routeCode: 'CABLE',
    from: from.stop_name,
    to: to.stop_name,
    fromStopCode: from.stop_code,
    toStopCode: to.stop_code,
    fromStopId: from.stop_id,
    toStopId: to.stop_id,
  };
}

/** Velocidad comercial estimada según el tipo de servicio. */
export function speedKmhForRoute(route: GtfsRoute): number {
  if (route.route_type === 1) return 28; // Metro / tren
  if (route.route_type === 0) return 20; // Tranvía
  if (route.route_id.startsWith('tm-')) return 18; // Troncal TransMilenio
  if (route.route_id.startsWith('sitp-')) return 15; // Zonal SITP
  if (route.route_id.startsWith('ali-')) return 14; // Alimentador
  return 16;
}

/** Minutos de viaje en vehículo entre dos paradas, por distancia. */
export function estimateRideMinutes(from: GtfsStop, to: GtfsStop, route: GtfsRoute): number {
  const km = haversineKm(from.stop_lat, from.stop_lon, to.stop_lat, to.stop_lon);
  const speed = speedKmhForRoute(route);
  return Math.max(2, Math.round(((km * RIDE_DETOUR_FACTOR) / speed) * 60));
}

/** Espera estimada: la mitad de la frecuencia teórica de la ruta. */
export function estimateWaitMinutes(route: GtfsRoute): number {
  return Math.max(2, Math.round(route.headway_secs / 2 / 60));
}

/* ------------------------------------------------------------------ */
/* Resolución de puntos → paradas GTFS                                 */
/* ------------------------------------------------------------------ */

/** Resuelve un punto (parada elegida, coordenadas o nombre) a la parada
 *  GTFS más adecuada de la ciudad. Devuelve null si no hay paradas. */
export function resolvePointToStop(point: PlanPoint, cityId: string): GtfsStop | null {
  const stops = queryGtfsStops(cityId);
  if (stops.length === 0) return null;
  if (point.stopId) {
    const byId = stops.find((s) => s.stop_id === point.stopId);
    if (byId) return byId;
  }
  if (Number.isFinite(point.lat) && Number.isFinite(point.lon)) {
    const nearest = findNearestGtfsStops(point.lat as number, point.lon as number, cityId, 50);
    if (nearest.length > 0) return nearest[0].stop;
  }
  const term = point.label.trim().toLowerCase();
  if (term.length >= 3) {
    const byName = stops.find(
      (s) => s.stop_name.toLowerCase().includes(term) || s.stop_code.toLowerCase() === term,
    );
    if (byName) return byName;
  }
  return stops[0];
}

/** Las N paradas más cercanas a un punto (para probar pares origen/destino). */
function nearestStops(point: PlanPoint, cityId: string, limit = 3): GtfsStop[] {
  if (Number.isFinite(point.lat) && Number.isFinite(point.lon)) {
    return findNearestGtfsStops(point.lat as number, point.lon as number, cityId, 50)
      .slice(0, limit)
      .map((n) => n.stop);
  }
  const resolved = resolvePointToStop(point, cityId);
  return resolved ? [resolved] : [];
}

/* ------------------------------------------------------------------ */
/* Candidatos locales (directos + 1 transbordo)                        */
/* ------------------------------------------------------------------ */

interface LocalCandidate {
  option: TripOption;
  originStop: GtfsStop;
  destinationStop: GtfsStop;
}

const ESTIMATED_NOTE =
  'Estimado con datos locales: tiempo por distancia y frecuencia teórica; la conexión real la confirma el planeador OTP cuando el servidor esté listo.';

function walkLeg(fromLabel: string, toLabel: string, minutes: number): TripLeg {
  return {
    kind: 'walk',
    label: minutes <= 0 ? `Ya estás en ${toLabel}` : `Camina hasta ${toLabel}`,
    detail:
      minutes <= 0
        ? 'Sin caminata'
        : `${fromLabel} → ${toLabel} · ~${minutes} min a pie, estimado`,
    minutes,
    from: fromLabel,
    to: toLabel,
  };
}

function transitLeg(route: GtfsRoute, from: GtfsStop, to: GtfsStop, ride: number, wait: number): TripLeg {
  const destination = route.route_long_name.split('↔')[1]?.trim() || route.route_long_name;
  return {
    kind: 'transit',
    mode: 'bus',
    label: `${route.route_short_name} hacia ${destination}`,
    detail: `Aborda en ${formatStopWithCode(from.stop_name, from.stop_code)} · Baja en ${formatStopWithCode(to.stop_name, to.stop_code)} · ~${ride} min en vehículo · espera estimada ~${wait} min (sale cada ~${Math.round(route.headway_secs / 60)} min)`,
    minutes: ride,
    routeCode: route.route_short_name,
    from: from.stop_name,
    to: to.stop_name,
    fromStopCode: from.stop_code,
    toStopCode: to.stop_code,
    fromStopId: from.stop_id,
    toStopId: to.stop_id,
  };
}

/** Parada exacta de abordaje/bajada de una opción, desde sus paradas
 *  GTFS conocidas (nombre oficial + código oficial + coordenadas). */
function boardingStopOf(stop: GtfsStop): BoardingStopInfo {
  return { name: stop.stop_name, code: stop.stop_code, lat: stop.stop_lat, lon: stop.stop_lon };
}

function directCandidate(
  origin: PlanPoint,
  destination: PlanPoint,
  originStop: GtfsStop,
  destinationStop: GtfsStop,
  route: GtfsRoute,
  cityId: string,
  id: string,
): LocalCandidate {
  const walkOut =
    Number.isFinite(origin.lat) && Number.isFinite(origin.lon)
      ? walkMinutesForKm(haversineKm(origin.lat as number, origin.lon as number, originStop.stop_lat, originStop.stop_lon))
      : 0;
  const walkIn =
    Number.isFinite(destination.lat) && Number.isFinite(destination.lon)
      ? walkMinutesForKm(haversineKm(destinationStop.stop_lat, destinationStop.stop_lon, destination.lat as number, destination.lon as number))
      : 0;
  const wait = estimateWaitMinutes(route);
  const ride = estimateRideMinutes(originStop, destinationStop, route);
  const legs: TripLeg[] = [];
  if (walkOut > 0) legs.push(walkLeg(origin.label, originStop.stop_name, walkOut));
  legs.push(transitLeg(route, originStop, destinationStop, ride, wait));
  if (walkIn > 0) legs.push(walkLeg(destinationStop.stop_name, destination.label, walkIn));
  const total = walkOut + wait + ride + walkIn;
  return {
    originStop,
    destinationStop,
    option: {
      id,
      label: 'Más rápida',
      totalMinutes: total,
      transfers: 0,
      walkMinutes: walkOut + walkIn,
      rideMinutes: ride,
      waitMinutes: wait,
      legs,
      source: 'estimado',
      fareCop: fareForCity(cityId),
      note: ESTIMATED_NOTE,
      boardingStop: boardingStopOf(originStop),
      alightingStop: boardingStopOf(destinationStop),
    },
  };
}

function transferCandidate(
  origin: PlanPoint,
  destination: PlanPoint,
  originStop: GtfsStop,
  destinationStop: GtfsStop,
  hub: GtfsStop,
  routes: GtfsRoute[],
  cityId: string,
  id: string,
): LocalCandidate | null {
  if (hub.stop_id === originStop.stop_id || hub.stop_id === destinationStop.stop_id) return null;
  const bestLeg = (from: GtfsStop, to: GtfsStop): { route: GtfsRoute; ride: number; wait: number } | null => {
    let best: { route: GtfsRoute; ride: number; wait: number } | null = null;
    for (const route of routes) {
      const ride = estimateRideMinutes(from, to, route);
      const wait = estimateWaitMinutes(route);
      if (!best || ride + wait < best.ride + best.wait) best = { route, ride, wait };
    }
    return best;
  };
  const leg1 = bestLeg(originStop, hub);
  const leg2 = bestLeg(hub, destinationStop);
  if (!leg1 || !leg2) return null;
  const walkOut =
    Number.isFinite(origin.lat) && Number.isFinite(origin.lon)
      ? walkMinutesForKm(haversineKm(origin.lat as number, origin.lon as number, originStop.stop_lat, originStop.stop_lon))
      : 0;
  const walkIn =
    Number.isFinite(destination.lat) && Number.isFinite(destination.lon)
      ? walkMinutesForKm(haversineKm(destinationStop.stop_lat, destinationStop.stop_lon, destination.lat as number, destination.lon as number))
      : 0;
  const legs: TripLeg[] = [];
  if (walkOut > 0) legs.push(walkLeg(origin.label, originStop.stop_name, walkOut));
  legs.push(transitLeg(leg1.route, originStop, hub, leg1.ride, leg1.wait));
  legs.push({
    kind: 'transfer',
    label: `Transbordo en ${formatStopWithCode(hub.stop_name, hub.stop_code)}`,
    detail: `Baja del ${leg1.route.route_short_name} en ${formatStopWithCode(hub.stop_name, hub.stop_code)} · aborda el ${leg2.route.route_short_name} en ${formatStopWithCode(hub.stop_name, hub.stop_code)} · camina ~${TRANSFER_WALK_MINUTES} min dentro de la estación, estimado · el transbordo no tiene costo extra dentro de la ventana de ${transferWindowMinutes(cityId)} min`,
    minutes: TRANSFER_WALK_MINUTES,
    from: hub.stop_name,
    to: hub.stop_name,
    fromStopCode: hub.stop_code,
    toStopCode: hub.stop_code,
    fromStopId: hub.stop_id,
    toStopId: hub.stop_id,
  });
  legs.push(transitLeg(leg2.route, hub, destinationStop, leg2.ride, leg2.wait));
  if (walkIn > 0) legs.push(walkLeg(destinationStop.stop_name, destination.label, walkIn));
  const total = walkOut + leg1.wait + leg1.ride + TRANSFER_WALK_MINUTES + leg2.wait + leg2.ride + walkIn;
  return {
    originStop,
    destinationStop,
    option: {
      id,
      label: 'Más rápida',
      totalMinutes: total,
      transfers: 1,
      walkMinutes: walkOut + walkIn + TRANSFER_WALK_MINUTES,
      rideMinutes: leg1.ride + leg2.ride,
      waitMinutes: leg1.wait + leg2.wait,
      legs,
      source: 'estimado',
      fareCop: fareForCity(cityId),
      note: ESTIMATED_NOTE,
      boardingStop: boardingStopOf(originStop),
      alightingStop: boardingStopOf(destinationStop),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Candidato TransMiCable (Bogotá)                                     */
/* ------------------------------------------------------------------ */

/**
 * Opción en TransMiCable cuando el origen está cerca de una estación
 * del cable Y el destino está cerca de otra estación distinta. Si
 * alguno queda a más de 1,5 km del cable, o ambas puntas caen en la
 * misma estación, no hay candidato: el bus sigue siendo la opción.
 * Todo estimado (caminata a 80 m/min, cabina a ~12 km/h, espera ~3 min).
 */
export function cableCandidate(
  origin: PlanPoint,
  destination: PlanPoint,
  cityId: string,
): LocalCandidate | null {
  if (cityId !== 'bogota') return null;
  if (!Number.isFinite(origin.lat) || !Number.isFinite(origin.lon)) return null;
  if (!Number.isFinite(destination.lat) || !Number.isFinite(destination.lon)) return null;
  const nearOrigin = nearestCableStation(origin.lat as number, origin.lon as number);
  const nearDestination = nearestCableStation(destination.lat as number, destination.lon as number);
  if (nearOrigin.distanceKm > CABLE_MAX_ACCESS_KM) return null;
  if (nearDestination.distanceKm > CABLE_MAX_ACCESS_KM) return null;
  const fromStation = nearOrigin.station;
  const toStation = nearDestination.station;
  if (fromStation.stop_id === toStation.stop_id) return null;
  const walkOut = walkMinutesForKm(nearOrigin.distanceKm);
  const walkIn = walkMinutesForKm(nearDestination.distanceKm);
  const wait = CABLE_WAIT_MINUTES;
  const ride = cableRideMinutes(fromStation, toStation);
  const legs: TripLeg[] = [];
  if (walkOut > 0) legs.push(walkLeg(origin.label, fromStation.stop_name, walkOut));
  legs.push(cableLeg(fromStation, toStation, ride, wait));
  if (walkIn > 0) legs.push(walkLeg(toStation.stop_name, destination.label, walkIn));
  const total = walkOut + wait + ride + walkIn;
  return {
    originStop: fromStation,
    destinationStop: toStation,
    option: {
      id: 'cable',
      label: 'Más rápida',
      totalMinutes: total,
      transfers: 0,
      walkMinutes: walkOut + walkIn,
      rideMinutes: ride,
      waitMinutes: wait,
      legs,
      source: 'estimado',
      fareCop: fareForCity(cityId),
      note: 'TransMiCable Tunal ↔ Mirador del Paraíso · estimado con datos locales (caminata a 80 m/min, cabina ~20 km/h, espera ~3 min).',
      boardingStop: boardingStopOf(fromStation),
      alightingStop: boardingStopOf(toStation),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Ranking: más rápida / menos transbordos / caminar menos / más barata */
/* ------------------------------------------------------------------ */

export function rankTripOptions(options: TripOption[]): RankedTripOptions | null {
  if (options.length === 0) return null;
  const byTotal = [...options].sort(
    (a, b) => a.totalMinutes - b.totalMinutes || a.transfers - b.transfers || a.walkMinutes - b.walkMinutes,
  );
  const byTransfers = [...options].sort(
    (a, b) => a.transfers - b.transfers || a.totalMinutes - b.totalMinutes,
  );
  const byWalk = [...options].sort(
    (a, b) => a.walkMinutes - b.walkMinutes || a.totalMinutes - b.totalMinutes,
  );
  // Más barata: menor tarifa; en empate, menor tiempo total. Sin
  // tarifa conocida la opción queda al final (nunca se inventa un
  // precio: las opciones locales siempre traen fareCop).
  const byFare = [...options].sort(
    (a, b) =>
      (a.fareCop ?? Number.POSITIVE_INFINITY) - (b.fareCop ?? Number.POSITIVE_INFINITY) ||
      a.totalMinutes - b.totalMinutes,
  );
  const fastest = { ...byTotal[0], id: 'rapida', label: 'Más rápida' as TripOptionLabel };
  const fewestTransfers = {
    ...byTransfers[0],
    id: 'menos-transbordos',
    label: 'Menos transbordos' as TripOptionLabel,
  };
  const leastWalking = {
    ...byWalk[0],
    id: 'caminar-menos',
    label: 'Caminar menos' as TripOptionLabel,
  };
  const cheapest = {
    ...byFare[0],
    id: 'mas-barata',
    label: 'Más barata' as TripOptionLabel,
  };
  // Sin duplicar la misma opción dos veces: si dos criterios caen en la
  // misma opción, se conserva una sola tarjeta por criterio distinto.
  const seen = new Set<string>();
  const all: TripOption[] = [];
  for (const opt of [fastest, fewestTransfers, leastWalking, cheapest]) {
    const key = `${opt.transfers}|${opt.totalMinutes}|${opt.walkMinutes}|${opt.legs.map((l) => l.routeCode ?? l.label).join(',')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    all.push(opt);
  }
  return { fastest, fewestTransfers, leastWalking, cheapest, all } as RankedTripOptions;
}

/** Calcula las tres opciones con datos GTFS locales (estimadas). */
export function planLocalTrips(
  origin: PlanPoint,
  destination: PlanPoint,
  cityId = 'bogota',
): RankedTripOptions | null {
  const originStop = resolvePointToStop(origin, cityId);
  const destinationStop = resolvePointToStop(destination, cityId);
  if (!originStop || !destinationStop) return null;
  const routes = queryGtfsRoutes(cityId);
  if (routes.length === 0) return null;

  // Origen y destino en la misma parada: no hay bus que tomar… salvo
  // que los PUNTOS (p. ej. lugares buscados) estén lejos entre sí: si
  // ambos resuelven a la misma parada curada pero los puntos distan
  // más de 0,5 km (p. ej. Portal Tunal → Mirador del Paraíso, que
  // resuelven los dos a Portal Tunal), el trayecto NO es a pie: se
  // sigue a los candidatos, donde el TransMiCable puede aparecer.
  const pointsFarApart =
    Number.isFinite(origin.lat) &&
    Number.isFinite(origin.lon) &&
    Number.isFinite(destination.lat) &&
    Number.isFinite(destination.lon) &&
    haversineKm(origin.lat as number, origin.lon as number, destination.lat as number, destination.lon as number) > 0.5;
  if (originStop.stop_id === destinationStop.stop_id && !pointsFarApart) {
    const walk =
      Number.isFinite(origin.lat) &&
      Number.isFinite(origin.lon) &&
      Number.isFinite(destination.lat) &&
      Number.isFinite(destination.lon)
        ? walkMinutesForKm(
            haversineKm(origin.lat as number, origin.lon as number, destination.lat as number, destination.lon as number),
          )
        : 0;
    const only: TripOption = {
      id: 'caminar-menos',
      label: 'Caminar menos',
      totalMinutes: walk,
      transfers: 0,
      walkMinutes: walk,
      rideMinutes: 0,
      waitMinutes: 0,
      legs: [walkLeg(origin.label, destination.label, walk)],
      source: 'estimado',
      fareCop: 0,
      note: 'Origen y destino están en la misma parada: el trayecto es a pie.',
    };
    return { fastest: only, fewestTransfers: only, leastWalking: only, cheapest: only, all: [only], originStop, destinationStop };
  }

  const originStops = nearestStops(origin, cityId, 3);
  const destinationStops = nearestStops(destination, cityId, 3);
  const candidates: LocalCandidate[] = [];

  // Directos: cada ruta × cada par de paradas cercanas.
  let n = 0;
  for (const oStop of originStops) {
    for (const dStop of destinationStops) {
      if (oStop.stop_id === dStop.stop_id) continue;
      for (const route of routes) {
        candidates.push(directCandidate(origin, destination, oStop, dStop, route, cityId, `directa-${n++}`));
      }
    }
  }

  // Un transbordo: el paradero intermedio que menos desvío añade.
  const allStops = queryGtfsStops(cityId);
  const hubScored = allStops
    .filter((s) => s.stop_id !== originStop.stop_id && s.stop_id !== destinationStop.stop_id)
    .map((hub) => ({
      hub,
      detour:
        haversineKm(originStop.stop_lat, originStop.stop_lon, hub.stop_lat, hub.stop_lon) +
        haversineKm(hub.stop_lat, hub.stop_lon, destinationStop.stop_lat, destinationStop.stop_lon),
    }))
    .sort((a, b) => a.detour - b.detour)
    .slice(0, 5);
  for (const { hub } of hubScored) {
    const t = transferCandidate(origin, destination, originStop, destinationStop, hub, routes, cityId, `transbordo-${hub.stop_id}`);
    if (t) candidates.push(t);
  }

  // TransMiCable (solo Bogotá): si origen y destino están cerca del
  // cable, el cable compite como una opción directa más. El tranvía
  // no existe en Bogotá y nunca se añade como candidato.
  const cable = cableCandidate(origin, destination, cityId);
  if (cable) candidates.push(cable);

  // Ranking con desempate honesto: si dos opciones empatan en minutos,
  // gana la de menos transbordos y luego la de menos caminata.
  const ranked = rankTripOptions(candidates.map((c) => c.option));
  if (!ranked) return null;
  return { ...ranked, originStop, destinationStop };
}

/* ------------------------------------------------------------------ */
/* Cliente OpenTripPlanner (OTP2)                                      */
/* ------------------------------------------------------------------ */

export const OTP_NOT_CONFIGURED_MESSAGE =
  'Planeador sin conexión: conexiones verificadas con las paradas oficiales GTFS en tu teléfono. Tiempos según horario programado, no en vivo.';

function otpBaseUrlFromEnv(): string | null {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_OTP_URL?.trim();
    if (!raw) return null;
    return raw.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/** URL base del servidor OTP (sin barra final) o null si no está configurada. */
export function getOtpBaseUrl(): string | null {
  return otpBaseUrlFromEnv();
}

export function isOtpConfigured(): boolean {
  return getOtpBaseUrl() !== null;
}

export interface OtpPoint {
  lat: number;
  lon: number;
  label?: string;
}

interface OtpLegJson {
  mode?: string;
  from?: { name?: string; lat?: number; lon?: number };
  to?: { name?: string; lat?: number; lon?: number };
  routeShortName?: string;
  route?: string;
  tripShortName?: string;
  headsign?: string;
  duration?: number;
  distance?: number;
}

interface OtpItineraryJson {
  duration?: number;
  startTime?: number;
  endTime?: number;
  legs?: OtpLegJson[];
  transfers?: number;
}

function formatArrivalTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function otpItineraryToOption(it: OtpItineraryJson, index: number): TripOption | null {
  const legsJson = it.legs ?? [];
  if (legsJson.length === 0) return null;
  const legs: TripLeg[] = [];
  let walkMinutes = 0;
  let rideMinutes = 0;
  let transitLegs = 0;
  for (const leg of legsJson) {
    const minutes = Math.max(0, Math.round((leg.duration ?? 0) / 60));
    const mode = (leg.mode ?? '').toUpperCase();
    if (mode === 'WALK') {
      walkMinutes += minutes;
      legs.push({
        kind: 'walk',
        label: `Camina hasta ${leg.to?.name ?? 'la parada'}`,
        detail: `${leg.from?.name ?? 'Origen'} → ${leg.to?.name ?? 'destino'} · ~${minutes} min a pie`,
        minutes,
        from: leg.from?.name,
        to: leg.to?.name,
      });
    } else {
      transitLegs += 1;
      rideMinutes += minutes;
      const code = leg.routeShortName ?? leg.route ?? leg.tripShortName ?? 'Bus';
      const headsign = leg.headsign ?? leg.to?.name ?? '';
      // OTP puede devolver el cable como GONDOLA / CABLE_CAR: es
      // TransMiCable, no un bus. Cualquier otro modo es bus.
      const isCable = mode === 'GONDOLA' || mode === 'CABLE_CAR';
      legs.push({
        kind: 'transit',
        mode: isCable ? 'cable' : 'bus',
        label: headsign ? `${code} hacia ${headsign}` : `${code}`,
        detail: `${leg.from?.name ?? ''} → ${leg.to?.name ?? ''} · ~${minutes} min en vehículo`.trim(),
        minutes,
        routeCode: code,
        from: leg.from?.name,
        to: leg.to?.name,
      });
    }
  }
  // Los transbordos OTP son tramos consecutivos de transporte: se marcan
  // como paso de transbordo entre ellos para que la línea de tiempo se lea igual que en local.
  const withTransfers: TripLeg[] = [];
  let prevTransit = false;
  for (const leg of legs) {
    if (leg.kind === 'transit' && prevTransit) {
      withTransfers.push({
        kind: 'transfer',
        label: `Transbordo en ${leg.from ?? 'la parada'}`,
        detail: 'Cambia de servicio en la misma parada o estación',
        minutes: 0,
        from: leg.from,
        to: leg.from,
      });
    }
    withTransfers.push(leg);
    prevTransit = leg.kind === 'transit';
  }
  const totalMinutes = Math.max(0, Math.round((it.duration ?? 0) / 60));
  const arrival = it.endTime ? formatArrivalTime(it.endTime) : '';
  // Parada exacta de abordaje/bajada según OTP: solo nombres (OTP no
  // devuelve códigos oficiales de parada); la UI lo muestra así.
  const firstTransit = withTransfers.find((l) => l.kind === 'transit');
  const lastTransit = [...withTransfers].reverse().find((l) => l.kind === 'transit');
  return {
    id: `otp-${index}`,
    label: 'Más rápida',
    totalMinutes,
    transfers: Math.max(0, transitLegs - 1),
    walkMinutes,
    rideMinutes,
    waitMinutes: Math.max(0, totalMinutes - walkMinutes - rideMinutes),
    legs: withTransfers,
    source: 'otp',
    note: arrival
      ? `Ruta calculada en vivo por el servidor OTP · llegada estimada ${arrival}.`
      : 'Ruta calculada en vivo por el servidor OTP.',
    boardingStop: firstTransit?.from ? { name: firstTransit.from, code: '' } : undefined,
    alightingStop: lastTransit?.to ? { name: lastTransit.to, code: '' } : undefined,
  };
}

/**
 * Pide un plan al servidor OTP (API REST de OTP2:
 * /otp/routers/default/plan). Si `VITE_OTP_URL` no está configurada,
 * devuelve `{ ok: false, reason: 'otp_no_configurado' }` sin fingir
 * ningún resultado. Nunca lanza: cualquier fallo de red o respuesta
 * inválida es `{ ok: false, reason: 'otp_error' }`.
 */
export async function fetchOtpPlan(
  origin: OtpPoint,
  destination: OtpPoint,
  opts?: { numItineraries?: number; dateTime?: Date },
): Promise<OtpPlanResult> {
  const base = getOtpBaseUrl();
  if (!base) {
    return { ok: false, reason: 'otp_no_configurado', message: OTP_NOT_CONFIGURED_MESSAGE };
  }
  if (!Number.isFinite(origin.lat) || !Number.isFinite(origin.lon) || !Number.isFinite(destination.lat) || !Number.isFinite(destination.lon)) {
    return {
      ok: false,
      reason: 'otp_sin_coordenadas',
      message: 'Falta la ubicación de origen o destino para consultar el planeador.',
    };
  }
  const when = opts?.dateTime ?? new Date();
  const params = new URLSearchParams({
    fromPlace: `${origin.lat},${origin.lon}`,
    toPlace: `${destination.lat},${destination.lon}`,
    numItineraries: String(opts?.numItineraries ?? 3),
    mode: 'WALK,TRANSIT',
    date: when.toISOString().slice(0, 10),
    time: when.toTimeString().slice(0, 5),
    arriveBy: 'false',
    locale: 'es',
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${base}/otp/routers/default/plan?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return {
        ok: false,
        reason: 'otp_error',
        message: `El servidor OTP respondió ${res.status}. Se muestran opciones estimadas con datos locales.`,
      };
    }
    const data = (await res.json()) as {
      plan?: { itineraries?: OtpItineraryJson[] };
      error?: { message?: string };
    };
    if (data.error) {
      return {
        ok: false,
        reason: 'otp_error',
        message: `El servidor OTP devolvió un error: ${data.error.message ?? 'sin detalle'}. Se muestran opciones estimadas con datos locales.`,
      };
    }
    const itineraries = data.plan?.itineraries ?? [];
    const options = itineraries
      .map((it, i) => otpItineraryToOption(it, i))
      .filter((o): o is TripOption => o !== null);
    if (options.length === 0) {
      return {
        ok: false,
        reason: 'otp_error',
        message: 'El servidor OTP no devolvió itinerarios para este trayecto. Se muestran opciones estimadas con datos locales.',
      };
    }
    const ranked = rankTripOptions(options);
    if (!ranked) {
      return {
        ok: false,
        reason: 'otp_error',
        message: 'El servidor OTP no devolvió itinerarios para este trayecto. Se muestran opciones estimadas con datos locales.',
      };
    }
    // El ranking local no conoce las paradas de origen/destino OTP: se
    // rellenan con las paradas GTFS más cercanas para que la UI pueda
    // mostrarlas sin inventar nombres.
    const originStop = resolvePointToStop({ label: origin.label ?? 'Origen', lat: origin.lat, lon: origin.lon }, 'bogota');
    const destinationStop = resolvePointToStop(
      { label: destination.label ?? 'Destino', lat: destination.lat, lon: destination.lon },
      'bogota',
    );
    return {
      ok: true,
      ranked: {
        ...ranked,
        originStop: originStop ?? ranked.originStop,
        destinationStop: destinationStop ?? ranked.destinationStop,
      } as RankedTripOptions,
    };
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      reason: 'otp_error',
      message: aborted
        ? 'El servidor OTP tardó demasiado en responder (15 s). Se muestran opciones estimadas con datos locales.'
        : 'No se pudo contactar el servidor OTP. Se muestran opciones estimadas con datos locales.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Plan completo: intenta OTP si está configurado; si no lo está o falla,
 * cae a las opciones estimadas con datos locales y lo dice en `otpStatus`.
 * Nunca devuelve un plan vacío sin explicar por qué.
 */
export async function planTrips(
  origin: PlanPoint,
  destination: PlanPoint,
  cityId = 'bogota',
  opts?: { departAt?: Date },
): Promise<PlannedTrips> {
  // Motor OFFLINE (Bogotá, 2026-12-19): conexiones verificadas contra
  // la secuencia GTFS en el teléfono, sin conexión. Si encuentra
  // opciones, mandan sobre la estimación por distancia. El servidor
  // OTP, cuando esté configurado, se intenta después y solo lo
  // reemplaza si responde (caminata calle por calle + tiempo real).
  let offline: RankedTripOptions | null = null;
  if (cityId === 'bogota') {
    try {
      const { planOfflineTrips } = await import('./offlinePlannerService');
      const result = await planOfflineTrips({
        origin,
        destination,
        departAt: opts?.departAt ?? new Date(),
        fareCop: fareForCity(cityId),
      });
      if (result && result.options.length > 0) {
        const ranked = rankTripOptions(result.options);
        if (ranked) {
          offline = {
            ...ranked,
            originStop: {
              stop_id: result.originStop.code,
              stop_code: result.originStop.code,
              stop_name: result.originStop.name,
              stop_lat: result.originStop.lat,
              stop_lon: result.originStop.lon,
              zone_id: '',
              platform_code: '',
              wheelchair_boarding: 0,
              city_id: cityId,
            },
            destinationStop: {
              stop_id: result.destinationStop.code,
              stop_code: result.destinationStop.code,
              stop_name: result.destinationStop.name,
              stop_lat: result.destinationStop.lat,
              stop_lon: result.destinationStop.lon,
              zone_id: '',
              platform_code: '',
              wheelchair_boarding: 0,
              city_id: cityId,
            },
          } as RankedTripOptions;
        }
      }
    } catch {
      offline = null;
    }
  }
  const local = offline ?? planLocalTrips(origin, destination, cityId);
  if (!local) {
    // Sin rutas ni paradas locales no hay nada que estimar: se devuelve
    // el estado OTP tal cual para que la UI explique el bloqueo.
    return {
      ranked: {
        fastest: {
          id: 'sin-datos',
          label: 'Más rápida',
          totalMinutes: 0,
          transfers: 0,
          walkMinutes: 0,
          rideMinutes: 0,
          waitMinutes: 0,
          legs: [],
          source: 'estimado',
          note: 'No hay datos GTFS locales para esta ciudad.',
        },
        fewestTransfers: {
          id: 'sin-datos',
          label: 'Menos transbordos',
          totalMinutes: 0,
          transfers: 0,
          walkMinutes: 0,
          rideMinutes: 0,
          waitMinutes: 0,
          legs: [],
          source: 'estimado',
          note: 'No hay datos GTFS locales para esta ciudad.',
        },
        leastWalking: {
          id: 'sin-datos',
          label: 'Caminar menos',
          totalMinutes: 0,
          transfers: 0,
          walkMinutes: 0,
          rideMinutes: 0,
          waitMinutes: 0,
          legs: [],
          source: 'estimado',
          note: 'No hay datos GTFS locales para esta ciudad.',
        },
        cheapest: {
          id: 'sin-datos',
          label: 'Más barata',
          totalMinutes: 0,
          transfers: 0,
          walkMinutes: 0,
          rideMinutes: 0,
          waitMinutes: 0,
          legs: [],
          source: 'estimado',
          note: 'No hay datos GTFS locales para esta ciudad.',
        },
        all: [],
        originStop: queryGtfsStops(cityId)[0],
        destinationStop: queryGtfsStops(cityId)[0],
      },
      source: 'estimado',
      otpStatus: isOtpConfigured() ? 'otp_error' : 'otp_no_configurado',
      otpMessage: OTP_NOT_CONFIGURED_MESSAGE,
    };
  }
  if (!isOtpConfigured()) {
    return offline
      ? { ranked: local, source: 'offline', otpStatus: 'otp_no_configurado', otpMessage: OTP_NOT_CONFIGURED_MESSAGE }
      : { ranked: local, source: 'estimado', otpStatus: 'otp_no_configurado', otpMessage: OTP_NOT_CONFIGURED_MESSAGE };
  }
  const otp = await fetchOtpPlan(
    { lat: local.originStop.stop_lat, lon: local.originStop.stop_lon, label: local.originStop.stop_name },
    { lat: local.destinationStop.stop_lat, lon: local.destinationStop.stop_lon, label: local.destinationStop.stop_name },
  );
  if (otp.ok) {
    return { ranked: otp.ranked, source: 'otp', otpStatus: 'ok' };
  }
  return { ranked: local, source: offline ? 'offline' : 'estimado', otpStatus: otp.reason, otpMessage: otp.message };
}
