import React, { useState, useEffect } from 'react';
import { DepartureCalculation } from '../types/transit';
import { formatTimeAmPm } from '../utils/transitCalculator';
import { Bell, BellOff, Share2, Zap } from 'lucide-react';
import type { LiveSource } from '../services/liveTransitService';
import { parseWagon } from './FreeIntegrations';
import { getStopsForRoute } from '../services/gtfsCatalogService';
import { saveReportAndQueue } from '../services/communityReportsService';
import {
  getTodayReportCounts,
  getMyLastReportToday,
  REPORT_TYPE_LABELS,
  type ReportType,
  type ReportCounts,
} from '../services/routeReportsService';

interface DepartureResultCardProps {
  calculation: DepartureCalculation;
  isConsulting?: boolean;
  destinationStop?: string;
  /**
   * Origen de los tiempos (Fase 1): 'en_vivo' SOLO si liveTransitService
   * confirmó posiciones reales; en cualquier otro caso 'estimado'.
   * Por defecto 'estimado': la etiqueta nunca miente.
   */
  liveSource?: LiveSource;
  /** Opcional: «Ya me subí» — abre el recorrido con la llegada estimada. */
  onBoarded?: () => void;
  /** Ciudad actual para el rótulo discreto del héroe (muestra 06). */
  cityName?: string;
  /** Día de hoy en palabras, p. ej. "martes festivo" (muestra 06). */
  dayLabel?: string;
}

interface DepartureActionsProps {
  calculation: DepartureCalculation;
  isAlarmActive: boolean;
  onToggleAlarm: () => void;
  /** Compartir el viaje por WhatsApp (antes fila del hub «Compartir
      y ver»): solo se muestra cuando el padre lo pasa, es decir,
      cuando ya hay un viaje calculado. */
  onShare?: () => void;
  /** Abrir el tablero en pantalla grande (antes fila del hub): mismo
      criterio que onShare. */
  onOpenFocus?: () => void;
}

/**
 * Cuenta atrás principal de D' UNA: tablero split-flap.
 * Una sola idea por pantalla: "SAL EN 04:32".
 * Sin tráfico ni gráficos: compartir el viaje y la pantalla grande
 * viven en <DepartureActions />, junto al tablero, y solo aparecen
 * cuando ya hay un viaje calculado.
 * Los tiempos son ESTIMADOS (datos de ejemplo) salvo que el servicio en
 * vivo confirme un vehículo real (liveSource 'en_vivo').
 *
 * La tarjeta es solo ruta + tablero + dos líneas (como la muestra): la
 * alarma, el detalle y el reporte viven en <DepartureActions />, que App
 * renderiza después del mapa, para que Favoritas quede a la vista.
 */
