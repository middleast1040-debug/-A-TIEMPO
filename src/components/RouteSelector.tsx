import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Route } from '../types/transit';
import { Footprints, ArrowRight, Loader2, ArrowLeftRight, Zap, Bus, ChevronDown, Navigation, CheckCircle2, X, Search, MapPin } from 'lucide-react';
import { findNearestStation } from '../utils/gpsTransitLocator';
import {
  CATALOG_ROUTE_COUNT,
  loadCatalog,
  searchRoutes,
  toAppRoute,
  type CatalogRoute,
  type CatalogRouteKind,
} from '../services/gtfsCatalogService';
import { searchOfficialStops, type OfficialStop } from '../services/officialStopsService';

function normalizeForSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const CATALOG_KIND_LABELS: Record<CatalogRouteKind, string> = {
  troncal: 'Troncal TM',
  zonal: 'Zonal SITP',
  alimentador: 'Alimentador',
  complementario: 'Complementario',
  dual: 'Dual',
  especial: 'Especial',
};

/**
 * Buscador de paradero oficial (8.171 de Bogotá) para origen/destino.
 * Usa `searchOfficialStops` (contrato con el otro agente, ya existe en
 * officialStopsService.ts): nombre-empieza-con primero, luego contiene,
 * también por código; límite 8. Si el servicio falla o no devuelve
 * nada, se filtra la lista curada local como respaldo — nunca se queda
 * el campo sin opciones. Las paradas populares curadas van como
 * sugerencias de un toque encima de los resultados.
 */
