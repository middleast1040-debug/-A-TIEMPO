/**
 * D' UNA — Anticipación (Jose, 2026-12-20).
 *
 * Calendario → hora de salir, Plan B automático y salida correcta,
 * todo en el teléfono y sin cuenta:
 * - El calendario del teléfono no se lee sin permiso nativo: la
 *   persona puede importar un archivo .ics exportado de su calendario
 *   (queda solo en el teléfono) o guardar su compromiso a mano en el
 *   modo Asistente. Nunca se inventa un compromiso.
 * - Plan B: si pierdes el bus o la conexión, se recalcula con las
 *   opciones reales del planeador offline; no se promete un bus que
 *   el motor no propuso.
 * - Salida correcta: solo se orienta por geometría real (posición de
 *   la parada de bajada vs tu destino). Sin coordenadas, no se dice.
 */
import { haversineKm, type PlanPoint, type TripOption } from './multimodalService';

export interface CalendarCommitment {
  label: string;
  /** Inicio del evento (ms). */
  startMs: number;
  location?: string;
}

/** Desdobla líneas .ics (continuación con espacio inicial) y lee
 *  SUMMARY / DTSTART / LOCATION de cada VEVENT. Fechas con Z = UTC;
 *  sin Z se interpretan como hora local del teléfono. */
export function parseIcsCommitments(text: string, nowMs = Date.now()): CalendarCommitment[] {
  const unfolded = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const events: CalendarCommitment[] = [];
  for (const block of unfolded.split(/BEGIN:VEVENT/i).slice(1)) {
    const body = block.split(/END:VEVENT/i)[0] ?? '';
    const get = (name: string): string | undefined => {
      const m = new RegExp(`^${name}(?:;[^:\\n]*)?:(.*)$`, 'im').exec(body);
      return m?.[1]?.trim().replace(/\\,/g, ',').replace(/\\n/gi, ' ');
    };
    const dt = get('DTSTART');
    if (!dt) continue;
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(dt);
    if (!m) continue;
    const [, y, mo, d, h = '0', mi = '0', s = '0', z] = m;
    const startMs = z
      ? Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)
      : new Date(+y, +mo - 1, +d, +h, +mi, +s).getTime();
    if (!Number.isFinite(startMs) || startMs < nowMs - 60_000) continue;
    events.push({
      label: get('SUMMARY') || 'Tu compromiso',
      startMs,
      location: get('LOCATION'),
    });
  }
  return events.sort((a, b) => a.startMs - b.startMs);
}

export function nextCommitment(text: string, nowMs = Date.now()): CalendarCommitment | null {
  return parseIcsCommitments(text, nowMs)[0] ?? null;
}

/**
 * Hora de salir para llegar a `arriveMs`: corre el planeador hacia
 * atrás dos veces (duración estimada → salida → duración a esa hora)
 * y resta el margen. Devuelve la mejor opción y si ya vas tarde.
 */
export async function leaveByForCommitment(args: {
  origin: PlanPoint;
  destination: PlanPoint;
  cityId: string;
  arriveMs: number;
  marginMinutes?: number;
  nowMs?: number;
}): Promise<{
  leaveMs: number;
  option: TripOption;
  late: boolean;
  minutesUntilLeave: number;
} | null> {
  const { planTrips } = await import('./multimodalService');
  const margin = args.marginMinutes ?? 10;
  const probe = await planTrips(args.origin, args.destination, args.cityId, {
    departAt: new Date(Math.max(args.nowMs ?? Date.now(), args.arriveMs - 3 * 3600_000)),
  });
  const first = [...probe.ranked.all].sort((a, b) => a.totalMinutes - b.totalMinutes)[0];
  if (!first) return null;
  const departMs = args.arriveMs - (first.totalMinutes + margin) * 60_000;
  const refined = await planTrips(args.origin, args.destination, args.cityId, {
    departAt: new Date(departMs),
  });
  const option = [...refined.ranked.all].sort((a, b) => a.totalMinutes - b.totalMinutes)[0] ?? first;
  const leaveMs = args.arriveMs - (option.totalMinutes + margin) * 60_000;
  const now = args.nowMs ?? Date.now();
  return {
    leaveMs,
    option,
    late: leaveMs < now,
    minutesUntilLeave: Math.round((leaveMs - now) / 60_000),
  };
}

/** Plan B: la mejor opción distinta a la elegida (otra ruta o menos
 *  transbordos), con su llegada si sales `delayMinutes` más tarde. */
export function planBForOption(
  options: TripOption[],
  chosen: TripOption,
  departMs: number,
  delayMinutes = 0,
): { option: TripOption; arriveMs: number; extraMinutes: number } | null {
  const signature = (o: TripOption) =>
    o.legs.filter((l) => l.routeCode).map((l) => l.routeCode).join('>');
  const alternatives = options
    .filter((o) => o.id !== chosen.id && signature(o) !== signature(chosen))
    .sort((a, b) => a.totalMinutes - b.totalMinutes || a.transfers - b.transfers);
  const option = alternatives[0];
  if (!option) return null;
  return {
    option,
    arriveMs: departMs + (delayMinutes + option.totalMinutes) * 60_000,
    extraMinutes: delayMinutes + option.totalMinutes - chosen.totalMinutes,
  };
}

export interface ExitAdvice {
  /** Extremo hacia el que caminar al bajar. */
  direction: 'norte' | 'sur' | 'oriente' | 'occidente';
  distanceM: number;
  text: string;
}

/**
 * Salida correcta: hacia qué extremo de la estación caminar según
 * dónde queda tu destino respecto a la parada de bajada. Solo con
 * coordenadas reales y distancia suficiente; si no, null (no inventa).
 */
export function exitAdviceFor(
  alighting: { name: string; lat?: number; lon?: number } | undefined,
  destination: { lat?: number; lon?: number; label?: string },
): ExitAdvice | null {
  if (!alighting || !Number.isFinite(alighting.lat) || !Number.isFinite(alighting.lon)) return null;
  if (!Number.isFinite(destination.lat) || !Number.isFinite(destination.lon)) return null;
  const distanceM = Math.round(
    haversineKm(alighting.lat as number, alighting.lon as number, destination.lat as number, destination.lon as number) * 1000,
  );
  if (distanceM < 80) return null;
  const dLat = (destination.lat as number) - (alighting.lat as number);
  const dLon = (destination.lon as number) - (alighting.lon as number);
  const direction: ExitAdvice['direction'] =
    Math.abs(dLat) >= Math.abs(dLon)
      ? dLat > 0
        ? 'norte'
        : 'sur'
      : dLon > 0
        ? 'oriente'
        : 'occidente';
  return {
    direction,
    distanceM,
    text: `Al bajar en ${alighting.name}, camina hacia el extremo ${direction}: tu destino queda a ~${distanceM} m en esa dirección.`,
  };
}

/** Interpolación suave de buses entre reportes en vivo (mapa fluido):
 *  posición y rumbo con easing, sin saltos. t entre 0 y 1. */
export function interpolateVehicle<T extends { lat: number; lon: number; bearing: number }>(
  from: T,
  to: T,
  t: number,
): T {
  const k = Math.min(1, Math.max(0, t));
  const eased = 1 - Math.pow(1 - k, 3);
  let bearingDelta = ((to.bearing - from.bearing + 540) % 360) - 180;
  if (!Number.isFinite(bearingDelta)) bearingDelta = 0;
  return {
    ...to,
    lat: from.lat + (to.lat - from.lat) * eased,
    lon: from.lon + (to.lon - from.lon) * eased,
    bearing: (from.bearing + bearingDelta * eased + 360) % 360,
  };
}
