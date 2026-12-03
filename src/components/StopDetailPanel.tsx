/**
 * D' UNA — Pantalla "Detalle de paradero" (2026-11-23).
 *
 * Buscador por código o nombre de parada + detalle con TODAS las rutas
 * que pasan por ahí (código, destino/headsign oficial y llegada).
 *
 * Datos oficiales del GTFS (vía stopDetailService): 8.171 paraderos,
 * rutas por paradero con fusión de andenes a 150/300 m, destinos de
 * gtfs-route-stops.json y última salida oficial del día. El
 * TransMiCable aparece como modo visible (chip "TransMiCable") en sus
 * 4 estaciones y en paradas a menos de 150 m de una de ellas. El
 * tranvía NO existe en Bogotá: no se muestra.
 *
 * Desde la simplificación 2026-11-24, el botón «Mi parada más
 * cercana» (GPS + nearbyService) vive aquí: antes era la función
 * «¿Qué sale ahora cerca de mí?» con su propio panel. Con
 * autoNearest, el padre lo dispara solo al abrir desde Funciones.
 *
 * Honestidad en pantalla, siempre (ver stopDetailService):
 * - "EN VIVO" solo con vehículo real confirmado por el feed
 *   GTFS-Realtime; la ETA viene de su posición.
 * - Sin en vivo: "Horario estimado · último bus hoy {hora}" cuando
 *   hay última salida oficial publicada para hoy; "Ya salió el último
 *   bus de hoy" cuando ya pasó; "Sin horario publicado" cuando la
 *   ruta no tiene última salida para hoy. NUNCA se muestran minutos
 *   estimados: el GTFS no trae frecuencias y un número sería inventado.
 * - El cable, sin en vivo, enseña su horario publicado
 *   (lun–sáb 4:30 a. m.–10:00 p. m.; dom 5:30 a. m.–9:00 p. m.).
 *
 * Estilo: mismo panel de Detalle de paradero (Quicksand, azul rey
 * #0B4FFF solo resaltes, azul marino #0A1E4A, amarillo #FFC400, mate).
 */

import { useEffect, useRef, useState } from 'react';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import {
  AlertTriangle,
  Bus,
  Cable,
  Clock,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import {
  getStopDetail,
  getStopDetailByQuery,
  searchStops,
  CABLE_HOURS,
  type StopDetail,
  type StopRouteArrival,
  type StopRouteDetail,
} from '../services/stopDetailService';
import {
  getNearestStopWithRoutes,
  type NearbyFailureReason,
} from '../services/nearbyService';
import type { OfficialStop } from '../services/officialStopsService';

export interface StopDetailPanelProps {
  /** Búsqueda inicial (p. ej. "Calle 72 A - 4" o "cable"). */
  initialQuery?: string;
  /** Al tocar "Ver en el tablero", el padre selecciona la ruta. */
  onSelectRoute?: (routeCode: string) => void;
  /** Si es true, al montar (o al pasar de false a true) busca la
      parada más cercana por GPS y carga su detalle. Lo usa Ajustes →
      Funciones → «¿Qué sale cerca de mí?». */
  autoNearest?: boolean;
}

/** GPS (mismo patrón que goModeService):
    @capacitor/geolocation en nativo, navigator.geolocation en web. */
async function readPosition(): Promise<{ lat: number; lon: number }> {
  if (Capacitor.isNativePlatform()) {
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 15000,
    });
    return { lat: pos.coords.latitude, lon: pos.coords.longitude };
  }
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    throw new Error('sin_geolocalizacion');
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });
}

type PanelStatus =
  | 'idle'
  | 'buscando'
  | 'cargando_detalle'
  | 'detalle'
  | 'sin_resultados'
  | 'sin_datos';

function kindLabel(route: StopRouteDetail): string {
  if (route.isCable) return 'TransMiCable';
  if (route.kind === 'troncal') return 'Troncal';
  if (route.kind === 'alimentador') return 'Alimentador';
  if (route.kind === 'dual') return 'Dual';
  if (route.kind === 'complementario') return 'Complementario';
  if (route.kind === 'especial') return 'Especial';
  return 'Zonal';
}

