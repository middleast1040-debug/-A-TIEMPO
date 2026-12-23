/**
 * D' UNA — Panel "Reportes de la comunidad".
 *
 * Qué muestra, con honestidad:
 *  - Mis reportes de hoy en esta ruta (solo en este teléfono, reales).
 *  - Lo que reportaron otros viajeros de la ruta por la red de
 *    pasajeros, teléfono a teléfono y sin servidor. Si no ha llegado
 *    nada, lo dice en cero: nunca se inventan conteos ni reportes.
 *
 * Los reportes son avisos de otros viajeros, no tiempos oficiales:
 * nunca se presentan como "en vivo" ni como horario.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock3,
  Flag,
  Users,
} from 'lucide-react';
import { REPORT_TYPE_LABELS, type ReportCounts, type ReportType } from '../services/routeReportsService';
import {
  getCommunityReports,
  getMyTodayReports,
  mergeLocalAndCommunity,
  saveReportAndQueue,
  type CommunityReport,
} from '../services/communityReportsService';

interface CommunityReportsPanelProps {
  /** Código de la ruta que se está viendo, p. ej. "H27". */
  routeCode: string;
  routeId?: string;
  className?: string;
}

const REPORT_TYPES: ReportType[] = ['lleno', 'tarde', 'no_paso'];

function formatHour(timestampMs: number): string {
  try {
    return new Date(timestampMs).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const CommunityReportsPanel: React.FC<CommunityReportsPanelProps> = ({
  routeCode,
  routeId,
  className = '',
}) => {
  const [myCounts, setMyCounts] = useState<ReportCounts>({ lleno: 0, tarde: 0, no_paso: 0, ya_viene: 0, viene_vacio: 0, trancon: 0, estacion_cerrada: 0, desvio: 0, accidente: 0, total: 0 });
  const [myLastType, setMyLastType] = useState<ReportType | undefined>(undefined);
  const [myLastAt, setMyLastAt] = useState<number | undefined>(undefined);
  const [community, setCommunity] = useState<CommunityReport[]>([]);
  const [hasCommunityData, setHasCommunityData] = useState(false);

  const refresh = useCallback(async () => {
    const reports = getMyTodayReports(routeCode);
    const merged = mergeLocalAndCommunity(routeCode, community);
    setMyCounts(merged.local);
    setHasCommunityData(merged.hasCommunityData);
    setMyLastType(reports.length > 0 ? reports[0].type : undefined);
    setMyLastAt(reports.length > 0 ? reports[0].timestampMs : undefined);
    // Solo lo recibido por la red de pasajeros; sin inventar comunidad.
    const fresh = await getCommunityReports(routeCode);
    setCommunity(fresh);
    setHasCommunityData(fresh.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCode]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleReport = (type: ReportType) => {
    saveReportAndQueue(routeCode, type, routeId);
    void refresh();
  };


  return (
    <section
      aria-label={`Reportes de la comunidad para la ruta ${routeCode}`}
      className={`rounded-2xl border border-[var(--border-subtle)] bg-white dark:bg-[#050F2A] p-4 text-left shadow-sm ${className}`}
    >
      {/* Encabezado */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#0A1E4A] dark:text-[#FFC400] flex items-center gap-2">
            <Users className="w-5 h-5" aria-hidden="true" />
            Reportes de la comunidad
          </h3>
          <p className="mt-1 text-xs duna-muted">
            Ruta {routeCode} · avisos de viajeros, no tiempos oficiales
          </p>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#FFC400] px-2 py-1 text-[11px] font-bold text-[#0A1E4A] dark:text-[#071733]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#FFC400]" aria-hidden="true" />
          Teléfono a teléfono
        </span>
      </div>

      {/* Reportar en 2 toques: guarda en local y entra a la cola */}
      <p className="mt-4 text-xs font-semibold">¿Cómo va el {routeCode} ahora?</p>
      <div className="mt-2 flex items-center gap-2 flex-wrap" role="group" aria-label="Reportar cómo va el bus">
        {REPORT_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => handleReport(type)}
            aria-pressed={myLastType === type}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
              myLastType === type
                ? 'bg-[#0A1E4A] text-white border-[#0A1E4A]'
                : 'border-[var(--border-subtle)] duna-muted hover:text-[#0A1E4A] dark:hover:text-[#FFC400]'
            }`}
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            {REPORT_TYPE_LABELS[type]}
          </button>
        ))}
      </div>

      {/* Mis reportes de hoy (reales, en este teléfono) */}
      <div className="mt-4 rounded-xl bg-[#0B4FFF]/5 dark:bg-white/5 px-3 py-2.5">
        <p className="text-xs font-semibold">Mis reportes de hoy</p>
        {myCounts.total === 0 ? (
          <p className="mt-1 text-xs duna-muted">
            Aún no reportas nada hoy en esta ruta. Tu último reporte aparecerá aquí.
          </p>
        ) : (
          <p className="mt-1 text-xs duna-muted">
            {myCounts.total} {myCounts.total === 1 ? 'reporte' : 'reportes'} hoy
            {myLastType && myLastAt !== undefined && (
              <>
                {' · '}último: {REPORT_TYPE_LABELS[myLastType]} a las {formatHour(myLastAt)}
              </>
            )}
            {myCounts.lleno > 0 && ` · lleno ×${myCounts.lleno}`}
            {myCounts.tarde > 0 && ` · tarde ×${myCounts.tarde}`}
            {myCounts.no_paso > 0 && ` · no pasó ×${myCounts.no_paso}`}
          </p>
        )}
      </div>

      {/* Cómo viaja tu reporte: solo red de pasajeros, sin servidor */}
      <div className="mt-3 rounded-xl border border-[var(--border-subtle)] px-3 py-2.5">
        <p className="text-xs duna-muted flex items-start gap-1.5">
          <Clock3 className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
          Tu reporte se guarda en tu teléfono y se comparte con los
          pasajeros de tu ruta por la red de pasajeros, teléfono a
          teléfono y sin servidor. Caduca a los 45 minutos.
        </p>
      </div>

      {/* Comunidad: honesta, sin inventar */}
      <div className="mt-3 rounded-xl bg-[#FFC400] dark:bg-[#FFC400] px-3 py-2.5">
        <p className="text-xs font-semibold flex items-center gap-1.5 text-[#0A1E4A]">
          <Users className="w-3.5 h-3.5 text-[#0A1E4A] dark:text-[#071733]" aria-hidden="true" />
          Lo que reportan otros viajeros
        </p>
        {!hasCommunityData ? (
          <p className="mt-1 text-xs text-[#44557A] dark:text-[#071733]">
            Todavía no llega ningún aviso de otros viajeros de esta ruta. Toca la píldora «Red de pasajeros» en el tablero para entrar a la red de
            pasajeros y aquí verás lo que reporten — sin inventar nada: si no hay reportes, lo verás en cero.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {community.map((c) => (
              <li key={c.id} className="text-xs text-[#44557A] dark:text-[#071733]">
                {REPORT_TYPE_LABELS[c.type]}
                {typeof c.count === 'number' && c.count > 1 ? ` · ${c.count} viajeros` : ' · 1 viajero'} ·{' '}
                {formatHour(c.timestampMs)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

