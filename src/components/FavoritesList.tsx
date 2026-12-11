import React, { useEffect, useState } from 'react';
import { Route, FavoriteDestination, DepartureCalculation } from '../types/transit';
import { calculateDeparture } from '../utils/transitCalculator';
import { Footprints, Trash2, MapPin, Plus } from 'lucide-react';
import type { LiveSource } from '../services/liveTransitService';
import { busChipStyle } from '../utils/busColor';
/* FUNCIÓN 2 — Último bus del día (2026-11-23): aviso por favorita. */
import { LastBusBadge } from './LastBusBadge';
import { loadLastDepartures } from '../services/lastDepartureService';
import {
  getOperationWindow,
  loadFirstDepartures,
} from '../services/firstDepartureService';

/**
 * Ventana de operación de hoy de una favorita (2026-11-25): una línea
 * pequeña y discreta "Opera hoy de 4:00 a. m. a 11:00 p. m." bajo el
 * aviso de último bus (primera y última salida OFICIAL GTFS). Mismo
 * patrón de carga que LastBusBadge: sin datos para la ruta/día no
 * renderiza nada (silencio). No duplica el LastBusBadge: el emblema
 * solo aparece cerca del último bus; esta línea muestra el rango
 * completo, incluida la primera salida, que el emblema no muestra.
 */
const FavoriteWindowLine: React.FC<{ routeCode: string; nowMs: number }> = ({
  routeCode,
  nowMs,
}) => {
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
  const window = getOperationWindow(routeCode, nowMs);
  if (!window) return null;
  return (
    <span className="mt-0.5 block text-[11px] font-semibold leading-snug text-slate-500 dark:text-slate-400">
      Opera hoy de <span className="whitespace-nowrap">{window.first.label}</span> a{' '}
      <span className="whitespace-nowrap">{window.last.label}</span>
    </span>
  );
};

interface FavoritesListProps {
  favorites: FavoriteDestination[];
  routes: Route[];
  currentTimeMs: number;
  onSelectFavorite: (fav: FavoriteDestination) => void;
  onRemoveFavorite: (id: string) => void;
  onAddCurrentAsFavorite: () => void;
  /**
   * Origen de los tiempos (Fase 1): 'en_vivo' SOLO si liveTransitService
   * confirmó posiciones reales. Por defecto 'estimado' (sin distintivo).
   */
  liveSource?: LiveSource;
  /** Ruta seleccionada ahora (para marcar la tarjeta elegida). */
  selectedRouteId?: string;
  selectedDestinationStop?: string;
  /**
   * Cálculo del tablero principal (App): cuando una favorita describe
   * LA MISMA salida que el tablero (misma ruta y misma parada), la
   * fila usa este cálculo en vez de recalcular con sus propios
   * parámetros, para que los minutos coincidan exactamente con el
   * tablero (Jose, 17:28 -05).
   */
  boardCalculation?: DepartureCalculation | null;
}

