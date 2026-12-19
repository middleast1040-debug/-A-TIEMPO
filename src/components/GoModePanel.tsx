/**
 * D' UNA — Modo GO: "avísame cuando tenga que bajar" (panel).
 *
 * UI en azul rey + azul marino + amarillo (identidad vigente), Quicksand global,
 * día blanco / noche azul marino profundo. El usuario elige ruta y
 * parada destino (paradas OFICIALES del GTFS, con nombre y código tal
 * como los muestra el bus), y el motor (goModeService) vigila el GPS.
 *
 * Avisos honestos que este panel muestra siempre:
 * - En segundo plano el seguimiento depende del sistema: si el sistema
 *   pausa la app, el aviso puede llegar tarde. Mantén D' UNA abierta.
 * - Sin GPS, el modo GO es estimado, nunca en vivo.
 * - En la VM no se puede probar el GPS real: aquí verás el modo estimado.
 */

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Bus,
  CheckCircle2,
  ChevronDown,
  Clock,
  LocateFixed,
  MapPin,
  Navigation,
  Play,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  goMode,
  getPhaseMessage,
  formatDistanceM,
  loadPersistedTrip,
  clearPersistedTrip,
  type GoPhase,
  type GoState,
  type GoStopRef,
  type GoTripConfig,
} from '../services/goModeService';
import { queryGtfsRoutes, type GtfsRoute } from '../services/gtfsColombiaService';
import {
  loadOfficialStops,
  findNearestOfficialStop,
  searchOfficialStops,
  type OfficialStop,
} from '../services/officialStopsService';
import type { FavoriteDestination } from '../types/transit';
import { isVoiceAnnouncementsEnabled } from '../utils/a11ySettings';
import { triggerHapticFeedback } from '../utils/haptics';
import { shareSosLocation, shareTripViaWhatsApp } from '../utils/shareTrip';

export interface GoModePanelProps {
  cityId?: string;
  cityName?: string;
  /** Favoritas para elegir rápido (título "H27 Portal Tunal", etc.). */
  favorites?: FavoriteDestination[];
  defaultRouteCode?: string;
  defaultDestinationName?: string;
  onClose?: () => void;
}

function toGoStop(stop: OfficialStop): GoStopRef {
  return { code: stop.code, name: stop.name, lat: stop.lat, lon: stop.lon };
}

