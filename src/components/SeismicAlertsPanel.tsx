import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { getRecentQuakes, SeismicResult } from '../services/weatherAlertsService';
import { CITY_COORDS } from './WeatherChip';

/**
 * D' UNA — Alertas sísmicas recientes (pestaña Alertas).
 *
 * Antes vivía dentro de LiveRoutePanel en Rutas (Jose, 2026-12-01:
 * "Mover alertas sísmicas a alertas, no ahí en rutas"). Misma fuente
 * de siempre (USGS, gratis y sin clave) y misma honestidad: si USGS
 * no responde, la sección simplemente no aparece en lugar de afirmar
 * que "no hay sismos". Se pide SOLO el sismo (getRecentQuakes), sin
 * el clima, para que un fallo del clima no esconda las alertas.
 */

interface SeismicAlertsPanelProps {
  cityId: string;
}

export const SeismicAlertsPanel: React.FC<SeismicAlertsPanelProps> = ({ cityId }) => {
  const [seismic, setSeismic] = useState<SeismicResult | null>(null);

  useEffect(() => {
    let mounted = true;
    const coords = CITY_COORDS[cityId] || CITY_COORDS.bogota;
    setSeismic(null);
    getRecentQuakes(coords.lat, coords.lon)
      .then((res) => {
        if (mounted) setSeismic(res);
      })
      .catch(() => {
        // Fallo silencioso: la sección no aparece.
      });
    return () => {
      mounted = false;
    };
  }, [cityId]);

  if (!seismic || !seismic.available) return null;

  return (
    <div className="bg-white dark:bg-[#071733] border border-slate-200 dark:border-[#1E3570] rounded-2xl p-4 mt-3 text-left">
      <p className="text-sm font-bold flex items-center gap-1.5 text-[#0A1E4A] dark:text-[#FFC400]">
        <Activity className="w-4 h-4" />
        Alertas sísmicas recientes
      </p>
      {seismic.quakes.length > 0 ? (
        <div className="mt-2 space-y-1">
          {seismic.quakes.slice(0, 3).map((q) => (
            <p key={q.id} className="text-xs duna-muted">
              Magnitud {q.magnitude} · {q.place} · a {q.distanceKm} km
            </p>
          ))}
        </div>
      ) : (
        <p className="text-xs duna-muted mt-2">Sin sismos recientes cerca (magnitud 4.0+).</p>
      )}
    </div>
  );
};
