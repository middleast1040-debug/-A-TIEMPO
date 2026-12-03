import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Bus, MapPin, Navigation, Clock } from 'lucide-react';
import {
  fetchLiveVehicleByCode,
  type LiveVehicle,
} from '../services/liveTransitService';
import {
  findNearestOfficialStop,
  type NearestStop,
} from '../services/officialStopsService';
import { reverseGeocode } from '../services/geocodingService';

/**
 * BusTracker — seguimiento de UN bus por su código (Fase 5, 2026-11-20).
 *
 * El usuario escribe el código del bus tal como viene en el feed
 * (p. ej. "Z10-7367") o su placa (p. ej. "KYR819") y la app muestra
 * ese bus en vivo: posición, velocidad, ruta y destino oficial.
 *
 * Reglas de honestidad (las mismas de toda la app):
 * - Solo "EN VIVO" con un vehículo REAL devuelto por el proxy
 *   /api/vehicles. Si no se encuentra: "No se encontró ese bus en vivo
 *   ahora mismo", nunca un bus inventado.
 * - Solo el CÓDIGO del bus: el nombre del operador concesionario NO
 *   viene en el feed GTFS (la agencia es genérica, p. ej. "Zonal-Urbano")
 *   y NO se muestra, por decisión de Jose.
 * - El destino es el route_long_name OFICIAL del GTFS (p. ej. B907 →
 *   "Terminal Norte"). El letrero exacto del bus (trip_headsign) está
 *   VACÍO en el GTFS oficial (0 de 180.965 trips lo tienen), así que el
 *   texto exacto del aviso dentro del bus NO se puede verificar desde el
 *   feed y NO se muestra como si fuera oficial.
 * - El paradero más cercano usa el nombre y el código OFICIALES del GTFS
 *   (stop_name y stop_code, p. ej. "Escuela de Caballería" · 165A01_TM),
 *   NO los nombres cortos inventados de la app (CL100, HER…).
 * - La dirección del paradero NO viene en el GTFS: se obtiene con
 *   geocodificación inversa (Nominatim) y siempre se etiqueta como
 *   "Dirección aproximada · OpenStreetMap". Si falla, no se muestra nada.
 */

interface BusTrackerProps {
  /** Solo Bogotá tiene feed en vivo (TransMilenio); en otras ciudades no se monta. */
  cityId?: string;
  /** Código del bus que llega desde la ficha del mapa ("Seguir este bus"). */
  initialCode?: string;
  /** Cambia en cada petición de seguimiento (aunque el código se repita). */
  followRequestId?: number;
}

type SearchState =
  | { kind: 'idle' }
  | { kind: 'loading'; code: string }
  | { kind: 'found'; code: string; vehicle: LiveVehicle }
  | { kind: 'not_found'; code: string }
  | { kind: 'unavailable'; code: string; reason: string };

function secondsAgo(timestampMs: number, nowMs: number): string {
  const s = Math.max(0, Math.round((nowMs - timestampMs) / 1000));
  if (s < 60) return `hace ${s} s`;
  const m = Math.floor(s / 60);
  return `hace ${m} min`;
}

