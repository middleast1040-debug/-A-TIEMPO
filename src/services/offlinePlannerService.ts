/**
 * D' UNA — Motor OFFLINE del planeador (Bogotá, 2026-12-19).
 *
 * Conexiones VERIFICADAS contra la secuencia oficial GTFS: una ruta
 * solo se propone si para en tu parada de abordaje y, DESPUÉS en el
 * mismo sentido, en tu parada de bajada. Directos y 1–2 transbordos
 * (misma parada o caminata corta entre paradas), estilo RAPTOR por
 * rondas de abordaje. Funciona sin conexión: los datos viajan en la
 * app (public/data/gtfs-planner.json, generado por
 * tools/build-offline-planner-data.py desde el GTFS oficial).
 *
 * HONESTIDAD — qué es real y qué es estimado:
 * - REAL (GTFS oficial): rutas, TODAS las variantes (1.513 patrones,
 *   incluidos recorridos cortos y de fin de semana), orden de paradas,
 *   nombres, códigos, coordenadas, primera/última salida y frecuencia
 *   POR VARIANTE y tipo de día (mediana de intervalos entre salidas en
 *   stop_times; el cable, de frequencies.txt). Si a la hora pedida la
 *   variante ya no opera, no se propone.
 * - ESTIMADO: tiempo en vehículo tramo por tramo (distancia entre
 *   paradas consecutivas × factor de calles ÷ velocidad comercial por
 *   tipo de servicio + detención por parada), caminata (80 m/min con
 *   factor de calles) y espera (mitad de la frecuencia real de la
 *   variante). La hora de llegada es de reloj pero
 *   PROGRAMADA/estimada, nunca en vivo: la UI la etiqueta
 *   «horario programado».
 * - Festivos (tier 3): calendar_dates.txt del feed añade el servicio
 *   de domingo en los festivos y retira los demás; el motor usa ese
 *   tier, no el patrón del día de la semana.
 */

import type { PlanPoint, TripLeg, TripOption } from './multimodalService';
import { loadGtfsJson } from './gtfsDataService';
import { holidayOn } from '../data/colombiaHolidays';

/* ------------------------------------------------------------------ */
/* Datos compactos (gtfs-planner.json)                                 */
/* ------------------------------------------------------------------ */

type PlannerStopTuple = [code: string, name: string, latE5: number, lonE5: number];
type PlannerDirectionTuple =
  // v2: [label, paradas, días, primera x4, última x4, frecuencia x4]
  // días: 0=lun-vie, 1=sábado, 2=domingo, 3=festivo
  | [label: string, stopIdxs: number[], days: number[],
     firstMin: (number | null)[], lastMin: (number | null)[],
     headwayMin: (number | null)[]]
  // v1 (datos remotos viejos): sin primera/última/frecuencia por variante
  | [label: string, stopIdxs: number[], days?: number[]];
type PlannerRouteTuple = [
  code: string,
  longName: string,
  kindIdx: number,
  directions: PlannerDirectionTuple[],
  firstMin: (number | null)[],
  lastMin: (number | null)[],
  headwayMin: number,
];

interface PlannerData {
  v: number;
  kinds: string[];
  stops: PlannerStopTuple[];
  routes: PlannerRouteTuple[];
}

export interface OfflineStop {
  code: string;
  name: string;
  lat: number;
  lon: number;
}

interface RouteDir {
  routeIdx: number;
  code: string;
  longName: string;
  kind: string;
  label: string;
  stops: number[];
  /** Minutos acumulados desde la primera parada hasta cada parada. */
  cumMinutes: number[];
  /** Frecuencia real por tipo de día (min entre salidas de la variante). */
  headwayMin: (number | null)[];
  firstMin: (number | null)[];
  lastMin: (number | null)[];
  /** Tipos de día en que aplica: 0=lun-vie, 1=sáb, 2=dom, 3=festivo. */
  days: number[];
}

interface Engine {
  stops: OfflineStop[];
  dirs: RouteDir[];
  /** parada → [dirIdx, posición] de cada sentido que para ahí. */
  dirsAtStop: Map<number, [number, number][]>;
  /** Rejilla espacial ~550 m para paradas cercanas. */
  grid: Map<string, number[]>;
  stopByCode: Map<string, number>;
}


