import React, { useState, lazy, Suspense } from 'react';
import { COLOMBIA_SYSTEMS } from '../data/colombiaTransit';
import {
  MapPin,
  Map,
  Compass,
  Maximize2,
} from 'lucide-react';
import { TransitLeafletMapContainer } from './TransitLeafletMapContainer';
const TransitMapLibreContainer = lazy(() =>
  import('./TransitMapLibreContainer').then((m) => ({ default: m.TransitMapLibreContainer })),
);

interface CitiesExplorerTabProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  onOpenCardManager?: () => void;
  onOpenFullScreenMap?: () => void;
}

export const CitiesExplorerTab: React.FC<CitiesExplorerTabProps> = ({
  selectedCityId,
  onSelectCity,
  onOpenFullScreenMap,
}) => {
  const currentCity = COLOMBIA_SYSTEMS[selectedCityId] || COLOMBIA_SYSTEMS.bogota;
  const citiesList = Object.values(COLOMBIA_SYSTEMS);
  // Mapa principal: MapLibre (Fase 4). Si no carga, fallback a Leaflet + CARTO.
  const [mapLibreFailed, setMapLibreFailed] = useState(false);

  return (
    <div className="space-y-7 pt-6 text-left transition-colors">
      {/* 1. SECCIÓN DE MAPAS DENTRO DE CIUDADES */}
      <div className="bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl p-4 sm:p-5 shadow-sm dark:shadow-lg space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-[#1E3570] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl dark:bg-[#FFC400] border border-[#E5E5E5] dark:border-[#FFC400] flex items-center justify-center shrink-0">
              <Map className="w-4 h-4 text-[#0A1E4A] dark:text-[#071733]" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                Mapa Interactivo: {currentCity.name}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Corredores troncales, estaciones GTFS y tu ubicación GPS en {currentCity.systemName}
              </p>
            </div>
          </div>

          {onOpenFullScreenMap && (
            <button
              type="button"
              onClick={onOpenFullScreenMap}
              className="px-4 py-2.5 rounded-full bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#0A1E4A] text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 shadow-sm active:scale-95 shrink-0 whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Pantalla Completa</span>
            </button>
          )}
        </div>

        {/* Mapa principal: MapLibre (Fase 4) con fallback a Leaflet si falla */}
        <div className="space-y-2">
          {mapLibreFailed ? (
            <TransitLeafletMapContainer
              cityId={selectedCityId}
              cityName={currentCity.name}
              height="320px"
              showControls={true}
              onOpenFullScreen={onOpenFullScreenMap}
            />
          ) : (
            <Suspense fallback={<div className="flex h-[320px] items-center justify-center text-sm text-slate-500 dark:text-slate-400">Cargando mapa…</div>}>
              <TransitMapLibreContainer
                cityId={selectedCityId}
                cityName={currentCity.name}
                height="320px"
                onError={() => setMapLibreFailed(true)}
              />
            </Suspense>
          )}
        </div>
      </div>

      {/* 2. SELECTOR DE CIUDADES COLOMBIA */}
      <div className="bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl p-4 sm:p-5 shadow-sm dark:shadow-lg space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
              Cambiar Ciudad
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Bogotá ya funciona con datos oficiales. Las demás ciudades llegan pronto, una por una.
            </p>
          </div>
        </div>

        {/* City Cards Grid - Clean, Minimized */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {citiesList.map((sys) => {
            const isSelected = selectedCityId === sys.id;
            // Solo Bogotá funciona hoy con datos oficiales; las demás
            // se muestran como «Próximamente» aquí en Ciudades
            // (Jose 2026-12-08), sin prometer fechas ni datos.
            const comingSoon = sys.id !== 'bogota';

            return (
              <button
                key={sys.id}
                type="button"
                disabled={comingSoon}
                aria-disabled={comingSoon}
                onClick={() => { if (!comingSoon) onSelectCity(sys.id); }}
                className={`p-3.5 rounded-2xl border text-left transition flex items-center justify-between gap-3 ${comingSoon ? 'cursor-default opacity-80' : 'cursor-pointer'} ${
                  isSelected
                    ? 'dark:bg-[#071733] border-[#0A1E4A] dark:border-[#FFC400] shadow-sm shadow-[#0A1E4A]/10'
                    : 'bg-slate-50 dark:bg-[#050F2A] border-slate-200 dark:border-[#1E3570] hover:border-[#D4D4D4] dark:hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-bold text-xs sm:text-sm truncate ${
                        isSelected
                          ? 'text-[#0A1E4A] dark:text-white'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {sys.name}
                    </span>
                    {isSelected && !comingSoon && (
                      <span className="text-[10px] font-bold text-[#0A1E4A] bg-[#FFC400] px-2 py-0.5 rounded-full shrink-0 shadow-xs">
                        Activa
                      </span>
                    )}
                    {comingSoon && (
                      <span className="text-[10px] font-bold text-[#0A1E4A] dark:text-[#FFC400] bg-[#FFC400]/20 dark:bg-[#FFC400]/15 border border-[#FFC400]/60 px-2 py-0.5 rounded-full shrink-0">
                        Próximamente
                      </span>
                    )}
                  </div>
                  {/* Sin truncate (Jose, 19:15 -05): la sub-línea de
                      Cali ("MIO (Masivo Integrado de Occidente) ·
                      Tarjeta MÍO") se cortaba en "Tarjet…". Ahora
                      envuelve a dos líneas con aire. */}
                  <p
                    className={`text-[11px] leading-snug mt-0.5 ${
                      isSelected
                        ? 'text-[#44557A] dark:text-slate-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {sys.systemName} · {sys.cardName}
                  </p>
                </div>

                {!comingSoon && (
                  <div className="text-right shrink-0">
                    <span className="text-[13px] font-mono font-bold text-[#0A1E4A] dark:text-[#FFC400] block">
                      ${sys.fare.toLocaleString('es-CO')}
                    </span>
                    <span className="text-[10.5px] font-semibold text-slate-500 dark:text-[#A9BBE4]">tarifa</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