export const BusTracker: React.FC<BusTrackerProps> = ({
  cityId = 'bogota',
  initialCode,
  followRequestId,
}) => {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ kind: 'idle' });
  const [nearestStop, setNearestStop] = useState<NearestStop | null>(null);
  const [stopAddress, setStopAddress] = useState<string | null>(null);
  const [addressLoading, setAddressLoading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const mountedRef = useRef(true);
  const codeRef = useRef('');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Reloj para el "actualizado hace X s" (cada 5 s, solo mientras hay un bus).
  useEffect(() => {
    if (state.kind !== 'found') return;
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, [state.kind]);

  const runSearch = useCallback(
    async (rawCode: string, silent = false): Promise<void> => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return;
      codeRef.current = code;
      if (!silent) {
        setState({ kind: 'loading', code });
        setNearestStop(null);
        setStopAddress(null);
      }
      const res = await fetchLiveVehicleByCode(code);
      if (!mountedRef.current || codeRef.current !== code) return;
      if (res.source !== 'en_vivo' || !res.vehicle) {
        if (res.reason === 'proxy_no_disponible' || res.reason.startsWith('proxy_http_')) {
          setState({ kind: 'unavailable', code, reason: res.reason });
        } else {
          setState({ kind: 'not_found', code });
        }
        return;
      }
      const vehicle = res.vehicle;
      setState({ kind: 'found', code, vehicle });
      // Paradero oficial más cercano a la posición del bus.
      try {
        const stop = await findNearestOfficialStop(vehicle.lat, vehicle.lon);
        if (!mountedRef.current || codeRef.current !== code) return;
        setNearestStop(stop);
        if (stop) {
          setAddressLoading(true);
          const address = await reverseGeocode(stop.lat, stop.lon);
          if (!mountedRef.current || codeRef.current !== code) return;
          setStopAddress(address);
          setAddressLoading(false);
        }
      } catch {
        if (mountedRef.current) setAddressLoading(false);
      }
    },
    [],
  );

  // "Seguir este bus" desde la ficha del mapa: cuando llega una
  // petición nueva con código, se carga ese bus sin escribir nada.
  useEffect(() => {
    if (!initialCode || !followRequestId) return;
    setQuery(initialCode);
    void runSearch(initialCode);
    // Solo reacciona a la petición (followRequestId), no a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followRequestId]);

  // Actualización automática cada 30 s mientras se sigue un bus en vivo.
  const foundCode = state.kind === 'found' ? state.code : null;
  useEffect(() => {
    if (!foundCode) return;
    const timer = setInterval(() => {
      void runSearch(foundCode, true);
    }, 30_000);
    return () => clearInterval(timer);
  }, [foundCode, runSearch]);

  if (cityId !== 'bogota') return null;

  const vehicle = state.kind === 'found' ? state.vehicle : null;
  const osmUrl = vehicle
    ? `https://www.openstreetmap.org/?mlat=${vehicle.lat}&mlon=${vehicle.lon}#map=16/${vehicle.lat}/${vehicle.lon}`
    : undefined;

  return (
    <div id="busTracker" className="duna-card p-3 text-left w-full">
      <p className="text-sm font-bold flex items-center gap-2">
        <Bus className="w-4 h-4 text-[#0A1E4A] shrink-0" />
        Seguir un bus por su código
      </p>
      <p className="text-xs duna-muted mt-1">
        Escribe el código del bus y míralo en vivo: dónde va, a qué velocidad y en qué ruta.
      </p>

      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(query);
        }}
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value.toUpperCase())}
          placeholder="Ej. Z10-7367"
          aria-label="Código del bus"
          autoCapitalize="characters"
          autoCorrect="off"
          className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold tracking-wide placeholder:font-normal placeholder:text-slate-400"
        />
        <button
          type="submit"
          disabled={state.kind === 'loading' || query.trim().length === 0}
          className="px-3 py-2 rounded-xl bg-[#0A1E4A] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-1.5 shrink-0"
        >
          <Search className="w-4 h-4" />
          Buscar
        </button>
      </form>

      {state.kind === 'loading' && (
        <p className="text-xs duna-muted mt-2">Buscando {state.code} en vivo…</p>
      )}

      {state.kind === 'not_found' && (
        <p className="text-xs duna-muted mt-2">
          No se encontró el bus {state.code} en vivo ahora mismo. Revisa el código o inténtalo en unos
          minutos: puede estar fuera de servicio.
        </p>
      )}

      {state.kind === 'unavailable' && (
        <p className="text-xs duna-muted mt-2">
          El seguimiento en vivo necesita la app desplegada: el proxy de buses no responde aquí
          ({state.reason}). Prueba de nuevo cuando la app esté publicada.
        </p>
      )}

      {vehicle && (
        <div className="mt-3 space-y-2">
          <p className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-[#050F2A]/60 text-[#0B4FFF] dark:text-[#FFC400] font-bold text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0B4FFF] animate-pulse" />
              EN VIVO
            </span>
            <span className="text-base font-extrabold tracking-tight">
              {vehicle.label ?? vehicle.vehicleId}
            </span>
          </p>

          <dl className="text-xs space-y-1">
            {vehicle.licensePlate && (
              <div className="flex gap-2">
                <dt className="duna-muted w-20 shrink-0">Placa</dt>
                <dd className="font-semibold">{vehicle.licensePlate}</dd>
              </div>
            )}
            {vehicle.routeCode && (
              <div className="flex gap-2">
                <dt className="duna-muted w-20 shrink-0">Ruta</dt>
                <dd className="font-semibold">
                  {vehicle.routeCode}
                  {vehicle.routeLongName ? ` · ${vehicle.routeLongName}` : ''}
                </dd>
              </div>
            )}
            {vehicle.routeLongName && (
              <div className="flex gap-2">
                <dt className="duna-muted w-20 shrink-0">Destino</dt>
                <dd>
                  {vehicle.routeLongName}
                  <span className="duna-muted"> (oficial GTFS)</span>
                </dd>
              </div>
            )}
            <div className="flex gap-2">
              <dt className="duna-muted w-20 shrink-0">Velocidad</dt>
              <dd className="font-semibold">
                {vehicle.speedKmh !== undefined ? `${Math.round(vehicle.speedKmh)} km/h` : 'Sin dato'}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="duna-muted w-20 shrink-0 flex items-center gap-1">
                <Clock className="w-3 h-3" /> Actualizado
              </dt>
              <dd>{secondsAgo(vehicle.timestampMs, nowMs)}</dd>
            </div>
          </dl>

          {osmUrl && (
            <a
              href={osmUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A1E4A] hover:underline"
            >
              <Navigation className="w-3.5 h-3.5" />
              Ver en mapa · {vehicle.lat.toFixed(5)}, {vehicle.lon.toFixed(5)}
            </a>
          )}

          {/* Paradero oficial más cercano, con nombre y código como en el GTFS. */}
          {nearestStop && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#0A1E4A] shrink-0" />
                Paradero más cercano
              </p>
              <p className="text-sm font-semibold mt-1">{nearestStop.name}</p>
              <p className="text-xs duna-muted">
                Código {nearestStop.code} · a {nearestStop.distanceM} m del bus
              </p>
              {addressLoading && <p className="text-xs duna-muted mt-1">Buscando dirección…</p>}
              {stopAddress && !addressLoading && (
                <p className="text-xs duna-muted mt-1">
                  Dirección aprox: {stopAddress}
                  <span className="block text-[10px] text-slate-400 dark:text-slate-500">
                    Dirección aprox (los datos no traen la dirección del paradero)
                  </span>
                </p>
              )}
            </div>
          )}

          <p className="text-[10px] text-slate-400 dark:text-slate-500">
            Datos en vivo de TransMilenio (GTFS-Realtime). El letrero exacto del bus no viene en el
            feed oficial, así que el destino que se muestra es el oficial de la ruta.
          </p>
        </div>
      )}
    </div>
  );
};
