/**
 * D' UNA — Panel "Recorrido del viaje" (2026-11-23).
 *
 * Lista ORDENADA de las paradas oficiales de una ruta (GTFS de
 * TransMilenio) con el progreso del viaje: las ya pasadas atenuadas
 * con ✓, la próxima parada destacada en amarillo, el origen con
 * "Estás aquí" y el destino con "Destino".
 *
 * Honestidad:
 * - "EN VIVO" solo si position.source === 'bus' (vehículo real).
 *   Con GPS se muestra "GPS" y sin posición "Horario estimado".
 * - La dirección solo se muestra cuando existe (JSON de direcciones,
 *   caché local o geocodificación inversa bajo demanda) y siempre
 *   con "(aprox)". Si no hay, solo nombre y código:
 *   nunca se inventa una dirección.
 * - Sin datos del recorrido no se dibujan paradas inventadas: se
 *   dice que no hay datos del recorrido para esa ruta.
 * - Franja "Horario de operación" (2026-11-25): primera y última salida
 *   OFICIAL GTFS de hoy (firstDepartureService.getOperationWindow),
 *   fija entre el encabezado y los avisos. Antes de la primera salida
 *   dice "El servicio inicia a las …". Sin ventana completa para la
 *   ruta/día (o ruta CABLE sin CABLE_HOURS) la franja no se muestra:
 *   silencio, nunca se inventa un horario. Las próximas salidas
 *   siguen diciendo "Horario estimado" donde ya lo dicen; esta franja
 *   dice "Horario oficial GTFS" porque sus dos extremos son oficiales.
 *
 * Estilo (identidad azul vigente): marino de día #0A1E4A, azul
 * oscuro de noche y logo #071733, rey #0B4FFF solo como resalto,
 * amarillo #FFC400 solo para resaltar (próxima parada), Quicksand,
 * solapas MATE (sin degradados, sin brillos, sin sombras internas).
 *
 * `journeyData` (mismo formato que /data/gtfs-route-stops.json)
 * permite probar el panel sin depender del archivo.
 */

import { useEffect, useMemo, useState } from 'react';
import { Bus, Check, ChevronLeft, MapPin, Navigation, X } from 'lucide-react';
import {
  computeProgress,
  getJourney,
  loadStopAddresses,
  reverseGeocodeCached,
  type JourneyPosition,
  type RouteStopsFile,
  type StopAddressEntry,
} from '../services/routeJourneyService';
import { loadLastDepartures } from '../services/lastDepartureService';
import {
  dayKindLabel,
  getOperationWindow,
  loadFirstDepartures,
  type OperationWindow,
} from '../services/firstDepartureService';

export interface RouteJourneyPanelProps {
  /** Código de la ruta (p. ej. "H27"). */
  routeCode: string;
  /** Nombre para mostrar junto al código (p. ej. "H27 · Portal Tunal"). */
  routeName?: string;
  /** Código de la parada de origen (donde te subes). */
  originStopId?: string;
  /** Código de la parada de destino (donde te bajas). */
  destinationStopId?: string;
  /**
   * Posición actual. source 'bus': vehículo en vivo; 'gps': GPS del
   * teléfono. null / ausente: sin posición, la lista se muestra
   * completa sin progreso.
   */
  position?: JourneyPosition | null;
  /** Datos del recorrido ya cargados (para pruebas sin el archivo). */
  journeyData?: RouteStopsFile;
  /**
   * Llegada estimada al destino (ms epoch, Jose 2026-12-02: botón
   * «Ya me subí»): se muestra como «Llegas ~9:42 a. m. (estimado)».
   * null / ausente = sin estimación, el panel no la inventa.
   */
  etaMs?: number | null;
  onClose?: () => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'no-data' }
  | {
      status: 'ready';
      routeId: string;
      shortName: string;
      longName: string;
      directions: { id: string; label: string; stops: { stop_id: string; code: string; name: string; lat: number; lon: number }[] }[];
    };

const MARINO = '#0A1E4A';
const REY = '#0B4FFF';
const AMARILLO = '#FFC400';
const NOCHE = '#071733';

/**
 * Vagón y puertas de una parada troncal (Jose, 2026-12-02: preguntaba
 * qué era «A - 2 ó 5» o «C - 2 ó 5-nw»). En el GTFS oficial el nombre
 * de la parada trae el vagón (letra A–D) y las puertas donde para la
 * ruta: «Calle 100 A - 2 ó 5» = estación Calle 100, vagón A, puertas
 * 2 ó 5. Los portales y terminales no tienen vagón y no coinciden.
 */
