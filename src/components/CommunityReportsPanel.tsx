/**
 * D' UNA — Panel "Reportes de la comunidad" (interfaz lista para Firebase).
 *
 * Qué muestra, con honestidad:
 *  - Mis reportes de hoy en esta ruta (solo en este teléfono, reales).
 *  - Estado de la cola de envío: cuántos reportes esperan a que se
 *    active la comunidad. Nada se finge enviado.
 *  - Sección "Comunidad": HOY dice claro que por ahora todo vive solo
 *    en este teléfono y que aquí se verán los reportes de otros
 *    viajeros cuando se active. Sin contadores inventados y sin fechas
 *    prometidas.
 *
 * Los reportes son avisos de otros viajeros, no tiempos oficiales:
 * nunca se presentan como "en vivo" ni como horario. Los tiempos en
 * vivo y estimados se etiquetan donde corresponde (DepartureResultCard
 * / LiveRoutePanel), no aquí.
 *
 * Identidad vigente: azul rey + azul marino + amarillo solo como acento, día
 * blanco, noche azul marino profundo, Quicksand (global), pin amarillo
 * solo donde toca. No toca ningún archivo compartido: se monta desde
 * App.tsx (ver INTEGRACIÓN al final de este archivo).
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Flag,
  RefreshCw,
  Send,
  Users,
  WifiOff,
} from 'lucide-react';
import { REPORT_TYPE_LABELS, type ReportCounts, type ReportType } from '../services/routeReportsService';
import {
  getCommunityReports,
  getMyTodayReports,
  getOutboxStatus,
  mergeLocalAndCommunity,
  retryFailedEntries,
  saveReportAndQueue,
  syncReportsToBackend,
  type CommunityReport,
  type OutboxSummary,
  type ReportSyncAdapter,
} from '../services/communityReportsService';

interface CommunityReportsPanelProps {
  /** Código de la ruta que se está viendo, p. ej. "H27". */
  routeCode: string;
  routeId?: string;
  /**
   * Adaptador real al backend (Firestore/Supabase). HOY no existe:
   * no se pasa nada y el panel muestra el estado honesto "aún no
   * activa". Cuando exista, se pasa aquí y todo empieza a funcionar
   * sin tocar este componente.
   */
  syncAdapter?: ReportSyncAdapter;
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
  syncAdapter,
  className = '',
}) => {
  const [myCounts, setMyCounts] = useState<ReportCounts>({ lleno: 0, tarde: 0, no_paso: 0, ya_viene: 0, viene_vacio: 0, trancon: 0, estacion_cerrada: 0, desvio: 0, accidente: 0, total: 0 });
  const [myLastType, setMyLastType] = useState<ReportType | undefined>(undefined);
  const [myLastAt, setMyLastAt] = useState<number | undefined>(undefined);
  const [outbox, setOutbox] = useState<OutboxSummary>({ pendientes: 0, enviados: 0, fallidos: 0, total: 0 });
  const [community, setCommunity] = useState<CommunityReport[]>([]);
  const [hasCommunityData, setHasCommunityData] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | undefined>(undefined);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => {
    const reports = getMyTodayReports(routeCode);
    const merged = mergeLocalAndCommunity(routeCode, community);
    setMyCounts(merged.local);
    setHasCommunityData(merged.hasCommunityData);
    setMyLastType(reports.length > 0 ? reports[0].type : undefined);
    setMyLastAt(reports.length > 0 ? reports[0].timestampMs : undefined);
    setOutbox(getOutboxStatus());
    // Hoy siempre devuelve []: sin backend no se inventa comunidad.
    const fresh = await getCommunityReports(routeCode, syncAdapter);
    setCommunity(fresh);
    setHasCommunityData(fresh.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCode, syncAdapter]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleReport = (type: ReportType) => {
    saveReportAndQueue(routeCode, type, routeId);
    setSyncMessage(undefined);
    void refresh();
  };

  const handleRetrySync = async () => {
    setSyncing(true);
    try {
      retryFailedEntries();
      const result = await syncReportsToBackend(syncAdapter);
      setSyncMessage(result.message);
      setOutbox(getOutboxStatus());
    } finally {
      setSyncing(false);
    }
  };

  const pendingTotal = outbox.pendientes + outbox.fallidos;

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
          Solo en tu teléfono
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

      {/* Estado de la cola de envío */}
      <div className="mt-3 rounded-xl border border-[var(--border-subtle)] px-3 py-2.5">
        <p className="text-xs font-semibold flex items-center gap-1.5">
          <Send className="w-3.5 h-3.5 text-[#0B4FFF] dark:text-[#FFC400]" aria-hidden="true" />
          Envío a la comunidad
        </p>
        {pendingTotal === 0 && outbox.enviados === 0 ? (
          <p className="mt-1 text-xs duna-muted flex items-start gap-1.5">
            <Clock3 className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
            Nada pendiente: cuando reportes algo, se guardará aquí hasta que la comunidad se active.
          </p>
        ) : pendingTotal > 0 ? (
          <p className="mt-1 text-xs duna-muted flex items-start gap-1.5">
            <WifiOff className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
            {pendingTotal} {pendingTotal === 1 ? 'reporte' : 'reportes'} guardado{pendingTotal === 1 ? '' : 's'} en
            este teléfono, esperando a que se active la comunidad. No se pierde nada.
          </p>
        ) : (
          <p className="mt-1 text-xs duna-muted flex items-start gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 mt-px shrink-0 text-[#0B4FFF]" aria-hidden="true" />
            {outbox.enviados} {outbox.enviados === 1 ? 'reporte compartido' : 'reportes compartidos'} con la
            comunidad.
          </p>
        )}
        {outbox.fallidos > 0 && (
          <p className="mt-1 text-xs text-[#0A1E4A] dark:text-[#FFC400] flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
            {outbox.fallidos} {outbox.fallidos === 1 ? 'envío falló' : 'envíos fallaron'} y se reintentarán solos.
          </p>
        )}
        <button
          type="button"
          onClick={() => void handleRetrySync()}
          disabled={syncing}
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1E4A] dark:text-[#FFC400] hover:underline disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
          {syncing ? 'Intentando enviar…' : 'Intentar enviar ahora'}
        </button>
        {syncMessage && <p className="mt-1.5 text-xs duna-muted">{syncMessage}</p>}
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

/*
 * INTEGRACIÓN (la hace el coordinador en App.tsx — este archivo no se
 * auto-monta):
 *
 *  1. Import, junto a los demás componentes (línea ~49):
 *       import { CommunityReportsPanel } from './components/CommunityReportsPanel';
 *
 *  2. En la pestaña «Más servicios», junto a
 *     RouteCompare / WeeklyRouteSchedule / BusTracker, después del
 *     bloque del BusTracker (líneas ~693-698):
 *
 *       {currentRoute && (
 *         <div className="mt-3">
 *           <CommunityReportsPanel
 *             routeCode={currentRoute.code}
 *             routeId={currentRoute.id}
 *           />
 *         </div>
 *       )}
 *
 *     Sin `syncAdapter` por ahora: el panel funciona en modo local
 *     honesto hasta que exista el backend (ver docs/FIREBASE-REPORTES.md).
 *     Cuando exista el adaptador Firestore, se pasa como
 *     `syncAdapter={firestoreReportsAdapter}` y nada más cambia.
 */
