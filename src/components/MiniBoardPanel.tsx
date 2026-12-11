/**
 * D' UNA — Mini tablero en tu teléfono (panel).
 *
 * Tarjeta compacta de la próxima salida del tablero + interruptor
 * "Avisarme en el teléfono" + botón "Añadir a pantalla de inicio".
 *
 * El panel NO calcula nada: recibe del padre los datos del tablero
 * actual (calculateDeparture) y solo descuenta en vivo con un
 * intervalo local de 1 s. Sin ruta ni cálculo, muestra un texto
 * honesto y no inventa ninguna salida.
 *
 * Avisos (miniBoardService, IDs reservados 9100 y 9101):
 * - "Sal ya" a la hora de salir (ahora + totalSecondsRemaining).
 * - "Tu bus sale ahora" a la hora de salida del bus (departAtMs, si
 *   el padre lo pasa; si no, salir + caminar + colchón).
 * En el teléfono con la app instalada el aviso llega aunque la app
 * esté en segundo plano. En web solo suena con D' UNA abierta.
 *
 * "Añadir a pantalla de inicio" abre HomeScreenWidgetModal con los
 * datos en vivo (vista previa + instalación PWA). El widget real de
 * Android (AppWidget estilo tablero, 2026-12-08) se añade desde el
 * selector de widgets del teléfono; recibe la próxima salida por el
 * puente nativo DunaWidget (SharedPreferences).
 *
 * Identidad azul vigente: marino #0A1E4A, rey #0B4FFF solo como
 * resalto pequeño, amarillo #FFC400 solo para YA/resalto. Quicksand
 * global, día blanco / noche #050F2A, bordes #1E3570 de noche.
 * Sin brillos ni degradados. Sin datos inventados.
 */

import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Clock, MapPin, PlusSquare, Smartphone } from 'lucide-react';
import type { Route, TransitType } from '../types/transit';
import { busChipStyle } from '../utils/busColor';
import { HomeScreenWidgetModal } from './HomeScreenWidgetModal';
import {
  cancelDepartureAlerts,
  loadScheduledAlerts,
  restoreScheduledAlerts,
  scheduleDepartureAlerts,
  type MiniBoardAlertSchedule,
} from '../services/miniBoardService';

export interface MiniBoardPanelProps {
  /** Código de la ruta, p. ej. "H27". Solo el código, sin consorcio. */
  routeCode: string;
  /** Nombre de la ruta tal como lo muestra el tablero. */
  routeName: string;
  /** Tipo de la ruta, para el chip en el color de su bus. */
  routeType?: TransitType;
  /** Parada de origen (desde donde se calcula la salida). */
  originStop: string;
  /** Parada destino. */
  destinationStop: string;
  /**
   * Segundos que faltan para salir (totalSecondsRemaining del
   * tablero). null/undefined = sin cálculo: el panel no inventa
   * ninguna salida.
   */
  totalSecondsRemaining: number | null | undefined;
  /** Origen del tiempo del tablero: en vivo o estimado. */
  liveSource: 'en_vivo' | 'estimado';
  cityName: string;
  /**
   * ms (epoch) en que el bus llega al paradero (targetBusArrivalMs
   * del tablero). Si se pasa, el aviso "Tu bus sale ahora" se
   * programa a esa hora; si no, a salir + caminar + colchón.
   */
  departAtMs?: number;
  /** Minutos a pie hasta el paradero (del tablero). */
  walkingMinutes?: number;
  /** Colchón en minutos (del tablero). */
  bufferMinutes?: number;
  /** Ruta completa para la vista previa del modal PWA (si no se pasa, se construye una mínima). */
  currentRoute?: Route;
  /** Si el padre quiere abrir su propio modal, lo recibe aquí. */
  onOpenWidget?: () => void;
}

type AlertUiState = 'off' | 'scheduling' | 'on' | 'error';

