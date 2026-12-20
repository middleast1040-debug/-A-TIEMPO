import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Bus,
  CableCar,
  CalendarClock,
  Compass,
  Route as RouteIcon,
  CheckCircle2,
  Clock,
  Coins,
  Footprints,
  Info,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Zap,
} from 'lucide-react';
import { CITY_VIEWBOXES, searchPlaces, type PlaceResult } from '../services/geocodingService';
import {
  findNearestGtfsStops,
  queryGtfsRoutes,
  queryGtfsStops,
  type GtfsStop,
} from '../services/gtfsColombiaService';
/* FUNCIÓN 2 — Conexión ajustada (2026-11-23): nota entre tramos. */
import { TightConnectionNote } from './TightConnectionNote';
import { ServiceAlertsForRoute } from './ServiceAlertBanner';
import { classifyCatalogRoute } from '../services/gtfsCatalogService';
import {
  OTP_NOT_CONFIGURED_MESSAGE,
  fareForCity,
  formatStopWithCode,
  isOtpConfigured,
  planTrips,
  transferWindowMinutes,
  walkMinutesForMeters,
  haversineKm,
  type BoardingStopInfo,
  type PlannedTrips,
  type TripOption,
  type TripOptionLabel,
} from '../services/multimodalService';
/* Guía de viaje — ¿estás en la parada correcta? (2026-11-23): usa el
   GPS que ya tiene la app (props userLat/userLon, sin pedir permiso
   nuevo ni rastrear en segundo plano) y la parada oficial más cercana
   con sus rutas (nearbyService). */
import {
  formatWalking,
  getNearestStopWithRoutes,
  getRoutesForStop,
} from '../services/nearbyService';
import { calculateHaversineDistanceMeters } from '../utils/gpsTransitLocator';
import { exitAdviceFor, nextCommitment, planBForOption } from '../services/anticipationService';
/* Catálogo completo de Bogotá (2026-11-23): el planeador local hoy
   estima sus opciones con 7 rutas curadas (gtfsColombiaService) sin
   verificar que la ruta pare en origen/destino. Cambiar planTrips por
   las 669 rutas fabricaría etiquetas de ruta; lo que se cablea aquí es
   la comprobación honesta de ruta directa: ¿esta ruta del catálogo
   tiene parada cerca de tu origen Y de tu destino (paradas reales del
   GTFS)? No cambia el cálculo de opciones. */
import {
  getStopsForRoute,
  searchRoutes,
  type CatalogRoute,
} from '../services/gtfsCatalogService';

/**
 * Planeador multimodal D' UNA — origen → destino con cuatro opciones
 * comparadas: más rápida, menos transbordos, caminar menos y más
 * barata; además el usuario elige si fija la hora de salida o la de
 * llegada y las opciones se ordenan según eso.
 *
 * Reutiliza el patrón de RouteCompare (dos tarjetas lado a lado) y la
 * línea de tiempo (.trip / .trip-step, en index.css), pero es
 * otra pieza: compara OPCIONES de viaje, no rutas sueltas.
 *
 * Honestidad: mientras no haya servidor OTP, todo lo que se calcula es
 * ESTIMADO con datos GTFS locales y la UI lo dice en cada tarjeta.
 */

interface MultimodalPlannerProps {
  cityId?: string;
  cityName?: string;
  defaultOriginStopId?: string;
  defaultDestinationStopId?: string;
  userLat?: number;
  userLon?: number;
  /** Cuando el usuario elige una opción (p. ej. para cargarla como ruta). */
  onUseOption?: (option: TripOption) => void;
}

const LABEL_ICON: Record<TripOptionLabel, React.ReactNode> = {
  'Más rápida': <Zap className="w-4 h-4" />,
  'Menos transbordos': <ArrowLeftRight className="w-4 h-4" />,
  'Caminar menos': <Footprints className="w-4 h-4" />,
  'Más barata': <Coins className="w-4 h-4" />,
};

function formatCop(value: number): string {
  return `$${value.toLocaleString('es-CO')}`;
}

/* ------------------------------------------------------------------ */
/* HORA DE SALIDA / HORA DE LLEGADA (2026-11-23)                       */
/*                                                                     */
/* El usuario elige si fija la hora de salida o la de llegada; las     */
/* opciones se ordenan según eso, sobre las estimaciones locales que   */
/* ya existen (NO es enrutado real: las horas que se muestran son      */
/* la hora elegida ± la duración ESTIMADA de cada opción, y la UI lo   */
/* dice en cada tarjeta).                                               */
/*  - Salir a las X: llegada = X + duración → se ordena por llegada    */
/*    más temprana, es decir, por duración.                            */
/*  - Llegar a las Y: salida = Y − duración → se ordena por salida     */
/*    más tardía, es decir, también por duración. El orden coincide    */
/*    porque la duración manda en los dos casos; lo que cambia es      */
/*    QUÉ hora queda fija, y eso es lo que muestra cada tarjeta.       */
/* ------------------------------------------------------------------ */

type TimeMode = 'depart' | 'arrive';

