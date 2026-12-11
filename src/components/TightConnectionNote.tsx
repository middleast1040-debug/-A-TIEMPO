import React from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  formatTightConnection,
  getTightConnectionGapMs,
  isTightConnection,
} from '../services/lastDepartureService';

/**
 * D' UNA — FUNCIÓN 2: nota de conexión ajustada (2026-11-23).
 *
 * Si el hueco entre la llegada de un tramo y la salida del siguiente es
 * de 0 a menos de 5 minutos, muestra "Conexión justa: {N} min para
 * cambiar" en una píldora amarilla discreta con icono de aviso. Si el
 * hueco es de 5 min o más, es cero o negativo (conexión perdida) o las
 * horas no son válidas, no renderiza nada.
 *
 * Amarillo sólido #FFC400 al 100 % (regla vigente: el mismo en día y
 * noche, sin opacidades ni brillos); texto oscuro #1A1400.
 */

interface TightConnectionNoteProps {
  /** Hora estimada de llegada del tramo anterior, en ms. */
  arrivalMs: number;
  /** Hora estimada de salida del tramo siguiente, en ms. */
  nextDepartureMs: number;
}

export const TightConnectionNote: React.FC<TightConnectionNoteProps> = ({
  arrivalMs,
  nextDepartureMs,
}) => {
  const gapMs = getTightConnectionGapMs(arrivalMs, nextDepartureMs);
  if (!isTightConnection(gapMs)) return null;
  return (
    <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#FFC400] px-2 py-1 text-[11px] font-bold leading-none text-[#1A1400]">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {formatTightConnection(gapMs as number)}
    </p>
  );
};
