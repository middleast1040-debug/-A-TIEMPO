/**
 * D' UNA — Banner de aviso oficial de TransMilenio.
 *
 * Muestra el texto OFICIAL de una ServiceAlert del feed GTFS-Realtime
 * (alerts.pb), tal cual viene del feed, citado como "Aviso oficial de
 * TransMilenio". Nunca inventa texto: si no hay alerta vigente, no se
 * muestra nada.
 *
 * Identidad vigente: azul rey (#0B4FFF) + amarillo (#FFC400) solo como
 * acento, Quicksand, día blanco / noche verde-negro profundo (#050F2A).
 *
 * Uso:
 *   <ServiceAlertsForRoute routeCode="H27" />
 *   — descarga las alertas vigentes de esa ruta (caché 60 s en el
 *   servicio), las muestra una a una y se refresca solo cada 60 s.
 *   Si no hay alertas vigentes o el feed falla, no muestra nada (sin
 *   mensajes inventados ni avisos de error al usuario).
 *
 *   <ServiceAlertBanner alert={alert} onClose={...} />
 *   — presentación de una sola alerta ya cargada.
 */

import React, { useEffect, useState } from 'react';
import {
  getAlertsForRoute,
  type ServiceAlert,
} from '../services/serviceAlertsService';

export interface ServiceAlertBannerProps {
  /** Alerta oficial ya decodificada (texto del feed, sin inventar). */
  alert: ServiceAlert;
  /** Cerrar el banner (opcional). */
  onClose?: () => void;
  className?: string;
}

export const ServiceAlertBanner: React.FC<ServiceAlertBannerProps> = ({
  alert,
  onClose,
  className,
}) => {
  return (
    <div
      role="alert"
      className={`rounded-[16px] border border-[#0A1E4A]/30 bg-[#0A1E4A] px-4 py-3 text-white shadow-[var(--card-shadow)] dark:border-[#FFC400] dark:bg-[#050F2A] dark:text-[#F4F6FF] ${
        className ?? ''
      }`}
      style={{ fontFamily: "'Quicksand', sans-serif" }}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FFC400] text-[15px] font-bold leading-none text-[#050F2A]"
        >
          !
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#FFC400]">
            Aviso oficial de TransMilenio
            {alert.effectLabel ? ` · ${alert.effectLabel}` : ''}
          </p>
          {alert.headerText && (
            <p className="mt-1 text-[15px] font-bold leading-snug">
              {alert.headerText}
            </p>
          )}
          <p className="mt-0.5 text-[13px] font-medium leading-snug text-white/90 dark:text-[#F4F6FF]/90">
            {alert.displayText}
          </p>
          {alert.routeCodes.length > 0 && (
            <p className="mt-1.5 text-[11px] font-semibold text-[#FFC400]">
              Afecta a: {alert.routeCodes.join(' · ')}
            </p>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar aviso"
            className="shrink-0 rounded-full px-2 py-0.5 text-[16px] font-bold leading-none text-white/80 hover:bg-white/10 hover:text-white dark:text-[#F4F6FF]/80"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
};

export interface ServiceAlertsForRouteProps {
  /** Código legible de la ruta, p. ej. "H27". */
  routeCode: string;
  className?: string;
}

/**
 * Banner de ruta: carga las alertas VIGENTES de la ruta y las muestra.
 * Silencioso por diseño: sin alertas vigentes o con el feed caído, no
 * renderiza nada (la app nunca muestra un aviso que no viene del feed).
 */
export const ServiceAlertsForRoute: React.FC<ServiceAlertsForRouteProps> = ({
  routeCode,
  className,
}) => {
  const [alerts, setAlerts] = useState<ServiceAlert[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const result = await getAlertsForRoute(routeCode);
      if (cancelled) return;
      // Solo vigentes (el servicio ya filtra) y solo del feed oficial.
      setAlerts(result.error ? [] : result.alerts);
    };
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [routeCode]);

  const visible = alerts.filter((a) => !dismissed.has(a.id));
  if (visible.length === 0) return null;

  return (
    <div className={`flex flex-col gap-2 ${className ?? ''}`}>
      {visible.map((alert) => (
        <ServiceAlertBanner
          key={alert.id}
          alert={alert}
          onClose={() =>
            setDismissed((prev) => new Set(prev).add(alert.id))
          }
        />
      ))}
    </div>
  );
};