export const DepartureResultCard: React.FC<DepartureResultCardProps> = ({
  calculation,
  isConsulting = false,
  destinationStop,
  liveSource = 'estimado',
}) => {
  const {
    route,
    stopName,
    targetBusArrivalMs,
    totalSecondsRemaining,
    urgency,
  } = calculation;

  const [showReport, setShowReport] = useState(false);
  const [reportCounts, setReportCounts] = useState<ReportCounts>({ lleno: 0, tarde: 0, no_paso: 0, ya_viene: 0, viene_vacio: 0, trancon: 0, estacion_cerrada: 0, desvio: 0, accidente: 0, total: 0 });
  const [myLastReport, setMyLastReport] = useState<string | undefined>(undefined);
  useEffect(() => {
    setReportCounts(getTodayReportCounts(route.code));
    setMyLastReport(getMyLastReportToday(route.code)?.type);
    setShowReport(false);
  }, [route.code]);
  useEffect(() => {
    const toggle = () => setShowReport((v) => !v);
    window.addEventListener('duna:report-toggle', toggle);
    return () => window.removeEventListener('duna:report-toggle', toggle);
  }, []);
  const handleReport = (type: ReportType) => {
    saveReportAndQueue(route.code, type, route.id);
    setReportCounts(getTodayReportCounts(route.code));
    setMyLastReport(type);
  };

  const isLeaveNow = urgency === 'leave-now';

  const isZero = totalSecondsRemaining <= 0;

  const minutes = Math.max(0, Math.ceil(totalSecondsRemaining / 60));
  const [wagon, setWagon] = useState(() => parseWagon(stopName));
  useEffect(() => {
    setWagon(parseWagon(stopName));
    let alive = true;
    const base = stopName.replace(/^estación\s+/i, '').trim().toLowerCase();
    void (async () => {
      try {
        const [d0, d1] = await Promise.all([
          getStopsForRoute(route.code, '0'),
          getStopsForRoute(route.code, '1'),
        ]);
        if (!alive) return;
        const match = [...d0, ...d1]
          .map((st) => parseWagon(st.name))
          .find((w) => w && base.startsWith(w.station.toLowerCase()));
        if (match) setWagon(match);
      } catch { /* sin dato oficial, vagón queda — */ }
    })();
    return () => { alive = false; };
  }, [route.code, stopName]);
  const codeChars = route.code.split('');
  const occupancy = myLastReport === 'lleno' ? 'Lleno' : myLastReport === 'viene_vacio' ? 'Vacío' : 'Sin reporte';

  return (
    <section id="resultadoCard" aria-label="Cuenta atrás de salida" className="text-left">
      {isConsulting ? (
        <p className="mt-6 text-3xl font-bold text-[#0A1E4A] dark:text-white animate-pulse">Calculando…</p>
      ) : (
        <>
          {/* Tablero Solapa Viva de la muestra aprobada (Jose,
              2026-12-20): TU PRÓXIMO BUS · parada, código y minutos
              en solapas blancas, vagón/ocupación/llegas debajo.
              Sin titular, sin chip rojo, sin botones dentro. */}
          <div className="sample-board" role="timer"
            aria-label={isZero ? `Tu bus ${route.code} está saliendo` : `Tu bus ${route.code} sale en ${minutes} minutos`}>
            <div className="sample-board-head">
              <span className="sample-board-title">TU PRÓXIMO BUS · {(wagon?.station ?? stopName.replace(/^estación\s+/i, '')).toUpperCase()}</span>
              {liveSource === 'en_vivo' ? (
                <span className="sample-live"><i />EN VIVO</span>
              ) : (
                <span className="sample-est">Horario estimado</span>
              )}
            </div>
            {/* Códigos de hasta 4+ caracteres (C145, A809, 16-10):
                la clase por largo reparte el ancho —el código gana
                aire, «MIN» se estrecha— sin mover el tablero. */}
            <div className={`sample-flaps sample-flaps--code-${Math.min(codeChars.length, 7)}${!isZero && minutes >= 10 ? ' sample-flaps--min-2' : ''}`} aria-hidden="true">
              {codeChars.map((ch, i) => (
                <span key={i} className="sample-flap sample-flap-code">{ch}</span>
              ))}
              <span className="sample-flap sample-flap-min">{isZero ? 'YA' : minutes}</span>
              {!isZero && ['M', 'I', 'N'].map((ch) => (
                <span key={ch} className="sample-flap sample-flap-unit">{ch}</span>
              ))}
            </div>
            <div className="sample-cells">
              <div className="sample-cell">
                <span>VAGÓN</span>
                <strong>{wagon ? wagon.wagon : '—'}</strong>
              </div>
              <div className="sample-cell">
                <span>OCUPACIÓN</span>
                <strong className={occupancy === 'Sin reporte' ? 'sample-cell-muted' : ''}>{occupancy}</strong>
              </div>
              <div className="sample-cell">
                <span>{isLeaveNow && totalSecondsRemaining > 0 ? 'SAL YA' : 'LLEGAS'}</span>
                <strong>{formatTimeAmPm(targetBusArrivalMs).replace(/\s?[AP]M$/i, '')}</strong>
              </div>
            </div>
            <p className="sample-dest">→ {destinationStop ?? route.destination}</p>
          </div>
          {showReport && (
            <div className="board-report-panel sample-report">
              <p>¿Cómo va el {route.code} ahora?</p>
              <div className="board-report-options">
                {(['lleno', 'tarde', 'no_paso', 'viene_vacio'] as ReportType[]).map((type) => (
                  <button key={type} type="button" onClick={() => handleReport(type)}
                    aria-pressed={myLastReport === type}
                    className={myLastReport === type ? 'on' : ''}>
                    {REPORT_TYPE_LABELS[type]}
                  </button>
                ))}
              </div>
              {reportCounts.total > 0 && (
                <p className="board-report-thanks">
                  Gracias · tus reportes hoy en {route.code}: {reportCounts.total}
                  {myLastReport ? ` · último: ${REPORT_TYPE_LABELS[myLastReport as ReportType]}` : ''}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
};

/**
 * Alarma, detalle y reporte de la salida actual. Se renderiza aparte,
 * después del mapa, para no empujar Favoritas fuera de la primera pantalla.
 * El reporte sigue siendo en 2 toques, discreto y solo en este teléfono.
 * Compartir el viaje y la pantalla grande viven aquí desde la
 * simplificación 2026-11-24 (antes filas del hub «Compartir y ver»):
 * solo aparecen cuando ya hay un viaje calculado.
 */
export const DepartureActions: React.FC<DepartureActionsProps> = ({
  calculation,
  isAlarmActive,
  onToggleAlarm,
  onShare,
  onOpenFocus,
}) => {
  const [showDetail, setShowDetail] = useState(false);

  const {
    route,
    walkingMinutes,
    bufferMinutes,
    nextBusArrivalMs,
    mustLeaveAtMs,
  } = calculation;

  return (
    <section aria-label="Alarma, detalle y reporte" className="text-center">
      {/* Una sola acción secundaria visible: la alarma. Compartir y
          pantalla grande, en la segunda fila, solo con viaje calculado. */}
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onToggleAlarm}
          aria-pressed={isAlarmActive}
          aria-label={isAlarmActive ? 'Alarma activada. Toca para desactivarla.' : 'Activar alarma de salida'}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold transition ${
            isAlarmActive
              ? 'bg-[#0A1E4A] text-white'
              : 'border border-[var(--border-subtle)] duna-muted hover:text-inherit'
          }`}
        >
          {isAlarmActive ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
          {isAlarmActive ? 'Alarma activada' : 'Activar alarma'}
        </button>
        <button
          type="button"
          onClick={() => setShowDetail((v) => !v)}
          aria-expanded={showDetail}
          className="text-sm font-semibold text-[#0A1E4A] dark:text-[#FFC400] hover:underline"
        >
          {showDetail ? 'Ocultar detalle' : 'Ver detalle'}
        </button>
      </div>

      {/* Compartir viaje / pantalla grande: antes filas del hub
          «Compartir y ver»; ahora botones junto al tablero, solo con
          viaje calculado (el padre solo pasa los handlers entonces). */}
      {(onShare || onOpenFocus) && (
        <div className="mt-3 flex items-center justify-center gap-2">
          {onShare && (
            <button
              type="button"
              onClick={onShare}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold border border-[var(--border-subtle)] duna-muted hover:text-inherit"
            >
              <Share2 className="w-4 h-4" />
              Compartir viaje
            </button>
          )}
          {onOpenFocus && (
            <button
              type="button"
              onClick={onOpenFocus}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold border border-[var(--border-subtle)] duna-muted hover:text-inherit"
            >
              <Zap className="w-4 h-4" />
              Pantalla grande
            </button>
          )}
        </div>
      )}

      {showDetail && (
        <dl className="mt-5 mx-auto max-w-xs text-left text-sm leading-[1.6] space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex justify-between">
            <dt className="duna-muted">Salir de casa</dt>
            <dd className="font-semibold">{formatTimeAmPm(mustLeaveAtMs)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="duna-muted">Caminata</dt>
            <dd className="font-semibold">
              {walkingMinutes} min{bufferMinutes > 0 ? ` (+${bufferMinutes} min de fila)` : ''}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="duna-muted">Siguiente bus</dt>
            <dd className="font-semibold">{formatTimeAmPm(nextBusArrivalMs)}</dd>
          </div>
          <p className="pt-2 text-xs duna-muted">
            Horario estimado · datos de ejemplo, sin datos en vivo.
          </p>
        </dl>
      )}
    </section>
  );
};