/** "04:37" — MM:SS con ceros; nunca "NaN:NaN". */
function formatMmSs(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '—';
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** "8:48 a. m." en español de Colombia. */
function formatLeaveClock(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString('es-CO', {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function MiniBoardPanel({
  routeCode,
  routeName,
  routeType,
  originStop,
  destinationStop,
  totalSecondsRemaining,
  liveSource,
  cityName,
  departAtMs,
  walkingMinutes,
  bufferMinutes,
  currentRoute,
  onOpenWidget,
}: MiniBoardPanelProps) {
  const hasCalculation =
    Boolean(routeCode) && Number.isFinite(totalSecondsRemaining ?? NaN);

  const [remaining, setRemaining] = useState<number>(() =>
    hasCalculation ? Math.max(0, totalSecondsRemaining as number) : 0,
  );
  const [alertState, setAlertState] = useState<AlertUiState>('off');
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [alertSchedule, setAlertSchedule] = useState<MiniBoardAlertSchedule | null>(null);
  const [widgetOpen, setWidgetOpen] = useState(false);

  // El conteo lo lleva el padre (totalSecondsRemaining cambia cada
  // segundo); este intervalo solo cubre el hueco entre renders.
  const remainingRef = useRef(remaining);
  remainingRef.current = remaining;

  useEffect(() => {
    if (!hasCalculation) return;
    setRemaining(Math.max(0, totalSecondsRemaining as number));
  }, [totalSecondsRemaining, hasCalculation]);

  useEffect(() => {
    if (!hasCalculation) return;
    const id = setInterval(() => {
      setRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [hasCalculation]);

  // Al montar: si había un aviso vigente (p. ej. tras un recargo),
  // se rearma en web y se muestra como activo.
  useEffect(() => {
    const saved = restoreScheduledAlerts();
    if (saved && saved.routeCode === routeCode) {
      setAlertSchedule(saved);
      setAlertState('on');
      setAlertMessage(
        saved.channel === 'nativo'
          ? 'Aviso programado en el teléfono: te avisará al salir y cuando salga el bus, aunque la app esté en segundo plano.'
          : 'Aviso programado en esta pestaña: sonará solo mientras D\' UNA siga abierta en el navegador.',
      );
    }
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isYa = hasCalculation && remaining <= 0;
  const live = liveSource === 'en_vivo';

  const leaveAtMs = hasCalculation ? Date.now() + remaining * 1000 : 0;
  const computedDepartAtMs =
    departAtMs ??
    leaveAtMs +
      ((walkingMinutes ?? 5) + (bufferMinutes ?? 1)) * 60 * 1000;

  const handleToggleAlert = async () => {
    if (alertState === 'scheduling') return;
    if (alertState === 'on') {
      await cancelDepartureAlerts();
      setAlertState('off');
      setAlertSchedule(null);
      setAlertMessage('Aviso cancelado. El conteo en vivo sigue dentro de la app.');
      return;
    }
    if (!hasCalculation || isYa) return;
    setAlertState('scheduling');
    setAlertMessage(null);
    const result = await scheduleDepartureAlerts({
      routeCode,
      destinationName: destinationStop,
      leaveAtMs,
      departAtMs: computedDepartAtMs,
      walkMinutes: walkingMinutes,
    });
    if (result.ok) {
      setAlertState('on');
      setAlertSchedule(loadScheduledAlerts());
      setAlertMessage(result.message);
    } else {
      setAlertState('off');
      setAlertSchedule(null);
      setAlertMessage(result.message);
    }
  };

  const handleOpenWidget = () => {
    if (onOpenWidget) {
      onOpenWidget();
      return;
    }
    setWidgetOpen(true);
  };

  // Ruta para la vista previa del modal: la del padre si la hay;
  // si no, una mínima construida con lo que el tablero sí sabe.
  const modalRoute: Route =
    currentRoute ??
    ({
      id: `mini-${routeCode}`,
      code: routeCode,
      type: 'sitp',
      name: routeName,
      origin: originStop,
      destination: destinationStop,
      popularStop: originStop,
      zone: cityName,
      headwayMinutes: 10,
      accentColor: '#0B4FFF',
    } satisfies Route);

  return (
    <section
      aria-label="Mini tablero en tu teléfono"
      className="rounded-2xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0A1E4A] text-white">
          <Smartphone className="h-5 w-5" />
        </span>
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Mini tablero en tu teléfono
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tu próxima salida, en la pantalla de inicio · {cityName}
          </p>
        </div>
      </div>

      {!hasCalculation ? (
        <p className="rounded-xl border border-slate-200 dark:border-[#1E3570] bg-slate-50 dark:bg-white/5 px-3 py-3 text-sm text-slate-600 dark:text-slate-300">
          Todavía no hay una salida calculada. Elige una ruta en el tablero
          y tu próxima salida aparecerá aquí, con su aviso y su acceso
          directo.
        </p>
      ) : (
        <div className="space-y-3">
          {/* Tarjeta compacta: próxima salida */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#1E3570] bg-slate-50 dark:bg-white/5 px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-lg px-2 py-0.5 text-xs font-bold"
                    style={busChipStyle(routeCode, routeType ? { code: routeCode, type: routeType } : undefined)}
                  >
                    {routeCode}
                  </span>
                  <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {routeName}
                  </span>
                </div>
                <p className="mt-1 flex items-start gap-1 text-xs leading-snug text-slate-500 dark:text-slate-400">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
                  <span>
                    {originStop} → <strong className="text-slate-800 dark:text-slate-200">{destinationStop}</strong>
                  </span>
                </p>
              </div>

              {/* Cronómetro MM:SS que descuenta en vivo */}
              <div className="shrink-0 text-right">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {isYa ? 'Sale ahora' : 'Debes salir en'}
                </span>
                {isYa ? (
                  <span className="rounded-lg bg-[#FFC400] px-2.5 py-1 font-mono text-2xl font-black text-[#0A1E4A]">
                    YA
                  </span>
                ) : (
                  <span className="font-mono text-2xl font-black tabular-nums text-[#0A1E4A] dark:text-white">
                    {formatMmSs(remaining)}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-200 dark:border-white/10 pt-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  live
                    ? 'bg-[#0B4FFF] text-white'
                    : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Clock className="h-3 w-3" />
                {live ? 'EN VIVO' : 'Horario estimado'}
              </span>
              {!isYa && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sal a las {formatLeaveClock(leaveAtMs)}
                  {walkingMinutes != null && ` · ${walkingMinutes} min a pie`}
                </span>
              )}
              {isYa && (
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Tu bus está saliendo. El aviso ya sonó o está por sonar.
                </span>
              )}
            </div>
          </div>

          {/* Interruptor: avisarme en el teléfono */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#1E3570] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              {alertState === 'on' ? (
                <BellRing className="h-5 w-5 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
              ) : (
                <Bell className="h-5 w-5 shrink-0 text-slate-400" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Avisarme en el teléfono
                </p>
                <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {alertState === 'on' && alertSchedule
                    ? `Programado · sale a las ${formatLeaveClock(alertSchedule.leaveAtMs)}`
                    : 'Dos avisos: al salir y cuando salga el bus.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={alertState === 'on'}
              aria-label="Avisarme en el teléfono"
              disabled={alertState === 'scheduling' || isYa}
              onClick={() => void handleToggleAlert()}
              className={`flex shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-40 ${
                alertState === 'on' ? 'bg-[#0B4FFF]' : 'bg-slate-300 dark:bg-white/20'
              } h-6 w-11`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  alertState === 'on' ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {alertState === 'scheduling' && (
            <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
              Pidiendo permiso y programando el aviso…
            </p>
          )}
          {alertMessage && alertState !== 'scheduling' && (
            <p
              role="status"
              className={`text-xs leading-relaxed ${
                alertState === 'on'
                  ? 'font-semibold text-[#0A1E4A] dark:text-[#FFC400]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {alertMessage}
            </p>
          )}

          {/* Añadir a pantalla de inicio */}
          <button
            type="button"
            onClick={handleOpenWidget}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0A1E4A] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#0A1E4A]"
          >
            <PlusSquare className="h-5 w-5" />
            Añadir a pantalla de inicio
          </button>

          {/* Texto honesto, visible y corto */}
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            El aviso te llega aunque la app esté en segundo plano en el
            teléfono (con la app instalada). El conteo en vivo vive dentro
            de la app. Un widget real de la pantalla de inicio de Android
            necesita código nativo y aún no está en D&apos; UNA.
          </p>
        </div>
      )}

      {/* Modal PWA con los datos en vivo (lo abre este panel; otro
          agente lo montará en App.tsx con el panel). */}
      {widgetOpen && !onOpenWidget && (
        <HomeScreenWidgetModal
          isOpen={widgetOpen}
          onClose={() => setWidgetOpen(false)}
          currentRoute={modalRoute}
          originStop={originStop}
          destinationStop={destinationStop}
          totalSecondsRemaining={remaining}
          cityName={cityName}
          cardBrand="TuLlave"
        />
      )}
    </section>
  );
}
