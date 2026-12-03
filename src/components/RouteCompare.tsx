import React, { useMemo, useState } from 'react';
import { Route } from '../types/transit';
import { calculateDeparture } from '../utils/transitCalculator';
import { FlapBoard } from './FlapBoard';

/**
 * Comparar rutas (D' UNA): dos rutas lado a lado desde el mismo
 * origen, cada una con su tablero split-flap. Tiempos estimados,
 * salvo que el servicio en vivo confirme un vehículo real.
 */

interface RouteCompareProps {
  routes: Route[];
  currentRouteId: string;
  originStop: string;
  destinationStop: string;
  walkingMinutes: number;
  bufferMinutes: number;
  currentTimeMs: number;
  onSelectRoute: (routeId: string) => void;
}

export const RouteCompare: React.FC<RouteCompareProps> = ({
  routes,
  currentRouteId,
  originStop,
  destinationStop,
  walkingMinutes,
  bufferMinutes,
  currentTimeMs,
  onSelectRoute,
}) => {
  const currentRoute = routes.find((r) => r.id === currentRouteId) || routes[0];
  const [otherId, setOtherId] = useState<string>(() => {
    const other = routes.find((r) => r.id !== currentRouteId);
    return other ? other.id : currentRouteId;
  });
  // Si cambia la ciudad, el id guardado puede quedar obsoleto: se
  // resuelve siempre a una ruta válida distinta de la actual.
  const effectiveOtherId =
    routes.some((r) => r.id === otherId) && otherId !== currentRouteId
      ? otherId
      : (routes.find((r) => r.id !== currentRouteId)?.id ?? currentRouteId);
  const otherRoute = routes.find((r) => r.id === effectiveOtherId) || currentRoute;

  const calcA = useMemo(
    () =>
      currentRoute
        ? calculateDeparture(currentRoute, originStop, walkingMinutes, bufferMinutes, currentTimeMs)
        : null,
    [currentRoute, originStop, walkingMinutes, bufferMinutes, currentTimeMs],
  );
  const calcB = useMemo(
    () =>
      otherRoute
        ? calculateDeparture(otherRoute, originStop, walkingMinutes, bufferMinutes, currentTimeMs)
        : null,
    [otherRoute, originStop, walkingMinutes, bufferMinutes, currentTimeMs],
  );

  if (!currentRoute || routes.length < 2) {
    return (
      <p className="text-xs duna-muted">
        Necesitas al menos 2 rutas en esta ciudad para comparar.
      </p>
    );
  }

  const card = (route: Route, calc: ReturnType<typeof calculateDeparture> | null, isCurrent: boolean, onPick?: () => void) => (
    <div className="duna-card p-3 flex-1 min-w-0">
      <div className="flex items-center gap-2">
        <span
          className="text-xs font-bold px-2 py-0.5 rounded text-white shrink-0"
          style={{ backgroundColor: route.accentColor, fontFamily: "'Quicksand', sans-serif" }}
        >
          {route.code}
        </span>
        <span className="font-bold text-xs truncate">{route.name}</span>
      </div>
      <p className="mt-1 text-[11px] duna-muted truncate">hacia {destinationStop}</p>
      {calc && (
        <div className="mt-2">
          <FlapBoard totalSecondsRemaining={calc.totalSecondsRemaining} size="sm" showWord={false} />
        </div>
      )}
      {onPick && !isCurrent && (
        <button
          type="button"
          onClick={onPick}
          className="mt-2 text-xs font-semibold text-[#0A1E4A] dark:text-[#FFC400] hover:underline"
        >
          Usar esta ruta
        </button>
      )}
    </div>
  );

  return (
    <div className="w-full">
      <label className="text-xs duna-muted flex items-center gap-2">
        Comparar con
        <select
          value={effectiveOtherId}
          onChange={(e) => setOtherId(e.target.value)}
          className="text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 bg-white dark:bg-[#050F2A]"
          aria-label="Segunda ruta a comparar"
        >
          {routes
            .filter((r) => r.id !== currentRouteId)
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} · {r.name}
              </option>
            ))}
        </select>
      </label>
      <div className="mt-2 flex gap-2">
        {card(currentRoute, calcA, true)}
        {card(otherRoute, calcB, false, () => onSelectRoute(otherRoute.id))}
      </div>
    </div>
  );
};

export default RouteCompare;
