import React, { useState, useEffect } from 'react';
import { DepartureCalculation } from '../types/transit';
import { formatTimeAmPm } from '../utils/transitCalculator';
import { Bell, BellOff, Flag, Share2, Zap } from 'lucide-react';
import { busChipStyle } from '../utils/busColor';
import type { LiveSource } from '../services/liveTransitService';
import { FlapBoard } from './FlapBoard';
import { PassengerNetwork } from './PassengerNetwork';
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
  onBoarded,
  cityName,
  dayLabel,
}) => {
  const {
    route,
    stopName,
    targetBusArrivalMs,
    totalSecondsRemaining,
    urgency,
  } = calculation;

  const isLeaveNow = urgency === 'leave-now';

  const isZero = totalSecondsRemaining <= 0;

  return (
    <section
      id="resultadoCard"
      aria-label="Cuenta atrás de salida"
      className="text-left"
    >
      {isConsulting ? (
        <p className="mt-6 text-3xl font-bold text-[#0A1E4A] dark:text-[#FFC400] animate-pulse">Calculando…</p>
      ) : (
        <>
          {/* Héroe tablero (muestra premium 06, aprobada 2026-12-08):
              rótulo discreto ciudad · día, titular grande, cronómetro
              gigante MM:SS en solapas blancas y, a la derecha, el chip
              en el COLOR DE SU BUS + destino + parada y hora. */}
          {(cityName || dayLabel) && (
            <p className="hero-eyebrow mt-5">
              {[cityName, dayLabel].filter(Boolean).join(' · ')}
            </p>
          )}
          <h2 className="hero-title">
            {isZero ? 'Tu bus está saliendo' : 'Tu próximo bus sale en'}
          </h2>
          <div className="board-hero">
          <div className="hero-row">
            <FlapBoard
              totalSecondsRemaining={totalSecondsRemaining}
              size="lg"
              showWord={false}
              routeCode={route.code}
              destination={destinationStop ?? route.destination}
              hideTop
            />
            <div className="hero-side">
              <span className="route-chip" style={busChipStyle(route.code, route)}>
                {route.code}
              </span>
              <div className="hero-dest">→ {destinationStop ?? route.destination}</div>
              <div className="hero-sub">
                <span className="block">{stopName}</span>
                <span className="block font-bold">{formatTimeAmPm(targetBusArrivalMs)}</span>
              </div>
            </div>
          </div>
          {/* Honestidad en una línea: en vivo solo con vehículo real;
              si no, horario estimado. En el último minuto avisa. */}
          <p className="departure-arrival">
            {isLeaveNow && totalSecondsRemaining > 0 ? (
              <span className="font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                Sal ya — el bus está por pasar
              </span>
            ) : liveSource === 'en_vivo' ? (
              <span className="live-pill">
                <span className="live-dot" />
                EN VIVO
              </span>
            ) : (
              <span>Horario estimado</span>
            )}
          </p>
          {/* «Ya me subí» amarillo a todo el ancho (muestra 06): abre
              el recorrido del viaje con la llegada estimada. */}
          {onBoarded && (
            <button type="button" onClick={onBoarded} className="btn-ya-me-subi">
              Ya me subí
            </button>
          )}
          {/* Red de pasajeros (Keet, Jose 2026-12-08): entrar al abrir
              el tablero de la ruta, salir al cerrarlo o cambiarla. */}
          </div>
          <PassengerNetwork routeCode={route.code} />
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
  const [reportCounts, setReportCounts] = useState<ReportCounts>({ lleno: 0, tarde: 0, no_paso: 0, ya_viene: 0, viene_vacio: 0, trancon: 0, estacion_cerrada: 0, desvio: 0, accidente: 0, total: 0 });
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
    // Guarda, encola y comparte por la red de pasajeros (P2P).
    saveReportAndQueue(route.code, type, route.id);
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
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#0A1E4A] dark:text-white dark:hover:text-[#FFC400] hover:underline"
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