/** Velocidad comercial estimada por tipo de servicio (km/h). */
const SPEED_KMH: Record<string, number> = {
  troncal: 26, dual: 18, zonal: 15, alimentador: 15,
  complementario: 15, especial: 15,
};
/** Las calles no son rectas: factor sobre la distancia directa. */
const DETOUR: Record<string, number> = {
  troncal: 1.1, dual: 1.25, zonal: 1.35, alimentador: 1.3,
  complementario: 1.3, especial: 1.3,
};
/** Detención por parada intermedia (min). */
const DWELL_MIN: Record<string, number> = { troncal: 0.5 };

const WALK_M_PER_MIN = 80;
const WALK_DETOUR = 1.3;
const ACCESS_RADIUS_M = 900;
const TRANSFER_WALK_RADIUS_M = 320;
const STATION_TRANSFER_MIN = 2;
const MAX_BOARDINGS = 3; // directo + hasta 2 transbordos
const MAX_TOTAL_MIN = 300;

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function walkMinutes(meters: number): number {
  return meters <= 30 ? 0 : (meters * WALK_DETOUR) / WALK_M_PER_MIN;
}

let enginePromise: Promise<Engine | null> | null = null;

async function loadEngine(): Promise<Engine | null> {
  if (!enginePromise) {
    enginePromise = (async () => {
      try {
        const data = await loadGtfsJson<PlannerData>('gtfs-planner.json');
        if (!data || data.v > 2) return null;
        return buildEngine(data);
      } catch {
        return null;
      }
    })();
  }
  return enginePromise;
}

function buildEngine(data: PlannerData): Engine {
  const stops: OfflineStop[] = data.stops.map(([code, name, latE5, lonE5]) => ({
    code, name, lat: latE5 / 100000, lon: lonE5 / 100000,
  }));
  const dirs: RouteDir[] = [];
  const dirsAtStop = new Map<number, [number, number][]>();
  data.routes.forEach(([code, longName, kindIdx, directions, firstMin, lastMin, headwayMin], routeIdx) => {
    const kind = data.kinds[kindIdx] ?? 'zonal';
    const isCable = code === 'CABLE';
    const speed = isCable ? 20 : (SPEED_KMH[kind] ?? 14);
    const detour = isCable ? 1.05 : (DETOUR[kind] ?? 1.3);
    const dwell = DWELL_MIN[kind] ?? 0.3;
    for (const direction of directions) {
      const [label, stopIdxs, days] = direction;
      // v2 trae primera/última/frecuencia por variante; v1 usa las de ruta.
      const v2 = direction.length > 3
        ? (direction as [string, number[], number[],
            (number | null)[], (number | null)[], (number | null)[]])
        : null;
      const dirFirst = v2 ? v2[3] : firstMin;
      const dirLast = v2 ? v2[4] : lastMin;
      const dirHeadway = v2
        ? v2[5]
        : [headwayMin, headwayMin, headwayMin, headwayMin];
      const cumMinutes: number[] = [0];
      for (let i = 1; i < stopIdxs.length; i++) {
        const a = stops[stopIdxs[i - 1]];
        const b = stops[stopIdxs[i]];
        const km = haversineM(a.lat, a.lon, b.lat, b.lon) / 1000;
        const seg = Math.max(0.5, ((km * detour) / speed) * 60) + dwell;
        cumMinutes.push(cumMinutes[i - 1] + seg);
      }
      const dirIdx = dirs.length;
      dirs.push({
        routeIdx, code, longName, kind, label, stops: stopIdxs,
        cumMinutes, headwayMin: dirHeadway,
        firstMin: dirFirst, lastMin: dirLast,
        // v1 no traía tier festivo: el festivo opera como domingo.
        days: days ?? [0, 1, 2, 3],
      });
      stopIdxs.forEach((stopIdx, pos) => {
        const list = dirsAtStop.get(stopIdx);
        if (list) list.push([dirIdx, pos]);
        else dirsAtStop.set(stopIdx, [[dirIdx, pos]]);
      });
    }
  });
  const grid = new Map<string, number[]>();
  stops.forEach((s, i) => {
    const key = `${Math.floor(s.lat / 0.005)},${Math.floor(s.lon / 0.005)}`;
    const list = grid.get(key);
    if (list) list.push(i);
    else grid.set(key, [i]);
  });
  const stopByCode = new Map<string, number>();
  stops.forEach((s, i) => {
    if (!stopByCode.has(s.code)) stopByCode.set(s.code, i);
  });
  return { stops, dirs, dirsAtStop, grid, stopByCode };
}