function nowTimeValue(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "HH:MM" → milisegundos de hoy a esa hora, o null si no es válida. */
function parseTimeToMsToday(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  const d = new Date();
  d.setHours(h, min, 0, 0);
  return d.getTime();
}

function formatClock(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

/* ------------------------------------------------------------------ */
/* ¿ESTÁS EN LA PARADA CORRECTA? (Guía de viaje, 2026-11-23)           */
/*                                                                     */
/* Compara la posición GPS que la app YA tiene (props userLat/userLon, */
/* que App.tsx alimenta con su GPS existente) con la parada de         */
/* abordaje planeada de la opción. No pide permiso nuevo ni rastrea    */
/* en segundo plano: sin GPS solo muestra la parada planeada y pide    */
/* activar la ubicación.                                               */
/*                                                                     */
/* Correcta = estás a 150 m o menos de la parada planeada, o el        */
/* paradero oficial más cercano a ti está a 150 m o menos de ella      */
/* (misma estación, otro andén). Si no, aviso claro con la parada      */
/* correcta (nombre + código), la distancia y la caminata estimada     */
/* (distancia real a 80 m/min) y las rutas que pasan por esa parada.   */
/* Sin horas de reloj: todo es distancia y minutos estimados.          */
/* ------------------------------------------------------------------ */

type StopCheckState =
  | { state: 'no-gps' }
  | { state: 'checking' }
  | { state: 'unavailable' }
  | { state: 'ok'; nearestName: string; nearestDistanceM: number }
  | {
      state: 'mismatch';
      distanceM: number;
      walkMin: number;
      nearestName: string;
      routes: string[];
    };

function BoardingStopCheck({
  boarding,
  userLat,
  userLon,
  fallbackLat,
  fallbackLon,
}: {
  boarding: BoardingStopInfo;
  userLat?: number;
  userLon?: number;
  fallbackLat?: number;
  fallbackLon?: number;
}) {
  const boardingLat = boarding.lat ?? fallbackLat;
  const boardingLon = boarding.lon ?? fallbackLon;
  const [check, setCheck] = useState<StopCheckState>({ state: 'no-gps' });

  useEffect(() => {
    let cancelled = false;
    if (!Number.isFinite(userLat) || !Number.isFinite(userLon)) {
      setCheck({ state: 'no-gps' });
      return;
    }
    if (!Number.isFinite(boardingLat) || !Number.isFinite(boardingLon)) {
      setCheck({ state: 'unavailable' });
      return;
    }
    setCheck({ state: 'checking' });
    const lat = userLat as number;
    const lon = userLon as number;
    const bLat = boardingLat as number;
    const bLon = boardingLon as number;
    void (async () => {
      try {
        const [nearMe, nearPlanned] = await Promise.all([
          getNearestStopWithRoutes(lat, lon),
          getNearestStopWithRoutes(bLat, bLon),
        ]);
        if (cancelled) return;
        const distanceM = Math.round(calculateHaversineDistanceMeters(lat, lon, bLat, bLon));
        const nearestToPlannedM = nearMe.ok
          ? Math.round(
              calculateHaversineDistanceMeters(
                nearMe.data.stop.lat,
                nearMe.data.stop.lon,
                bLat,
                bLon,
              ),
            )
          : null;
        const correct = distanceM <= 150 || (nearestToPlannedM !== null && nearestToPlannedM <= 150);
        if (correct) {
          setCheck({
            state: 'ok',
            nearestName: nearMe.ok ? nearMe.data.stop.name : boarding.name,
            nearestDistanceM: nearMe.ok ? Math.round(nearMe.data.stop.distanceM) : distanceM,
          });
          return;
        }
        let routes: string[] = nearPlanned.ok ? [...nearPlanned.data.routes] : [];
        if (routes.length === 0 && boarding.code) {
          routes = await getRoutesForStop(boarding.code);
        }
        if (boarding.code.startsWith('cable_') && !routes.includes('CABLE')) {
          routes = ['CABLE · TransMiCable', ...routes];
        }
        if (cancelled) return;
        setCheck({
          state: 'mismatch',
          distanceM,
          walkMin: walkMinutesForMeters(distanceM),
          nearestName: nearMe.ok ? nearMe.data.stop.name : 'tu ubicación actual',
          routes,
        });
      } catch {
        if (!cancelled) setCheck({ state: 'unavailable' });
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boarding.name, boarding.code, boardingLat, boardingLon, userLat, userLon]);

  const plannedLabel = formatStopWithCode(boarding.name, boarding.code);
  const boxClass =
    'mt-2 text-xs rounded-xl border px-3 py-2 flex items-start gap-2';
  if (check.state === 'no-gps') {
    return (
      <p className={`${boxClass} border-[#E2E8F0] dark:border-[#1E3570] bg-white dark:bg-[#050F2A]`}>
        <LocateFixed className="w-4 h-4 shrink-0 mt-0.5 text-[#0B4FFF] dark:text-[#FFC400]" />
        <span>
          Activa tu ubicación para verificar tu parada. Tu bus sale de{' '}
          <strong>{plannedLabel}</strong>.
        </span>
      </p>
    );
  }
  if (check.state === 'checking') {
    return (
      <p className={`${boxClass} border-[#E2E8F0] dark:border-[#1E3570] bg-white dark:bg-[#050F2A]`}>
        <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin duna-muted" />
        <span>Verificando si estás en la parada correcta…</span>
      </p>
    );
  }
  if (check.state === 'unavailable') {
    return (
      <p className={`${boxClass} border-[#E2E8F0] dark:border-[#1E3570] bg-white dark:bg-[#050F2A]`}>
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0A1E4A] dark:text-[#FFC400]" />
        <span>
          No se pudo verificar tu parada con el GPS. Tu bus sale de{' '}
          <strong>{plannedLabel}</strong>.
        </span>
      </p>
    );
  }
  if (check.state === 'ok') {
    return (
      <p className={`${boxClass} border-[#FFC400] bg-white dark:bg-[#050F2A]`}>
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0A1E4A] dark:text-[#FFC400]" />
        <span>
          Estás en la parada correcta: <strong>{plannedLabel}</strong> · paradero más cercano{' '}
          {check.nearestName} {formatWalking(Math.ceil(check.nearestDistanceM / 80))}.
        </span>
      </p>
    );
  }
  return (
    <div className={`${boxClass} border-[#FFC400] bg-white dark:bg-[#050F2A]`}>
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#0A1E4A] dark:text-[#FFC400]" />
      <div>
        <p className="font-bold">
          No estás en la parada correcta — tu bus sale de <strong>{plannedLabel}</strong>, a{' '}
          {check.walkMin === 0 ? 'menos de 1 min' : `~${check.walkMin} min`} a pie
          {check.distanceM > 0 ? ` (~${check.distanceM} m, estimado)` : ''}.
        </p>
        <p className="duna-muted mt-0.5">
          Estás cerca de {check.nearestName}. Camina hasta {plannedLabel}.
        </p>
        {check.routes.length > 0 && (
          <p className="mt-0.5">
            Desde {boarding.name} pasan: <strong>{check.routes.join(' · ')}</strong>
          </p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* FUNCIÓN 2 — Conexión ajustada (2026-11-23, delimitado)              */
/*                                                                     */
/* El planeador NO expone horas de reloj por tramo: cada leg trae solo */
/* `minutes` (duración) y la espera vive en `option.waitMinutes`       */
/* (total, sin repartir por tramo). Para saber si una conexión es      */
/* ajustada se reconstruye la línea de tiempo desde `startMs`:         */
/*  - tramo a pie / transbordo: suma sus `minutes`;                   */
/*  - tramo de bus: espera estimada (mitad de la frecuencia teórica   */
/*    de la ruta, la misma estimación que multimodalService usa) +     */
/*    sus `minutes` de viaje.                                         */
/* El hueco de una conexión = minutos del tramo de transbordo +        */
/* espera estimada del bus siguiente. Si es < 5 min, la conexión es   */
/* ajustada. Todo es ESTIMADO (datos locales / OTP sin horarios       */
/* reales de transbordo): la nota solo se muestra cuando el cálculo   */
/* da un hueco corto, nunca se inventa una hora de salida. Con las    */
/* opciones locales el hueco mínimo es 3 (caminata) + 2 (espera       */
/* mínima) = 5 min, así que la nota aparece sobre todo con opciones   */
/* OTP (transbordo de 0 min) o frecuencias altas; es correcto que no  */
/* aparezca siempre.                                                   */
/* ------------------------------------------------------------------ */

interface ConnectionGap {
  /** Índice del tramo de bus cuya llegada abre la conexión. */
  afterLegIndex: number;
  arrivalMs: number;
  nextDepartureMs: number;
}

export function connectionGapsForOption(
  option: TripOption,
  headwayMinByCode: Map<string, number>,
  startMs: number,
): ConnectionGap[] {
  const waitMinFor = (routeCode?: string): number => {
    const headway = routeCode ? headwayMinByCode.get(routeCode) : undefined;
    // Misma estimación que multimodalService.estimateWaitMinutes: la
    // mitad de la frecuencia, con un mínimo de 2 min.
    return Math.max(2, Math.round((headway ?? 10) / 2));
  };
  const gaps: ConnectionGap[] = [];
  let t = startMs;
  for (let i = 0; i < option.legs.length; i++) {
    const leg = option.legs[i];
    if (leg.kind === 'transit') {
      t += waitMinFor(leg.routeCode) * 60 * 1000;
      t += leg.minutes * 60 * 1000;
    } else {
      t += leg.minutes * 60 * 1000;
    }
    const next = option.legs[i + 1];
    const nextNext = option.legs[i + 2];
    if (leg.kind === 'transit' && next?.kind === 'transfer' && nextNext?.kind === 'transit') {
      const arrivalMs = t;
      const nextDepartureMs =
        t + next.minutes * 60 * 1000 + waitMinFor(nextNext.routeCode) * 60 * 1000;
      gaps.push({ afterLegIndex: i, arrivalMs, nextDepartureMs });
    }
  }
  return gaps;
}

/** Buscador de lugares (Nominatim, ya existente) que resuelve a la
 *  parada GTFS más cercana al lugar elegido. */
function PlaceSearch({
  cityId,
  placeholder,
  onPick,
}: {
  cityId: string;
  placeholder: string;
  onPick: (place: PlaceResult) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const handleChange = (value: string) => {
    setQuery(value);
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (value.trim().length < 3) {
      setResults([]);
      return;
    }
    timer.current = window.setTimeout(async () => {
      setBusy(true);
      try {
        const found = await searchPlaces(value, 5, CITY_VIEWBOXES[cityId]);
        setResults(found);
      } finally {
        setBusy(false);
      }
    }, 700);
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#050F2A] px-2 py-1.5">
        <Search className="w-4 h-4 duna-muted shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="w-full bg-transparent text-xs font-semibold outline-none placeholder:text-slate-400"
        />
        {busy && <Loader2 className="w-4 h-4 animate-spin duna-muted shrink-0" />}
      </div>
      {results.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#050F2A] shadow-lg overflow-hidden">
          {results.map((place) => (
            <li key={`${place.lat}|${place.lon}|${place.name}`}>
              <button
                type="button"
                onClick={() => {
                  onPick(place);
                  setResults([]);
                  setQuery(place.name);
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#050F2A]"
              >
                <span className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-[#0B4FFF]" />
                  <span className="truncate">{place.name}</span>
                </span>
                <span className="block pl-5 text-[11px] duna-muted truncate">{place.displayName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const MultimodalPlanner: React.FC<MultimodalPlannerProps> = ({
  cityId = 'bogota',
  cityName = 'Bogotá',
  defaultOriginStopId,
  defaultDestinationStopId,
  userLat,
  userLon,
  onUseOption,
}) => {
  const stops = queryGtfsStops(cityId);
  const fallbackOrigin = defaultOriginStopId ?? stops[0]?.stop_id ?? '';
  const fallbackDestination =
    defaultDestinationStopId ?? stops[1]?.stop_id ?? stops[0]?.stop_id ?? '';

  const [originStopId, setOriginStopId] = useState<string>(fallbackOrigin);
  const [destinationStopId, setDestinationStopId] = useState<string>(fallbackDestination);
  const [placeNote, setPlaceNote] = useState<string | null>(null);
  /* Lugar buscado (Nominatim) con sus coordenadas REALES: el planeador
     las usa como punto origen/destino (no solo la parada curada más
     cercana) para que la caminata y el TransMiCable se calculen desde
     donde el usuario dijo estar, no desde la parada. Se borra al
     cambiar la parada a mano o al usar el GPS. */
  const [originPlace, setOriginPlace] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [destinationPlace, setDestinationPlace] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [planned, setPlanned] = useState<PlannedTrips | null>(null);
  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  /* Hora de salida / llegada (2026-11-23): el usuario fija una hora y
     elige si es la de salida o la de llegada. Solo afecta a cómo se
     ordenan y qué horas muestran las tarjetas: no cambia el cálculo
     de rutas, que sigue siendo el de planTrips. */
  const [timeMode, setTimeMode] = useState<TimeMode>('depart');
  const [plannerFilter, setPlannerFilter] = useState<'rapida'|'caminata'|'transbordos'|'troncal'|'zonal'>('rapida');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [timeValue, setTimeValue] = useState<string>(() => nowTimeValue());
  const [commitmentNote, setCommitmentNote] = useState<string | null>(null);

  // Ruta directa del catálogo (solo Bogotá): búsqueda + comprobación
  // con las paradas reales del GTFS (ver cabecera de los imports).
  const [directQuery, setDirectQuery] = useState('');
  const [directResults, setDirectResults] = useState<CatalogRoute[]>([]);
  const [directPicked, setDirectPicked] = useState<CatalogRoute | null>(null);
  const [directCheck, setDirectCheck] = useState<
    | { state: 'idle' }
    | { state: 'checking' }
    | {
        state: 'done';
        servesOrigin: boolean;
        servesDestination: boolean;
        originStopName?: string;
        originDistanceM?: number;
        destinationStopName?: string;
        destinationDistanceM?: number;
      }
  >({ state: 'idle' });
  const directTimer = useRef<number | null>(null);

  useEffect(() => {
    if (cityId !== 'bogota') return;
    if (directTimer.current !== null) window.clearTimeout(directTimer.current);
    if (directQuery.trim().length === 0) {
      setDirectResults([]);
      return;
    }
    directTimer.current = window.setTimeout(async () => {
      try {
        setDirectResults(await searchRoutes(directQuery, 8));
      } catch {
        setDirectResults([]);
      }
    }, 250);
    return () => {
      if (directTimer.current !== null) window.clearTimeout(directTimer.current);
    };
  }, [directQuery, cityId]);

  const checkDirectRoute = async (entry: CatalogRoute) => {
    setDirectPicked(entry);
    setDirectResults([]);
    setDirectQuery(entry.code);
    if (!originStop || !destinationStop) return;
    setDirectCheck({ state: 'checking' });
    try {
      const stops0 = await getStopsForRoute(entry.code, '0');
      const stops1 = await getStopsForRoute(entry.code, '1');
      const allStops = [...stops0, ...stops1];
      const nearestTo = (lat: number, lon: number) => {
        let best: { name: string; distanceM: number } | null = null;
        for (const s of allStops) {
          const dM = Math.round(haversineKm(lat, lon, s.lat, s.lon) * 1000);
          if (!best || dM < best.distanceM) best = { name: s.name, distanceM: dM };
        }
        return best;
      };
      const nearOrigin = nearestTo(originStop.stop_lat, originStop.stop_lon);
      const nearDestination = nearestTo(destinationStop.stop_lat, destinationStop.stop_lon);
      // Parada "cerca" = a 200 m o menos de la parada elegida.
      setDirectCheck({
        state: 'done',
        servesOrigin: (nearOrigin?.distanceM ?? Number.POSITIVE_INFINITY) <= 200,
        servesDestination: (nearDestination?.distanceM ?? Number.POSITIVE_INFINITY) <= 200,
        originStopName: nearOrigin?.name,
        originDistanceM: nearOrigin?.distanceM,
        destinationStopName: nearDestination?.name,
        destinationDistanceM: nearDestination?.distanceM,
      });
    } catch {
      setDirectCheck({ state: 'idle' });
    }
  };

  // Si cambia la ciudad, los ids guardados pueden quedar obsoletos.
  useEffect(() => {
    setOriginStopId(fallbackOrigin);
    setDestinationStopId(fallbackDestination);
    setPlanned(null);
    setPlaceNote(null);
    setOriginPlace(null);
    setDestinationPlace(null);
    setGpsNote(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityId]);

  const originStop: GtfsStop | undefined = stops.find((s) => s.stop_id === originStopId) ?? stops[0];
  const destinationStop: GtfsStop | undefined =
    stops.find((s) => s.stop_id === destinationStopId) ?? stops[1] ?? stops[0];

  const otpConfigured = isOtpConfigured();

  /* Misma parada en origen y destino bloquea la búsqueda, salvo que
     haya un lugar buscado de por medio: sus coordenadas reales pueden
     estar lejos aunque resuelvan a la misma parada curada (p. ej.
     Portal Tunal → Mirador del Paraíso, caso del TransMiCable). */
  const sameStopBlocked = originStopId === destinationStopId && !originPlace && !destinationPlace;

  /* FUNCIÓN 2 — Conexión ajustada (2026-11-23): frecuencia teórica por
     código de ruta, para estimar la espera antes de cada bus. */
  const headwayMinByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of queryGtfsRoutes(cityId)) {
      map.set(r.route_short_name, Math.max(1, Math.round(r.headway_secs / 60)));
    }
    return map;
  }, [cityId]);

  const handlePlacePick = (place: PlaceResult, which: 'origin' | 'destination') => {
    const nearest = findNearestGtfsStops(place.lat, place.lon, cityId, 5);
    if (nearest.length === 0) {
      setPlaceNote(`Cerca de ${place.name} no hay paradas GTFS registradas en ${cityName}.`);
      return;
    }
    const { stop, distanceKm } = nearest[0];
    if (which === 'origin') {
      setOriginStopId(stop.stop_id);
      setOriginPlace({ lat: place.lat, lon: place.lon, label: place.name });
    } else {
      setDestinationStopId(stop.stop_id);
      setDestinationPlace({ lat: place.lat, lon: place.lon, label: place.name });
    }
    setPlaceNote(
      `Cerca de ${place.name}: parada ${formatStopWithCode(stop.stop_name, stop.stop_code)} a ${distanceKm} km (~${Math.max(1, Math.round(distanceKm * 12))} min a pie, estimado).`,
    );
  };

  const handleUseGps = (which: 'origin' | 'destination') => {
    const lat = userLat;
    const lon = userLon;
    const apply = (la: number, lo: number) => {
      const nearest = findNearestGtfsStops(la, lo, cityId, 5);
      if (nearest.length === 0) {
        setGpsNote('No hay paradas GTFS a menos de 5 km de tu ubicación.');
        return;
      }
      const { stop, distanceKm } = nearest[0];
      if (which === 'origin') {
        setOriginStopId(stop.stop_id);
        setOriginPlace(null);
      } else {
        setDestinationStopId(stop.stop_id);
        setDestinationPlace(null);
      }
      setGpsNote(`Parada más cercana: ${formatStopWithCode(stop.stop_name, stop.stop_code)} a ${distanceKm} km.`);
    };
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      apply(lat as number, lon as number);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsNote('Tu dispositivo no permite leer la ubicación.');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusy(false);
        apply(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setGpsBusy(false);
        setGpsNote('No se pudo leer tu ubicación. Revisa el permiso de GPS.');
      },
      { timeout: 10000 },
    );
  };

  /* Calendario → hora de salir (anticipación, 2026-12-20): importar
     un .ics exportado del calendario; el próximo compromiso fija la
     hora de llegada y el planeador corre hacia atrás. Queda solo en
     el teléfono; sin archivo no se inventa ningún compromiso. */
  const handleImportCalendar = async (file: File | undefined) => {
    if (!file) return;
    try {
      const next = nextCommitment(await file.text());
      if (!next) {
        setCommitmentNote('No encontré compromisos próximos en ese archivo.');
        return;
      }
      const d = new Date(next.startMs);
      setTimeMode('arrive');
      setTimeValue(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
      setCommitmentNote(
        `Compromiso: ${next.label} · ${d.toLocaleString('es-CO', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}${next.location ? ` · ${next.location}` : ''}. Busca opciones y te digo a qué hora salir.`,
      );
    } catch {
      setCommitmentNote('No pude leer ese archivo de calendario (.ics).');
    }
  };

  const handlePlan = async () => {
    if (!originStop || !destinationStop) return;
    setPlanning(true);
    setPlanError(null);
    try {
      // El punto es el lugar buscado (coordenadas reales) cuando lo
      // hay; si no, la parada elegida. El stopId queda como respaldo
      // para resolver la parada GTFS.
      const fromPoint = {
        label: originPlace?.label ?? originStop.stop_name,
        lat: originPlace?.lat ?? originStop.stop_lat,
        lon: originPlace?.lon ?? originStop.stop_lon,
        stopId: originStop.stop_id,
      };
      const toPoint = {
        label: destinationPlace?.label ?? destinationStop.stop_name,
        lat: destinationPlace?.lat ?? destinationStop.stop_lat,
        lon: destinationPlace?.lon ?? destinationStop.stop_lon,
        stopId: destinationStop.stop_id,
      };
      const anchor = parseTimeToMsToday(timeValue);
      if (timeMode === 'arrive' && anchor !== null) {
        // Llegar a las Y: correr el motor hacia atrás. Primera pasada
        // estima la duración; la segunda sale a Y - duración para que
        // horarios/frecuencias/festivos del motor offline sean los de
        // esa hora, no los de ahora.
        const probe = await planTrips(fromPoint, toPoint, cityId, { departAt: new Date() });
        const fastest = Math.min(...probe.ranked.all.map((o) => o.totalMinutes));
        const departMs = anchor - fastest * 60 * 1000;
        const result = departMs > Date.now() - 12 * 60 * 60 * 1000
          ? await planTrips(fromPoint, toPoint, cityId, { departAt: new Date(departMs) })
          : probe;
        setPlanned(result);
      } else {
        const result = await planTrips(fromPoint, toPoint, cityId, {
          departAt: anchor !== null ? new Date(anchor) : new Date(),
        });
        setPlanned(result);
      }
    } catch {
      setPlanError('No se pudo calcular el viaje. Inténtalo de nuevo.');
    } finally {
      setPlanning(false);
    }
  };

  const autoPlanned = useRef(false);
  useEffect(() => {
    if (autoPlanned.current || !originStop || !destinationStop || sameStopBlocked) return;
    autoPlanned.current = true;
    void handlePlan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopSelect = (
    value: string,
    onChange: (id: string) => void,
    label: string,
    otherId: string,
  ) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className="w-full text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 px-2 py-2 bg-white dark:bg-[#050F2A]"
    >
      {stops.map((stop) => (
        <option key={stop.stop_id} value={stop.stop_id} disabled={stop.stop_id === otherId}>
          {formatStopWithCode(stop.stop_name, stop.stop_code)}
        </option>
      ))}
    </select>
  );

  /* Hora elegida (ms de hoy) y opciones ordenadas según el modo. */
  const anchorMs = parseTimeToMsToday(timeValue);
  const sortedOptions = useMemo(() => {
    if (!planned) return [];
    let list = [...planned.ranked.all];
    const kindOf = (o: TripOption) => o.legs.filter((l) => l.routeCode).map((l) => classifyCatalogRoute(l.routeCode as string));
    if (plannerFilter === 'troncal') list = list.filter((o) => kindOf(o).length > 0 && kindOf(o).every((k) => k === 'troncal' || k === 'dual'));
    if (plannerFilter === 'zonal') list = list.filter((o) => kindOf(o).length > 0 && kindOf(o).every((k) => k !== 'troncal'));
    if (plannerFilter === 'caminata') list.sort((a, b) => a.walkMinutes - b.walkMinutes || a.totalMinutes - b.totalMinutes);
    else if (plannerFilter === 'transbordos') list.sort((a, b) => a.transfers - b.transfers || a.totalMinutes - b.totalMinutes);
    else list.sort((a, b) => a.totalMinutes - b.totalMinutes || a.transfers - b.transfers);
    if (anchorMs === null) return list;
    // Salir a las X: llegada = X + duración → llegada más temprana =
    // menor duración. Llegar a las Y: salida = Y − duración → salida
    // más tardía = menor duración. El orden coincide porque la
    // duración manda en los dos casos; lo que cambia es qué hora
    // queda fija, y eso es lo que muestra cada tarjeta.
    return list.sort((a, b) => a.totalMinutes - b.totalMinutes || a.transfers - b.transfers);
  }, [planned, anchorMs, plannerFilter]);

  /* Más barata (2026-11-23): tarifa mínima entre las opciones y si
     todas empatan (lo normal en Bogotá: tarifa plana y transbordo $0
     dentro de la ventana). */
  const cheapestFare = useMemo(() => {
    const fares = sortedOptions
      .map((o) => o.fareCop)
      .filter((f): f is number => typeof f === 'number');
    return fares.length > 0 ? Math.min(...fares) : null;
  }, [sortedOptions]);
  const cheapestAllTie =
    cheapestFare !== null &&
    sortedOptions.length > 0 &&
    sortedOptions.every((o) => o.fareCop === cheapestFare);
  const cheapestOption = sortedOptions.find((o) => o.fareCop === cheapestFare) ?? null;

  /** Horas estimadas de una opción según el modo elegido. */
  const timesFor = (option: TripOption): { departMs: number; arriveMs: number } | null => {
    if (anchorMs === null) return null;
    if (timeMode === 'depart') {
      return { departMs: anchorMs, arriveMs: anchorMs + option.totalMinutes * 60 * 1000 };
    }
    return { departMs: anchorMs - option.totalMinutes * 60 * 1000, arriveMs: anchorMs };
  };

  return (
    <div className="w-full">
      <p className="section-label tab-title">Cómo llegar</p>
      <p className="text-xs duna-muted -mt-1">
        Toca «Buscar opciones» y elige la que te sirva: más rápida, menos caminata o sin
        transbordo. Cada tarjeta te dice cuánto tardas, cuánto caminas y cuánto pagas.
        Tócala para ver el paso a paso.
      </p>

      {!otpConfigured && (
        <p className="mt-2 text-xs rounded-xl border border-[#E2E8F0] dark:border-[#1E3570] bg-white dark:bg-[#050F2A] px-3 py-2 flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0A1E4A] dark:text-[#FFC400]" />
          <span>{OTP_NOT_CONFIGURED_MESSAGE}</span>
        </p>
      )}

      <div className="mt-3 space-y-2">
        <div>
          <label className="text-xs font-bold flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-[#0B4FFF]" /> Origen
          </label>
          <div className="mt-1 flex gap-2">
            <div className="flex-1 min-w-0">
              {stopSelect(
                originStopId,
                (id) => {
                  setOriginStopId(id);
                  setOriginPlace(null);
                },
                'Parada de origen',
                destinationStopId,
              )}
            </div>
            <button
              type="button"
              onClick={() => handleUseGps('origin')}
              disabled={gpsBusy}
              aria-label="Usar mi ubicación como origen"
              title="Usar mi ubicación como origen"
              className="shrink-0 rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-[#0B4FFF] dark:text-[#FFC400] disabled:opacity-50"
            >
              {gpsBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
            </button>
          </div>
          <div className="mt-1.5">
            <PlaceSearch
              cityId={cityId}
              placeholder="O busca un lugar (p. ej. Parque de la 93)…"
              onPick={(place) => handlePlacePick(place, 'origin')}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#0B4FFF]" /> Destino
          </label>
          <div className="mt-1">
            {stopSelect(
              destinationStopId,
              (id) => {
                setDestinationStopId(id);
                setDestinationPlace(null);
              },
              'Parada de destino',
              originStopId,
            )}
          </div>
          <div className="mt-1.5">
            <PlaceSearch
              cityId={cityId}
              placeholder="O busca un lugar (p. ej. Aeropuerto)…"
              onPick={(place) => handlePlacePick(place, 'destination')}
            />
          </div>
        </div>
      </div>

      {(placeNote || gpsNote) && (
        <p className="mt-2 text-xs duna-muted">{placeNote ?? gpsNote}</p>
      )}

      {/* Hora de salida / llegada (2026-11-23): fija una hora y elige
          si es la de salida o la de llegada. Las opciones se ordenan
          según eso (por llegada más temprana si sales a una hora; por
          salida más tardía si quieres llegar a una hora) y cada tarjeta
          muestra sus horas estimadas. No es enrutado real: las horas
          son la hora elegida ± la duración estimada de cada opción. */}
      <div className="mt-3 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2.5">
        <p className="text-xs font-bold flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#0B4FFF]" /> ¿A qué hora viajas?
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Modo de hora"
            className="flex rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setTimeMode('depart')}
              aria-pressed={timeMode === 'depart'}
              className={`px-3 py-2 text-xs font-bold transition cursor-pointer ${
                timeMode === 'depart'
                  ? 'bg-[#0A1E4A] text-white'
                  : 'bg-white dark:bg-[#050F2A] text-[#0A1E4A] dark:text-white'
              }`}
            >
              Salir a las
            </button>
            <button
              type="button"
              onClick={() => {
                setTimeMode('arrive');
                /* Llegar «ahora» es imposible para cualquier viaje: si
                   la hora fijada ya pasó (o es ahora), se propone una
                   llegada dos horas después — cubre la mayoría de
                   viajes en Bogotá — que el usuario puede cambiar. No
                   se toca la hora si ya es futura. Si el viaje es más
                   largo que eso, el aviso honesto aparece igual. */
                const anchor = parseTimeToMsToday(timeValue);
                if (anchor === null || anchor <= Date.now()) {
                  const d = new Date(Date.now() + 120 * 60 * 1000);
                  setTimeValue(
                    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
                  );
                }
              }}
              aria-pressed={timeMode === 'arrive'}
              className={`px-3 py-2 text-xs font-bold transition cursor-pointer ${
                timeMode === 'arrive'
                  ? 'bg-[#0A1E4A] text-white'
                  : 'bg-white dark:bg-[#050F2A] text-[#0A1E4A] dark:text-white'
              }`}
            >
              Llegar a las
            </button>
          </div>
          <input
            type="time"
            value={timeValue}
            onChange={(e) => setTimeValue(e.target.value)}
            aria-label={timeMode === 'depart' ? 'Hora de salida' : 'Hora de llegada'}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-2 py-2 text-xs font-bold bg-white dark:bg-[#050F2A]"
          />
        </div>
        <p className="mt-1.5 text-[11px] duna-muted">
Se ordenan por llegada más temprana (o salida más tardía, según elijas). Horas estimadas con datos locales.
        </p>
        <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-[11px] font-black text-[#0A1E4A] dark:border-slate-700 dark:text-white">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          Importar compromiso de mi calendario (.ics)
          <input
            type="file"
            accept=".ics,text/calendar"
            className="sr-only"
            aria-label="Importar compromiso de mi calendario"
            onChange={(e) => void handleImportCalendar(e.target.files?.[0])}
          />
        </label>
        {commitmentNote && <p role="status" className="mt-1.5 text-[11px] font-semibold">{commitmentNote}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Preferencias del viaje">
          {([['rapida','Más rápida'],['caminata','Menos caminata'],['transbordos','Menos transbordos'],['troncal','Solo troncal'],['zonal','Solo zonal']] as const).map(([key,label]) => (
            <button key={key} type="button" aria-pressed={plannerFilter === key}
              onClick={() => setPlannerFilter(key)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-black ${plannerFilter === key ? 'bg-[#FFC400] text-[#071733]' : 'border border-slate-300 text-[#0A1E4A] dark:border-slate-700 dark:text-white'}`}>
              {label}
            </button>
          ))}
        </div>
        {(plannerFilter === 'troncal' || plannerFilter === 'zonal') && planned && sortedOptions.length === 0 && (
          <p className="mt-1.5 text-[11px] font-semibold duna-muted">Ninguna opción cumple ese filtro para este viaje. Prueba con «Más rápida».</p>
        )}
      </div>

      <button
        type="button"
        onClick={handlePlan}
        disabled={planning || !originStop || !destinationStop || sameStopBlocked}
        className="mt-3 w-full rounded-xl px-3 py-2.5 text-sm font-bold text-white disabled:opacity-50 flex items-center justify-center gap-2"
        style={{ backgroundColor: '#0A1E4A', fontFamily: "'Quicksand', sans-serif" }}
      >
        {planning ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" /> Calculando opciones…
          </>
        ) : (
          <>
            <Bus className="w-4 h-4" /> Buscar opciones
          </>
        )}
      </button>
      {sameStopBlocked && (
        <p className="mt-1.5 text-xs duna-muted">Elige un destino distinto al origen.</p>
      )}

      {planError && <p className="mt-2 text-xs text-[#0A1E4A] dark:text-[#FFC400]">{planError}</p>}

      {/* Ruta directa del catálogo GTFS (solo Bogotá, 669 rutas). No
          calcula el viaje: comprueba con las paradas reales si esa ruta
          pasa cerca de tu origen y de tu destino. */}
      {cityId === 'bogota' && (
        <div className="mt-3 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2.5">
          <p className="text-xs font-bold flex items-center gap-1.5">
            <Bus className="w-3.5 h-3.5 text-[#0B4FFF]" /> ¿Hay una ruta directa? · catálogo GTFS
          </p>
          <div className="relative mt-2">
            <div className="flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#050F2A] px-2 py-1.5">
              <Search className="w-4 h-4 duna-muted shrink-0" />
              <input
                type="text"
                value={directQuery}
                onChange={(e) => {
                  setDirectQuery(e.target.value);
                  setDirectPicked(null);
                  setDirectCheck({ state: 'idle' });
                }}
                placeholder="Busca una ruta: H27, Z8, Portal Tunal…"
                aria-label="Buscar una ruta directa en el catálogo"
                className="w-full bg-transparent text-xs font-semibold outline-none placeholder:text-slate-400"
              />
            </div>
            {directResults.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#050F2A] shadow-lg overflow-hidden">
                {directResults.map((entry) => (
                  <li key={entry.code}>
                    <button
                      type="button"
                      onClick={() => void checkDirectRoute(entry)}
                      className="w-full text-left px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#050F2A]"
                    >
                      <span className="font-mono font-black text-[#0B4FFF] dark:text-[#FFC400]">{entry.code}</span>{' '}
                      {entry.longName}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {directCheck.state === 'checking' && (
            <p className="mt-2 text-xs duna-muted flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Revisando las paradas de la ruta…
            </p>
          )}
          {directCheck.state === 'done' && directPicked && (
            <div className="mt-2 text-xs leading-[1.6]">
              <p className="font-bold">
                {directPicked.code} · {directPicked.longName}
              </p>
              <p className="duna-muted">
                Origen ({originStop?.stop_name}):{' '}
                {directCheck.servesOrigin ? (
                  <span className="font-semibold text-[#0A1E4A] dark:text-[#FFC400]">
                    sí pasa · parada {directCheck.originStopName} a {directCheck.originDistanceM} m
                  </span>
                ) : (
                  <span>
                    no pasa cerca · parada más cercana {directCheck.originStopName ?? '—'} a{' '}
                    {directCheck.originDistanceM ?? '—'} m
                  </span>
                )}
              </p>
              <p className="duna-muted">
                Destino ({destinationStop?.stop_name}):{' '}
                {directCheck.servesDestination ? (
                  <span className="font-semibold text-[#0A1E4A] dark:text-[#FFC400]">
                    sí pasa · parada {directCheck.destinationStopName} a {directCheck.destinationDistanceM} m
                  </span>
                ) : (
                  <span>
                    no pasa cerca · parada más cercana {directCheck.destinationStopName ?? '—'} a{' '}
                    {directCheck.destinationDistanceM ?? '—'} m
                  </span>
                )}
              </p>
              {directCheck.servesOrigin && directCheck.servesDestination ? (
                <p className="font-semibold text-[#0A1E4A] dark:text-[#FFC400]">
                  Ruta directa: te sirve sin transbordo (verifica el sentido en el tablero).
                </p>
              ) : (
                <p className="duna-muted">
                  Sin ruta directa para este origen y destino: usa «Buscar opciones» arriba.
                </p>
              )}
            </div>
          )}
          <p className="mt-1.5 text-[11px] duna-muted">
669 rutas · GTFS oficial · Bogotá.
          </p>
        </div>
      )}

      {planned && planned.ranked.all.length === 0 && (
        <p className="mt-3 text-[13px] font-semibold rounded-2xl border border-[#FFC400] bg-white dark:bg-[#050F2A] px-4 py-3">
          No encontramos una opción clara entre esos dos puntos con los datos locales.
          Prueba con la estación más cercana a tu destino, o revisa abajo si una ruta
          directa pasa cerca de ti.
        </p>
      )}
      {planned && planned.ranked.all.length > 0 && (
        <div className="mt-3 space-y-3">
          <p className="text-xs font-bold flex items-center gap-1.5">
            {originStop ? formatStopWithCode(originStop.stop_name, originStop.stop_code) : 'Origen'}{' '}
            <ArrowRight className="w-3.5 h-3.5" />{' '}
            {destinationStop ? formatStopWithCode(destinationStop.stop_name, destinationStop.stop_code) : 'Destino'}
          </p>

          {/* Más barata (2026-11-23): la tarifa mínima entre las
              opciones y por qué casi siempre empatan. En Bogotá la
              tarifa es plana y el transbordo cuesta $0 dentro de la
              ventana, así que todas las opciones con bus cuestan lo
              mismo; la única forma de pagar menos es ir a pie ($0).
              Cuando una opción sí es más barata (p. ej. a pie), aparece
              además como tarjeta propia con la etiqueta «Más barata». */}
          {cheapestFare !== null && (
            <div className="rounded-xl border border-[#FFC400] bg-white dark:bg-[#050F2A] px-3 py-2.5">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400]" />
                Más barata · {formatCop(cheapestFare)}
                {cheapestOption && cheapestOption.label !== 'Más barata' && !cheapestAllTie && (
                  <span className="duna-muted font-semibold">· opción «{cheapestOption.label}»</span>
                )}
              </p>
              <p className="mt-1 text-[11px] duna-muted leading-relaxed">
Tarifa plana {formatCop(fareForCity(cityId))} y transbordo $0 ({transferWindowMinutes(cityId)} min): todas las opciones con bus cuestan lo mismo; solo ir a pie baja el precio.
              </p>
            </div>
          )}

          {planned.otpStatus === 'otp_error' && planned.otpMessage && (
            <p className="text-xs rounded-xl border border-[#E2E8F0] dark:border-[#1E3570] bg-white dark:bg-[#050F2A] px-3 py-2">
              {planned.otpMessage}
            </p>
          )}
          {planned.source === 'otp' && (
            <p className="text-xs rounded-xl border border-[#E2E8F0] dark:border-[#0B4FFF] bg-white dark:bg-[#050F2A]/40 px-3 py-2">
              Rutas calculadas en vivo por el servidor OTP.
            </p>
          )}

          {cityId === 'bogota' && [...new Set(sortedOptions.flatMap((o) => o.legs.map((l) => l.routeCode).filter(Boolean) as string[]))].slice(0, 3).map((code) => (
            <ServiceAlertsForRoute key={code} routeCode={code} />
          ))}
          {(() => {
            const first = sortedOptions[0];
            const firstTimes = first ? timesFor(first) : null;
            const planB = first && firstTimes ? planBForOption(sortedOptions, first, firstTimes.departMs) : null;
            if (!first || !firstTimes) return null;
            return (
              <div className="rounded-xl border border-[#FFC400] bg-white px-3 py-2.5 dark:bg-[#050F2A]">
                <p className="flex items-center gap-1.5 text-xs font-bold">
                  <RouteIcon className="h-4 w-4 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
                  Anticipación: sal ~{formatClock(firstTimes.departMs)} · llegas ~{formatClock(firstTimes.arriveMs)}
                </p>
                {planB ? (
                  <p className="mt-1 text-[11px] leading-relaxed duna-muted">
                    Plan B automático si pierdes esa conexión: {planB.option.legs.filter((l) => l.routeCode).map((l) => l.routeCode).join(' → ') || planB.option.label},
                    llegas ~{formatClock(planB.arriveMs)} ({planB.extraMinutes >= 0 ? `+${planB.extraMinutes}` : planB.extraMinutes} min). Sin tocar nada más.
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] duna-muted">No hay otra opción distinta en los datos para Plan B; no te inventamos una.</p>
                )}
              </div>
            );
          })()}
          {sortedOptions.map((option) => {
            /* FUNCIÓN 2 — Conexión ajustada (2026-11-23): huecos entre
               tramos consecutivos de esta opción, calculados desde la
               hora de salida elegida (o estimada desde ahora). La nota
               solo se pinta cuando el hueco es < 5 min. */
            const times = timesFor(option);
            const connectionGaps = connectionGapsForOption(
              option,
              headwayMinByCode,
              times?.departMs ?? Date.now(),
            );
            return (
            <div key={option.id} className="trip">
              <div className="trip-head">
                <span className="trip-total">
                  {option.totalMinutes} min
                </span>
                <span className="trip-cost">
                  {option.transfers === 0
                    ? 'Sin transbordos'
                    : `${option.transfers} transbordo${option.transfers > 1 ? 's' : ''}`}
                  {option.fareCop ? ` · ${formatCop(option.fareCop)}` : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 -mt-2 mb-3">
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-2 py-1 rounded-full"
                  style={{ backgroundColor: '#0A1E4A', color: '#FFFFFF' }}
                >
                  {LABEL_ICON[option.label]}
                  {option.label}
                </span>
                <span className="text-[11px] font-semibold px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-800 duna-muted">
                  {option.source === 'otp' ? 'En vivo · OTP' : option.source === 'offline' ? 'Sin conexión · horario programado' : 'Estimado · datos locales · horario estimado'}
                </span>
              </div>
              {/* Pasos de un vistazo: caminar → bus → transbordo → bus. */}
              <button type="button" onClick={() => setExpandedId(expandedId === option.id ? null : option.id)}
                aria-expanded={expandedId === option.id}
                className="w-full flex flex-wrap items-center gap-1.5 mb-3 text-left cursor-pointer">
                {option.legs.map((leg, i) => (
                  <React.Fragment key={`chip-${i}`}>
                    {i > 0 && <ArrowRight className="w-3.5 h-3.5 duna-muted" />}
                    <span className={`inline-flex items-center gap-1 text-[11.5px] font-bold px-2 py-1 rounded-full ${leg.kind === 'transit' ? 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#0A1E4A]' : 'bg-slate-100 dark:bg-slate-800'}`}>
                      {leg.kind === 'walk' ? <><Footprints className="w-3.5 h-3.5" /> {leg.minutes} min</>
                        : leg.kind === 'transfer' ? <>Transbordo</>
                        : <><Bus className="w-3.5 h-3.5" /> {leg.routeCode ?? 'Bus'}</>}
                    </span>
                  </React.Fragment>
                ))}
                <span className="text-[11px] font-bold text-[#0B4FFF] dark:text-[#FFC400] ml-1">{expandedId === option.id ? 'Ocultar pasos' : 'Ver paso a paso'}</span>
              </button>
              {expandedId === option.id && (
                <ol className="mb-3 space-y-2">
                  {option.legs.map((leg, i) => (
                    <li key={`step-${i}`} className="flex items-start gap-2.5 text-[13px] font-semibold">
                      <span className="shrink-0 w-6 h-6 rounded-full bg-[#FFC400] text-[#0A1E4A] text-[12px] font-bold flex items-center justify-center">{i + 1}</span>
                      <span>{leg.kind === 'walk' ? `Camina ${leg.minutes} min${leg.detail ? ` · ${leg.detail}` : ''}`
                        : leg.kind === 'transfer' ? `Transborda${leg.detail ? ` · ${leg.detail}` : ''} · $0 dentro de la ventana`
                        : `Sube al ${leg.routeCode ?? 'bus'}${leg.label ? ` · ${leg.label}` : ''} · ${leg.minutes} min`}</span>
                    </li>
                  ))}
                  {option.alightingStop && (
                    <li className="flex items-start gap-2.5 text-[13px] font-semibold">
                      <span className="shrink-0 w-6 h-6 rounded-full bg-[#0A1E4A] text-white dark:bg-white dark:text-[#0A1E4A] text-[12px] font-bold flex items-center justify-center">{option.legs.length + 1}</span>
                      <span>Bájate en {formatStopWithCode(option.alightingStop.name, option.alightingStop.code)}. ¡Llegaste!</span>
                    </li>
                  )}
                  <li>
                    <button type="button" onClick={() => { if (onUseOption) onUseOption(option); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                      className="mt-1 w-full rounded-[15px] bg-[#0A1E4A] text-white py-3 border border-[#1E3570] text-[15px] font-bold">
                      Ya me subí
                    </button>
                  </li>
                </ol>
              )}
              {/* Parada EXACTA de abordaje y de bajada de esta opción. */}
              {option.boardingStop && (
                <p className="text-xs -mt-1 mb-1">
                  <span className="inline-flex items-center gap-1 font-bold">
                    <MapPin className="w-3.5 h-3.5 text-[#0B4FFF] dark:text-[#FFC400]" /> Aborda en:{' '}
                    {formatStopWithCode(option.boardingStop.name, option.boardingStop.code)}
                  </span>
                </p>
              )}
              {option.alightingStop && (
                <p className="text-xs duna-muted -mt-1 mb-1">
                  Baja en: {formatStopWithCode(option.alightingStop.name, option.alightingStop.code)}
                </p>
              )}
              {(() => {
                const advice = exitAdviceFor(option.alightingStop, {
                  lat: destinationPlace?.lat ?? destinationStop?.stop_lat,
                  lon: destinationPlace?.lon ?? destinationStop?.stop_lon,
                  label: destinationPlace?.label ?? destinationStop?.stop_name,
                });
                return advice ? (
                  <p className="mb-1 flex items-start gap-1.5 text-xs font-semibold">
                    <Compass className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" aria-hidden="true" />
                    <span>Salida correcta: {advice.text}</span>
                  </p>
                ) : null;
              })()}
              {option.boardingStop && (
                <BoardingStopCheck
                  boarding={option.boardingStop}
                  userLat={userLat}
                  userLon={userLon}
                  fallbackLat={planned.ranked.originStop.stop_lat}
                  fallbackLon={planned.ranked.originStop.stop_lon}
                />
              )}
              {option.legs.map((leg, i) => {
                const gap = connectionGaps.find((g) => g.afterLegIndex === i);
                const isCable = leg.kind === 'transit' && leg.mode === 'cable';
                return (
                <React.Fragment key={`${option.id}-leg-${i}`}>
                <div className="trip-step">
                  <span
                    className="trip-step-dot"
                    style={{
                      background:
                        leg.kind === 'walk' ? '#FFC400' : leg.kind === 'transfer' ? '#FFC400' : '#0B4FFF',
                      color: leg.kind === 'transit' ? '#FFFFFF' : '#1A1400',
                    }}
                  >
                    {isCable ? (
                      <CableCar className="w-3.5 h-3.5" />
                    ) : leg.kind === 'walk' ? (
                      'C'
                    ) : leg.kind === 'transfer' ? (
                      'T'
                    ) : (
                      (leg.routeCode?.[0] ?? 'B')
                    )}
                  </span>
                  <div>
                    <p className="trip-step-title">
                      {isCable ? 'TransMiCable · ' : ''}
                      {leg.label}
                    </p>
                    {leg.detail && <p className="trip-step-sub">{leg.detail}</p>}
                  </div>
                </div>
                {/* FUNCIÓN 2 — Conexión ajustada (2026-11-23): nota entre
                    la llegada de este tramo y la salida del siguiente
                    cuando el hueco es < 5 min; si no, null. */}
                {gap && (
                  <TightConnectionNote
                    arrivalMs={gap.arrivalMs}
                    nextDepartureMs={gap.nextDepartureMs}
                  />
                )}
                </React.Fragment>
                );
              })}
              <p className="mt-2 text-[11px] duna-muted flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <Footprints className="w-3 h-3" /> Caminar ~{option.walkMinutes} min a pie
                  {option.source === 'estimado' ? ', estimado' : ''}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Espera ~{option.waitMinutes} min
                  {option.source === 'estimado' ? ', estimada' : ''}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Bus className="w-3 h-3" /> En vehículo ~{option.rideMinutes} min
                </span>
                {option.source === 'estimado' && (
                  <span className="inline-flex items-center gap-1 font-semibold">Horario estimado</span>
                )}
              </p>
              {/* Hora de salida / llegada (2026-11-23): la hora fijada
                  ± la duración ESTIMADA de la opción. Nunca es un
                  horario real: sin servidor OTP no hay salidas reales. */}
              {times && (
                <p className="mt-1.5 text-xs font-semibold flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
                  {timeMode === 'depart' ? (
                    <span>
                      Sales ~{formatClock(times.departMs)} · llegas ~{option.arrivalClock ?? formatClock(times.arriveMs)}{' '}
                      <span className="duna-muted font-normal">
                        {option.source === 'offline' ? '(horario programado)' : '(estimado)'}
                      </span>
                    </span>
                  ) : (
                    <span>
                      Llegas {formatClock(times.arriveMs)} · saldrías ~{formatClock(times.departMs)}{' '}
                      <span className="duna-muted font-normal">(estimado)</span>
                    </span>
                  )}
                </p>
              )}
              {timeMode === 'arrive' && times && times.departMs < Date.now() && (
                <p className="mt-1 text-[11px] font-semibold text-[#0A1E4A] dark:text-[#FFC400]">
                  Para llegar a esa hora tendrías que haber salido a las ~{formatClock(times.departMs)}:
                  elige una llegada más tarde o sal ya.
                </p>
              )}
              {option.source === 'estimado' && option.fareCop ? (
                <p className="mt-1 text-[11px] duna-muted">
                  Tarifa estimada {formatCop(option.fareCop)} · transbordo $0 dentro de la ventana de{' '}
                  {transferWindowMinutes(cityId)} min.
                </p>
              ) : null}
              {onUseOption && (
                <button
                  type="button"
                  onClick={() => onUseOption(option)}
                  className="mt-2 text-xs font-semibold text-[#0B4FFF] dark:text-[#FFC400] hover:underline"
                >
                  Usar esta opción
                </button>
              )}
            </div>
            );
          })}

          {planned.source === 'estimado' && (
            <p className="text-[11px] duna-muted">
Estimado con datos locales (distancia y frecuencia teórica).
            </p>
          )}
          {planned.source === 'offline' && (
            <p className="text-[11px] duna-muted">
Conexiones verificadas con las paradas oficiales GTFS, calculadas en tu teléfono sin conexión. Tiempos y frecuencia estimados; llegada según horario programado, no en vivo.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default MultimodalPlanner;
