import React, { useEffect, useState } from 'react';
import {
  getLastBusStatus,
  getLastDeparture,
  loadLastDepartures,
  type LastBusStatus,
} from '../services/lastDepartureService';

/**
 * D' UNA — FUNCIÓN 2: aviso de último bus del día (2026-11-23).
 *
 * Renderiza SOLO si hay datos oficiales (última salida GTFS) y el estado
 * lo exige: píldora amarilla "Último bus hoy · {hora}" cuando la próxima
 * salida estimada es la última, o texto discreto "Ya salió el último bus
 * de hoy" cuando ya pasó. En 'normal' o 'sin_datos' no renderiza nada
 * (silencio, nunca se inventa un horario).
 *
 * Amarillo sólido #FFC400 al 100 % (regla vigente: el mismo en día y
 * noche, sin opacidades ni brillos); texto oscuro #1A1400. Quicksand
 * heredada de la app.
 */

interface LastBusBadgeProps {
  routeCode: string;
  /** Próxima salida ESTIMADA por frecuencia (targetBusArrivalMs). */
  nextDepartureMs: number;
  /** Frecuencia teórica de la ruta en minutos (10 si no se pasa). */
  headwayMinutes?: number;
  /** Hora "ahora" en ms; por defecto Date.now(). Se pasa en pruebas. */
  nowMs?: number;
  /** 'pill' (favoritas) o 'banner' (a lo ancho, bajo el tablero). */
  variant?: 'pill' | 'banner';
}

export const LastBusBadge: React.FC<LastBusBadgeProps> = ({
  routeCode,
  nextDepartureMs,
  headwayMinutes = 10,
  nowMs,
  variant = 'pill',
}) => {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    loadLastDepartures()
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

  const now = nowMs ?? Date.now();
  const status: LastBusStatus = getLastBusStatus(routeCode, nextDepartureMs, now, headwayMinutes);

  if (status === 'es_ultimo') {
    const last = getLastDeparture(routeCode, now);
    const label = last?.label ? (<> · <span className="whitespace-nowrap">{last.label}</span></>) : null;
    if (variant === 'banner') {
      return (
        <div className="w-full">
          <span className="flex w-full items-center justify-center rounded-xl bg-[#FFC400] px-3 py-2 text-xs font-bold text-[#1A1400]">
            Último bus hoy{label}
          </span>
        </div>
      );
    }
    return (
      <div className="mt-1">
        <span className="inline-flex items-center rounded-full bg-[#FFC400] px-2 py-0.5 text-[11px] font-bold leading-snug text-[#1A1400]">
          Último bus hoy{label}
        </span>
      </div>
    );
  }

  if (status === 'ya_paso') {
    if (variant === 'banner') {
      return (
        <div className="w-full">
          <span className="flex w-full items-center justify-center rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Ya salió el último bus de hoy
          </span>
        </div>
      );
    }
    return (
      <div className="mt-1">
        <span className="text-[11px] font-semibold leading-snug text-slate-500 dark:text-slate-400">
          Ya salió el último bus de hoy
        </span>
      </div>
    );
  }

  return null;
};
