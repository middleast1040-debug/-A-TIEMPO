import React, { useState, lazy, Suspense } from 'react';
import { DunaLogo } from './Logo';
import { FlapBoard } from './FlapBoard';
import { busChipStyle } from '../utils/busColor';
import type { TransitType } from '../types/transit';
import {
  Search,
  X,
  ShieldAlert,
  Zap,
  MapPin,
  AlertTriangle,
  Phone,
  Radio,
} from 'lucide-react';
const TransitMapLibreContainer = lazy(() =>
  import('./TransitMapLibreContainer').then((m) => ({ default: m.TransitMapLibreContainer })),
);

interface RadarTacticoProps {
  isOpen: boolean;
  onClose: () => void;
  cityName: string;
  cityId: string;
  originStop?: string;
  destinationStop?: string;
  selectedRouteCode?: string;
  /** Ficha del bus → "Seguir este bus" (se reenvía al mapa). */
  onFollowBus?: (code: string) => void;
  /** Tipo de la ruta, para el chip en el color de su bus. */
  routeType?: TransitType;
  /** ETA en vivo del próximo bus (pastilla "B18 · 2 min"). */
  nextBusEtaMinutes?: number;
  /**
   * Tarjeta tablero flotante sobre el mapa (muestras 08/09): cuenta
   * atrás real del tablero de Rutas. Sin cálculo no se muestra.
   */
  board?: {
    totalSecondsRemaining: number;
    routeCode: string;
    destination: string;
    originStop: string;
    live: boolean;
  } | null;
  /** «Ya me subí» / «Ver recorrido»: cierra y abre el recorrido. */
  onBoarded?: () => void;
}

/**
 * Mapa ampliado (antes "Radar Inteligente (estimación)" con un iframe de
 * Waze). Desde 2026-11-23 es EL MISMO mapa limpio del home
 * (TransitMapLibreContainer): base plana, ruta marino, pin azul en el
 * paradero, pin amarillo en el destino, flecha del bus, tramo que falta
 * en puntos amarillos, "Ver otros buses" y "Mostrar estaciones".
 * El iframe de Waze se eliminó (no se usa más en este modal).
 *
 * El contenido táctico NO se borró: el Protocolo Anti-Trancón quedó
 * como sección colapsable bajo el mapa, y el botón SOS ("Compartir
 * Ubicación de Rescate") quedó como acción bajo el mapa. El SOS antes
 * mentía: decía "¡Coordenadas Copiadas al Portapapeles!" sin copiar
 * nada (solo cambiaba el texto). Ahora obtiene la posición real por
 * GPS y copia un enlace de Google Maps; si no se puede, lo dice con
 * honestidad en vez de fingir.
 */
