/**
 * D' UNA — Panel "Seguir una línea" (2026-11-23).
 *
 * Seguir una línea = recibir avisos SOLO de esa línea (retraso,
 * cancelación o desvío del feed oficial GTFS-Realtime). Es distinto de
 * guardar una ruta en favoritos: el favorito es un atajo a una salida;
 * la línea seguida es una suscripción a sus avisos.
 *
 * Identidad vigente: azul rey + azul marino + amarillo solo como acento, día
 * blanco, noche verde-negro profundo, Quicksand (fuente de toda la
 * app).
 *
 * Honestidad en pantalla, siempre:
 * - "EN VIVO" solo si el último chequeo leyó el feed oficial de
 *   verdad; si no, "ESTIMADO" y sin avisos inventados.
 * - Los avisos push de verdad llegan cuando esté Firebase (hoy no
 *   existe): hoy los avisos son LOCALES y solo mientras la app está
 *   abierta y revisa el feed cada minuto.
 * - Las líneas sin mapeo en el GTFS oficial (C115, A8-1, B1, E21) se
 *   pueden seguir, pero el panel dice claro que no tienen avisos en
 *   vivo.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BellOff, BellRing, Bus, Loader2, LocateFixed, MapPin, Plus, RefreshCw, Search } from 'lucide-react';
import { busChipStyle } from '../utils/busColor';
import {
  fetchLiveVehicles,
  haversineKm,
  type LiveVehicle,
} from '../services/liveTransitService';
import {
  followLine,
  getFollowedLines,
  hasGtfsMapping,
  isFollowed,
  normalizeRouteCode,
  isValidRouteCode,
  routeLongNameForCode,
  unfollowLine,
  type FollowedLine,
} from '../services/followedLinesService';
import {
  checkFollowedLines,
  getActiveAlertsForFollowedLines,
  getLinePushStatus,
  startFollowedLinesWatcher,
  stopFollowedLinesWatcher,
  type LineAlert,
  type LineAlertsStatus,
} from '../services/lineAlertsService';
import {
  getNotificationPermission,
  isNotificationSupported,
  requestNotificationPermission,
  type NotificationPermissionState,
} from '../utils/notifications';
import { ROUTE_ID_TO_CODE_ALL, routeLongNameForId } from '../data/gtfsRoutesAll';
import { BOGOTA_ROUTE_IDS } from '../data/gtfsRouteIdsBogota';
import { CATALOG_ROUTE_COUNT, loadCatalog } from '../services/gtfsCatalogService';
import { loadLastDepartures } from '../services/lastDepartureService';
import {
  getOperationWindow,
  loadFirstDepartures,
} from '../services/firstDepartureService';

interface FollowedLinesPanelProps {
  /** Ciudad actual. El seguimiento en vivo hoy solo cubre Bogotá. */
  cityId?: string;
  /** Opcional: al tocar una línea seguida, seleccionarla en la app. */
  onSelectRoute?: (routeCode: string) => void;
  /** Opcional: al tocar «Ver en mapa» en un bus en vivo, ubicarlo (BusTracker). */
  onFollowBus?: (vehicleLabel: string) => void;
}

/** Todas las líneas del GTFS oficial (código → destino), para el buscador.
 *  Respaldo estático (665 códigos) si el catálogo no carga; el catálogo
 *  completo (667, con A426 y F426) lo reemplaza al cargar. */
const ALL_GTFS_LINES_FALLBACK: Array<{ code: string; longName?: string }> = (() => {
  const byCode = new Map<string, string | undefined>();
  for (const [routeId, code] of Object.entries(ROUTE_ID_TO_CODE_ALL)) {
    if (!byCode.has(code)) byCode.set(code, routeLongNameForId(routeId));
  }
  return [...byCode.entries()]
    .map(([code, longName]) => ({ code, longName }))
    .sort((a, b) => a.code.localeCompare(b.code));
})();

/** Sugerencias al abrir el buscador (las rutas con mapeo verificado). */
const SUGGESTED_CODES = Object.keys(BOGOTA_ROUTE_IDS).sort();