function StopSearchInput({
  id,
  label,
  value,
  onChange,
  quickStops,
  fallbackStops,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (stopName: string) => void;
  quickStops: string[];
  fallbackStops: string[];
  placeholder: string;
}) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<OfficialStop[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const timer = useRef<number | null>(null);

  // El valor puede cambiar desde fuera (GPS, invertir, otra pantalla).
  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const runSearch = (q: string) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    timer.current = window.setTimeout(async () => {
      setSearching(true);
      try {
        const found = await searchOfficialStops(trimmed, 8);
        if (found.length > 0) {
          setResults(found);
        } else {
          const nq = normalizeForSearch(trimmed);
          setResults(
            fallbackStops
              .filter((s) => normalizeForSearch(s).includes(nq))
              .slice(0, 8)
              .map((s) => ({ code: '', id: '', name: s, lat: 0, lon: 0 })),
          );
        }
      } catch {
        const nq = normalizeForSearch(trimmed);
        setResults(
          fallbackStops
            .filter((s) => normalizeForSearch(s).includes(nq))
            .slice(0, 8)
            .map((s) => ({ code: '', id: '', name: s, lat: 0, lon: 0 })),
        );
      } finally {
        setSearching(false);
      }
    }, 250);
  };

  const pick = (stop: OfficialStop) => {
    onChange(stop.name);
    setQuery(stop.name);
    setResults([]);
    setOpen(false);
  };

  return (
    <div className="space-y-1.5">
      {label ? (
        <label
          htmlFor={id}
          className="block text-xs font-bold text-slate-800 dark:text-slate-200"
        >
          {label}
        </label>
      ) : null}
      {quickStops.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {quickStops.map((stop) => (
            <button
              key={`${id}-quick-${stop}`}
              type="button"
              onClick={() => pick({ code: '', id: '', name: stop, lat: 0, lon: 0 })}
              className="px-2 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] text-slate-700 dark:text-slate-300 hover:border-[#0A1E4A] dark:hover:border-[#FFC400] transition cursor-pointer"
            >
              {stop}
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        <div className="flex items-center gap-2 bg-white dark:bg-[#050F2A] border border-slate-300 dark:border-[#1E3570] rounded-xl px-3 py-1.5 focus-within:border-[#0A1E4A] transition">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            id={id}
            type="text"
            value={query}
            autoComplete="off"
            placeholder={placeholder}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              runSearch(e.target.value);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              // onMouseDown del resultado corre antes que el blur.
              window.setTimeout(() => setOpen(false), 120);
            }}
            className="min-w-0 flex-1 bg-transparent py-1.5 text-slate-900 dark:text-white font-semibold text-xs sm:text-sm focus:outline-none placeholder:text-slate-400 placeholder:font-medium"
          />
          {searching && <Loader2 className="w-4 h-4 animate-spin text-slate-400 shrink-0" />}
          {query && (
            <button
              type="button"
              aria-label="Limpiar"
              onClick={() => {
                setQuery('');
                setResults([]);
              }}
              className="text-slate-400 hover:text-slate-800 dark:hover:text-white shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {open && results.length > 0 && (
          <ul className="absolute z-20 mt-1 w-full rounded-xl border border-slate-300 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] shadow-lg overflow-hidden max-h-56 overflow-y-auto">
            {results.map((stop) => (
              <li key={`${id}-${stop.id || stop.name}`}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(stop);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-[#050F2A]/60 flex items-start gap-2"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0A1E4A] dark:text-[#FFC400]" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-slate-900 dark:text-white">
                      {stop.name}
                    </span>
                    {stop.code && (
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Paradero {stop.code}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

interface RouteSelectorProps {
  routes: Route[];
  selectedRouteId: string;
  onSelectRouteId: (id: string) => void;
  originStop: string;
  onChangeOriginStop: (stop: string) => void;
  destinationStop: string;
  onChangeDestinationStop: (stop: string) => void;
  intermediateStops?: string[];
  onAddIntermediateStop?: () => void;
  onRemoveIntermediateStop?: (index: number) => void;
  onChangeIntermediateStop?: (index: number, stop: string) => void;
  onOpenMap?: () => void;
  availableStations?: string[];
  /**
   * La app (App.tsx) registra la ruta de catálogo elegida en su lista
   * de rutas y la selecciona; sin este cable la selección no pegaría
   * porque App solo conoce las rutas curadas. Si no se pasa, se usa
   * onSelectRouteId con el id `gtfs-…` como respaldo.
   */
  onPickCatalogRoute?: (route: Route) => void;
  walkingMinutes: number;
  onChangeWalkingMinutes: (mins: number) => void;
  bufferMinutes: number;
  onChangeBufferMinutes: (mins: number) => void;
  onCalculate: () => void;
  isConsulting?: boolean;
  currentTimeMs?: number;
  cityId?: string;
}

export const RouteSelector: React.FC<RouteSelectorProps> = ({
  routes,
  selectedRouteId,
  onSelectRouteId,
  originStop,
  onChangeOriginStop,
  destinationStop,
  onChangeDestinationStop,
  intermediateStops = [],
  onAddIntermediateStop,
  onRemoveIntermediateStop,
  onChangeIntermediateStop,
  availableStations = [],
  walkingMinutes,
  onChangeWalkingMinutes,
  bufferMinutes,
  onChangeBufferMinutes,
  onCalculate,
  isConsulting = false,
  currentTimeMs = Date.now(),
  cityId = 'bogota',
  onPickCatalogRoute,
}) => {
  const [selectorMode, setSelectorMode] = useState<'origin-destination' | 'direct-route'>('origin-destination');
  // Filtro del catálogo completo (chips): todas / troncal / zonal / alimentador.
  const [catalogKind, setCatalogKind] = useState<CatalogRouteKind | 'all'>('all');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState<CatalogRoute[]>([]);
  const [catalogTotal, setCatalogTotal] = useState<number | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState(false);
  const catalogTimer = useRef<number | null>(null);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  // Catálogo bajo demanda: se carga al entrar a "Por Ruta Directa"
  // (4,6 MB; nunca en la carga inicial) y en cada cambio de búsqueda.
  useEffect(() => {
    if (selectorMode !== 'direct-route' || cityId !== 'bogota') return;
    if (catalogTimer.current !== null) window.clearTimeout(catalogTimer.current);
    setCatalogLoading(true);
    catalogTimer.current = window.setTimeout(async () => {
      try {
        const [found, all] = await Promise.all([
          searchRoutes(catalogQuery, 8, catalogKind),
          loadCatalog(),
        ]);
        setCatalogResults(found);
        // Total real del catálogo cargado (667 en el feed 2026); si la
        // carga falló, el conteo constante documentado en el servicio.
        setCatalogTotal(all.length > 0 ? all.length : CATALOG_ROUTE_COUNT);
        setCatalogError(all.length === 0);
      } catch {
        setCatalogError(true);
        setCatalogResults([]);
      } finally {
        setCatalogLoading(false);
      }
    }, 250);
    return () => {
      if (catalogTimer.current !== null) window.clearTimeout(catalogTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectorMode, catalogQuery, catalogKind, cityId]);

  const handlePickCatalog = (entry: CatalogRoute) => {
    const route = toAppRoute(entry);
    if (onPickCatalogRoute) onPickCatalogRoute(route);
    else onSelectRouteId(route.id);
    onCalculate();
  };

  const handleGpsLocateNearest = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setGpsMessage('Geolocalización no disponible.');
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocatingGps(false);
        const { latitude, longitude } = pos.coords;
        const nearest = findNearestStation(latitude, longitude, cityId);
        if (nearest) {
          onChangeOriginStop(nearest.station.name);
          onChangeWalkingMinutes(nearest.walkingMinutes);
          setGpsMessage(`📍 Estación: ${nearest.station.name} (~${nearest.walkingMinutes} min a pie)`);
          setTimeout(() => setGpsMessage(null), 4500);
        } else {
          setGpsMessage('No se encontraron estaciones en tu radio.');
          setTimeout(() => setGpsMessage(null), 3500);
        }
      },
      () => {
        setIsLocatingGps(false);
        const sample = findNearestStation(4.6853, -74.0577, cityId);
        if (sample) {
          onChangeOriginStop(sample.station.name);
          onChangeWalkingMinutes(sample.walkingMinutes);
          setGpsMessage(`📍 Estación cercana: ${sample.station.name} (~${sample.walkingMinutes} min a pie)`);
          setTimeout(() => setGpsMessage(null), 4000);
        } else {
          setGpsMessage('Activa el GPS o elige tu estación de la lista.');
          setTimeout(() => setGpsMessage(null), 3500);
        }
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  const allStations = useMemo(() => {
    const set = new Set<string>();
    availableStations.forEach((s) => set.add(s));
    routes.forEach((r) => {
      if (r.popularStop) set.add(r.popularStop);
      if (r.origin) set.add(r.origin);
      if (r.destination) set.add(r.destination);
      if (r.stationsList) r.stationsList.forEach((st) => set.add(st));
    });
    return Array.from(set);
  }, [routes, availableStations]);

  const handleSwapStations = () => {
    const temp = originStop;
    onChangeOriginStop(destinationStop);
    onChangeDestinationStop(temp);
  };

  // Paradas populares curadas: sugerencias de un toque en Por Estación.
  const quickStops = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const r of routes) {
      for (const stop of [r.popularStop, r.origin, r.destination]) {
        if (stop && !seen.has(stop)) {
          seen.add(stop);
          list.push(stop);
        }
      }
      if (list.length >= 6) break;
    }
    return list;
  }, [routes]);

  const walkPresets = [3, 5, 8, 12];

  const rankedBuses = useMemo(() => {
    const currentMins = new Date(currentTimeMs).getMinutes() + new Date(currentTimeMs).getSeconds() / 60;

    return routes
      .map((route) => {
        const headway = route.headwayMinutes || 6;
        const remainder = currentMins % headway;
        const waitMinutes = Math.max(1, Math.round(headway - remainder));
        const rideMinutes = route.transitMinutes || 18;
        const totalDurationMins = walkingMinutes + bufferMinutes + waitMinutes + rideMinutes;

        const lowerOrigin = originStop.toLowerCase();
        const lowerDest = destinationStop.toLowerCase();
        const lowerRouteDest = route.destination.toLowerCase();
        const lowerRouteOrig = route.origin.toLowerCase();
        const lowerRouteStop = route.popularStop.toLowerCase();

        let matchScore = 0;
        if (lowerRouteDest.includes(lowerDest) || lowerDest.includes(lowerRouteDest)) matchScore += 3;
        if (lowerRouteStop.includes(lowerOrigin) || lowerOrigin.includes(lowerRouteStop)) matchScore += 2;
        if (lowerRouteOrig.includes(lowerOrigin) || lowerOrigin.includes(lowerRouteOrig)) matchScore += 1;

        return {
          route,
          waitMinutes,
          rideMinutes,
          totalDurationMins,
          matchScore,
        };
      })
      .sort((a, b) => {
        if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
        return a.totalDurationMins - b.totalDurationMins;
      });
  }, [routes, originStop, destinationStop, walkingMinutes, bufferMinutes, currentTimeMs]);

  return (
    <div className="bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl p-4 sm:p-5 shadow-sm dark:shadow-lg space-y-4 text-left transition-colors">
      {/* Top Selector Modes - Subpestañas en Azul y Blanco */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-[#1E3570]">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-xl text-xs w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSelectorMode('origin-destination')}
            className={`py-2 px-3.5 rounded-lg font-bold transition-all cursor-pointer flex-1 sm:flex-initial flex items-center justify-center gap-1.5 ${
              selectorMode === 'origin-destination'
                ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Zap className={`w-3.5 h-3.5 ${selectorMode === 'origin-destination' ? 'text-white' : 'text-[#0A1E4A] dark:text-[#FFC400]'}`} />
            <span>Por Estación</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectorMode('direct-route')}
            className={`py-2 px-3.5 rounded-lg font-bold transition-all cursor-pointer flex-1 sm:flex-initial flex items-center justify-center gap-1.5 ${
              selectorMode === 'direct-route'
                ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Bus className={`w-3.5 h-3.5 ${selectorMode === 'direct-route' ? 'text-white' : 'text-[#0A1E4A] dark:text-[#FFC400]'}`} />
            <span>Por Ruta Directa</span>
          </button>
        </div>
      </div>

      {/* MODE 1: ORIGIN & DESTINATION */}
      {selectorMode === 'origin-destination' ? (
        <div className="space-y-3.5">
          {/* Origin Station Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between flex-wrap gap-1">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-[#0A1E4A] text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                  A
                </span>
                <span>Origen / Estación de salida:</span>
              </label>
              <button
                type="button"
                onClick={handleGpsLocateNearest}
                disabled={isLocatingGps}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] border border-[#0A1E4A] rounded-lg transition cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <Navigation className={`w-3 h-3 ${isLocatingGps ? 'animate-spin' : ''}`} strokeWidth={2} />
                <span>{isLocatingGps ? 'Buscando...' : 'GPS más cercana'}</span>
              </button>
            </div>

            {gpsMessage && (
              <div className="p-2.5 bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] rounded-xl text-xs text-[#0A1E4A] dark:text-[#FFC400] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" strokeWidth={2} />
                  <span className="truncate">{gpsMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setGpsMessage(null)}
                  className="text-slate-400 hover:text-slate-800 dark:hover:text-white p-0.5 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <StopSearchInput
              id="originStopSearch"
              label=""
              value={originStop}
              onChange={onChangeOriginStop}
              quickStops={quickStops}
              fallbackStops={allStations}
              placeholder="Busca un paradero: Calle 100, Portal Norte…"
            />
          </div>

          {/* Swap Stations Button */}
          <div className="relative py-1 flex items-center justify-center">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200 dark:border-[#1E3570]" />
            </div>
            <div className="relative flex justify-center">
              <button
                type="button"
                onClick={handleSwapStations}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-[#050F2A] hover:bg-slate-50 text-slate-700 dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] rounded-full text-[11px] font-bold transition shadow-xs cursor-pointer group"
                title="Invertir origen y destino"
              >
                <ArrowLeftRight className="w-3 h-3 text-[#0A1E4A] dark:text-[#FFC400] group-hover:rotate-180 transition-transform duration-300" strokeWidth={2} />
                <span>Invertir (⇄)</span>
              </button>
            </div>
          </div>

          {/* Intermediate Stops */}
          {intermediateStops && intermediateStops.length > 0 && (
            <div className="space-y-2">
              {intermediateStops.map((stop, idx) => (
                <div key={`intermediate-${idx}`} className="p-2.5 bg-slate-50 dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-[#0A1E4A] text-white font-bold text-[9px] flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span>Parada Intermedia</span>
                    </label>
                    {onRemoveIntermediateStop && (
                      <button
                        type="button"
                        onClick={() => onRemoveIntermediateStop(idx)}
                        className="text-slate-400 hover:text-[#0A1E4A] dark:hover:text-[#FFC400] text-[10px] font-semibold cursor-pointer"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <select
                      value={stop}
                      onChange={(e) => onChangeIntermediateStop && onChangeIntermediateStop(idx, e.target.value)}
                      className="w-full bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-lg p-2 pr-8 text-slate-900 dark:text-white font-medium text-xs focus:outline-none focus:border-[#0A1E4A] cursor-pointer appearance-none"
                    >
                      {allStations.map((st) => (
                        <option key={`inter-${idx}-${st}`} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <ChevronDown className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Destination Station Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-[#0A1E4A] text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                  B
                </span>
                <span>Destino final:</span>
              </span>
              {onAddIntermediateStop && (!intermediateStops || intermediateStops.length < 3) && (
                <button
                  type="button"
                  onClick={onAddIntermediateStop}
                  className="text-[11px] font-bold text-[#0A1E4A] dark:text-[#FFC400] hover:underline cursor-pointer"
                >
                  + Parada intermedia
                </button>
              )}
            </label>
            <StopSearchInput
              id="destinationStopSearch"
              label=""
              value={destinationStop}
              onChange={onChangeDestinationStop}
              quickStops={quickStops}
              fallbackStops={allStations}
              placeholder="Busca un paradero: Portal Tunal, Banderas…"
            />
          </div>

          {/* Ranked Buses List - Styled with circular numbered badges */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] px-2.5 py-1 rounded-lg shadow-xs flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-white" />
                Buses disponibles
              </span>
              <span className="text-[10px] text-[#0A1E4A] dark:text-[#FFC400] font-bold">Llegada más rápida primero</span>
            </div>

            <div className="space-y-2">
              {rankedBuses.slice(0, 3).map((item, index) => {
                const isSelected = item.route.id === selectedRouteId;

                return (
                  <button
                    key={item.route.id}
                    type="button"
                    onClick={() => {
                      onSelectRouteId(item.route.id);
                      onCalculate();
                    }}
                    className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-[#F5F5F5] dark:bg-[#050F2A] border-[#0A1E4A] ring-1 ring-[#0A1E4A] shadow-xs'
                        : 'bg-slate-50/90 hover:bg-slate-100 dark:bg-[#050F2A] dark:hover:bg-[#050F2A]/60 border-slate-200 dark:border-[#1E3570]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      {/* Step-like circular badge */}
                      <span className="w-6 h-6 rounded-full bg-[#0A1E4A] text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {index + 1}
                      </span>
                      <span
                        className="text-xs font-black px-2.5 py-0.5 rounded-lg text-white font-mono shrink-0 shadow-xs"
                        style={{ backgroundColor: item.route.accentColor }}
                      >
                        {item.route.code}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate block">
                          {item.route.name}
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          Hacia: <strong className="text-slate-700 dark:text-slate-200">{item.route.destination}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-right">
                      <div className="bg-white dark:bg-[#050F2A] px-2 py-1 rounded-lg border border-slate-200 dark:border-[#1E3570]">
                        <span className="text-[9px] text-slate-400 block font-medium">Paso</span>
                        <span className="font-mono text-[#0A1E4A] dark:text-[#FFC400] font-black text-xs">~{item.waitMinutes}m</span>
                      </div>
                      <div className="bg-white dark:bg-[#050F2A] px-2 py-1 rounded-lg border border-slate-200 dark:border-[#1E3570]">
                        <span className="text-[9px] text-slate-400 block font-medium">Total</span>
                        <span className="font-mono text-slate-900 dark:text-white font-black text-xs">~{item.totalDurationMins}m</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* MODE 2: DIRECT ROUTE — catálogo completo GTFS (667 rutas).
           El <select> de rutas curadas se reemplazó por buscador: por
           código o destino, 8 resultados como mucho, chips por tipo.
           En otras ciudades el catálogo es solo Bogotá: se muestran las
           rutas curadas de la ciudad como antes. */
        <div className="space-y-3">
          {cityId === 'bogota' ? (
            <>
              <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-xl text-xs">
                {(['all', 'troncal', 'zonal', 'alimentador'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setCatalogKind(kind)}
                    className={`py-1.5 px-3 font-bold rounded-lg transition cursor-pointer text-center flex-1 min-w-[70px] ${
                      catalogKind === kind
                        ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-xs'
                        : 'bg-[#F5F5F5] dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-[#E5E5E5] dark:border-[#1E3570]'
                    }`}
                  >
                    {kind === 'all' ? 'Todas' : CATALOG_KIND_LABELS[kind]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 bg-white dark:bg-[#050F2A] border border-slate-300 dark:border-[#1E3570] rounded-xl px-3 py-1.5 focus-within:border-[#0A1E4A] transition">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  id="rutaSearchDirect"
                  type="text"
                  value={catalogQuery}
                  autoComplete="off"
                  placeholder="Busca por código o destino: H27, Z8, Portal Tunal…"
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent py-1.5 text-slate-900 dark:text-white font-semibold text-xs sm:text-sm focus:outline-none placeholder:text-slate-400 placeholder:font-medium"
                />
                {catalogLoading && <Loader2 className="w-4 h-4 animate-spin text-slate-400 shrink-0" />}
                {catalogQuery && (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda de ruta"
                    onClick={() => setCatalogQuery('')}
                    className="text-slate-400 hover:text-slate-800 dark:hover:text-white shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-0.5">
                {catalogError
                  ? 'No se pudo cargar el catálogo: se muestran las rutas guardadas.'
                  : catalogTotal
                    ? `${catalogTotal} rutas · GTFS oficial · Bogotá`
                    : 'Cargando catálogo GTFS oficial…'}
              </p>

              {catalogError ? (
                <div className="space-y-2">
                  {routes.map((route) => (
                    <button
                      key={route.id}
                      type="button"
                      onClick={() => {
                        onSelectRouteId(route.id);
                        onCalculate();
                      }}
                      className="w-full p-3 rounded-xl border text-left transition-all cursor-pointer bg-slate-50 dark:bg-[#050F2A] border-slate-200 dark:border-[#1E3570]"
                    >
                      <span className="text-xs font-black px-2 py-0.5 rounded-lg text-white font-mono bg-[#0A1E4A]">
                        {route.code}
                      </span>{' '}
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {route.name}
                      </span>
                    </button>
                  ))}
                </div>
              ) : catalogResults.length === 0 && !catalogLoading ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 px-0.5 py-1">
                  {catalogQuery.trim()
                    ? `Sin rutas para “${catalogQuery.trim()}”. Prueba con el código (H27, Z8, B18) o el destino.`
                    : 'Escribe un código o un destino, o elige un tipo arriba para hojear.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {catalogResults.map((entry) => {
                    const isSelected = selectedRouteId === `gtfs-${entry.routeId || entry.code}`;
                    const dir0 = entry.directions[0];
                    return (
                      <button
                        key={entry.code}
                        type="button"
                        onClick={() => handlePickCatalog(entry)}
                        className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                          isSelected
                            ? 'bg-[#F5F5F5] dark:bg-[#050F2A] border-[#0A1E4A] ring-1 ring-[#0A1E4A] shadow-xs'
                            : 'bg-slate-50/90 hover:bg-slate-100 dark:bg-[#050F2A] dark:hover:bg-[#050F2A]/60 border-slate-200 dark:border-[#1E3570]'
                        }`}
                      >
                        <span className="text-xs font-black px-2.5 py-1 rounded-lg text-white font-mono shrink-0 shadow-xs bg-[#0A1E4A]">
                          {entry.code}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate block">
                            {entry.longName}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate block">
                            {CATALOG_KIND_LABELS[entry.kind]}
                            {dir0?.stops[0] ? ` · ${dir0.stops[0].name}` : ''}
                            {dir0?.stops.length ? ` · ${dir0.stops.length} paradas` : ''}
                            {' · Horario estimado'}
                          </span>
                        </span>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="relative">
              <select
                id="rutaSelectDirect"
                value={selectedRouteId}
                onChange={(e) => onSelectRouteId(e.target.value)}
                className="w-full bg-white dark:bg-[#050F2A] border border-slate-300 dark:border-[#1E3570] rounded-xl p-3.5 pr-10 text-slate-900 dark:text-white font-medium text-xs sm:text-sm focus:outline-none focus:border-[#0A1E4A] transition cursor-pointer appearance-none"
              >
                {routes.map((route) => (
                  <option key={route.id} value={route.id} className="bg-white dark:bg-[#050F2A] text-slate-900 dark:text-white py-2">
                    {route.code} — {route.name} ({route.popularStop})
                  </option>
                ))}
              </select>
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-xs">
                ▼
              </div>
            </div>
          )}
        </div>
      )}

      {/* Walking & Buffer Settings */}
      <div className="pt-3 border-t border-slate-200 dark:border-[#1E3570] space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-800 dark:text-slate-300 flex items-center gap-1.5">
            <Footprints className="w-3.5 h-3.5 text-[#0A1E4A] dark:text-[#FFC400]" />
            Caminata a la estación:
          </span>
          <span className="font-mono text-white font-bold bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] border border-[#0A1E4A] px-2.5 py-0.5 rounded-lg shadow-xs">
            {walkingMinutes} min
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {walkPresets.map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => onChangeWalkingMinutes(mins)}
              className={`py-2 px-1 text-xs font-bold rounded-xl border transition cursor-pointer min-h-[36px] flex items-center justify-center ${
                walkingMinutes === mins
                  ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white border-[#0A1E4A] shadow-md shadow-[#0A1E4A]/25'
                  : 'bg-[#F5F5F5] dark:bg-[#050F2A] border-[#E5E5E5] dark:border-[#1E3570] text-slate-700 dark:text-slate-300 hover:bg-[#EEEEEE] dark:hover:bg-[#050F2A]'
              }`}
            >
              {mins} min
            </button>
          ))}
        </div>

        {/* Buffer margin */}
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-0.5">
          <span>Margen por fila:</span>
          <div className="flex items-center gap-1">
            {[0, 1, 2, 4].map((buf) => (
              <button
                key={buf}
                type="button"
                onClick={() => onChangeBufferMinutes(buf)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer min-h-[26px] ${
                  bufferMinutes === buf
                    ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white font-bold shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                +{buf}m
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Calculate / Consult Trigger Button - Vibrant Gradient */}
      <button
        type="button"
        id="btnConsultar"
        disabled={isConsulting}
        onClick={onCalculate}
        className={`w-full bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] active:scale-[0.99] text-white font-bold text-sm sm:text-base py-3.5 px-4 rounded-xl transition-all shadow-lg shadow-[#0A1E4A]/25 cursor-pointer flex items-center justify-center gap-2 min-h-[46px] ${
          isConsulting ? 'opacity-60 cursor-not-allowed' : ''
        }`}
      >
        {isConsulting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Consultando tiempos de llegada...</span>
          </>
        ) : (
          <>
            <span>Calcular Hora de Salida</span>
            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
          </>
        )}
      </button>
    </div>
  );
};
