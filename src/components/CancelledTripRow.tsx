/**
 * D' UNA — Fila de viaje cancelado.
 *
 * Muestra un viaje CANCELADO según el feed oficial GTFS-Realtime
 * (tripupdates.pb, trip.schedule_relationship = CANCELED). La ruta va
 * tachada y la etiqueta "Cancelado" es bien visible: un viaje cancelado
 * no va a salir, y eso se dice claro.
 *
 * Pensada para reutilizarse en el tablero (FlapBoard), en favoritas
 * (FavoritesList) y en la búsqueda: recibe un CancelledTrip ya cargado
 * del servicio serviceAlertsService y no descarga nada por su cuenta.
 *
 * Identidad vigente: azul rey (#0B4FFF) + amarillo (#FFC400) solo como
 * acento, Quicksand, día blanco / noche verde-negro profundo (#050F2A).
 * El rojo de la etiqueta "Cancelado" es color de estado (como el YA del
 * tablero), no un cambio de identidad.
 *
 * Uso:
 *   <CancelledTripList trips={cancelledTrips} />
 *   — o fila a fila: <CancelledTripRow trip={trip} onSelect={...} />
 */

import React from 'react';
import type { CancelledTrip } from '../services/serviceAlertsService';

/** "06:26:30" -> "6:26 a. m." (hora de Bogotá, como el resto de la app). */
export function formatCancelledStartTime(startTime: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(startTime.trim());
  if (!m) return startTime;
  let hour = Number(m[1]);
  const minute = m[2];
  const suffix = hour >= 12 ? 'p. m.' : 'a. m.';
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${minute} ${suffix}`;
}

export interface CancelledTripRowProps {
  /** Viaje cancelado del feed oficial (nunca inventado). */
  trip: CancelledTrip;
  /** Al tocar la fila (opcional): p. ej. ver alternativas de la ruta. */
  onSelect?: (trip: CancelledTrip) => void;
  className?: string;
}

export const CancelledTripRow: React.FC<CancelledTripRowProps> = ({
  trip,
  onSelect,
  className,
}) => {
  const label = trip.routeCode ?? trip.routeId;
  const inner = (
    <>
      <span
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#0B4FFF]/10 text-[13px] font-bold text-[#0B4FFF] dark:bg-[#FFC400] dark:text-[#071733]"
      >
        {label.slice(0, 3)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-bold text-[#0A1E4A] line-through decoration-2 dark:text-[#F4F6FF]">
            {label}
          </span>
          <span className="rounded-full bg-[#0A1E4A] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
            Cancelado
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[13px] font-medium text-[#0A1E4A]/70 dark:text-[#F4F6FF]/70">
          {trip.routeLongName ? `${trip.routeLongName} · ` : ''}
          Salía a las {formatCancelledStartTime(trip.startTime)}
        </span>
        <span className="mt-0.5 block text-[11px] font-semibold text-[#0A1E4A]/50 dark:text-[#F4F6FF]/50">
          Este viaje no saldrá · Dato oficial de TransMilenio
        </span>
      </span>
      {onSelect && (
        <span
          aria-hidden="true"
          className="shrink-0 text-[16px] font-bold text-[#0B4FFF] dark:text-[#FFC400]"
        >
          ›
        </span>
      )}
    </>
  );

  const sharedClass = `flex w-full items-center gap-3 rounded-[16px] border border-[#0B4FFF]/20 bg-white px-3 py-2.5 text-left shadow-[var(--card-shadow)] dark:border-[#FFC400] dark:bg-[#050F2A] ${
    className ?? ''
  }`;

  if (onSelect) {
    return (
      <button
        type="button"
        onClick={() => onSelect(trip)}
        aria-label={`Viaje ${label} cancelado, salía a las ${formatCancelledStartTime(
          trip.startTime,
        )}`}
        className={sharedClass}
        style={{ fontFamily: "'Quicksand', sans-serif" }}
      >
        {inner}
      </button>
    );
  }
  return (
    <div
      className={sharedClass}
      style={{ fontFamily: "'Quicksand', sans-serif" }}
    >
      {inner}
    </div>
  );
};

export interface CancelledTripListProps {
  /** Viajes cancelados de hoy (del feed oficial). Vacío = no muestra nada. */
  trips: CancelledTrip[];
  onSelectTrip?: (trip: CancelledTrip) => void;
  className?: string;
}

export const CancelledTripList: React.FC<CancelledTripListProps> = ({
  trips,
  onSelectTrip,
  className,
}) => {
  if (trips.length === 0) return null;
  return (
    <div
      className={`flex flex-col gap-2 ${className ?? ''}`}
      style={{ fontFamily: "'Quicksand', sans-serif" }}
      role="list"
      aria-label="Viajes cancelados"
    >
      {trips.map((trip) => (
        <CancelledTripRow
          key={trip.tripId}
          trip={trip}
          onSelect={onSelectTrip}
        />
      ))}
    </div>
  );
};
