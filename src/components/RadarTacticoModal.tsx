import React, { useState } from 'react';
import {
  X,
  ShieldAlert,
  Zap,
  MapPin,
  AlertTriangle,
  Phone,
  Radio,
  ChevronDown,
} from 'lucide-react';
import { TransitMapLibreContainer } from './TransitMapLibreContainer';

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
}) => {
  const [showProtocol, setShowProtocol] = useState(false);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#071733] border border-slate-200 dark:border-[#1E3570] shadow-2xl p-4 sm:p-5 space-y-4">
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold tracking-widest text-[#0A1E4A] dark:text-[#FFC400]">
              MAPA EN VIVO · {cityName.toUpperCase()}
            </p>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#071733] dark:text-white">
              Mapa ampliado
            </h2>
            {tripLabel && (
              <p className="text-sm font-semibold text-[#0A1E4A]/70 dark:text-white/70">
                {tripLabel}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar mapa ampliado"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* El mismo mapa limpio del home, a pantalla completa */}
        <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E3570]">
          <TransitMapLibreContainer
            cityId={cityId}
            cityName={cityName}
            originStop={originStop}
            destinationStop={destinationStop}
            height="58vh"
            navyRouteLines
            selectedRouteCode={selectedRouteCode}
            onFollowBus={onFollowBus}
          />
        </div>

        {/* Protocolo Anti-Trancón: sección colapsable bajo el mapa */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowProtocol((v) => !v)}
            aria-expanded={showProtocol}
            className="w-full flex items-center justify-between gap-2 p-4 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-[#0A1E4A] dark:text-[#FFC400]">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span className="font-bold text-sm text-[#071733] dark:text-white">
                Protocolo Anti-Trancón
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 text-[#0A1E4A] dark:text-[#FFC400] transition-transform ${
                showProtocol ? 'rotate-180' : ''
              }`}
            />
          </button>
          {showProtocol && (
            <div className="px-4 pb-4 space-y-3">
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
                    <strong className="text-[#071733] dark:text-white block">
                      Plan B Alimentador
                    </strong>
                    <span className="text-slate-500 dark:text-white/60">
                      Aborda ruta zonal hacia estación cabecera más cercana.
                    </span>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-[#1E3570] flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] shrink-0 mt-0.5" />
                  <div className="text-[11px]">
                    <strong className="text-[#071733] dark:text-white block">
                      Zona Segura Iluminada
                    </strong>
                    <span className="text-slate-500 dark:text-white/60">
                      Espera siempre en paraderos con bahía demarcada.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Asistencia en ruta / SOS */}
        <div className="rounded-2xl border border-[#FFC400] bg-white dark:bg-[#050F2A] p-4 space-y-3">
          <div className="flex items-center gap-2 text-[#0A1E4A] dark:text-[#FFC400] text-xs font-bold">
            <AlertTriangle className="w-4 h-4" />
            <span>Asistencia en Ruta</span>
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
            <p
              className={`text-xs leading-relaxed ${
                sosState === 'error'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-[#0A1E4A] dark:text-[#FFC400]'
              }`}
            >
              {sosMsg}
            </p>
          )}
          {/* Emergencia 123 (2026-11-23): marca al 123, la línea única
              de emergencias. No toca el SOS: es un enlace tel:123
              aparte, con los colores de D' UNA (amarillo sobre marino
              en el texto, sin inventar colores). */}
          <a
            href="tel:123"
            className="w-full py-3 px-4 rounded-xl bg-[#FFC400] text-[#0A1E4A] font-bold text-sm transition flex items-center justify-center gap-2"
          >
            <Phone className="w-4 h-4" />
            <span>Emergencia 123</span>
          </a>
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-white/60 -mt-1">
            Línea única de emergencias: marca al 123 desde cualquier teléfono, gratis y las 24 horas.
          </p>
        </div>
      </div>
    </div>
  );
};