function parsePlatform(name: string): { station: string; wagon: string; doors: string } | null {
  const m = /^(.+?)\s+([A-D])\s*-\s*(\d+(?:\s*ó\s*\d+)?)/.exec(name.trim());
  if (!m) return null;
  return { station: m[1].trim(), wagon: m[2], doors: m[3] };
}

export const RouteJourneyPanel: React.FC<RouteJourneyPanelProps> = ({
  routeCode,
  routeName,
  originStopId,
  destinationStopId,
  position,
  journeyData,
  etaMs,
  onClose,
}) => {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [directionId, setDirectionId] = useState<string | undefined>(undefined);
  const [fileAddresses, setFileAddresses] = useState<Record<string, StopAddressEntry>>({});
  /** Direcciones obtenidas por geocodificación inversa (siempre aprox.). */
  const [reverseAddresses, setReverseAddresses] = useState<Record<string, string>>({});
  /** Ventana de operación de hoy (primera + última salida oficial GTFS);
   *  null = sin ventana completa para esta ruta/día → la franja no se muestra. */
  const [operationWindow, setOperationWindow] = useState<OperationWindow | null>(null);

  // ---- Ventana de operación (primera + última salida oficial) --------
  useEffect(() => {
    let mounted = true;
    setOperationWindow(null);
    (async (): Promise<void> => {
      try {
        await Promise.all([loadFirstDepartures(), loadLastDepartures()]);
        if (mounted) setOperationWindow(getOperationWindow(routeCode));
      } catch {
        if (mounted) setOperationWindow(null);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [routeCode]);

  // ---- Carga del recorrido -------------------------------------------
  useEffect(() => {
    let mounted = true;
    setLoadState({ status: 'loading' });
    setDirectionId(undefined);
    (async (): Promise<void> => {
      try {
        if (journeyData) {
          const code = routeCode.trim().toUpperCase();
          const route =
            journeyData.routes[code] ??
            Object.values(journeyData.routes).find(
              (r) => r.short_name.trim().toUpperCase() === code,
            );
          if (!route || route.directions.length === 0) {
            if (mounted) setLoadState({ status: 'no-data' });
            return;
          }
          const direction =
            directionId !== undefined
              ? route.directions.find((d) => d.id === directionId) ?? route.directions[0]
              : route.directions[0];
          if (!direction) {
            if (mounted) setLoadState({ status: 'no-data' });
            return;
          }
          if (mounted) {
            setLoadState({
              status: 'ready',
              routeId: route.route_id,
              shortName: route.short_name,
              longName: route.long_name,
              directions: route.directions,
            });
            setDirectionId(direction.id);
          }
          return;
        }
        const journey = await getJourney(routeCode, directionId);
        if (!mounted) return;
        if (!journey) {
          setLoadState({ status: 'no-data' });
          return;
        }
        setLoadState({
          status: 'ready',
          routeId: journey.route.route_id,
          shortName: journey.route.short_name,
          longName: journey.route.long_name,
          directions: journey.route.directions,
        });
        setDirectionId(journey.direction.id);
      } catch {
        if (mounted) setLoadState({ status: 'no-data' });
      }
    })();
    return () => {
      mounted = false;
    };
    // directionId se lee solo para recargar al cambiar de sentido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCode, journeyData, directionId]);

  // ---- Direcciones del JSON ------------------------------------------
  useEffect(() => {
    let mounted = true;
    loadStopAddresses()
      .then((map) => {
        if (mounted) setFileAddresses(map);
      })
      .catch(() => {
        // Sin direcciones: se muestran solo nombre y código.
      });
    return () => {
      mounted = false;
    };
  }, []);

  const direction = useMemo(() => {
    if (loadState.status !== 'ready') return null;
    return (
      loadState.directions.find((d) => d.id === directionId) ??
      loadState.directions[0] ??
      null
    );
  }, [loadState, directionId]);

  const stops = direction?.stops ?? [];

  const originIndex = useMemo(
    () =>
      originStopId
        ? stops.findIndex((s) => s.stop_id === originStopId || s.code === originStopId)
        : -1,
    [stops, originStopId],
  );
  const destinationIndex = useMemo(
    () =>
      destinationStopId
        ? stops.findIndex((s) => s.stop_id === destinationStopId || s.code === destinationStopId)
        : -1,
    [stops, destinationStopId],
  );

  // Progreso con la parada más cercana a la posición (bus o GPS).
  const progress = useMemo(
    () => computeProgress(stops, position ?? null),
    [stops, position],
  );

  // ---- Geocodificación inversa bajo demanda --------------------------
  // Solo para las paradas que importan (origen, próxima, destino) y
  // solo si el JSON no trae su dirección. Máximo 3 peticiones, con
  // el límite de 1 req/s del servicio.
  useEffect(() => {
    if (stops.length === 0) return;
    const wanted = new Set<number>();
    if (originIndex >= 0) wanted.add(originIndex);
    if (progress.nextIndex !== null) wanted.add(progress.nextIndex);
    if (progress.currentIndex !== null) wanted.add(progress.currentIndex);
    if (destinationIndex >= 0) wanted.add(destinationIndex);
    let mounted = true;
    (async (): Promise<void> => {
      for (const index of wanted) {
        const stop = stops[index];
        if (!stop) continue;
        if (fileAddresses[stop.stop_id] || reverseAddresses[stop.stop_id]) continue;
        const address = await reverseGeocodeCached(stop.stop_id, stop.lat, stop.lon);
        if (!mounted) return;
        if (address) {
          setReverseAddresses((prev) => ({ ...prev, [stop.stop_id]: address }));
        }
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, originIndex, destinationIndex, progress.currentIndex, progress.nextIndex]);

  const addressOf = (stopId: string): { text: string; approx: boolean } | null => {
    const fromFile = fileAddresses[stopId];
    if (fromFile) return { text: fromFile.address, approx: fromFile.approx };
    const fromReverse = reverseAddresses[stopId];
    if (fromReverse) return { text: fromReverse, approx: true };
    return null;
  };

  const isLive = position?.source === 'bus';
  const isGps = position?.source === 'gps';
  const hasPosition = position !== null && position !== undefined;

  // Paradas que faltan hasta el destino (para la franja de llegada).
  const remainingStops =
    progress.currentIndex !== null
      ? stops.length - 1 - progress.currentIndex
      : originIndex >= 0
        ? stops.length - 1 - originIndex
        : null;
  // ¿Alguna parada trae vagón y puertas en su nombre? Solo entonces se
  // muestra la leyenda que lo explica.
  const hasPlatformInfo = stops.some((s) => parsePlatform(s.name) !== null);
  const etaLabel =
    etaMs !== null && etaMs !== undefined
      ? new Date(etaMs).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
      : null;

  // ---- Estados de carga / sin datos ----------------------------------
  if (loadState.status === 'loading') {
    return (
      <section
        aria-label="Recorrido del viaje"
        className="w-full rounded-2xl border border-[#0A1E4A] bg-white p-4 text-[#0A1E4A] dark:border-white/20 dark:bg-[#071733] dark:text-white"
      >
        <p className="text-sm font-semibold">Recorrido del viaje</p>
        <p className="mt-1 text-sm opacity-70">Cargando recorrido de la ruta {routeCode}…</p>
      </section>
    );
  }

  if (loadState.status === 'no-data' || !direction) {
    return (
      <section
        aria-label="Recorrido del viaje"
        className="w-full rounded-2xl border border-[#0A1E4A] bg-white p-4 text-[#0A1E4A] dark:border-white/20 dark:bg-[#071733] dark:text-white"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Recorrido del viaje</p>
            <p className="mt-1 text-sm opacity-80">
              No hay datos del recorrido para la ruta {routeCode} todavía.
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar recorrido"
              className="rounded-full p-1 text-[#0A1E4A] dark:text-white"
            >
              <X size={18} aria-hidden />
            </button>
          )}
        </div>
      </section>
    );
  }

  const title = routeName ?? `${loadState.shortName}${loadState.longName ? ` · ${loadState.longName}` : ''}`;

  return (
    <section
      aria-label="Recorrido del viaje"
      className="w-full overflow-hidden rounded-2xl border border-[#0A1E4A] bg-white text-[#0A1E4A] dark:border-white/20 dark:bg-[#071733] dark:text-white"
    >
      {/* Encabezado: solapa mate marino */}
      <header className="bg-[#0A1E4A] px-4 py-3 text-white dark:bg-[#071733]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-bold"
                style={{ backgroundColor: '#FFFFFF', color: MARINO }}
              >
                <Bus size={14} aria-hidden />
                {loadState.shortName}
              </span>
              {isLive && (
                <span
                  className="rounded-md px-2 py-0.5 text-xs font-bold"
                  style={{ backgroundColor: AMARILLO, color: MARINO }}
                >
                  EN VIVO
                </span>
              )}
              {isGps && (
                <span
                  className="rounded-md px-2 py-0.5 text-xs font-bold"
                  style={{ backgroundColor: '#FFFFFF', color: MARINO }}
                >
                  GPS
                </span>
              )}
              {!hasPosition && (
                <span className="rounded-md px-2 py-0.5 text-xs font-semibold opacity-80">
                  Horario estimado
                </span>
              )}
            </div>
            <h2 className="mt-1.5 truncate text-base font-bold">{title}</h2>
            {direction.label && (
              <p className="text-sm opacity-80">{direction.label}</p>
            )}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar recorrido"
              className="shrink-0 rounded-full p-1"
              style={{ color: '#FFFFFF' }}
            >
              <X size={18} aria-hidden />
            </button>
          )}
        </div>

        {/* Selector de sentido (solo si la ruta tiene más de uno) */}
        {loadState.directions.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Sentido">
            {loadState.directions.map((d) => {
              const active = d.id === direction.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDirectionId(d.id)}
                  aria-pressed={active}
                  className="rounded-full px-3 py-1 text-xs font-semibold"
                  style={{
                    backgroundColor: active ? AMARILLO : 'transparent',
                    color: active ? MARINO : '#FFFFFF',
                    border: `1px solid ${active ? AMARILLO : '#FFFFFF'}`,
                  }}
                >
                  {d.label || `Sentido ${d.id}`}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Franja FIJA "Horario de operación" (2026-11-25): primera y última
          salida OFICIAL GTFS de hoy. Solo con ventana completa; sin datos
          para la ruta/día no se muestra nada. Antes de la primera salida
          dice a qué hora inicia el servicio; después de la última sigue
          mostrando el horario (la píldora "Ya salió el último bus de hoy"
          ya cubre ese estado). */}
      {operationWindow && (
        <div className="flex items-center justify-between gap-3 border-b border-[#0A1E4A]/15 bg-[#F8FAFC] px-4 py-2 dark:border-white/10 dark:bg-white/5">
          <p className="text-xs font-semibold leading-snug text-[#0A1E4A] dark:text-white">
            Horario de operación · hoy, {dayKindLabel(operationWindow.dayKind, operationWindow.isHoliday)}:{' '}
            {Date.now() < operationWindow.firstMs ? (
              <>El servicio inicia a las <span className="whitespace-nowrap">{operationWindow.first.label}</span></>
            ) : (
              <>
                Opera de <span className="whitespace-nowrap">{operationWindow.first.label}</span> a{' '}
                <span className="whitespace-nowrap">{operationWindow.last.label}</span>
              </>
            )}
          </p>
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[#0A1E4A]/60 dark:text-white/60">
            {operationWindow.isHoliday ? 'Horario de domingo' : 'Horario oficial GTFS'}
          </span>
        </div>
      )}

      {/* Llegada estimada (botón «Ya me subí»): solo con estimación
          calculada; nunca se inventa una hora. */}
      {etaLabel && (
        <p className="border-b border-[#FFC400] bg-[#FFF7D6] px-4 py-2 text-xs font-bold text-[#0A1E4A] dark:bg-[#071733] dark:text-[#FFC400]">
          Llegas ~{etaLabel} (estimado)
          {remainingStops !== null && remainingStops > 0
            ? ` · te faltan ${remainingStops} parada${remainingStops === 1 ? '' : 's'}`
            : ''}
        </p>
      )}

      {/* Aviso honesto sin posición */}
      {!hasPosition && (
        <p className="border-b border-[#0A1E4A] bg-[#FFF7D6] px-4 py-2 text-xs text-[#0A1E4A] dark:border-[#FFC400] dark:bg-[#071733] dark:text-[#FFC400]">
          El progreso se activará cuando haya posición en vivo o GPS.
        </p>
      )}
      {hasPosition && progress.currentIndex !== null && progress.nextIndex === null && (
        <p className="border-b border-[#0A1E4A] bg-[#FFF7D6] px-4 py-2 text-xs font-semibold text-[#0A1E4A] dark:border-[#FFC400] dark:bg-[#071733] dark:text-[#FFC400]">
          Vas en la última parada del recorrido.
        </p>
      )}

      {/* Leyenda de vagón y puertas (Jose, 2026-12-02): la letra del
          nombre es el vagón y los números son las puertas donde para
          la ruta. Solo se muestra si alguna parada lo trae. */}
      {hasPlatformInfo && (
        <p className="border-b border-[#0A1E4A]/15 px-4 py-2 text-[11px] leading-snug text-[#0A1E4A]/75 dark:border-white/10 dark:text-white/75">
          En las estaciones, la letra es el vagón y los números son las puertas donde para tu
          ruta. Ej.: «A - 2 ó 5» = vagón A, puertas 2 ó 5.
        </p>
      )}

      {/* Lista ordenada de paradas */}
      <ol className="max-h-96 list-none overflow-y-auto px-2 py-2">
        {stops.map((stop, index) => {
          const isPassed =
            progress.currentIndex !== null && index < progress.currentIndex;
          const isCurrent = progress.currentIndex === index;
          const isNext = progress.nextIndex === index;
          const isOrigin = index === originIndex;
          const isDestination = index === destinationIndex;
          const address = addressOf(stop.stop_id);
          const platform = parsePlatform(stop.name);
          return (
            <li
              key={stop.stop_id}
              className={`relative flex gap-3 rounded-xl border-l-4 px-2 py-2.5 ${
                isNext
                  ? 'border-[#FFC400] bg-[#FFF7D6] dark:bg-[#071733]'
                  : isCurrent
                    ? 'border-[#0B4FFF] bg-[#EEF2FF] dark:bg-[#0B4FFF]/20'
                    : 'border-transparent'
              }`}
              aria-current={isCurrent ? 'true' : undefined}
            >
              {/* Línea del recorrido + punto */}
              <span className="relative flex w-6 shrink-0 flex-col items-center" aria-hidden>
                <span
                  className={`mt-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                    isNext
                      ? 'bg-[#FFC400] text-[#0A1E4A]'
                      : isPassed
                        ? 'bg-[#D7DEE8] text-[#0A1E4A] dark:bg-white/25 dark:text-white'
                        : isCurrent
                          ? 'bg-[#0B4FFF] text-white'
                          : 'bg-[#0A1E4A] text-white dark:bg-white dark:text-[#071733]'
                  }`}
                >
                  {isPassed ? <Check size={13} /> : index + 1}
                </span>
                {index < stops.length - 1 && (
                  <span
                    className={`w-0.5 flex-1 ${
                      isPassed
                        ? 'bg-[#D7DEE8] dark:bg-white/25'
                        : 'bg-[#0A1E4A]/25 dark:bg-white/25'
                    }`}
                  />
                )}
              </span>

              <span className="min-w-0 flex-1" style={{ opacity: isPassed ? 0.55 : 1 }}>
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold">{platform ? platform.station : stop.name}</span>
                  {platform && (
                    <span className="inline-flex items-center rounded-full bg-[#0A1E4A]/10 px-2 py-0.5 text-[11px] font-bold text-[#0A1E4A] dark:bg-white/10 dark:text-white">
                      Vagón {platform.wagon} · Puertas {platform.doors}
                    </span>
                  )}
                  {isOrigin && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-[#0A1E4A] px-2 py-0.5 text-[11px] font-bold text-white dark:bg-white dark:text-[#071733]">
                      <MapPin size={11} aria-hidden />
                      {hasPosition ? 'Estás aquí' : 'Tu parada'}
                    </span>
                  )}
                  {isDestination && (
                    <span
                      className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold"
                      style={{ backgroundColor: AMARILLO, color: MARINO }}
                    >
                      <Navigation size={11} aria-hidden />
                      Destino
                    </span>
                  )}
                  {isNext && (
                    <span className="text-[11px] font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                      Próxima parada
                    </span>
                  )}
                  {isCurrent && !isOrigin && (
                    <span className="text-[11px] font-semibold" style={{ color: REY }}>
                      Parada actual
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-xs opacity-70">
                  Código oficial · {stop.code}
                </span>
                {address && (
                  <span className="mt-0.5 block text-xs opacity-80">
                    {address.text}
                    {address.approx ? ' (aprox)' : ''}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Pie honesto */}
      <footer className="flex items-center justify-between gap-3 border-t border-[#0A1E4A] px-4 py-2.5 text-[11px] leading-snug text-[#0A1E4A]/75 dark:border-white/20 dark:text-white/75">
        <span>
          Direcciones aprox.
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1 font-semibold"
            style={{ color: REY }}
          >
            <ChevronLeft size={14} aria-hidden />
            Volver
          </button>
        )}
      </footer>
    </section>
  );
};

export default RouteJourneyPanel;
