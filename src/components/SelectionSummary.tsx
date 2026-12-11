import React, { useEffect, useState } from 'react';
import { MapPin, Route as RouteIcon } from 'lucide-react';
import { searchOfficialStops } from '../services/officialStopsService';
import { getRoutesForStop } from '../services/nearbyService';
import { busChipStyle } from '../utils/busColor';
import type { TransitType } from '../types/transit';

/**
 * Resumen de la selección (Jose, 2026-12-01): al elegir destino en
 * «¿Adónde vas?» se muestra, bajo el buscador, el código del bus, las
 * rutas que pasan por la parada, la parada y la estación/destino.
 *
 * Las rutas vienen del catálogo oficial (gtfs-stop-routes.json vía
 * getRoutesForStop): la parada de origen se resuelve por nombre exacto
 * en los 8.171 paraderos oficiales. Si no se resuelve (lugar de
 * Nominatim, otra ciudad), se muestra solo el código de la ruta
 * elegida — nunca se inventan rutas.
 */

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Etiqueta honesta del lugar: estación/portal o parada, por su nombre. */
const kindLabel = (name: string) =>
  /^estaci[oó]n/i.test(name)
    ? 'Estación'
    : /^portal/i.test(name)
      ? 'Portal'
      : /^terminal/i.test(name)
        ? 'Terminal'
        : 'Parada';

interface SelectionSummaryProps {
  originStop: string;
  destinationStop: string;
  routeCode: string;
  routeName: string;
  /** Tipo de la ruta elegida, para el chip en el color de su bus. */
  routeType?: TransitType;
  /** Opcional: abrir el planeador con este origen y destino. */
  onPlanTrip?: () => void;
}

export const SelectionSummary: React.FC<SelectionSummaryProps> = ({
  originStop,
  destinationStop,
  routeCode,
  routeName,
  routeType,
  onPlanTrip,
}) => {
  const [routeCodes, setRouteCodes] = useState<string[] | null>(null);
  /** Rutas que pasan por el DESTINO (Jose, 2026-12-02): al escribir un
   *  destino también se muestran sus rutas, no solo las del origen. */
  const [destinationRouteCodes, setDestinationRouteCodes] = useState<string[] | null>(null);

  useEffect(() => {
    let alive = true;
    setRouteCodes(null);
    (async () => {
      try {
        const stops = await searchOfficialStops(originStop, 5);
        const match =
          stops.find((s) => normalize(s.name) === normalize(originStop)) ?? stops[0];
        if (!match) {
          if (alive) setRouteCodes([]);
          return;
        }
        const codes = await getRoutesForStop(match.code);
        if (alive) setRouteCodes(codes);
      } catch {
        if (alive) setRouteCodes([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [originStop]);

  useEffect(() => {
    let alive = true;
    setDestinationRouteCodes(null);
    (async () => {
      try {
        const stops = await searchOfficialStops(destinationStop, 5);
        const match =
          stops.find((s) => normalize(s.name) === normalize(destinationStop)) ?? stops[0];
        if (!match) {
          if (alive) setDestinationRouteCodes([]);
          return;
        }
        const codes = await getRoutesForStop(match.code);
        if (alive) setDestinationRouteCodes(codes);
      } catch {
        if (alive) setDestinationRouteCodes([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [destinationStop]);

  const codes =
    routeCodes && routeCodes.length > 0
      ? routeCodes.includes(routeCode)
        ? routeCodes
        : [routeCode, ...routeCodes]
      : [routeCode];
  const shown = codes.slice(0, 5);
  const extra = codes.length - shown.length;
  const destShown = (destinationRouteCodes ?? []).slice(0, 5);
  const destExtra = (destinationRouteCodes ?? []).length - destShown.length;

  return (
    <section
      aria-label="Selección: código, rutas, parada y estación"
      className="mt-3 rounded-[20px] bg-white dark:bg-[#0E2150] shadow-[0_8px_22px_rgba(10,30,74,0.08)] dark:shadow-[0_10px_24px_rgba(0,0,0,0.35)] px-4 py-3.5"
    >
      <div className="flex items-center gap-2">
        <span
          className="inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-[13px] font-bold"
          style={busChipStyle(routeCode, routeType ? { code: routeCode, type: routeType } : undefined)}
        >
          {routeCode}
        </span>
        <span className="text-sm font-bold text-[#0A1E4A] dark:text-white truncate">
          {routeName}
        </span>
      </div>
      <dl className="mt-2 space-y-1 text-xs">
        <div className="flex items-baseline gap-2">
          <dt className="shrink-0 w-20 font-bold uppercase tracking-wide text-[10px] text-[#0A1E4A]/70 dark:text-white/75">
            Rutas
          </dt>
          <dd className="min-w-0 font-semibold text-[#0A1E4A] dark:text-white">
            {shown.join(' · ')}
            {extra > 0 ? ` · +${extra}` : ''}
          </dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="shrink-0 w-20 font-bold uppercase tracking-wide text-[10px] text-[#0A1E4A]/70 dark:text-white/75">
            {kindLabel(originStop)}
          </dt>
          <dd className="min-w-0 flex items-center gap-1 font-semibold text-[#0A1E4A] dark:text-white">
            <MapPin className="w-3 h-3 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
            <span className="truncate">{originStop}</span>
          </dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="shrink-0 w-20 font-bold uppercase tracking-wide text-[10px] text-[#0A1E4A]/70 dark:text-white/75">
            {kindLabel(destinationStop) === 'Parada' ? 'Destino' : kindLabel(destinationStop)}
          </dt>
          <dd className="min-w-0 flex items-center gap-1 font-semibold text-[#0A1E4A] dark:text-white">
            <RouteIcon className="w-3 h-3 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
            <span className="truncate">{destinationStop}</span>
          </dd>
        </div>
        {destShown.length > 0 && (
          <div className="flex items-baseline gap-2">
            <dt className="shrink-0 w-20 font-bold uppercase tracking-wide text-[10px] text-[#0A1E4A]/70 dark:text-white/75">
              En destino
            </dt>
            <dd className="min-w-0 font-semibold text-[#0A1E4A] dark:text-white">
              {destShown.join(' · ')}
              {destExtra > 0 ? ` · +${destExtra}` : ''}
            </dd>
          </div>
        )}
      </dl>
      {onPlanTrip && (
        <button
          type="button"
          onClick={onPlanTrip}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-center bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#0A1E4A] active:scale-[0.99] transition-transform"
        >
          <RouteIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="leading-tight">
            <span className="block text-[13.5px] font-bold">Ver opciones de viaje</span>
            <span className="block text-[11.5px] font-semibold opacity-80">Con transbordos y caminata</span>
          </span>
        </button>
      )}
    </section>
  );
};