function kindLabel(kind: LineAlert['kind']): string {
  if (kind === 'cancelacion') return 'Cancelación';
  if (kind === 'desvio') return 'Desvío';
  if (kind === 'retraso') return 'Retraso';
  return 'Aviso oficial';
}

function formatCheckedTime(checkedMs: number | null): string {
  if (!checkedMs) return 'aún sin revisar';
  const date = new Date(checkedMs);
  return `revisado a las ${date.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}`;
}

/**
 * Ventana de operación de hoy de una línea seguida (2026-11-25):
 * una línea pequeña "Opera hoy de 4:00 a. m. a 11:00 p. m." (primera y
 * última salida OFICIAL GTFS). Mismo patrón de carga que LastBusBadge:
 * sin datos para la ruta/día no renderiza nada (silencio).
 */
const FollowedLineWindow: React.FC<{ routeCode: string }> = ({ routeCode }) => {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([loadFirstDepartures(), loadLastDepartures()])
      .then(() => {
        if (alive) setReady(true);
      })
      .catch(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!ready) return null;
  const window = getOperationWindow(routeCode);
  if (!window) return null;
  return (
    <span className="block text-[11px] text-[var(--text-secondary)]">
      Opera hoy de <span className="whitespace-nowrap">{window.first.label}</span> a{' '}
      <span className="whitespace-nowrap">{window.last.label}</span>
    </span>
  );
};

/**
 * Buses en vivo de una línea (Jose, 2026-12-02): al buscar un código
 * (p. ej. T25) se ven los buses reales de esa línea, con el más
 * cercano a tu ubicación primero. Datos del proxy /api/vehicles
 * (GTFS-Realtime oficial, ordenado por distancia cuando hay GPS).
 * Sin proxy, sin GPS o sin buses en este momento, aviso honesto:
 * nunca se inventa un bus ni una distancia.
 */