export const FavoritesList: React.FC<FavoritesListProps> = ({
  favorites,
  routes,
  currentTimeMs,
  onSelectFavorite,
  onRemoveFavorite,
  onAddCurrentAsFavorite,
  liveSource = 'estimado',
  selectedRouteId,
  selectedDestinationStop,
  boardCalculation = null,
}) => {
  return (
    <div className="text-left">
      <div className="flex items-center justify-between gap-2">
        {/* La píldora "En vivo" (solo con datos en vivo) va dentro del
            título: con nowrap y shrink-0 no se parte en "En / vivo"
            cuando el título ocupa dos líneas. */}
        <h3 className="section-label fav-head" style={{ marginBottom: 0, minWidth: 0, flex: '1 1 auto' }}>
          Favoritos — Rutas guardadas
          {liveSource === 'en_vivo' && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-[#050F2A]/60 text-[#0B4FFF] dark:text-[#FFC400] font-bold text-[10px] normal-case tracking-normal whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0B4FFF] animate-pulse" />
              En vivo
            </span>
          )}
        </h3>
        <button type="button" onClick={onAddCurrentAsFavorite} className="text-[12.5px] font-bold leading-none text-[#0A1E4A] dark:text-[#FFC400] hover:underline flex items-center gap-1 shrink-0">
          <Plus className="w-3 h-3" />
          <span>Guardar</span>
        </button>
      </div>

      {/* Empty State */}
      {favorites.length === 0 ? (
        <div className="mt-3 text-center py-5 px-3 rounded-xl bg-[var(--bg-subtle)] border border-dashed border-[var(--border-subtle)] text-xs space-y-2 leading-[1.6]">
          <p className="font-bold text-[var(--text-primary)]">Sin rutas guardadas</p>
          <p className="text-[var(--text-secondary)] max-w-xs mx-auto">
            Guarda tus recorridos diarios para consultar tu salida en un toque.
          </p>
        </div>
      ) : (
        /* Tarjetas de favoritas (muestra): tile 64×44, punto de color
           por ruta, destino y hora grande. */
        <div className="fav-list mt-2">
          {favorites.map((fav) => {
            const route = routes.find((r) => r.id === fav.routeId);
            if (!route) return null;

            // Misma salida que el tablero → mismo cálculo (minutos
            // idénticos); si no, su propio cálculo con currentTimeMs.
            // Los nombres de parada no siempre coinciden al pie de la
            // letra ("Calle 100" en la favorita, "Estación Calle 100"
            // en el tablero): se comparan normalizados, sin el
            // prefijo "Estación " y sin mayúsculas. Solo afecta a la
            // comparación, nunca al texto que se muestra.
            const normStop = (s: string) =>
              s.trim().toLowerCase().replace(/^estaci[oó]n\s+/, '');
            const isBoardDeparture =
              !!boardCalculation &&
              boardCalculation.route.id === fav.routeId &&
              normStop(boardCalculation.stopName) === normStop(fav.stopName);
            const calc: DepartureCalculation | null = isBoardDeparture
              ? boardCalculation!
              : calculateDeparture(
                  route,
                  fav.stopName,
                  fav.walkingMinutes,
                  fav.bufferMinutes,
                  currentTimeMs
                );

            // HONESTIDAD — último bus (2026-11-23): calculateDeparture
            // devuelve null cuando ya pasó el último bus oficial de la
            // ruta. En ese caso NO se cuenta hacia una salida fantasma:
            // el hueco de la hora muestra el mismo texto del banner
            // ("Ya salió el último bus de hoy") y el emblema no se
            // monta, para no duplicar el mensaje en la misma fila.
            const showYa = calc !== null && calc.totalSecondsRemaining <= 0;
            const mins = calc === null ? 0 : Math.max(0, Math.floor(calc.totalSecondsRemaining / 60));
            const isUrg = calc !== null && !showYa && calc.totalSecondsRemaining <= 120;
            const isSelected =
              selectedRouteId === fav.routeId &&
              (!selectedDestinationStop ||
                selectedDestinationStop === (fav.destinationStop ?? fav.customTitle));

            return (
              <div
                key={fav.id}
                onClick={() => onSelectFavorite(fav)}
                className={`fav-row ${isSelected ? 'selected' : ''}`}
              >
                {/* Chip en el color de su bus (premium 2026-12-08). */}
                <span className="fav-tile" style={busChipStyle(route.code, route)}>
                  <span className="g">{route.code}</span>
                </span>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="fav-dot" />
                    <span className="fav-dest truncate">
                      {fav.customTitle || route.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-1.5 min-w-0 text-xs leading-[1.5] text-slate-500 dark:text-slate-400">
                    <MapPin className="w-3 h-3 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                    <span className="text-[12px] leading-snug">{fav.stopName}</span>
                    <span className="shrink-0 inline-flex items-center gap-1 text-[12px]">
                      <Footprints className="w-3 h-3 text-[#0A1E4A] dark:text-[#FFC400]" />
                      {fav.walkingMinutes} min
                    </span>
                  </div>
                  {/* FUNCIÓN 2 — Último bus del día (2026-11-23): aviso por
                      favorita con la última salida oficial GTFS. La
                      próxima salida es la calculada (misma que el tablero
                      cuando coinciden); sin próxima salida o sin datos
                      oficiales, el emblema no muestra nada. */}
                  {calc && (
                    <LastBusBadge
                      routeCode={route.code}
                      nextDepartureMs={calc.targetBusArrivalMs}
                      headwayMinutes={route.headwayMinutes}
                      nowMs={currentTimeMs}
                    />
                  )}
                  {/* Ventana de operación de hoy (2026-11-25): primera y
                      última salida oficial GTFS de la ruta. Línea
                      discreta bajo el emblema; sin datos no muestra nada. */}
                  <FavoriteWindowLine routeCode={route.code} nowMs={currentTimeMs} />
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {calc === null ? (
                    <span className="text-[11px] font-semibold leading-snug text-slate-500 dark:text-slate-400 text-right max-w-[120px]">
                      Ya salió el último bus de hoy
                    </span>
                  ) : showYa ? (
                    <span className="fav-time">
                      {/* YA en amarillo vivo #FFC400, en píldora con
                          texto oscuro — como la muestra azul-2; misma
                          salida que el tablero = mismo cálculo, así
                          que coinciden en cuenta y estado. */}
                      <span className="ya-text">YA</span>
                    </span>
                  ) : (
                    <span className={`fav-time ${isUrg ? 'urg' : mins > 20 ? 'far' : ''}`}>
                      {calc.totalSecondsRemaining < 60 ? (
                        <>
                          <span className="min">En</span>
                          <span className="num">{calc.totalSecondsRemaining}</span>
                          <span className="min">seg</span>
                        </>
                      ) : (
                        <>
                          <span className="min">En</span>
                          <span className="num">{mins}</span>
                          <span className="min">min</span>
                        </>
                      )}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveFavorite(fav.id);
                    }}
                    className="p-1 text-[var(--text-secondary)] hover:text-[#0A1E4A] dark:hover:text-[#FFC400] rounded transition cursor-pointer"
                    title="Eliminar favorito"
                    aria-label={`Eliminar favorito ${route.code} a ${fav.customTitle || route.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