export const RadarTacticoModal: React.FC<RadarTacticoProps> = ({
  isOpen,
  onClose,
  cityName,
  cityId,
  originStop,
  destinationStop,
  selectedRouteCode,
  onFollowBus,
  routeType,
  nextBusEtaMinutes,
  board,
  onBoarded,
}) => {
  const [showProtocol, setShowProtocol] = useState(false);
  const [showSos, setShowSos] = useState(false);
  const [sosState, setSosState] = useState<'idle' | 'locating' | 'copied' | 'error'>('idle');
  const [sosMsg, setSosMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const tripLabel =
    originStop && destinationStop
      ? `${selectedRouteCode ? `${selectedRouteCode} · ` : ''}${originStop} → ${destinationStop}`
      : null;

  const handleSos = () => {
    if (!('geolocation' in navigator)) {
      setSosState('error');
      setSosMsg('Este dispositivo no permite obtener tu ubicación.');
      window.setTimeout(() => {
        setSosState('idle');
        setSosMsg(null);
      }, 6000);
      return;
    }
    setSosState('locating');
    setSosMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const text = `Estoy en D' UNA — mi ubicación: https://maps.google.com/?q=${latitude.toFixed(5)},${longitude.toFixed(5)}`;
        void navigator.clipboard
          ?.writeText(text)
          .then(() => {
            setSosState('copied');
            setSosMsg('Ubicación copiada al portapapeles. Pégala donde pidas ayuda.');
          })
          .catch(() => {
            setSosState('error');
            setSosMsg(
              `No se pudo copiar. Tu ubicación: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}.`,
            );
          })
          .finally(() => {
            window.setTimeout(() => {
              setSosState('idle');
              setSosMsg(null);
            }, 6000);
          });
      },
      () => {
        setSosState('error');
        setSosMsg('No se pudo obtener tu ubicación. Revisa el permiso de ubicación.');
        window.setTimeout(() => {
          setSosState('idle');
          setSosMsg(null);
        }, 6000);
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B1428] animate-in fade-in duration-200" role="dialog" aria-label={`Mapa ampliado de ${cityName}`}>
      {/* Mapa a PANTALLA COMPLETA limpia tipo Uber (Jose 2026-12-08,
          muestra 16): sin ventana ni encabezado; buscador, chips y
          tarjeta tablero flotan sobre el mapa. */}
      <div className="absolute inset-0">
        <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">Cargando mapa…</div>}>
          <TransitMapLibreContainer
            cityId={cityId}
            cityName={cityName}
            originStop={originStop}
            destinationStop={destinationStop}
            height="100dvh"
            fullscreen
            navyRouteLines
            selectedRouteCode={selectedRouteCode}
            onFollowBus={onFollowBus}
            nextBusEtaMinutes={nextBusEtaMinutes}
            controlsBottomOffset={board ? 292 : 26}
          />
        </Suspense>
      </div>
      <div className="absolute top-3.5 left-3.5 z-20 map-logo pointer-events-none">
        <DunaLogo />
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar mapa ampliado"
        className="absolute top-3.5 right-3.5 z-20 flex h-9 w-9 items-center justify-center rounded-xl bg-white/95 dark:bg-[#101C34]/95 text-[#0A1E4A] dark:text-white shadow-[0_8px_20px_rgba(10,30,74,0.20)] cursor-pointer"
      >
        <X className="w-[18px] h-[18px]" strokeWidth={2.2} />
      </button>
      <button
        type="button"
        onClick={onClose}
        className="absolute top-[76px] left-3.5 right-3.5 z-20 flex items-center gap-2.5 rounded-[19px] bg-white/95 dark:bg-[#101C34]/95 px-4 py-3 text-left shadow-[0_12px_28px_rgba(10,30,74,0.18)] cursor-pointer"
        aria-label="Buscar destino en Rutas"
      >
        <Search className="w-5 h-5 text-[#0B4FFF] dark:text-[#FFC400] shrink-0" strokeWidth={2.2} />
        <span>
          <span className="block text-[15px] font-bold text-[#0A1E4A] dark:text-white leading-tight">¿Adónde vas?</span>
          <span className="block text-[11px] font-semibold text-[#7A89A8] dark:text-[#8FA5D6]">
            {tripLabel ?? '669 rutas · 8.180 paradas'}
          </span>
        </span>
      </button>
      <div className="absolute top-[150px] left-3.5 z-20 pointer-events-none">
        <span className="rounded-full bg-[#0A1E4A] dark:bg-[#0A1E4A] text-white dark:text-white border border-[#1E3570] px-3.5 py-2 text-[12.5px] font-bold shadow-[0_8px_18px_rgba(10,30,74,0.25)]">
          Mi ruta
        </span>
      </div>
      <div className="absolute right-3.5 top-[300px] z-20 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={() => setShowProtocol((v) => !v)}
          aria-expanded={showProtocol}
          aria-label="Protocolo Anti-Trancón"
          className={`flex h-[42px] w-[42px] items-center justify-center rounded-[14px] shadow-[0_8px_20px_rgba(10,30,74,0.20)] cursor-pointer ${showProtocol ? 'bg-[#FFC400] text-[#0A1E4A]' : 'bg-white/95 dark:bg-[#101C34]/95 text-[#0A1E4A] dark:text-white'}`}
        >
          <ShieldAlert className="w-5 h-5" strokeWidth={2} />
        </button>
        <button
          type="button"
          onClick={() => setShowSos((v) => !v)}
          aria-expanded={showSos}
          aria-label="Asistencia en ruta y SOS"
          className={`flex h-[42px] w-[42px] items-center justify-center rounded-[14px] shadow-[0_8px_20px_rgba(10,30,74,0.20)] cursor-pointer ${showSos ? 'bg-[#FFC400] text-[#0A1E4A]' : 'bg-white/95 dark:bg-[#101C34]/95 text-[#0A1E4A] dark:text-white'}`}
        >
          <Radio className="w-5 h-5" strokeWidth={2} />
        </button>
      </div>
      {showProtocol && (
        <div className="absolute left-3.5 right-3.5 z-30 rounded-[22px] bg-white/95 dark:bg-[#071733]/95 p-4 shadow-[0_18px_40px_rgba(10,30,74,0.30)] space-y-3" style={{ bottom: board ? 292 : 26 }}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-sm text-[#071733] dark:text-white">
              <ShieldAlert className="w-5 h-5 text-[#0A1E4A] dark:text-[#FFC400]" />
              Protocolo Anti-Trancón
            </span>
            <button type="button" onClick={() => setShowProtocol(false)} aria-label="Cerrar protocolo" className="p-1.5 rounded-lg text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-white/60 leading-relaxed">
            Si detectas accidente o bloqueo en troncal, utiliza los paraderos zonales
            paralelos para mantener tu transbordo a{' '}
            <strong className="text-[#0A1E4A] dark:text-[#FFC400]">$0 COP</strong> sin
            pagar tarifas dinámicas.
          </p>
          <div className="space-y-2">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-[#1E3570] flex items-start gap-2.5">
              <Zap className="w-4 h-4 text-[#0B4FFF] dark:text-[#FFC400] shrink-0 mt-0.5" />
              <div className="text-[11px]">
                <strong className="text-[#071733] dark:text-white block">Plan B Alimentador</strong>
                <span className="text-slate-500 dark:text-white/60">Aborda ruta zonal hacia estación cabecera más cercana.</span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-[#1E3570] flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] shrink-0 mt-0.5" />
              <div className="text-[11px]">
                <strong className="text-[#071733] dark:text-white block">Zona Segura Iluminada</strong>
                <span className="text-slate-500 dark:text-white/60">Espera siempre en paraderos con bahía demarcada.</span>
              </div>
            </div>
          </div>
        </div>
      )}
      {showSos && (
        <div className="absolute left-3.5 right-3.5 z-30 rounded-[22px] border border-[#FFC400] bg-white/95 dark:bg-[#050F2A]/95 p-4 shadow-[0_18px_40px_rgba(10,30,74,0.30)] space-y-3" style={{ bottom: board ? 292 : 26 }}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[#0A1E4A] dark:text-[#FFC400] text-xs font-bold">
              <AlertTriangle className="w-4 h-4" />
              Asistencia en Ruta
            </span>
            <button type="button" onClick={() => setShowSos(false)} aria-label="Cerrar asistencia" className="p-1.5 rounded-lg text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={handleSos}
            disabled={sosState === 'locating'}
            className="w-full py-3 px-4 rounded-xl bg-[#0A1E4A] dark:bg-[#0B4FFF] text-white font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Radio className="w-4 h-4" />
            <span>
              {sosState === 'locating'
                ? 'Obteniendo tu ubicación…'
                : sosState === 'copied'
                  ? 'Ubicación copiada al portapapeles'
                  : 'Compartir Ubicación de Rescate'}
            </span>
          </button>
          {sosMsg && (
            <p className={`text-xs leading-relaxed ${sosState === 'error' ? 'text-red-600 dark:text-red-400' : 'text-[#0A1E4A] dark:text-[#FFC400]'}`}>
              {sosMsg}
            </p>
          )}
          <a
            href="tel:123"
            className="w-full py-3 px-4 rounded-xl bg-[#FFC400] text-[#0A1E4A] font-bold text-sm transition flex items-center justify-center gap-2"
          >
            <Phone className="w-4 h-4" />
            <span>Emergencia 123</span>
          </a>
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-white/60">
            Línea única de emergencias: marca al 123 desde cualquier teléfono, gratis y las 24 horas.
          </p>
        </div>
      )}
      {board && (
        <div className="absolute left-3.5 right-3.5 bottom-3.5 z-20 map-board-card">
          <div className="mx-auto mb-3 h-[5px] w-11 rounded-full bg-white/35" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold tracking-[0.18em] text-[#9FB6E8] uppercase">
              Próxima salida
            </span>
            {board.live ? (
              <span className="live-pill shrink-0">
                <span className="live-dot" />
                EN VIVO
              </span>
            ) : (
              <span className="text-[11px] font-bold tracking-wide text-[#9FB6E8] shrink-0">
                Horario estimado
              </span>
            )}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <FlapBoard
              totalSecondsRemaining={board.totalSecondsRemaining}
              size="lg"
              showWord={false}
              routeCode={board.routeCode}
              destination={board.destination}
              hideTop
            />
            <div className="min-w-0">
              <span
                className="route-chip"
                style={busChipStyle(board.routeCode, routeType ? { code: board.routeCode, type: routeType } : undefined)}
              >
                {board.routeCode}
              </span>
              <div className="mt-1.5 text-[15px] font-bold leading-tight">
                → {board.destination}
              </div>
              <div className="mt-0.5 text-[11.5px] font-semibold leading-snug text-[#C7D5F5]">
                De: {originStop ?? board.originStop} → A: {destinationStop ?? board.destination}
              </div>
            </div>
          </div>
          <div className="mt-3.5 flex gap-2.5">
            <button
              type="button"
              onClick={() => { onClose(); onBoarded?.(); }}
              className="flex-[1.4] rounded-[15px] bg-[#0A1E4A] text-white py-3.5 border border-[#1E3570] text-[16px] font-bold shadow-[0_10px_22px_rgba(255,196,0,0.35)] cursor-pointer"
            >
              Ya me subí
            </button>
            <button
              type="button"
              onClick={() => { onClose(); onBoarded?.(); }}
              className="flex-1 rounded-[15px] bg-white/[0.13] text-white py-3.5 text-[15px] font-bold cursor-pointer"
            >
              Ver recorrido
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