const LiveBusesForRoute: React.FC<{
  routeCode: string;
  onFollowBus?: (vehicleLabel: string) => void;
}> = ({ routeCode, onFollowBus }) => {
  const [vehicles, setVehicles] = useState<LiveVehicle[]>([]);
  const [status, setStatus] = useState<'loading' | 'live' | 'empty' | 'error'>('loading');
  const [pos, setPos] = useState<{ lat: number; lon: number } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsNote, setGpsNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    void fetchLiveVehicles(routeCode, pos?.lat, pos?.lon)
      .then((res) => {
        if (cancelled) return;
        if (res.source === 'en_vivo' && res.vehicles.length > 0) {
          setVehicles(res.vehicles);
          setStatus('live');
        } else if (res.source === 'en_vivo' || res.reason === 'proxy_sin_vehiculos') {
          setVehicles([]);
          setStatus('empty');
        } else {
          setVehicles([]);
          setStatus('error');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVehicles([]);
          setStatus('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [routeCode, pos]);

  const handleGps = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsNote('Tu dispositivo no permite leer la ubicación.');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGpsBusy(false);
        setPos({ lat: p.coords.latitude, lon: p.coords.longitude });
        setGpsNote(null);
      },
      () => {
        setGpsBusy(false);
        setGpsNote('No se pudo leer tu ubicación. Revisa el permiso de GPS.');
      },
      { timeout: 10000 },
    );
  };

  const distanceLabel = (v: LiveVehicle): string | null => {
    if (!pos) return null;
    const m = Math.round(haversineKm(pos.lat, pos.lon, v.lat, v.lon) * 1000);
    return m < 1000 ? `a ${m} m de ti` : `a ${(m / 1000).toFixed(1).replace('.', ',')} km de ti`;
  };

  return (
    <div className="mt-3 rounded-xl border border-[var(--border-subtle)] px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-bold text-[var(--text-primary)] flex items-center gap-1.5">
          <Bus className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400]" />
          Buses {routeCode} en vivo
          {status === 'live' && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-[#050F2A]/60 text-[#0B4FFF] dark:text-[#FFC400] font-bold text-[10px] whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0B4FFF] animate-pulse" />
              En vivo
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={handleGps}
          disabled={gpsBusy}
          className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-bold bg-[#0A1E4A] text-white disabled:opacity-50"
          aria-label="Usar mi ubicación para ordenar los buses por cercanía"
        >
          {gpsBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5" />}
          {pos ? 'Cerca de mí ✓' : 'Cerca de mí'}
        </button>
      </div>
      <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
        {pos
          ? 'El más cercano a ti sale primero.'
          : 'Toca «Cerca de mí» para ver cuál está más cerca de tu ubicación.'}
      </p>

      {status === 'loading' && (
        <p className="mt-2 text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Buscando buses {routeCode}…
        </p>
      )}
      {status === 'live' && (
        <ul className="mt-2 space-y-1.5">
          {vehicles.map((v) => {
            const distance = distanceLabel(v);
            return (
              <li
                key={v.vehicleId}
                className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-2.5 py-2"
              >
                <span className="shrink-0 inline-flex items-center justify-center min-w-11 h-8 px-2 rounded-lg font-bold text-sm" style={busChipStyle(routeCode)}>
                  {v.label ?? 'Bus'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-[var(--text-primary)]">
                    {v.routeLongName ?? `Línea ${routeCode}`}
                    {v.licensePlate ? ` · ${v.licensePlate}` : ''}
                  </span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    {distance ?? 'Distancia sin ubicación'}
                    {v.speedKmh !== undefined ? ` · ${Math.round(v.speedKmh)} km/h` : ''}
                  </span>
                </span>
                {v.label && onFollowBus && (
                  <button
                    type="button"
                    onClick={() => onFollowBus(v.label as string)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-bold bg-[#0A1E4A] text-white"
                    aria-label={`Ver el bus ${v.label} en el mapa`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Ver en mapa
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {status === 'empty' && (
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          No hay buses {routeCode} en vivo ahora mismo.
        </p>
      )}
      {status === 'error' && (
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          No se pudo consultar los buses en vivo ahora. Inténtalo de nuevo en un momento.
        </p>
      )}
      {gpsNote && <p className="mt-2 text-xs text-[var(--text-secondary)]">{gpsNote}</p>}
    </div>
  );
};

export const FollowedLinesPanel: React.FC<FollowedLinesPanelProps> = ({
  cityId = 'bogota',
  onSelectRoute,
  onFollowBus,
}) => {
  const [followed, setFollowed] = useState<FollowedLine[]>(() => getFollowedLines());
  const [alerts, setAlerts] = useState<LineAlert[]>(() => getActiveAlertsForFollowedLines());
  const [status, setStatus] = useState<LineAlertsStatus | null>(null);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  // Catálogo completo GTFS (667 rutas): reemplaza el mapa estático
  // (665 códigos; le faltaban A426 y F426) en cuanto carga.
  const [gtfsLines, setGtfsLines] = useState(ALL_GTFS_LINES_FALLBACK);
  const [gtfsTotal, setGtfsTotal] = useState<number | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission(),
  );

  const pushStatus = useMemo(() => getLinePushStatus(), [followed]);
  const isBogota = cityId === 'bogota';

  const refreshFollowed = () => setFollowed(getFollowedLines());

  const runCheck = async (force: boolean) => {
    setChecking(true);
    try {
      const result = await checkFollowedLines({ force });
      setStatus(result.status);
      setAlerts(result.status.alerts);
    } finally {
      setChecking(false);
    }
  };

  // Al montar: primer chequeo + vigilancia cada 60 s mientras el panel
  // vive. La vigilancia solo notifica avisos NUEVOS (deduplica por id).
  useEffect(() => {
    refreshFollowed();
    void runCheck(false);
    // Catálogo completo bajo demanda (4,6 MB): si carga, la búsqueda
    // cubre las 667 rutas; si no, queda el respaldo estático (665).
    let cancelled = false;
    void loadCatalog().then((routes) => {
      if (cancelled || routes.length === 0) return;
      setGtfsLines(
        routes.map((r) => ({ code: r.code, longName: r.longName })),
      );
      setGtfsTotal(routes.length);
    });
    const stop = startFollowedLinesWatcher((newAlerts, nextStatus) => {
      setStatus(nextStatus);
      setAlerts(nextStatus.alerts);
      if (newAlerts.length > 0) {
        setNotice(
          newAlerts.length === 1
            ? `Nuevo aviso · Línea ${newAlerts[0].routeCode}: ${newAlerts[0].title}`
            : `${newAlerts.length} avisos nuevos en tus líneas seguidas.`,
        );
      }
    });
    return () => {
      cancelled = true;
      stop();
      stopFollowedLinesWatcher();
    };
    // Solo al montar: el chequeo periódico lo lleva el watcher.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trimmedQuery = query.trim();
  const queryCode = normalizeRouteCode(trimmedQuery);
  const candidates = useMemo(() => {
    if (!trimmedQuery) {
      return SUGGESTED_CODES.map((code) => ({ code, longName: routeLongNameForCode(code) }));
    }
    // Mismo ranking que searchRoutes (gtfsCatalogService): código
    // empieza-con, nombre EXACTO, nombre empieza-con, contiene. Se
    // acumulan TODOS los matches antes de cortar a 8: el bucle viejo
    // cortaba al llegar a 40 recolectados y los "contiene" de códigos
    // tempranos dejaban fuera a H27 (long_name exacto "Portal Tunal").
    const normalize = (value: string): string =>
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
    const q = normalize(trimmedQuery);
    const scored: Array<{ line: { code: string; longName?: string }; rank: number }> = [];
    for (const line of gtfsLines) {
      const codeLower = normalize(line.code);
      const nameLower = normalize(line.longName ?? '');
      let rank = -1;
      if (codeLower.startsWith(q)) rank = 0;
      else if (nameLower === q) rank = 1;
      else if (nameLower.startsWith(q)) rank = 2;
      else if (codeLower.includes(q) || nameLower.includes(q)) rank = 3;
      if (rank >= 0) scored.push({ line, rank });
    }
    scored.sort((a, b) => a.rank - b.rank || a.line.code.localeCompare(b.line.code));
    return scored.slice(0, 8).map((s) => s.line);
  }, [trimmedQuery, gtfsLines]);

  // Código válido escrito a mano que no está en el GTFS oficial: se
  // puede seguir, avisando que no tendrá avisos en vivo.
  const typedCodeWithoutMapping =
    trimmedQuery.length > 0 &&
    isValidRouteCode(queryCode) &&
    !candidates.some((c) => c.code === queryCode) &&
    !hasGtfsMapping(queryCode)
      ? queryCode
      : null;

  const handleFollow = (code: string) => {
    const result = followLine(code);
    if (!result.ok) {
      setNotice(
        result.reason === 'limite_alcanzado'
          ? 'Ya sigues el máximo de 20 líneas. Deja de seguir una para añadir otra.'
          : 'Ese código de línea no es válido.',
      );
      return;
    }
    refreshFollowed();
    setQuery('');
    setNotice(
      result.alreadyFollowed
        ? `Ya sigues la línea ${result.line.routeCode}.`
        : result.line.routeIds.length === 0
          ? `Siguiendo ${result.line.routeCode}. Esta línea no está en el GTFS oficial: no tendrá avisos en vivo por ahora.`
          : `Siguiendo la línea ${result.line.routeCode}. Te avisaremos solo de esta línea.`,
    );
    void runCheck(true);
  };

  const handleUnfollow = (code: string) => {
    unfollowLine(code);
    refreshFollowed();
    setAlerts((prev) => prev.filter((alert) => alert.routeCode !== normalizeRouteCode(code)));
    setNotice(`Dejaste de seguir la línea ${normalizeRouteCode(code)}. Ya no recibirás sus avisos.`);
  };

  const handleRequestNotifications = async () => {
    const permission = await requestNotificationPermission();
    setNotifPermission(permission);
    setNotice(
      permission === 'granted'
        ? 'Avisos activados en este dispositivo. Te avisaremos aquí cuando haya algo nuevo en tus líneas.'
        : 'Sin permiso de notificaciones, los avisos solo se verán dentro de la app.',
    );
  };

  const alertByRouteCode = new Map<string, LineAlert[]>();
  for (const alert of alerts) {
    const list = alertByRouteCode.get(alert.routeCode) ?? [];
    list.push(alert);
    alertByRouteCode.set(alert.routeCode, list);
  }

  return (
    <div className="text-left">
      <div className="flex items-center justify-between gap-2">
        <h3 className="section-label" style={{ marginBottom: 0 }}>
          Seguir una línea
          {status?.source === 'en_vivo' && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-[#050F2A]/60 text-[#0B4FFF] dark:text-[#FFC400] font-bold text-[10px] normal-case tracking-normal whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0B4FFF] animate-pulse" />
              En vivo
            </span>
          )}
        </h3>
        <button
          type="button"
          onClick={() => void runCheck(true)}
          disabled={checking}
          className="text-[12.5px] font-bold leading-none text-[#0A1E4A] dark:text-[#FFC400] hover:underline flex items-center gap-1 shrink-0 disabled:opacity-50"
          aria-label="Revisar avisos ahora"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'Revisando…' : 'Revisar ahora'}</span>
        </button>
      </div>

      <p className="mt-2 text-xs leading-[1.6] text-[var(--text-secondary)]">
Recibe avisos solo de las líneas que sigas: retrasos, cancelaciones y desvíos del feed oficial de TransMilenio.
Busca un código y verás sus buses en vivo, el más cercano a ti primero.
      </p>
      <p className="mt-1 text-[11px] font-semibold text-[var(--text-secondary)]">
        {gtfsTotal ? `${gtfsTotal} rutas en el GTFS oficial` : `${CATALOG_ROUTE_COUNT} rutas en el GTFS oficial`}
      </p>

      {!isBogota && (
        <p className="mt-2 text-xs leading-[1.6] rounded-lg px-3 py-2 bg-white dark:bg-[#050F2A]/50 text-[#0A1E4A] dark:text-[#F4F6FF] border border-[#E2E8F0] dark:border-[#1E3570]">
          Por ahora el seguimiento en vivo solo cubre Bogotá (feed oficial de TransMilenio). En otras
          ciudades las líneas se pueden seguir, pero sin avisos en vivo hasta que haya feed oficial.
        </p>
      )}

      {/* Buscador de línea */}
      <div className="mt-3">
        <label htmlFor="followed-line-search" className="sr-only">
          Buscar línea para seguir
        </label>
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2">
          <Search className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" aria-hidden />
          <input
            id="followed-line-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busca una línea: H27, Z8, B18…"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs font-bold text-[var(--text-secondary)] hover:text-[#0A1E4A] dark:hover:text-[#FFC400]"
              aria-label="Limpiar búsqueda"
            >
              Limpiar
            </button>
          )}
        </div>

        <div className="mt-2 space-y-1.5">
          {candidates.map((candidate) => {
            const followedAlready = isFollowed(candidate.code);
            return (
              <div
                key={candidate.code}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2"
              >
                <span className="shrink-0 inline-flex items-center justify-center min-w-11 h-8 px-2 rounded-lg font-bold text-sm" style={busChipStyle(candidate.code)}>
                  {candidate.code}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-[var(--text-primary)]">
                    {candidate.longName ?? `Línea ${candidate.code}`}
                  </span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    {followedAlready ? 'Ya la sigues' : 'GTFS oficial · Bogotá'}
                  </span>
                </span>
                {followedAlready ? (
                  <button
                    type="button"
                    onClick={() => handleUnfollow(candidate.code)}
                    className="shrink-0 inline-flex items-center gap-1 text-[12px] font-bold text-[var(--text-secondary)] hover:text-[#0A1E4A] dark:hover:text-[#FFC400]"
                    aria-label={`Dejar de seguir la línea ${candidate.code}`}
                  >
                    <BellOff className="w-3.5 h-3.5" />
                    <span>Siguiendo</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleFollow(candidate.code)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-bold bg-[#0A1E4A] text-white hover:bg-[#0A1E4A]"
                    aria-label={`Seguir la línea ${candidate.code}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Seguir</span>
                  </button>
                )}
              </div>
            );
          })}
          {typedCodeWithoutMapping && (
            <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#1E3570] bg-white dark:bg-[#050F2A]/50 px-3 py-2">
              <span className="shrink-0 inline-flex items-center justify-center min-w-11 h-8 px-2 rounded-lg bg-[#0A1E4A] text-white font-bold text-sm">
                {typedCodeWithoutMapping}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-[#0A1E4A] dark:text-[#F4F6FF]">
                  Sin mapeo en el GTFS oficial
                </span>
                <span className="block text-[11px] text-slate-600 dark:text-slate-300">
                  Se puede seguir, pero no tendrá avisos en vivo por ahora.
                </span>
              </span>
              <button
                type="button"
                onClick={() => handleFollow(typedCodeWithoutMapping)}
                className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-bold bg-[#0A1E4A] text-white hover:bg-[#0A1E4A]"
                aria-label={`Seguir la línea ${typedCodeWithoutMapping} sin avisos en vivo`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Seguir</span>
              </button>
            </div>
          )}
          {trimmedQuery && candidates.length === 0 && !typedCodeWithoutMapping && (
            <p className="text-xs text-[var(--text-secondary)] px-1 py-1">
              No encontramos esa línea en el GTFS oficial de Bogotá. Revisa el código (p. ej. H27, Z8,
              B18).
            </p>
          )}
        </div>

        {/* Buses en vivo del código buscado (Jose, 2026-12-02): solo
            cuando lo escrito es un código real del catálogo. */}
        {queryCode && candidates.some((c) => c.code === queryCode) && (
          <LiveBusesForRoute routeCode={queryCode} onFollowBus={onFollowBus} />
        )}
      </div>

      {notice && (
        <p
          className="mt-3 text-xs leading-[1.6] rounded-lg px-3 py-2 bg-white dark:bg-[#050F2A]/40 text-[#0A1E4A] dark:text-[#DCE4FF] border border-[#E2E8F0] dark:border-[#071733]"
          role="status"
        >
          {notice}
        </p>
      )}

      {/* Líneas seguidas con su estado */}
      <div className="mt-4">
        <p className="text-[12px] font-bold text-[var(--text-primary)]">
          Tus líneas seguidas{followed.length > 0 ? ` (${followed.length})` : ''}
        </p>
        {followed.length === 0 ? (
          <div className="mt-2 text-center py-5 px-3 rounded-xl bg-[var(--bg-subtle)] border border-dashed border-[var(--border-subtle)] text-xs space-y-2 leading-[1.6]">
            <p className="font-bold text-[var(--text-primary)] flex items-center justify-center gap-1.5">
              <BellRing className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400]" />
              Aún no sigues ninguna línea
            </p>
            <p className="text-[var(--text-secondary)] max-w-xs mx-auto">
              Busca arriba una línea y toca «Seguir». Solo recibirás avisos de esas líneas, nada más.
            </p>
          </div>
        ) : (
          <div className="mt-2 space-y-2">
            {followed.map((line) => {
              const lineAlerts = alertByRouteCode.get(line.routeCode) ?? [];
              const hasMapping = line.routeIds.length > 0;
              return (
                <div
                  key={line.routeCode}
                  className="rounded-xl border border-[var(--border-subtle)] px-3 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectRoute?.(line.routeCode)}
                      className="shrink-0 inline-flex items-center justify-center min-w-11 h-8 px-2 rounded-lg font-bold text-sm"
                      style={busChipStyle(line.routeCode)}
                      aria-label={`Ver la línea ${line.routeCode}`}
                      title={onSelectRoute ? `Ver la línea ${line.routeCode}` : `Línea ${line.routeCode}`}
                    >
                      {line.routeCode}
                    </button>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-[var(--text-primary)]">
                        {line.routeLongName ?? `Línea ${line.routeCode}`}
                      </span>
                      <span className="block text-[11px] text-[var(--text-secondary)]">
                        {lineAlerts.length > 0
                          ? `${lineAlerts.length} aviso${lineAlerts.length > 1 ? 's' : ''} activo${lineAlerts.length > 1 ? 's' : ''}`
                          : hasMapping
                            ? 'Sin avisos'
                            : 'Sin mapeo GTFS · sin avisos en vivo'}
                      </span>
                      <FollowedLineWindow routeCode={line.routeCode} />
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUnfollow(line.routeCode)}
                      className="shrink-0 p-1.5 text-[var(--text-secondary)] hover:text-[#0A1E4A] dark:hover:text-[#FFC400] rounded"
                      aria-label={`Dejar de seguir la línea ${line.routeCode}`}
                      title="Dejar de seguir"
                    >
                      <BellOff className="w-4 h-4" />
                    </button>
                  </div>
                  {lineAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="mt-2 flex items-start gap-2 rounded-lg px-2.5 py-2 bg-white dark:bg-[#050F2A]/50 border border-[#E2E8F0] dark:border-[#FFC400]"
                      role="alert"
                    >
                      <AlertTriangle className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] shrink-0 mt-0.5" aria-hidden />
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                          {kindLabel(alert.kind)} · {alert.title}
                        </p>
                        <p className="text-[12px] leading-[1.5] text-slate-600 dark:text-slate-300">
                          {alert.body}
                        </p>
                        <p className="text-[10.5px] text-[#0A1E4A] dark:text-[#FFC400] mt-0.5">
                          {alert.source === 'en_vivo' ? 'En vivo · feed oficial' : 'Estimado'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Estado del chequeo + aviso honesto sobre el push */}
      <div className="mt-3 space-y-2 text-xs leading-[1.6] text-[var(--text-secondary)]">
        <p>
          {status
            ? status.source === 'en_vivo'
              ? `Feed oficial consultado · ${formatCheckedTime(status.checkedMs)} · avisos en vivo.`
              : status.reason === 'sin_lineas_seguidas'
                ? 'Sigue una línea para empezar a revisar el feed oficial.'
                : status.reason === 'sin_mapeo_gtfs'
                  ? 'Tus líneas no tienen mapeo en el GTFS oficial: no hay avisos en vivo que revisar.'
                  : `No se pudo consultar el feed oficial (${formatCheckedTime(status.checkedMs)}). Se reintentará en 1 min; mientras tanto, no hay avisos nuevos.`
            : 'Revisando el feed oficial…'}
        </p>
        <p>
          {pushStatus.configured
            ? `Avisos push activos. Tópicos de tus líneas: ${pushStatus.topics.join(', ') || 'ninguno todavía'}.`
            : 'Hoy los avisos son locales, solo con la app abierta. Los avisos push llegan cuando se active el envío.'}
        </p>
        {isNotificationSupported() && notifPermission !== 'granted' && (
          <button
            type="button"
            onClick={() => void handleRequestNotifications()}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold bg-[#0A1E4A] text-white hover:bg-[#0A1E4A]"
          >
            <BellRing className="w-3.5 h-3.5" />
            Activar avisos en este dispositivo
          </button>
        )}
        {isNotificationSupported() && notifPermission === 'granted' && (
          <p className="text-[#0B4FFF] dark:text-[#FFC400] font-semibold">
            Avisos en este dispositivo: activados.
          </p>
        )}
      </div>

      <p className="mt-3 text-[11px] leading-[1.6] text-[var(--text-secondary)]">
        Gracias por usar y compartir D' UNA.
      </p>
    </div>
  );
};
