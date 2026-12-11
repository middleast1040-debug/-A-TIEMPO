import React, { useEffect, useState } from 'react';

/**
 * BusCard — ficha de UN bus en vivo sobre el mapa (2026-11-25).
 *
 * Ficha presentacional: NO busca ni refresca nada por sí misma, muestra
 * los datos del bus que se tocó en el mapa (los que trae el feed
 * GTFS-Realtime vía /api/vehicles). El botón "Seguir este bus" NO
 * sigue al bus en el mapa: abre BusTracker con el bus ya cargado
 * (onFollow). Sin onFollow (p. ej. la instancia de Ciudades, donde no
 * hay BusTracker montado) el CTA se OCULTA, nunca abre nada roto.
 *
 * Honestidad: solo "EN VIVO" con dato en vivo confirmado (timestampMs
 * del feed y menos de 10 min); sin timestampMs se omite la línea de
 * frescura. Sin próxima parada ni ETA: el feed no trae tripId ni
 * sentido, así que no se pueden derivar con seguridad. El destino es
 * el route_long_name OFICIAL del GTFS; el letrero exacto del bus
 * (trip_headsign) está vacío en el GTFS oficial y NO se muestra.
 */

export interface SelectedBus {
  vehicleId: string;
  label?: string;
  routeCode: string;
  licensePlate?: string;
  routeLongName?: string;
  speedKmh?: number;
  timestampMs?: number;
  lat: number;
  lon: number;
}

interface BusCardProps {
  bus: SelectedBus;
  /** Si no se pasa, el CTA "Seguir este bus" se oculta. */
  onFollow?: (code: string) => void;
  onClose: () => void;
}

function secondsAgo(timestampMs: number, nowMs: number): string {
  const s = Math.max(0, Math.round((nowMs - timestampMs) / 1000));
  if (s < 60) return `hace ${s} s`;
  const m = Math.floor(s / 60);
  return `hace ${m} min`;
}

/** Regla del feed: un dato de más de 10 min ya no es "en vivo". */
const FRESH_MS = 10 * 60 * 1000;

export const BusCard: React.FC<BusCardProps> = ({ bus, onFollow, onClose }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Reloj local de 5 s para el "Actualizado hace X s" (como BusTracker).
  useEffect(() => {
    if (!bus.timestampMs) return;
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, [bus.timestampMs]);

  const isFresh =
    typeof bus.timestampMs === 'number' && nowMs - bus.timestampMs < FRESH_MS;
  const code = bus.label ?? bus.vehicleId;

  return (
    <div
      role="dialog"
      aria-label={`Ficha del bus ${bus.routeCode} · ${code}`}
      className="absolute left-3 right-3 bottom-14 z-20 max-h-[calc(100%-104px)] overflow-y-auto rounded-2xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] shadow-lg p-4 pt-3 motion-safe:animate-[busSheetUp_.38s_ease-out]"
    >
      {/* bottom-14 (2026-11-25, fix ficha tapa botones): la ficha queda
          POR ENCIMA de la fila de botones "Ver otros buses" /
          "Mostrar estaciones" (bottom-3, ~42 px de alto) sin taparla:
          56 px − 42 px = 14 px de aire, y los botones llevan z-30.
          max-h calc(100% − 104 px) (2026-11-25, fix ficha tapa el
          distintivo superior en Ciudades): la ficha nunca llega al
          distintivo ("Mapa local", top-3, su borde
          inferior queda a ~37,5 px del borde superior del mapa).
          Tope medido en vivo (390×844, B907 Z10-7367 / H27, nombre
          corto 185,5 px sin CTA y 241,5 px con CTA; nombre largo GTFS
          P85 217,5 px sin CTA): con 104 px reservados (56 px abajo +
          48 px arriba) el borde superior de la ficha queda a 48 px y
          deja ~10,5 px de aire sobre el distintivo en el mapa de
          320 px (Ciudades, tope 218 px) y en el de 360 px (home, tope
          258 px, donde la ficha de 241,5 px sigue sin scroll). Si el
          nombre es aún más largo, la ficha recorta con scroll interno
          (overflow-y-auto): todos los campos y "Seguir este bus"
          siguen alcanzables. */}
      <style>{`@keyframes busSheetUp { from { transform: translateY(12px); opacity: 0; } to { transform: translateY(0); opacity: 1; } } @media (prefers-reduced-motion: reduce) { .motion-safe\\:animate-\\[busSheetUp_\\.38s_ease-out\\] { animation: none; } }`}</style>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar ficha"
        className="absolute top-2 right-2 w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer text-base leading-none"
      >
        ✕
      </button>

      <p className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white pr-10">
        Bus {bus.routeCode} · {code}
      </p>

      {isFresh && bus.timestampMs !== undefined && (
        <p className="flex items-center gap-2 mt-1 flex-wrap">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-[#050F2A]/60 text-[#0B4FFF] dark:text-[#FFC400] font-bold text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0B4FFF] animate-pulse" />
            EN VIVO
          </span>
          <span className="text-xs duna-muted">
            Actualizado {secondsAgo(bus.timestampMs, nowMs)}
          </span>
        </p>
      )}

      <dl className="text-xs space-y-1 mt-2">
        <div className="flex gap-2">
          <dt className="duna-muted w-20 shrink-0">Ruta</dt>
          <dd className="font-semibold text-slate-900 dark:text-white">
            {bus.routeCode}
            {bus.routeLongName ? ` · ${bus.routeLongName}` : ''}
          </dd>
        </div>
        {bus.licensePlate && (
          <div className="flex gap-2">
            <dt className="duna-muted w-20 shrink-0">Placa</dt>
            <dd className="font-semibold text-slate-900 dark:text-white">{bus.licensePlate}</dd>
          </div>
        )}
        {bus.routeLongName && (
          <div className="flex gap-2">
            <dt className="duna-muted w-20 shrink-0">Destino</dt>
            <dd className="text-slate-900 dark:text-white">
              {bus.routeLongName}
              <span className="duna-muted"> (oficial GTFS)</span>
            </dd>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="duna-muted w-20 shrink-0">Velocidad</dt>
          <dd className="font-semibold text-slate-900 dark:text-white">
            {bus.speedKmh !== undefined ? `${Math.round(bus.speedKmh)} km/h` : 'Sin dato'}
          </dd>
        </div>
      </dl>

      {onFollow && (
        <button
          type="button"
          onClick={() => onFollow(code)}
          className="w-full mt-3 bg-[#FFC400] text-[#0A1E4A] rounded-xl font-bold py-3 text-sm cursor-pointer"
        >
          Seguir este bus
        </button>
      )}

      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-2">
        Datos en vivo de TransMilenio (GTFS-Realtime).
      </p>
    </div>
  );
};
