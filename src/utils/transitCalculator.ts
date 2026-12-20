import { Route, DepartureCalculation, UrgencyLevel } from '../types/transit';
import { getLastDepartureMs } from '../services/lastDepartureService';

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * Estima la hora de salida a partir de la frecuencia teórica de la ruta.
 * ESTIMACIÓN SIMULADA: no hay GTFS-Realtime ni GPS en vivo conectado;
 * la llegada se calcula con un hash determinista sobre la frecuencia.
 * Si currentTimeMs no es un número finito, devuelve una estimación segura
 * (0 s restantes) en lugar de propagar NaN.
 *
 * HONESTIDAD — último bus (2026-11-23): la estimación por frecuencia
 * inventaba salidas después del último bus oficial del día. Por eso el
 * cálculo consulta la tabla oficial GTFS (getLastDepartureMs, una sola
 * fuente de verdad con el banner de último bus) y:
 * - si ya pasó la última salida oficial de la ruta para ese día,
 *   devuelve null: NO hay próxima salida que mostrar;
 * - si la próxima salida estimada cae DESPUÉS de la última oficial,
 *   se ajusta a la última oficial (ese es el próximo bus real; no hay
 *   otro después). La hora mostrada nunca supera la última oficial.
 * - sin dato oficial para la ruta/día (tabla sin cargar o ruta sin
 *   entrada), el cálculo sigue como antes: no se inventa silencio.
 */
export function calculateDeparture(
  route: Route,
  stopName: string,
  walkingMinutes: number,
  bufferMinutes: number,
  currentTimeMs: number
): DepartureCalculation | null {
  const safeTimeMs = Number.isFinite(currentTimeMs) ? currentTimeMs : Date.now();
  const safeWalking = Number.isFinite(walkingMinutes) ? walkingMinutes : 5;
  const safeBuffer = Number.isFinite(bufferMinutes) ? bufferMinutes : 1;
  const walkingMs = safeWalking * 60 * 1000;
  const bufferMs = safeBuffer * 60 * 1000;
  const totalTravelToStopMs = walkingMs + bufferMs;

  // Sin frecuencia en el GTFS (rutas del catálogo): genérico de 6 min,
  // el mismo fallback que rankedBuses. Nunca NaN por undefined.
  const headwayMs = Math.max(3, route.headwayMinutes || 6) * 60 * 1000;
  const seed = hashString(`${route.id}-${stopName}`);
  const phaseOffsetMs = seed % headwayMs;

  const kCurrent = Math.floor((safeTimeMs - phaseOffsetMs) / headwayMs);
  let targetBusArrivalMs = (kCurrent + 1) * headwayMs + phaseOffsetMs;

  if (targetBusArrivalMs - safeTimeMs < totalTravelToStopMs) {
    targetBusArrivalMs = (kCurrent + 2) * headwayMs + phaseOffsetMs;
  }

  // Corte por última salida oficial del día (GTFS): nunca mostrar una
  // salida después de la última oficial, y ninguna si ya pasó.
  const lastAbsMs = getLastDepartureMs(route.code, safeTimeMs);
  if (lastAbsMs !== null) {
    if (safeTimeMs > lastAbsMs) return null;
    if (targetBusArrivalMs > lastAbsMs) {
      targetBusArrivalMs = lastAbsMs;
    }
  }

  // "Siguiente bus" (detalle) tampoco puede caer después de la última
  // oficial: si el siguiente estimado la supera, el siguiente real es
  // el último oficial mismo (o no hay otro, si el objetivo ya es él).
  let nextBusArrivalMs = targetBusArrivalMs + headwayMs;
  if (lastAbsMs !== null && nextBusArrivalMs > lastAbsMs) {
    nextBusArrivalMs = lastAbsMs;
  }
  const mustLeaveAtMs = targetBusArrivalMs - totalTravelToStopMs;
  const totalSecondsRemaining = Math.max(
    0,
    Math.floor((mustLeaveAtMs - safeTimeMs) / 1000),
  );
  const minutesRemaining = totalSecondsRemaining / 60;

  let urgency: UrgencyLevel = 'safe';
  if (totalSecondsRemaining <= 60 && totalSecondsRemaining > 0) {
    urgency = 'leave-now';
  } else if (minutesRemaining <= 4) {
    urgency = 'get-ready';
  } else {
    urgency = 'safe';
  }

  // Sin telemetría real no se afirma distancia del bus ni estado del
  // tráfico: los textos estimados ("a N estaciones", "tráfico fluido")
  // se eliminaron el 2026-11-25 por inventados.

  return {
    route,
    stopName,
    walkingMinutes: safeWalking,
    bufferMinutes: safeBuffer,
    targetBusArrivalMs,
    nextBusArrivalMs,
    mustLeaveAtMs,
    totalSecondsRemaining,
    urgency,
    // Sin GTFS-Realtime conectado: NO es GPS en vivo.
    isLiveGps: false,
  };
}

export function formatTimeAmPm(input: number | Date): string {
  const d = typeof input === 'number' ? new Date(input) : input;
  // Siempre hora de Bogotá, aunque el teléfono tenga otra zona.
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => Number(parts.find((x) => x.type === type)?.value ?? 0);
  let hours = get('hour') % 24;
  const minutes = get('minute');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const formattedMinutes = minutes < 10 ? '0' + minutes : minutes;
  return `${hours}:${formattedMinutes} ${ampm}`;
}

export function formatMinutesAndSeconds(totalSeconds: number): string {
  // Nunca pintar "NaN min NaNs": un valor no finito se muestra como "—".
  if (!Number.isFinite(totalSeconds)) return '—';
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  if (m === 0) {
    return `${s}s`;
  }
  return `${m} min ${s.toString().padStart(2, '0')}s`;
}
