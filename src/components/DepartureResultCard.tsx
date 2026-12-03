import React, { useState, useEffect } from 'react';
import { DepartureCalculation } from '../types/transit';
import { formatTimeAmPm } from '../utils/transitCalculator';
import { Bell, BellOff, Bus, Flag, Share2, Zap } from 'lucide-react';
import type { LiveSource } from '../services/liveTransitService';
import { FlapBoard } from './FlapBoard';
import {
  saveReport,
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
  onBoarded,
}) => {
  const {
    route,
    stopName,
    targetBusArrivalMs,
    totalSecondsRemaining,
    urgency,
  } = calculation;

  const isLeaveNow = urgency === 'leave-now';

  return (
    <section
      id="resultadoCard"
      aria-label="Cuenta atrás de salida"
      className="text-center"
    >
      {/* La cuenta atrás: el tablero split-flap, lo único grande de la pantalla.
          Sin fila de ruta arriba: en la muestra el tablero va directo bajo
          "Próxima salida" y la ruta se lee en la favorita elegida. */}
      {isConsulting ? (
        <p className="mt-6 text-3xl font-bold text-[#0A1E4A] dark:text-[#FFC400] animate-pulse">Calculando…</p>
      ) : (
        <>
          {/* Etiqueta separada del logo con aire, no montada. */}
          <p className="section-label next">
            Próxima salida
          </p>
          {/* Tablero con su encabezado DENTRO de la tarjeta (muestra
              v10): chip de ruta, destino como lo muestra el bus y
              zona; la píldora EN VIVO solo con datos en vivo. */}
          <FlapBoard
            totalSecondsRemaining={totalSecondsRemaining}
            size="lg"
            routeCode={route.code}
            destination={destinationStop ?? route.destination}
            sub={route.zone}
            live={liveSource === 'en_vivo'}
          />
          {/* Una sola línea bajo el tablero (como la línea de clima de la
              muestra): parada, hora y honestidad. La ruta se lee en la
              favorita elegida; el detalle completo vive en "Ver detalle".
              En el último minuto ("Sal ya") el texto OCUPA esta misma
              línea en vez de añadir otra (Jose, 18:04 -05: más aire):
              así la pantalla nunca salta ni empuja las favoritas ni el
              mapa cuando llega la hora de salir. */}
          <p className="departure-arrival">
            {isLeaveNow && totalSecondsRemaining > 0 ? (
              <span className="font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                Sal ya — el bus está por pasar
              </span>
            ) : (
              <>
                <span>
                  <strong className="font-semibold">{stopName}</strong> ·{' '}
                  <span className="arr-time">{formatTimeAmPm(targetBusArrivalMs)}</span>
                </span>
                {liveSource === 'en_vivo' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-[#050F2A]/60 text-[#0B4FFF] dark:text-[#FFC400] font-bold text-[11px]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0B4FFF] animate-pulse" />
                    EN VIVO
                  </span>
                ) : (
                  <span>· Horario estimado</span>
                )}
              </>
            )}
          </p>
          {/* «Ya me subí» (Jose, 2026-12-02): abre el recorrido del
              viaje desplegado con la llegada estimada a destino. */}
          {onBoarded && !isConsulting && (
            <button
              type="button"
              onClick={onBoarded}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold text-white"
              style={{ backgroundColor: '#0A1E4A' }}
            >
              <Bus className="w-4 h-4" />
              Ya me subí · ver mi recorrido
            </button>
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
  const [showReport, setShowReport] = useState(false);
  const [reportCounts, setReportCounts] = useState<ReportCounts>({ lleno: 0, tarde: 0, no_paso: 0, total: 0 });
  const [myLastReport, setMyLastReport] = useState<string | undefined>(undefined);

  const {
    route,
    walkingMinutes,
    bufferMinutes,
    nextBusArrivalMs,
    mustLeaveAtMs,
  } = calculation;

  // Reporte en 2 toques (Fase 3): solo en este teléfono (localStorage),
  // sin backend y sin inventar reportes de otros usuarios.
  useEffect(() => {
    setReportCounts(getTodayReportCounts(route.code));
    setMyLastReport(getMyLastReportToday(route.code)?.type);
    setShowReport(false);
  }, [route.code]);

  const handleReport = (type: ReportType) => {
    saveReport(route.code, type, route.id);
    setReportCounts(getTodayReportCounts(route.code));
    setMyLastReport(type);
  };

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
        <button
          type="button"
          onClick={() => setShowReport((v) => !v)}
          aria-expanded={showReport}
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#0A1E4A] dark:hover:text-[#FFC400] hover:underline"
        >
          <Flag className="w-3.5 h-3.5" />
          Reportar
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

      {/* Reporte en 2 toques: discreto, solo en este teléfono. */}
      {showReport && (
        <div className="mt-4 mx-auto max-w-xs text-center">
          <p className="text-xs duna-muted">¿Cómo va el {route.code} ahora?</p>
          <div className="mt-2 flex items-center justify-center gap-2 flex-wrap">
            {(['lleno', 'tarde', 'no_paso'] as ReportType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => handleReport(type)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  myLastReport === type
                    ? 'bg-[#0A1E4A] text-white border-[#0A1E4A]'
                    : 'border-[var(--border-subtle)] duna-muted hover:text-inherit'
                }`}
              >
                {REPORT_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
          {reportCounts.total > 0 && (
            <p className="mt-2 text-xs duna-muted">
              Gracias · tus reportes hoy en {route.code}: {reportCounts.total}
              {myLastReport ? ` · último: ${REPORT_TYPE_LABELS[myLastReport as ReportType]}` : ''}
            </p>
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