function ArrivalLine({ arrival }: { arrival: StopRouteArrival }) {
  if (arrival.kind === 'en_vivo') {
    return (
      <span className="flex items-center gap-1.5 text-sm font-bold text-[#0B4FFF] dark:text-[#FFC400]">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#0B4FFF] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
          En vivo
        </span>
        <span>
          Llega en ~{arrival.etaMinutes} min
          {arrival.vehicleDistanceKm !== undefined
            ? ` · a ${arrival.vehicleDistanceKm} km`
            : ''}
        </span>
      </span>
    );
  }
  if (arrival.kind === 'estimado') {
    if (arrival.serviceEnded) {
      return (
        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
          <Clock className="h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
          <span>
            {arrival.lastDepartureLabel
              ? `Ya salió el último bus de hoy · último ${arrival.lastDepartureLabel}`
              : 'El cable no está en servicio a esta hora'}
          </span>
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
        <Clock className="h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
        <span>
          Horario estimado
          {arrival.lastDepartureLabel
            ? ` · último bus hoy ${arrival.lastDepartureLabel}`
            : ` · ${CABLE_HOURS.weekday.label} · dom 5:30 a. m.–9:00 p. m.`}
        </span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400">
      <Clock className="h-4 w-4 shrink-0" />
      <span>Sin horario publicado</span>
    </span>
  );
}

export function StopDetailPanel({ initialQuery, onSelectRoute, autoNearest }: StopDetailPanelProps) {
  const [query, setQuery] = useState(initialQuery ?? '');
  const [suggestions, setSuggestions] = useState<OfficialStop[]>([]);
  const [detail, setDetail] = useState<StopDetail | null>(null);
  const [status, setStatus] = useState<PanelStatus>('idle');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchSeq = useRef(0);
  const didInit = useRef(false);
  /** Estado honesto de la búsqueda de la parada más cercana. */
  const [nearestStatus, setNearestStatus] = useState<
    'idle' | 'buscando' | 'sin_permiso' | 'sin_paradas' | 'sin_datos'
  >('idle');
  const [nearestErrorDetail, setNearestErrorDetail] = useState<string | null>(null);

  const loadDetailForStop = (stop: OfficialStop) => {
    setShowSuggestions(false);
    setSuggestions([]);
    setQuery(stop.code);
    setStatus('cargando_detalle');
    setDetail(null);
    void getStopDetail(stop)
      .then((found) => {
        setDetail(found);
        setStatus('detalle');
      })
      .catch(() => setStatus('sin_datos'));
  };

  /* «Mi parada más cercana» (simplificación 2026-11-24: antes era
     la función «¿Qué sale ahora cerca de mí?» con su propio panel).
     GPS + paradero oficial más cercano (nearbyService, fusión de
     andenes a 150/300 m) y se carga su detalle con getStopDetail.
     Sin permiso, sin datos o sin paradas cerca, se dice claro. */
  const runNearest = () => {
    setNearestStatus('buscando');
    setNearestErrorDetail(null);
    setShowSuggestions(false);
    void readPosition()
      .then(async ({ lat, lon }) => {
        const found = await getNearestStopWithRoutes(lat, lon);
        if (found.ok) {
          setNearestStatus('idle');
          loadDetailForStop(found.data.stop);
          return;
        }
        const reason: NearbyFailureReason = found.reason;
        if (reason === 'sin_paradas') setNearestStatus('sin_paradas');
        else setNearestStatus('sin_datos');
      })
      .catch((err: unknown) => {
        // Permiso denegado (código 1) o sin GPS: estado propio, con reintento.
        const code =
          err && typeof err === 'object' && 'code' in err
            ? (err as { code?: unknown }).code
            : undefined;
        const message = err instanceof Error ? err.message : '';
        if (code === 1 || message === 'sin_geolocalizacion') {
          setNearestStatus('sin_permiso');
        } else {
          setNearestErrorDetail(
            'No se pudo leer tu ubicación. Revisa el GPS e inténtalo de nuevo.',
          );
          setNearestStatus('sin_permiso');
        }
      });
  };

  const runSearch = (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      if (trimmed.length === 0) setStatus('idle');
      return;
    }
    setStatus('buscando');
    const seq = ++searchSeq.current;
    void searchStops(trimmed, 8).then((found) => {
      if (seq !== searchSeq.current) return;
      setSuggestions(found);
      setShowSuggestions(true);
      setStatus(found.length > 0 ? 'buscando' : 'sin_resultados');
    });
  };

  const submitQuery = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setShowSuggestions(false);
    setStatus('cargando_detalle');
    void getStopDetailByQuery(trimmed)
      .then((found) => {
        if (found) {
          setDetail(found);
          // La caja queda con el código; el nombre se muestra una sola
          // vez, en el encabezado del detalle (evita duplicarlo).
          setQuery(found.stop.code);
          setStatus('detalle');
          return;
        }
        // Sin coincidencia exacta: probar la primera sugerencia.
        void searchStops(trimmed, 1).then((foundStops) => {
          if (foundStops.length > 0) {
            loadDetailForStop(foundStops[0]);
          } else {
            setDetail(null);
            setStatus('sin_resultados');
          }
        });
      })
      .catch(() => setStatus('sin_datos'));
  };

  // Búsqueda inicial: si el padre pasa initialQuery, se resuelve sola.
  useEffect(() => {
    if (didInit.current || !initialQuery?.trim()) return;
    didInit.current = true;
    submitQuery(initialQuery);
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Parada más cercana automática (Ajustes → Funciones → «¿Qué sale
  // cerca de mí?»): al montar con autoNearest, o cuando el padre lo
  // activa después, se busca por GPS y se carga su detalle.
  useEffect(() => {
    if (!autoNearest) return;
    runNearest();
    // Solo cuando autoNearest se activa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoNearest]);

  const cableRoutes = detail?.routes.filter((r) => r.isCable) ?? [];

  return (
    <section
      aria-label="Detalle de paradero"
      className="rounded-2xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3 flex items-start gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]">
          <MapPin className="h-5 w-5" />
        </span>
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Detalle de paradero
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Todas las rutas de una parada, con su llegada en vivo o estimada
          </p>
        </div>
      </div>

      {/* Buscador por código o nombre */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuery(query);
        }}
      >
        <label htmlFor="stop-detail-search" className="sr-only">
          Buscar parada por código o nombre
        </label>
        <div className="flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/20 bg-white dark:bg-white/5 px-3 py-2">
          <Search className="h-4 w-4 shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden />
          <input
            id="stop-detail-search"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              runSearch(e.target.value);
            }}
            onFocus={() => {
              if (suggestions.length > 0) setShowSuggestions(true);
            }}
            placeholder="Código o nombre: Calle 72 A - 4, Tunal, cable…"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSuggestions([]);
                setShowSuggestions(false);
                setDetail(null);
                setStatus('idle');
              }}
              className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-[#0A1E4A] dark:hover:text-[#FFC400]"
              aria-label="Limpiar búsqueda"
            >
              Limpiar
            </button>
          )}
          <button
            type="submit"
            className="shrink-0 rounded-full bg-[#0A1E4A] px-3.5 py-1.5 text-xs font-bold text-white"
          >
            Buscar
          </button>
        </div>
      </form>

      {/* Mi parada más cercana (simplificación 2026-11-24): antes era
          la función «¿Qué sale ahora cerca de mí?» con su propio
          panel; ahora vive aquí, dentro de Detalle de paradero. */}
      <div className="mt-2.5">
        <button
          type="button"
          onClick={runNearest}
          disabled={nearestStatus === 'buscando'}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0A1E4A] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
        >
          {nearestStatus === 'buscando' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LocateFixed className="h-4 w-4" />
          )}
          {nearestStatus === 'buscando' ? 'Buscando tu parada más cercana…' : 'Mi parada más cercana'}
        </button>
        {nearestStatus === 'sin_permiso' && (
          <p className="mt-2 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
            <span>
              Sin acceso a tu ubicación. Activa el GPS para ver tu parada
              más cercana.
              {nearestErrorDetail ? ` ${nearestErrorDetail}` : ''}
            </span>
          </p>
        )}
        {nearestStatus === 'sin_paradas' && (
          <p className="mt-2 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
            <span>
              No hay ningún paradero oficial a menos de 300 m de ti. Puedes
              buscar tu parada por código o nombre.
            </span>
          </p>
        )}
        {nearestStatus === 'sin_datos' && (
          <p className="mt-2 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
            <span>
              No se pudieron cargar los paraderos oficiales. Revisa tu
              conexión e inténtalo de nuevo; no mostramos paradas inventadas.
            </span>
          </p>
        )}
      </div>

      {/* Sugerencias */}
      {showSuggestions && suggestions.length > 0 && (
        <ul className="mt-2 space-y-1.5" role="listbox" aria-label="Paradas encontradas">
          {suggestions.map((stop) => {
            const isCable = stop.code.toLowerCase().startsWith('cable_');
            return (
              <li key={stop.code}>
                <button
                  type="button"
                  onClick={() => loadDetailForStop(stop)}
                  className="flex w-full items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-left hover:border-[#0B4FFF] dark:hover:border-[#FFC400]"
                >
                  {isCable ? (
                    <Cable className="h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" aria-hidden />
                  ) : (
                    <MapPin className="h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" aria-hidden />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {stop.name}
                      {isCable && (
                        <span className="ml-2 rounded-full bg-[#0A1E4A] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white dark:bg-[#FFC400] dark:text-[#071733]">
                          TransMiCable
                        </span>
                      )}
                    </span>
                    <span className="block font-mono text-xs text-slate-500 dark:text-slate-400">
                      {stop.code}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Estados */}
      {status === 'buscando' && suggestions.length === 0 && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
          <Loader2 className="h-4 w-4 animate-spin text-[#0B4FFF] dark:text-[#FFC400]" />
          Buscando parada…
        </p>
      )}
      {status === 'cargando_detalle' && (
        <p role="status" className="mt-3 flex items-center gap-2 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
          <Loader2 className="h-4 w-4 animate-spin text-[#0B4FFF] dark:text-[#FFC400]" />
          Cargando las rutas de la parada…
        </p>
      )}
      {status === 'sin_resultados' && (
        <p className="mt-3 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
          <span>
            No encontramos esa parada entre las 8.171 oficiales de Bogotá
            ni en las estaciones del TransMiCable. Revisa el código o el
            nombre (p. ej. Calle 72 A - 4, Tunal, cable).
          </span>
        </p>
      )}
      {status === 'sin_datos' && (
        <p className="mt-3 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
          <span>
            No se pudieron cargar los datos oficiales de la parada. Revisa
            tu conexión e inténtalo de nuevo; no mostramos paradas
            inventadas.
          </span>
        </p>
      )}

      {/* Detalle */}
      {status === 'detalle' && detail && (
        <div className="mt-4 space-y-3">
          <div>
            <p className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
              <span>
                <strong>{detail.stop.name}</strong>
              </span>
            </p>
            {detail.mergedStopCodes.length > 1 && (
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Esta estación tiene varios andenes ({detail.mergedStopCodes.length} códigos):
                se muestran las rutas de los paraderos a menos de{' '}
                {detail.radiusM} m{detail.expanded ? ' (a 150 m no había rutas registradas)' : ''}.
              </p>
            )}
            {detail.cableAddedByProximity && detail.cableDistanceM !== undefined && (
              <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Cable className="h-3.5 w-3.5 text-[#0B4FFF] dark:text-[#FFC400]" aria-hidden />
                <span>
                  Incluye el TransMiCable: su estación más cercana está a{' '}
                  {detail.cableDistanceM} m de esta parada.
                </span>
              </p>
            )}
          </div>

          {detail.routes.length > 0 ? (
            <ul className="space-y-2">
              {detail.routes.map((route) => (
                <li
                  key={route.code}
                  className="rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    {route.isCable ? (
                      <span className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#0A1E4A] px-2.5 text-white dark:bg-[#FFC400] dark:text-[#071733]">
                        <Cable className="h-4 w-4" aria-hidden />
                        <span className="text-sm font-extrabold">CABLE</span>
                      </span>
                    ) : (
                      <span className="flex h-8 min-w-11 shrink-0 items-center justify-center rounded-lg bg-[#0B4FFF] px-2 text-sm font-bold text-white">
                        {route.code}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-slate-900 dark:text-white">
                        {route.destination}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {kindLabel(route)}
                        {route.longName && route.longName !== route.destination
                          ? ` · ${route.longName}`
                          : ''}
                      </span>
                    </span>
                    {onSelectRoute && (
                      <button
                        type="button"
                        onClick={() => onSelectRoute(route.code)}
                        className="shrink-0 rounded-full bg-[#0A1E4A] px-3 py-1.5 text-xs font-bold text-white"
                        aria-label={`Ver la ruta ${route.code} en el tablero`}
                      >
                        Ver en el tablero
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5">
                    <ArrivalLine arrival={route.arrival} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
              <Bus className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
              <span>
                No hay rutas registradas para los paraderos de esta estación
                en los datos oficiales.
              </span>
            </p>
          )}

          {cableRoutes.length > 0 && (
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              TransMiCable: 4 estaciones (Portal Tunal, Juan Pablo II,
              Manitas, Mirador del Paraíso) · lun–sáb 4:30 a. m.–10:00 p. m.,
              dom 5:30 a. m.–9:00 p. m.
            </p>
          )}
        </div>
      )}

      <p className="mt-3 border-t border-slate-100 dark:border-white/10 pt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Paraderos, rutas y destinos oficiales del GTFS de TransMilenio
        (Bogotá). "EN VIVO" solo con vehículo real confirmado; sin él, la
        llegada es horario estimado, nunca en vivo.
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Gracias por usar y compartir D' UNA.
      </p>
    </section>
  );
}