/** Paradas a ≤ radiusM de un punto, con su distancia. */
function nearbyStops(
  engine: Engine, lat: number, lon: number, radiusM: number,
): { idx: number; meters: number }[] {
  const out: { idx: number; meters: number }[] = [];
  const cellLat = Math.floor(lat / 0.005);
  const cellLon = Math.floor(lon / 0.005);
  const span = Math.max(1, Math.ceil(radiusM / 550));
  for (let dLat = -span; dLat <= span; dLat++) {
    for (let dLon = -span; dLon <= span; dLon++) {
      const list = engine.grid.get(`${cellLat + dLat},${cellLon + dLon}`);
      if (!list) continue;
      for (const idx of list) {
        const s = engine.stops[idx];
        const meters = haversineM(lat, lon, s.lat, s.lon);
        if (meters <= radiusM) out.push({ idx, meters });
      }
    }
  }
  return out.sort((a, b) => a.meters - b.meters);
}

/* ------------------------------------------------------------------ */
/* Estado de búsqueda (cadena de segmentos para reconstruir)           */
/* ------------------------------------------------------------------ */

interface Segment {
  kind: 'walk' | 'transit';
  fromStop: number; // -1 = punto de origen del usuario
  toStop: number; // -1 = punto de destino del usuario
  minutes: number;
  waitMinutes?: number;
  dirIdx?: number;
  boardPos?: number;
  alightPos?: number;
  meters?: number;
}

interface State {
  /** Minutos desde la hora de salida pedida. */
  arrival: number;
  walkMinutes: number;
  waitMinutes: number;
  rideMinutes: number;
  boardings: number;
  prev: State | null;
  segment: Segment | null;
}

const ROOT: State = {
  arrival: 0, walkMinutes: 0, waitMinutes: 0, rideMinutes: 0,
  boardings: 0, prev: null, segment: null,
};

export interface OfflinePlanRequest {
  origin: PlanPoint;
  destination: PlanPoint;
  /** Hora de salida pedida (reloj local). */
  departAt: Date;
  fareCop: number;
}

export interface OfflinePlanResult {
  options: TripOption[];
  originStop: OfflineStop;
  destinationStop: OfflineStop;
}

function dayTypeIndex(date: Date): number {
  // Festivo: el feed opera el servicio de domingo (tier 3), aunque
  // caiga entre semana. Calendario en data/colombiaHolidays.ts.
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  if (holidayOn(iso)) return 3;
  const day = date.getDay();
  if (day === 0) return 2; // domingo
  if (day === 6) return 1; // sábado
  return 0; // lunes a viernes
}

