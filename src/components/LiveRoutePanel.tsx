import React, { useEffect, useState } from 'react';
import { CloudRain, Wind, Bike } from 'lucide-react';
import { getRouteWeather, RouteWeather } from '../services/weatherAlertsService';
import { CITY_COORDS } from './WeatherChip';
import { getAirQuality, AirQuality } from '../services/airQualityService';
import { getNearbyBikeStations, BikeShareResult } from '../services/bikeShareService';
import { getOfflineCacheStatus, checkGtfsDataCache } from '../utils/offlineTransitCache';
import type { LiveSource } from '../services/liveTransitService';

/**
 * Panel discreto "Clima en tu ruta" + "Alertas", para vivir detrás de
 * "Más opciones" en la pantalla principal. No satura: dos líneas como
 * mucho, y si una API falla, esa línea simplemente no aparece.
 *
 * Honestidad:
 * - "EN VIVO" solo se pinta si App.tsx confirma datos reales con
 *   liveTransitService. En cualquier otro caso: "Horario estimado".
 * - Las alertas sísmicas ya NO viven aquí: están en la pestaña
 *   Alertas (SeismicAlertsPanel, Jose 2026-12-01).
 */

interface LiveRoutePanelProps {
  cityId: string;
  cityName: string;
  liveSource: LiveSource;
  liveEtaMinutes?: number;
  liveVehicleDistanceKm?: number;
}

export const LiveRoutePanel: React.FC<LiveRoutePanelProps> = ({
  cityId,
  cityName,
  liveSource,
  liveEtaMinutes,
  liveVehicleDistanceKm,
}) => {
  const [weather, setWeather] = useState<RouteWeather | null>(null);
  const [air, setAir] = useState<AirQuality | null>(null);
  const [bikes, setBikes] = useState<BikeShareResult | null>(null);
  // El cache offline ya se siembra al arrancar la app (main.tsx):
  // aquí solo se muestra su estado, nunca se inventa. El estado del
  // catálogo GTFS se re-confirma contra el caché del SW al montar el
  // panel: el flag de localStorage puede ser de antes de que el SW
  // terminara de precachear en la primera visita. Por eso, si aún no
  // está cacheado, se re-confirma cada 5 s (hasta 30 s) y cuando el SW
  // toma el control (controllerchange = precache ya terminado): en la
  // primera visita el texto pasa de "aún sin descargar" a las 667
  // rutas sin recargar la página.
  const [offlineStatus, setOfflineStatus] = useState(() => getOfflineCacheStatus());

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const refresh = async () => {
      try {
        const gtfs = await checkGtfsDataCache();
        if (!mounted) return;
        setOfflineStatus(getOfflineCacheStatus());
        if ((!gtfs.catalogCached || !gtfs.stopsCached) && attempts < 6) {
          attempts += 1;
          timer = setTimeout(refresh, 5000);
        }
      } catch {
        // Cache Storage no legible: se queda el último estado.
      }
    };
    refresh();
    const onControllerChange = () => {
      attempts = 0;
      refresh();
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }
    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const coords = CITY_COORDS[cityId] || CITY_COORDS.bogota;
    setWeather(null);
    setAir(null);
    setBikes(null);
    getRouteWeather(coords.lat, coords.lon)
      .then((res) => {
        if (!mounted) return;
        setWeather(res);
      })
      .catch(() => {
        // Fallo silencioso: la app sigue sin esta sección.
      });
    // Fase 2: aire (OpenAQ, solo con clave gratis) y bici pública
    // (GBFS Tembici, solo con URL verificada). Sin configurar, cada
    // servicio devuelve available:false y su línea no aparece.
    getAirQuality(coords.lat, coords.lon)
      .then((res) => {
        if (mounted) setAir(res);
      })
      .catch(() => {});
    getNearbyBikeStations(coords.lat, coords.lon)
      .then((res) => {
        if (mounted) setBikes(res);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [cityId]);

  return (
    <div className="mt-3 space-y-2 text-left">
      {/* Origen de los tiempos: la única etiqueta de "en vivo" de la app. */}
      <p className="text-xs duna-muted flex items-center gap-2 flex-wrap">
        {liveSource === 'en_vivo' ? (
          <>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-[#050F2A]/60 text-[#0B4FFF] dark:text-[#FFC400] font-bold text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0B4FFF] animate-pulse" />
              EN VIVO
            </span>
            <span>
              Bus a {liveEtaMinutes ?? '—'} min
              {liveVehicleDistanceKm !== undefined ? ` · a ${liveVehicleDistanceKm} km` : ''}
            </span>
          </>
        ) : (
          <span>Horario estimado · datos de ejemplo, sin datos en vivo</span>
        )}
      </p>

      {/* Clima en tu ruta (Open-Meteo, gratis y sin clave). */}
      {weather && (
        <p className="text-xs duna-muted flex items-center gap-2 [font-family:'Quicksand',sans-serif]">
          <CloudRain className="w-3.5 h-3.5 text-[#0A1E4A] shrink-0" />
          <span>
            Clima en {cityName}: {weather.temperatureC}°C · {weather.condition} · lluvia {weather.rainProbability}%
            {weather.willRain ? ' · lleva paraguas' : ''}
          </span>
        </p>
      )}

      {/* Calidad del aire (OpenAQ v3, solo con clave gratis configurada). */}
      {air && air.available && (
        <p className="text-xs duna-muted flex items-center gap-2">
          <Wind className="w-3.5 h-3.5 text-[#0A1E4A] shrink-0" />
          <span>
            Aire: {air.note}
            {air.pm10 !== undefined && air.pm25 === undefined ? ` · PM10 ${air.pm10} µg/m³` : ''}
          </span>
        </p>
      )}

      {/* Bici pública cerca (GBFS Tembici, solo con URL verificada). */}
      {bikes && bikes.available && bikes.stations.length > 0 && (
        <p className="text-xs duna-muted flex items-center gap-2">
          <Bike className="w-3.5 h-3.5 text-[#0A1E4A] shrink-0" />
          <span>
            Bici pública: {bikes.stations[0].name} · {bikes.stations[0].bikesAvailable} bicis · a{' '}
            {bikes.stations[0].distanceKm} km
          </span>
        </p>
      )}

      {/* Cache offline real (ya sembrado al arrancar la app). El número
          es el confirmado en el caché del SW: 667 rutas + 8.171 paradas
          de Bogotá solo cuando el catálogo está cacheado; si aún no lo
          está, se dice así y se muestra solo lo curado de Bogotá
          (6 rutas curadas). */}
      {offlineStatus.isCached && (
        <p className="text-xs duna-muted">
          Horarios guardados · listos sin conexión (
          {offlineStatus.gtfsCatalogCached && offlineStatus.gtfsStopsCached
            ? `${offlineStatus.gtfsRoutesCount} rutas · ${offlineStatus.gtfsStopsCount.toLocaleString('es-CO')} paradas de Bogotá`
            : offlineStatus.gtfsCatalogCached
              ? `${offlineStatus.gtfsRoutesCount} rutas de Bogotá · paradas aún sin descargar`
              : offlineStatus.gtfsStopsCached
                ? `${offlineStatus.gtfsStopsCount.toLocaleString('es-CO')} paradas de Bogotá · rutas aún sin descargar`
                : `6 rutas curadas de Bogotá · catálogo de Bogotá aún sin descargar: 667 rutas · 8.171 paradas`}
          )
        </p>
      )}

    </div>
  );
};
