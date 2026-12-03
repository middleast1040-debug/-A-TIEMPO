import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, Cloud, CloudRain, Droplets, Sun, Umbrella } from 'lucide-react';
import { buildWeatherAdvice, getRouteWeather, RouteWeather } from '../services/weatherAlertsService';

/**
 * Ficha pequeña de clima junto al tablero (Rutas, 2026-11-24, Jose:
 * "muévelos" — el clima se ve al abrir, sin bajar).
 *
 * Reutiliza EXACTAMENTE lo que ya usa LiveRoutePanel: getRouteWeather
 * de weatherAlertsService (Open-Meteo, gratis, sin clave) y estas
 * mismas coordenadas por ciudad (CITY_COORDS vive aquí para no
 * duplicarla: LiveRoutePanel la importa desde este archivo).
 *
 * Sin llamada extra: la caché del servicio es de 10 min, así que el
 * fetch de esta ficha y el del panel detallado de abajo comparten el
 * mismo dato en memoria. Si Open-Meteo falla o no hay datos, la ficha
 * simplemente no aparece (fallo silencioso, como LiveRoutePanel).
 * El panel detallado de clima+alertas de LiveRoutePanel se queda
 * donde está; esto es solo la fichita junto al tablero.
 *
 * Ampliación 2026-11-25 (Jose: lo de Oppo es "por lo que se ve y te
 * dice"): la ficha se toca y se expande con las próximas 4 horas
 * (temperatura y probabilidad de lluvia por hora, con barrita azul),
 * un consejo en lenguaje claro y una línea con viento, UV y aire.
 * Todo del mismo servicio Open-Meteo (pronóstico por hora + calidad
 * del aire, gratis y sin clave). La ficha colapsada no cambia.
 */
export const CITY_COORDS: Record<string, { lat: number; lon: number }> = {
  bogota: { lat: 4.61, lon: -74.08 },
  medellin: { lat: 6.25, lon: -75.57 },
  cali: { lat: 3.44, lon: -76.53 },
  barranquilla: { lat: 10.99, lon: -74.79 },
  bucaramanga: { lat: 7.12, lon: -73.12 },
  cartagena: { lat: 10.41, lon: -75.51 },
  pereira: { lat: 4.81, lon: -75.69 },
};

interface WeatherChipProps {
  cityId: string;
  cityName: string;
}

export const WeatherChip: React.FC<WeatherChipProps> = ({ cityId, cityName }) => {
  const [weather, setWeather] = useState<RouteWeather | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    const coords = CITY_COORDS[cityId] || CITY_COORDS.bogota;
    setWeather(null);
    setOpen(false);
    getRouteWeather(coords.lat, coords.lon)
      .then((res) => {
        if (mounted) setWeather(res);
      })
      .catch(() => {
        // Fallo silencioso: la ficha no aparece.
      });
    return () => {
      mounted = false;
    };
  }, [cityId]);

  if (!weather) return null;

  const Icon = weather.willRain ? CloudRain : Cloud;
  const advice = weather.hourly.length > 0 ? buildWeatherAdvice(weather) : null;
  const AdviceIcon = advice?.kind === 'rain' ? Umbrella : advice?.kind === 'uv' ? Sun : Check;
  const footerParts = [`Viento ${weather.windKmh} km/h`];
  if (weather.uvIndex !== null && weather.uvIndex > 0) footerParts.push(`UV ${weather.uvIndex}`);
  if (weather.airQuality) footerParts.push(`Aire ${weather.airQuality.label}`);

  return (
    <div className="flex w-full max-w-[360px] flex-col items-center gap-1.5 [font-family:'Quicksand',sans-serif]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Clima en ${cityName}. Toca para ver las próximas 4 horas.`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F1F5F9] dark:bg-white/10 text-xs font-semibold text-[#0A1E4A] dark:text-white"
      >
        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>
          Clima en {cityName}: {weather.temperatureC}° · {weather.condition} · lluvia{' '}
          {weather.rainProbability}%
        </span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="region"
          aria-label={`Pronóstico por hora en ${cityName}`}
          className="w-full rounded-2xl bg-[#F1F5F9] dark:bg-white/10 px-3 py-2.5 text-[#0A1E4A] dark:text-white"
        >
          {weather.hourly.length > 0 && (
            <ul className="space-y-1.5">
              {weather.hourly.map((h) => (
                <li key={h.timeMs} className="flex items-center gap-2 text-xs">
                  <span className="w-14 shrink-0 font-semibold">{h.label}</span>
                  <span className="w-8 shrink-0 text-right font-bold">
                    {Number.isFinite(h.temperatureC) ? `${h.temperatureC}°` : '—'}
                  </span>
                  <span
                    className="h-1.5 flex-1 rounded-full bg-[#0A1E4A]/10 dark:bg-white/15 overflow-hidden"
                    aria-hidden="true"
                  >
                    <span
                      className="block h-full rounded-full bg-[#0B4FFF]"
                      style={{ width: `${Math.min(100, Math.max(0, h.rainProbability))}%` }}
                    />
                  </span>
                  <Droplets className="w-3 h-3 shrink-0 opacity-70" aria-hidden="true" />
                  <span className="w-8 shrink-0 text-right font-semibold">{h.rainProbability}%</span>
                </li>
              ))}
            </ul>
          )}
          {advice && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-bold">
              <AdviceIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {advice.text}
            </p>
          )}
          <p className="mt-1.5 text-[11px] opacity-70">{footerParts.join(' · ')}</p>
        </div>
      )}
    </div>
  );
};