function formatClock(date: Date): string {
  try {
    return date.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * Espera al abordar `dir` en la posición `pos`, llegando a la parada
 * en el minuto de reloj `clockMin` (minutos del día de servicio).
 * Devuelve null si la ruta no opera ese día o ya pasó la última
 * salida que alcanza esa parada.
 */
function waitAtBoarding(dir: RouteDir, pos: number, clockMin: number, dayIdx: number): number | null {
  if (!dir.days.includes(dayIdx)) return null;
  const first = dir.firstMin[dayIdx];
  const last = dir.lastMin[dayIdx];
  if (first === null || last === null) return null;
  const offset = dir.cumMinutes[pos];
  const firstHere = first + offset;
  const lastHere = last + offset;
  if (clockMin > lastHere) return null;
  if (clockMin < firstHere) return firstHere - clockMin;
  const headway = dir.headwayMin[dayIdx] ?? dir.headwayMin[0] ?? 12;
  return Math.min(10, Math.max(1, headway / 2));
}

/** Resuelve un punto a coordenadas: las propias o las de su parada. */
function pointCoords(engine: Engine, point: PlanPoint): { lat: number; lon: number } | null {
  if (Number.isFinite(point.lat) && Number.isFinite(point.lon)) {
    return { lat: point.lat as number, lon: point.lon as number };
  }
  if (point.stopId) {
    const idx = engine.stopByCode.get(point.stopId);
    if (idx !== undefined) return engine.stops[idx];
  }
  const term = point.label.trim().toLowerCase();
  if (term.length >= 3) {
    const idx = engine.stops.findIndex((s) => s.name.toLowerCase().includes(term));
    if (idx >= 0) return engine.stops[idx];
  }
  return null;
}

/**
 * Planifica con el motor offline. Devuelve null si los datos no
 * cargan o no hay conexión verificada entre los puntos (la UI cae
 * entonces a la estimación anterior, etiquetada como tal).
 */
export async function planOfflineTrips(req: OfflinePlanRequest): Promise<OfflinePlanResult | null> {
  const engine = await loadEngine();
  if (!engine) return null;
  const originCoords = pointCoords(engine, req.origin);
  const destCoords = pointCoords(engine, req.destination);
  if (!originCoords || !destCoords) return null;

  const dayIdx = dayTypeIndex(req.departAt);
  const departClockMin = req.departAt.getHours() * 60 + req.departAt.getMinutes();

  const access = nearbyStops(engine, originCoords.lat, originCoords.lon, ACCESS_RADIUS_M).slice(0, 60);
  const egressList = nearbyStops(engine, destCoords.lat, destCoords.lon, ACCESS_RADIUS_M).slice(0, 60);
  if (access.length === 0 || egressList.length === 0) return null;
  const egressWalk = new Map<number, { minutes: number; meters: number }>();
  for (const e of egressList) {
    egressWalk.set(e.idx, { minutes: walkMinutes(e.meters), meters: e.meters });
  }

  // Estado inicial: caminata desde el origen a cada parada cercana.
  let frontier = new Map<number, State>();
  for (const a of access) {
    const minutes = walkMinutes(a.meters);
    frontier.set(a.idx, {
      arrival: minutes, walkMinutes: minutes, waitMinutes: 0, rideMinutes: 0,
      boardings: 0, prev: ROOT,
      segment: { kind: 'walk', fromStop: -1, toStop: a.idx, minutes, meters: a.meters },
    });
  }

  const candidates: { state: State; egressStop: number; total: number }[] = [];
  const bestArrivalEver = new Map<number, number>();
  for (const [idx, st] of frontier) bestArrivalEver.set(idx, st.arrival);

  for (let round = 1; round <= MAX_BOARDINGS; round++) {
    // Sentidos que sirven alguna parada de la frontera.
    const dirsToScan = new Set<number>();
    for (const stopIdx of frontier.keys()) {
      for (const [dirIdx] of engine.dirsAtStop.get(stopIdx) ?? []) dirsToScan.add(dirIdx);
    }
    const improved = new Map<number, State>();

    for (const dirIdx of dirsToScan) {
      const dir = engine.dirs[dirIdx];
      // A bordo: mejor abordaje conocido recorriendo la secuencia.
      let onboard: {
        boardStop: number; boardPos: number; boardState: State;
        departArrival: number; wait: number;
      } | null = null;
      for (let pos = 0; pos < dir.stops.length; pos++) {
        const stopIdx = dir.stops[pos];
        // ¿Se puede abordar aquí mejor que lo que llevamos a bordo?
        const atStop = frontier.get(stopIdx);
        if (atStop) {
          const transferPenalty = round > 1 ? STATION_TRANSFER_MIN : 0;
          const clockMin = departClockMin + atStop.arrival + transferPenalty;
          const wait = waitAtBoarding(dir, pos, clockMin, dayIdx);
          if (wait !== null) {
            const departArrival = atStop.arrival + transferPenalty + wait;
            const onboardDepart = onboard
              ? onboard.departArrival + (dir.cumMinutes[pos] - dir.cumMinutes[onboard.boardPos])
              : Number.POSITIVE_INFINITY;
            if (departArrival < onboardDepart) {
              onboard = {
                boardStop: stopIdx, boardPos: pos, boardState: atStop,
                departArrival, wait: wait + transferPenalty,
              };
            }
          }
        }
        // Bajada posible en esta parada.
        if (onboard && pos > onboard.boardPos) {
          const ride = dir.cumMinutes[pos] - dir.cumMinutes[onboard.boardPos];
          const arrival = onboard.departArrival + ride;
          if (arrival <= MAX_TOTAL_MIN) {
            const prevBest = Math.min(
              bestArrivalEver.get(stopIdx) ?? Number.POSITIVE_INFINITY,
              improved.get(stopIdx)?.arrival ?? Number.POSITIVE_INFINITY,
            );
            // Solo mejora si llega antes que cualquier estado previo
            // (con 1 min de holgura para no podar empates útiles).
            if (arrival < prevBest - 1 || (round === 1 && arrival < prevBest)) {
              improved.set(stopIdx, {
                arrival,
                walkMinutes: onboard.boardState.walkMinutes,
                waitMinutes: onboard.boardState.waitMinutes + onboard.wait,
                rideMinutes: onboard.boardState.rideMinutes + ride,
                boardings: round,
                prev: onboard.boardState,
                segment: {
                  kind: 'transit', fromStop: onboard.boardStop, toStop: stopIdx,
                  minutes: ride, waitMinutes: onboard.wait,
                  dirIdx, boardPos: onboard.boardPos, alightPos: pos,
                },
              });
            }
          }
        }
      }
    }

    if (improved.size === 0) break;
    for (const [idx, st] of improved) {
      if (st.arrival < (bestArrivalEver.get(idx) ?? Number.POSITIVE_INFINITY)) {
        bestArrivalEver.set(idx, st.arrival);
      }
      const egress = egressWalk.get(idx);
      if (egress) candidates.push({ state: st, egressStop: idx, total: st.arrival + egress.minutes });
    }

    // Expansión a pie para el siguiente transbordo: misma parada y
    // paradas a ≤320 m. La frontera siguiente es lo mejorado + eso.
    const nextFrontier = new Map<number, State>(improved);
    if (round < MAX_BOARDINGS) {
      for (const [idx, st] of improved) {
        const s = engine.stops[idx];
        for (const near of nearbyStops(engine, s.lat, s.lon, TRANSFER_WALK_RADIUS_M)) {
          if (near.idx === idx) continue;
          const minutes = walkMinutes(near.meters);
          const arrival = st.arrival + minutes;
          const existing = nextFrontier.get(near.idx);
          if (!existing || arrival < existing.arrival) {
            nextFrontier.set(near.idx, {
              arrival, walkMinutes: st.walkMinutes + minutes,
              waitMinutes: st.waitMinutes, rideMinutes: st.rideMinutes,
              boardings: round, prev: st,
              segment: { kind: 'walk', fromStop: idx, toStop: near.idx, minutes, meters: near.meters },
            });
          }
        }
      }
    }
    frontier = nextFrontier;
  }

  if (candidates.length === 0) return null;

  // Diversidad: mejor por (transbordos, primera ruta) y los más
  // rápidos en general; el ranking final lo hace multimodalService.
  candidates.sort((a, b) => a.total - b.total);
  const chosen: typeof candidates = [];
  const seenKeys = new Set<string>();
  for (const c of candidates) {
    const firstRoute = firstTransitCode(engine, c.state);
    const key = `${c.state.boardings}|${firstRoute}`;
    if (seenKeys.has(key) && chosen.length >= 4) continue;
    seenKeys.add(key);
    chosen.push(c);
    if (chosen.length >= 8) break;
  }

  const options = chosen.map((c, i) =>
    stateToOption(engine, c.state, c.egressStop, egressWalk.get(c.egressStop)!, req, i),
  );
  const best = options[0];
  return {
    options,
    originStop: {
      code: best.boardingStop?.code ?? '', name: best.boardingStop?.name ?? req.origin.label,
      lat: best.boardingStop?.lat ?? originCoords.lat, lon: best.boardingStop?.lon ?? originCoords.lon,
    },
    destinationStop: {
      code: best.alightingStop?.code ?? '', name: best.alightingStop?.name ?? req.destination.label,
      lat: best.alightingStop?.lat ?? destCoords.lat, lon: best.alightingStop?.lon ?? destCoords.lon,
    },
  };
}

function firstTransitCode(engine: Engine, state: State): string {
  const segments: Segment[] = [];
  let cur: State | null = state;
  while (cur && cur.segment) {
    segments.push(cur.segment);
    cur = cur.prev;
  }
  segments.reverse();
  const first = segments.find((s) => s.kind === 'transit');
  return first?.dirIdx !== undefined ? engine.dirs[first.dirIdx].code : '';
}

function stateToOption(
  engine: Engine,
  state: State,
  egressStop: number,
  egress: { minutes: number; meters: number },
  req: OfflinePlanRequest,
  index: number,
): TripOption {
  const segments: Segment[] = [];
  let cur: State | null = state;
  while (cur && cur.segment) {
    segments.push(cur.segment);
    cur = cur.prev;
  }
  segments.reverse();

  const legs: TripLeg[] = [];
  let boardingStop: TripOption['boardingStop'];
  let alightingStop: TripOption['alightingStop'];
  let transitCount = 0;

  segments.forEach((seg, i) => {
    if (seg.kind === 'walk') {
      const fromName = seg.fromStop === -1 ? req.origin.label : engine.stops[seg.fromStop].name;
      const toName = engine.stops[seg.toStop].name;
      const isTransferWalk = seg.fromStop !== -1;
      if (seg.minutes >= 0.5) {
        legs.push({
          kind: isTransferWalk ? 'transfer' : 'walk',
          label: isTransferWalk
            ? `Transbordo a pie hasta ${toName}`
            : `Camina hasta ${toName}`,
          detail: `${fromName} → ${toName} · ~${Math.round(seg.minutes)} min a pie (${Math.round(seg.meters ?? 0)} m, estimado)`,
          minutes: Math.round(seg.minutes),
          from: fromName, to: toName,
          fromStopCode: seg.fromStop >= 0 ? engine.stops[seg.fromStop].code : undefined,
          toStopCode: engine.stops[seg.toStop].code,
        });
      }
      return;
    }
    const dir = engine.dirs[seg.dirIdx!];
    const from = engine.stops[seg.fromStop];
    const to = engine.stops[seg.toStop];
    const headsign = dir.code === 'CABLE' ? to.name : dir.label.replace(/^hacia\s+/i, '');
    const stopsCount = (seg.alightPos ?? 0) - (seg.boardPos ?? 0);
    if (transitCount > 0 && legs[legs.length - 1]?.kind === 'transit') {
      legs.push({
        kind: 'transfer',
        label: `Transbordo en ${from.name} (${from.code})`,
        detail: `Cambia de bus en la misma parada o estación · el transbordo no tiene costo extra dentro de la ventana`,
        minutes: STATION_TRANSFER_MIN,
        from: from.name, to: from.name,
        fromStopCode: from.code, toStopCode: from.code,
      });
    }
    transitCount += 1;
    legs.push({
      kind: 'transit',
      mode: dir.code === 'CABLE' ? 'cable' : 'bus',
      label: `${dir.code} hacia ${headsign}`,
      detail:
        `Aborda en ${from.name} (${from.code}) · Baja en ${to.name} (${to.code}) · ` +
        `${stopsCount} parada${stopsCount === 1 ? '' : 's'} · ~${Math.round(seg.minutes)} min en vehículo · ` +
        `espera estimada ~${Math.round(seg.waitMinutes ?? 0)} min (sale cada ~${dir.headwayMin[dayTypeIndex(req.departAt)] ?? dir.headwayMin[0] ?? '?'} min según horario oficial GTFS)`,
      minutes: Math.round(seg.minutes),
      routeCode: dir.code,
      from: from.name, to: to.name,
      fromStopCode: from.code, toStopCode: to.code,
      fromStopId: from.code, toStopId: to.code,
    });
    if (!boardingStop) boardingStop = { name: from.name, code: from.code, lat: from.lat, lon: from.lon };
    alightingStop = { name: to.name, code: to.code, lat: to.lat, lon: to.lon };
    void i;
  });

  if (egress.minutes >= 0.5) {
    const from = engine.stops[egressStop];
    legs.push({
      kind: 'walk',
      label: `Camina hasta ${req.destination.label}`,
      detail: `${from.name} → ${req.destination.label} · ~${Math.round(egress.minutes)} min a pie (${Math.round(egress.meters)} m, estimado)`,
      minutes: Math.round(egress.minutes),
      from: from.name, to: req.destination.label,
      fromStopCode: from.code,
    });
  }

  const totalMinutes = Math.max(1, Math.round(state.arrival + egress.minutes));
  const arrivalDate = new Date(req.departAt.getTime() + totalMinutes * 60000);
  return {
    id: `offline-${index}`,
    label: 'Más rápida',
    totalMinutes,
    transfers: Math.max(0, transitCount - 1),
    walkMinutes: Math.round(state.walkMinutes + egress.minutes),
    rideMinutes: Math.round(state.rideMinutes),
    waitMinutes: Math.round(state.waitMinutes),
    legs,
    source: 'offline',
    fareCop: req.fareCop,
    note:
      'Conexión verificada con las paradas oficiales GTFS, calculada en tu teléfono sin conexión. ' +
      'Frecuencia según horario oficial GTFS; tiempos en vehículo estimados; llegada según horario programado, no en vivo.',
    boardingStop,
    alightingStop,
    departureClock: formatClock(req.departAt),
    arrivalClock: formatClock(arrivalDate),
  };
}
