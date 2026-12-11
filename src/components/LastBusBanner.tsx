import React from 'react';
import { LastBusBadge } from './LastBusBadge';

/**
 * D' UNA — FUNCIÓN 2: banner de último bus del día (2026-11-23).
 *
 * Contenedor discreto a lo ancho para montar BAJO el tablero (lo monta
 * otro agente en App.tsx; este archivo NO se monta solo). Reutiliza
 * LastBusBadge en variante 'banner': píldora amarilla "Último bus hoy ·
 * {hora}" o texto "Ya salió el último bus de hoy". En 'normal' o
 * 'sin_datos' no renderiza nada (y este envoltorio no deja espacio
 * vacío: no tiene márgenes propios, el montaje pone el espaciado).
 */

interface LastBusBannerProps {
  routeCode: string;
  /** Próxima salida ESTIMADA por frecuencia (targetBusArrivalMs). */
  nextDepartureMs: number;
  /** Frecuencia teórica de la ruta en minutos (10 si no se pasa). */
  headwayMinutes?: number;
  /** Hora "ahora" en ms; por defecto Date.now(). Se pasa en pruebas. */
  nowMs?: number;
}

export const LastBusBanner: React.FC<LastBusBannerProps> = (props) => {
  return (
    <div>
      <LastBusBadge {...props} variant="banner" />
    </div>
  );
};