/** Buscador de parada oficial (nombre o código), reutilizado para destino y parada anterior. */
function GoStopPicker({
  label,
  placeholder,
  value,
  onSelect,
  onClear,
  optional = false,
}: {
  label: string;
  placeholder: string;
  value: GoStopRef | null;
  onSelect: (stop: GoStopRef) => void;
  onClear: () => void;
  optional?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OfficialStop[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const search = async (term: string) => {
    setQuery(term);
    if (term.trim().length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }
    setLoading(true);
    try {
      setResults(await searchOfficialStops(term, 8));
      setOpen(true);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
        {label}
        {optional && <span className="font-normal text-slate-500"> (opcional)</span>}
      </label>
      {value ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#0B4FFF] bg-white dark:bg-[#050F2A]/50 px-3 py-2.5">
          <MapPin className="h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
          <span className="min-w-0 flex-1 text-sm font-semibold text-slate-900 dark:text-white">
            {value.name}
            {value.code && (
              <span className="ml-2 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                {value.code}
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={() => {
              onClear();
              setQuery('');
              setResults([]);
            }}
            aria-label={`Quitar ${label}`}
            className="rounded-full p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="relative">
          <input
            type="text"
            value={query}
            onChange={(e) => void search(e.target.value)}
            onFocus={() => {
              if (results.length > 0) setOpen(true);
            }}
            placeholder={placeholder}
            autoComplete="off"
            className="w-full rounded-xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0B4FFF] focus:outline-none"
          />
          {loading && (
            <span className="absolute right-3 top-3 text-xs text-slate-400">Buscando…</span>
          )}
          {open && results.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] shadow-xl">
              {results.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(toGoStop(s));
                      setOpen(false);
                      setResults([]);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-[#050F2A]/60"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
                    <span className="min-w-0 flex-1 text-slate-900 dark:text-white">
                      {s.name}
                      <span className="ml-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {s.code}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {open && !loading && results.length === 0 && query.trim().length >= 2 && (
            <p className="absolute z-20 mt-1 w-full rounded-xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] px-3 py-2 text-xs text-slate-500 shadow-xl">
              Sin resultados en las paradas oficiales de Bogotá. Prueba con otro nombre o código.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const PHASE_STYLE: Record<GoPhase, string> = {
  inactivo: 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200',
  en_camino: 'bg-[#0A1E4A] text-white',
  proximo_descenso: 'bg-[#FFC400] text-[#0A1E4A]',
  llego: 'bg-[#FFC400] text-[#050F2A]',
};

export function GoModePanel({
  cityId = 'bogota',
  cityName = 'Bogotá',
  favorites = [],
  defaultRouteCode = '',
  defaultDestinationName = '',
  onClose,
}: GoModePanelProps) {
  const [goState, setGoState] = useState<GoState>(() => goMode.getState());
  const [routeQuery, setRouteQuery] = useState(defaultRouteCode);
  const [routeCode, setRouteCode] = useState(defaultRouteCode);
  const [routeResults, setRouteResults] = useState<GtfsRoute[]>([]);
  const [routeOpen, setRouteOpen] = useState(false);
  const [destination, setDestination] = useState<GoStopRef | null>(null);
  const [previousStop, setPreviousStop] = useState<GoStopRef | null>(null);
  const [showPreviousStop, setShowPreviousStop] = useState(false);
  const [leaveMinutes, setLeaveMinutes] = useState('');
  const [boarded, setBoarded] = useState(false);
  const [voiceOn] = useState(() => isVoiceAnnouncementsEnabled());
  const [persisted, setPersisted] = useState(() => loadPersistedTrip());
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => goMode.subscribe(setGoState), []);

  // Si viene una favorita o un destino por defecto, intenta resolver
  // sus coordenadas en las paradas oficiales (por nombre).
  useEffect(() => {
    if (!defaultDestinationName || destination) return;
    let cancelled = false;
    void loadOfficialStops()
      .then((stops) => {
        if (cancelled) return;
        const t = defaultDestinationName.toLowerCase().trim();
        const hit = stops.find(
          (s) => s.name.toLowerCase() === t || s.name.toLowerCase().includes(t),
        );
        if (hit) setDestination(toGoStop(hit));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // Solo al montar: el usuario manda después.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const active = goState.phase !== 'inactivo' && goState.trip !== null;

  const handleRouteQuery = (term: string) => {
    setRouteQuery(term);
    setRouteCode(term.trim().toUpperCase());
    if (term.trim().length < 1) {
      setRouteResults([]);
      setRouteOpen(false);
      return;
    }
    setRouteResults(queryGtfsRoutes(cityId, term).slice(0, 8));
    setRouteOpen(true);
  };

  const pickRoute = (route: GtfsRoute) => {
    setRouteCode(route.route_short_name);
    setRouteQuery(
      `${route.route_short_name} · ${route.route_long_name.split('↔')[0]?.trim() ?? ''}`,
    );
    setRouteOpen(false);
    setRouteResults([]);
  };

  const pickFavorite = (fav: FavoriteDestination) => {
    const code = (fav.customTitle.split(' ')[0] ?? '').toUpperCase();
    setRouteCode(code);
    setRouteQuery(fav.customTitle);
    setRouteOpen(false);
    const destName = fav.destinationStop ?? '';
    setDestination(null);
    if (destName) {
      void loadOfficialStops()
        .then((stops) => {
          const t = destName.toLowerCase().trim();
          const hit = stops.find(
            (s) => s.name.toLowerCase() === t || s.name.toLowerCase().includes(t),
          );
          if (hit) setDestination(toGoStop(hit));
        })
        .catch(() => undefined);
    }
    triggerHapticFeedback('success');
  };

  /** Destino = parada oficial más cercana a donde estoy ahora. */
  const useNearestAsDestination = () => {
    if (!('geolocation' in navigator)) {
      setLocateError('Este dispositivo no tiene GPS disponible.');
      return;
    }
    setLocating(true);
    setLocateError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void findNearestOfficialStop(pos.coords.latitude, pos.coords.longitude)
          .then((nearest) => {
            if (nearest) {
              setDestination(toGoStop(nearest));
            } else {
              setLocateError('No se encontró una parada oficial cerca de ti.');
            }
          })
          .catch(() => setLocateError('No se pudieron cargar las paradas oficiales.'))
          .finally(() => setLocating(false));
      },
      () => {
        setLocating(false);
        setLocateError('No se pudo leer tu ubicación. Revisa el permiso de ubicación.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const startGo = async () => {
    if (!routeCode || !destination) return;
    const minutes = parseInt(leaveMinutes, 10);
    const config: GoTripConfig = {
      routeCode,
      destination,
      previousStop: previousStop ?? undefined,
      leaveInMinutes: Number.isFinite(minutes) && minutes > 0 ? Math.min(minutes, 180) : undefined,
      cityId,
    };
    triggerHapticFeedback('success');
    await goMode.startTrip(config, { boarded });
    setPersisted(null);
  };

  const resumeSaved = async () => {
    await goMode.resumePersistedTrip();
    setPersisted(null);
  };

  const discardSaved = () => {
    clearPersistedTrip();
    setPersisted(null);
  };

  const phaseMessage = active
    ? getPhaseMessage(goState.phase, {
        destinationName: goState.trip?.destination.name,
        routeCode: goState.trip?.routeCode,
        distanceM: goState.distanceToDestinationM,
        leaveInMinutes: !goState.boarded ? goState.leaveInMinutes : null,
      })
    : '';

  return (
    <section
      aria-label="Modo GO: avísame cuando tenga que bajar"
      className="rounded-2xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0A1E4A] text-white">
            <BellRing className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Modo GO · Avísame al bajar
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ruta {cityName} · te avisamos cuando llegue tu parada
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Modo GO"
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Viaje guardado tras un recargo */}
      {!active && persisted && (
        <div className="mb-3 rounded-xl border border-[#FFC400] bg-[#FFC400] dark:bg-[#FFC400] px-3 py-2.5">
          <p className="text-sm font-semibold text-[#0A1E4A] dark:text-[#071733]">
            Tienes un viaje guardado: {persisted.trip.routeCode} →{' '}
            {persisted.trip.destination.name}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => void resumeSaved()}
              className="rounded-full bg-[#0A1E4A] px-3 py-1.5 text-xs font-bold text-white"
            >
              Reanudar viaje
            </button>
            <button
              type="button"
              onClick={discardSaved}
              className="rounded-full border border-slate-300 dark:border-white/20 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {!active && (
        <div className="space-y-3">
          {favorites.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                Tus favoritas
              </p>
              <div className="flex flex-wrap gap-2">
                {favorites.slice(0, 4).map((fav) => (
                  <button
                    key={fav.id}
                    type="button"
                    onClick={() => pickFavorite(fav)}
                    className="rounded-full border border-[#0B4FFF] bg-white dark:bg-[#050F2A]/50 px-3 py-1.5 text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400]"
                  >
                    {fav.customTitle}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Ruta */}
          <div className="relative">
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
              Ruta
            </label>
            <div className="relative">
              <Bus className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={routeQuery}
                onChange={(e) => handleRouteQuery(e.target.value)}
                onFocus={() => {
                  if (routeResults.length > 0) setRouteOpen(true);
                }}
                placeholder="Ej. H27"
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] py-2.5 pl-9 pr-3 font-mono text-sm font-bold uppercase text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0B4FFF] focus:outline-none"
              />
            </div>
            {routeOpen && routeResults.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] shadow-xl">
                {routeResults.map((r) => (
                  <li key={r.route_id}>
                    <button
                      type="button"
                      onClick={() => pickRoute(r)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-[#050F2A]/60"
                    >
                      <span className="rounded-md bg-[#0B4FFF] px-2 py-0.5 font-mono text-xs font-bold text-white">
                        {r.route_short_name}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">
                        {r.route_long_name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Destino */}
          <GoStopPicker
            label="Parada donde te bajas"
            placeholder="Busca por nombre o código oficial…"
            value={destination}
            onSelect={setDestination}
            onClear={() => setDestination(null)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={useNearestAsDestination}
              disabled={locating}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 dark:border-white/20 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-50"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {locating ? 'Buscando tu parada…' : 'Usar mi parada más cercana'}
            </button>
            <button
              type="button"
              onClick={() => setShowPreviousStop((v) => !v)}
              aria-expanded={showPreviousStop}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-semibold text-[#0A1E4A] dark:text-[#FFC400] hover:underline"
            >
              Parada anterior
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showPreviousStop ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
          {locateError && (
            <p className="text-xs text-[#0A1E4A] dark:text-[#FFC400]">{locateError}</p>
          )}
          {showPreviousStop && (
            <GoStopPicker
              label="Parada anterior a tu destino"
              placeholder="Si la conoces, búscala aquí…"
              value={previousStop}
              onSelect={setPreviousStop}
              onClear={() => setPreviousStop(null)}
              optional
            />
          )}

          {/* Salida estimada + ya abordo */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                Mi bus sale en…{' '}
                <span className="font-normal text-slate-500">(min, estimado)</span>
              </label>
              <div className="relative">
                <Clock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="number"
                  min={1}
                  max={180}
                  inputMode="numeric"
                  value={leaveMinutes}
                  onChange={(e) => setLeaveMinutes(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Ej. 5"
                  className="w-full rounded-xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] py-2.5 pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0B4FFF] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <span className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                ¿Ya estás en el bus?
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={boarded}
                onClick={() => setBoarded((v) => !v)}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                  boarded
                    ? 'border-[#0B4FFF] bg-white dark:bg-[#050F2A]/50 text-[#0A1E4A] dark:text-[#FFC400]'
                    : 'border-slate-200 dark:border-[#1E3570] text-slate-600 dark:text-slate-300'
                }`}
              >
                {boarded ? 'Sí, ya voy en el bus' : 'Todavía no he salido'}
                <span
                  className={`ml-2 inline-block h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors ${
                    boarded ? 'bg-[#0B4FFF]' : 'bg-slate-300 dark:bg-white/20'
                  }`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      boarded ? 'translate-x-4' : ''
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void startGo()}
            disabled={!routeCode || !destination}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0A1E4A] px-4 py-3.5 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-[#0A1E4A] disabled:opacity-40"
          >
            <Play className="h-5 w-5" />
            Iniciar Modo GO
          </button>
          {(!routeCode || !destination) && (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              Elige la ruta y la parada donde te bajas para iniciar.
            </p>
          )}

        </div>
      )}

      {active && goState.trip && (
        <div className="space-y-3">
          {/* Estado en vivo */}
          <div
            role="status"
            className={`rounded-2xl px-4 py-4 text-center ${PHASE_STYLE[goState.phase]}`}
          >
            <p className="text-[11px] font-bold uppercase tracking-widest opacity-80">
              {goState.phase === 'llego'
                ? 'Llegaste'
                : goState.phase === 'proximo_descenso'
                  ? 'Prepárate'
                  : 'Modo GO activo'}
            </p>
            <p className="mt-1 text-2xl font-extrabold leading-tight">{phaseMessage}</p>
            <p className="mt-1 text-sm font-semibold opacity-90">
              {goState.trip.routeCode} → {goState.trip.destination.name}
              {goState.trip.destination.code && (
                <span className="ml-1 font-mono text-xs opacity-80">
                  {goState.trip.destination.code}
                </span>
              )}
            </p>
          </div>

          <ol className="space-y-1.5 text-sm font-bold text-[#0A1E4A] dark:text-white" aria-label="Tu viaje paso a paso">
            <li>{goState.leaveInMinutes != null && goState.leaveInMinutes > 0 ? `1. Sal en ${goState.leaveInMinutes} min` : '1. Sal hacia tu parada'}</li>
            <li>2. Sube al {goState.trip.routeCode}</li>
            <li>{goState.phase === 'proximo_descenso' ? '3. Tu parada es la siguiente · prepárate' : goState.phase === 'llego' ? '3. ¡Baja aquí!' : `3. Baja en ${goState.trip.destination.name} · te avisamos con vibración`}</li>
          </ol>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => shareTripViaWhatsApp({ routeCode: goState.trip!.routeCode, destinationStop: goState.trip!.destination.name, estimatedArrivalDate: Date.now() + 30*60000, cityName })}
              className="rounded-2xl border border-[#0A1E4A]/15 bg-white px-3 py-2.5 text-sm font-black text-[#0A1E4A] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white">Compartir viaje</button>
            <button type="button" onClick={() => void shareSosLocation()}
              className="rounded-2xl bg-[#B3261E] px-3 py-2.5 text-sm font-black text-white">SOS · mi ubicación</button>
          </div>

          {/* Distancia y próxima parada */}
          <dl className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl border border-slate-200 dark:border-[#1E3570] bg-slate-50 dark:bg-white/5 px-2 py-3">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Faltan para bajar
              </dt>
              <dd className="mt-0.5 text-xl font-extrabold text-slate-900 dark:text-white">
                {goState.distanceToDestinationM != null
                  ? formatDistanceM(goState.distanceToDestinationM)
                  : '—'}
              </dd>
              <dd className="text-[11px] text-slate-500 dark:text-slate-400">
                {goState.gpsLive ? 'distancia en vivo por GPS' : 'sin GPS: estimado'}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-[#1E3570] bg-slate-50 dark:bg-white/5 px-2 py-3">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Parada más cercana
              </dt>
              <dd className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                {goState.nearestStopName ?? '—'}
              </dd>
              <dd className="text-[11px] text-slate-500 dark:text-slate-400">
                {goState.nearestStopDistanceM != null
                  ? `a ${formatDistanceM(goState.nearestStopDistanceM)}`
                  : 'sin datos de paradas'}
              </dd>
            </div>
          </dl>

          {/* GPS / fuente */}
          <p
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
              goState.gpsLive
                ? 'bg-[#F1F5F9] dark:bg-[#050F2A]/50 text-[#0A1E4A] dark:text-[#FFC400]'
                : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
            }`}
          >
            {goState.gpsLive ? (
              <>
                <Navigation className="h-3.5 w-3.5" />
                GPS en vivo ·{' '}
                {goState.position?.accuracyM != null
                  ? `precisión ±${Math.round(goState.position.accuracyM)} m`
                  : 'posición actualizada'}
              </>
            ) : (
              <>
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Estimado, sin GPS en vivo. {goState.gpsError ?? ''}
              </>
            )}
          </p>

          {!goState.boarded && (
            <button
              type="button"
              onClick={() => {
                triggerHapticFeedback('success');
                goMode.markBoarded();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#0B4FFF] px-4 py-3 text-sm font-extrabold text-[#0A1E4A] dark:text-[#FFC400]"
            >
              <CheckCircle2 className="h-5 w-5" />
              Ya estoy en el bus
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              triggerHapticFeedback('double');
              goMode.endTrip();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 dark:bg-white px-4 py-3 text-sm font-extrabold text-white dark:text-slate-900"
          >
            <Square className="h-4 w-4" />
            Terminar viaje
          </button>

          <p className="flex items-start gap-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            <Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {voiceOn
              ? 'Voz activada: el aviso de bajar también sonará en voz alta.'
              : 'Voz apagada. Actívala en Ajustes → Accesibilidad para oír los avisos.'}
            {!voiceOn && <VolumeX className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          </p>
        </div>
      )}

      {/* Aviso honesto de segundo plano + VM */}
      <p className="mt-3 flex items-start gap-1.5 border-t border-slate-100 dark:border-white/10 pt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Mantén D&apos; UNA abierta: en segundo plano el aviso puede llegar tarde.
        La cercanía se calcula por distancia (menos de 900 m ≈ tu parada es la
        siguiente).
      </p>
    </section>
  );
}
