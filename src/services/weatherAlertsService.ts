/**
 * D' UNA — Clima y alertas sísmicas (Fase 1, 2026-11-20).
 *
 * APIs gratuitas y sin clave, verificadas en la investigación 2026-11-20
 * (research_notes/nuzun-apis-gratuitas-mundial-20261120-2202/report.md):
 * - Open-Meteo (https://api.open-meteo.com): pronóstico sin clave ni
 *   registro, 10.000 llamadas/día. SOLO uso no comercial (CC BY 4.0):
 *   D' UNA es gratuita y sin anuncios, pero si algún día monetiza hay que
 *   revisar el plan comercial. Con atribución.
 * - Open-Meteo calidad del aire (https://air-quality-api.open-meteo.com):
 *   mismo modelo (gratis, sin clave); se usa solo para la etiqueta
 *   "Aire bueno/moderado" de la ficha. Ampliación 2026-11-25: la ficha
 *   muestra las próximas 4 horas (temperatura y lluvia por hora), UV
 *   máximo y un consejo en lenguaje claro, todo del mismo servicio.
 * - USGS Earthquake API (https://earthquake.usgs.gov/fdsnws/event/1/):
 *   sismos en tiempo real e históricos, GeoJSON, gratis, sin clave,
 *   dominio público. Se filtra por radio alrededor de la ciudad.
 *
 * Regla de oro: si una API falla, el servicio devuelve `null` /
 * `available: false` y la app sigue funcionando sin esa sección.
 * El fallo es silencioso: nunca rompe la pantalla ni muestra errores.
 */

export interface HourForecast {
  timeMs: number;
  /** Etiqueta corta en español, p. ej. "3 p. m." (hora de Bogotá). */
  label: string;
  temperatureC: number;
  rainProbability: number;
}

export interface AirQuality {
  /** Índice US AQI (0-500). */
  aqi: number;
  /** Etiqueta corta: "bueno", "moderado", "dañino para sensibles"... */
  label: string;
}

export interface RouteWeather {
  temperatureC: number;
  /** Descripción corta en español, p. ej. "Lluvia ligera". */
  condition: string;
  rainProbability: number;
  windKmh: number;
  /** ¿Conviene llevar paraguas / salir antes? */
  willRain: boolean;
  /** Próximas 4 horas (temperatura y probabilidad de lluvia por hora). */
  hourly: HourForecast[];
  /** UV máximo de las próximas 4 horas (null si no hay dato). */
  uvIndex: number | null;
  /** Calidad del aire (Open-Meteo, gratis y sin clave; null si no responde). */
  airQuality: AirQuality | null;
  source: 'open-meteo';
  fetchedAtMs: number;
}

export interface QuakeAlert {
  id: string;
  magnitude: number;
  place: string;
  timeMs: number;
  distanceKm: number;
  url: string;
}

export interface SeismicResult {
  available: boolean;
  quakes: QuakeAlert[];
  /** Nota honesta para la UI (p. ej. "Sin sismos recientes cerca"). */
  note: string;
}

const FETCH_TIMEOUT_MS = 6000;
const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const QUAKE_CACHE_TTL_MS = 15 * 60 * 1000;
/** Solo se muestran sismos relevantes cerca de la ciudad. */
const QUAKE_MIN_MAGNITUDE = 4.0;
const QUAKE_MAX_RADIUS_KM = 300;

function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

/** Distancia haversine en km (misma fórmula que liveTransitService). */
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Código WMO de Open-Meteo → texto corto en español. */
export function weatherCodeToSpanish(code: number): string {
  if (code === 0) return 'Despejado';
  if (code === 1) return 'Casi despejado';
  if (code === 2) return 'Parcialmente nublado';
  if (code === 3) return 'Nublado';
  if (code === 45 || code === 48) return 'Niebla';
  if (code >= 51 && code <= 57) return 'Llovizna';
  if (code >= 61 && code <= 67) return 'Lluvia';
  if (code >= 71 && code <= 77) return 'Nieve';
  if (code >= 80 && code <= 82) return 'Lluvia fuerte';
  if (code >= 85 && code <= 86) return 'Nevada';
  if (code === 95) return 'Tormenta';
  if (code === 96 || code === 99) return 'Tormenta con granizo';
  return 'Clima variable';
}

/** "2026-11-25T14:00" de Open-Meteo (hora de Bogotá) → ms absolutos. */
function parseBogotaTime(s: string): number {
  const ms = Date.parse(s.length === 16 ? `${s}:00-05:00` : s);
  return Number.isFinite(ms) ? ms : NaN;
}

/** "2026-11-25T14:00" → "2 p. m." (hora de Bogotá, 12 h, formato es-CO). */
export function formatHourLabelFromApiTime(apiTime: string): string {
  const h24 = Number(apiTime.slice(11, 13));
  if (!Number.isFinite(h24)) return '';
  if (h24 === 0) return '12 a. m.';
  if (h24 < 12) return `${h24} a. m.`;
  if (h24 === 12) return '12 p. m.';
  return `${h24 - 12} p. m.`;
}

/** US AQI → etiqueta corta en español. */
export function aqiLabel(aqi: number): string {
  if (aqi <= 50) return 'bueno';
  if (aqi <= 100) return 'moderado';
  if (aqi <= 150) return 'dañino para sensibles';
  if (aqi <= 200) return 'dañino';
  if (aqi <= 300) return 'muy dañino';
  return 'peligroso';
}

export interface WeatherAdvice {
  kind: 'rain' | 'uv' | 'clear';
  text: string;
}

/**
 * Consejo en lenguaje claro: lluvia ahora (probabilidad actual >= 40 %),
 * lluvia en una de las próximas 4 horas (primera con >= 40 %), sol
 * fuerte (UV >= 6) o despejado.
 */
export function buildWeatherAdvice(w: RouteWeather): WeatherAdvice {
  if (w.rainProbability >= 40) return { kind: 'rain', text: 'Lluvia ahora, lleva paraguas' };
  const rainy = w.hourly.find((h) => h.rainProbability >= 40);
  if (rainy) return { kind: 'rain', text: `Lluvia a las ${rainy.label}, lleva paraguas` };
  if (w.uvIndex !== null && w.uvIndex >= 6) return { kind: 'uv', text: 'Sol fuerte, usa protector solar' };
  return { kind: 'clear', text: 'Sin lluvia en las próximas 4 horas' };
}

interface WeatherCacheEntry {
  atMs: number;
  value: RouteWeather;
}
const weatherCache = new Map<string, WeatherCacheEntry>();

/**
 * Clima actual en una coordenada + próximas 4 horas + calidad del aire.
 * Devuelve null si Open-Meteo no responde (la UI simplemente no muestra
 * la sección). Cache en memoria: 10 min. El aire viene de la API de
 * calidad del aire de Open-Meteo (gratis y sin clave, como el pronóstico);
 * si no responde, airQuality es null y el resto del clima sigue igual.
 */
export async function getRouteWeather(lat: number, lon: number): Promise<RouteWeather | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.atMs < WEATHER_CACHE_TTL_MS) return cached.value;
  // Calidad del aire en paralelo: su fallo nunca tumba el pronóstico.
  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&hourly=us_aqi&timezone=America%2FBogota&forecast_days=1`;
  const aqPromise: Promise<AirQuality | null> = fetchWithTimeout(aqUrl)
    .then(async (r) => {
      if (!r.ok) return null;
      const d = (await r.json()) as { hourly?: { time?: string[]; us_aqi?: Array<number | null> } };
      const t = d.hourly?.time ?? [];
      const v = d.hourly?.us_aqi ?? [];
      const nowMs = Date.now();
      let idx = -1;
      for (let i = 0; i < t.length; i++) {
        const tMs = parseBogotaTime(t[i]);
        if (Number.isFinite(tMs) && tMs <= nowMs) idx = i;
        else break;
      }
      if (idx < 0) idx = 0;
      const aqi = Number(v[idx]);
      if (!Number.isFinite(aqi)) return null;
      return { aqi: Math.round(aqi), label: aqiLabel(aqi) };
    })
    .catch(() => null);
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,precipitation_probability,weather_code,wind_speed_10m` +
      `&hourly=temperature_2m,precipitation_probability,uv_index` +
      `&timezone=America%2FBogota&forecast_days=2`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        precipitation_probability?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      hourly?: {
        time?: string[];
        temperature_2m?: Array<number | null>;
        precipitation_probability?: Array<number | null>;
        uv_index?: Array<number | null>;
      };
    };
    const current = data.current;
    if (!current || !Number.isFinite(current.temperature_2m)) return null;
    const rainProbability = Number.isFinite(current.precipitation_probability)
      ? Math.round(current.precipitation_probability as number)
      : 0;
    // Próximas 4 horas: primera hora futura en adelante.
    const nowMs = Date.now();
    const times = data.hourly?.time ?? [];
    const temps = data.hourly?.temperature_2m ?? [];
    const probs = data.hourly?.precipitation_probability ?? [];
    const uvs = data.hourly?.uv_index ?? [];
    const hourly: HourForecast[] = [];
    let uvMax: number | null = null;
    for (let i = 0; i < times.length && hourly.length < 4; i++) {
      const tMs = parseBogotaTime(times[i]);
      const temp = Number(temps[i]);
      if (!Number.isFinite(tMs) || tMs <= nowMs || !Number.isFinite(temp)) continue;
      hourly.push({
        timeMs: tMs,
        label: formatHourLabelFromApiTime(times[i]),
        temperatureC: Math.round(temp),
        rainProbability: Math.round(Number(probs[i] ?? 0)),
      });
      const uv = Number(uvs[i]);
      if (Number.isFinite(uv)) uvMax = uvMax === null ? uv : Math.max(uvMax, uv);
    }
    const value: RouteWeather = {
      temperatureC: Math.round(current.temperature_2m as number),
      condition: weatherCodeToSpanish(Number(current.weather_code ?? 3)),
      rainProbability,
      windKmh: Math.round(Number(current.wind_speed_10m ?? 0)),
      willRain: rainProbability >= 40,
      hourly,
      uvIndex: uvMax === null ? null : Math.round(uvMax),
      airQuality: await aqPromise,
      source: 'open-meteo',
      fetchedAtMs: Date.now(),
    };
    weatherCache.set(key, { atMs: Date.now(), value });
    return value;
  } catch {
    return null;
  }
}

interface QuakeCacheEntry {
  atMs: number;
  value: SeismicResult;
}
const quakeCache = new Map<string, QuakeCacheEntry>();

/**
 * Sismos recientes (magnitud >= 4.0) a menos de 300 km de la ciudad.
 * Devuelve available:false si USGS no responde: la UI no muestra la
 * sección en lugar de afirmar que "no hay sismos". Cache: 15 min.
 */
export async function getRecentQuakes(
  lat: number,
  lon: number,
  minMagnitude: number = QUAKE_MIN_MAGNITUDE,
  maxRadiusKm: number = QUAKE_MAX_RADIUS_KM,
): Promise<SeismicResult> {
  const unavailable: SeismicResult = {
    available: false,
    quakes: [],
    note: 'Alertas sísmicas no disponibles por ahora.',
  };
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return unavailable;
  const key = `${lat.toFixed(2)},${lon.toFixed(2)},${minMagnitude},${maxRadiusKm}`;
  const cached = quakeCache.get(key);
  if (cached && Date.now() - cached.atMs < QUAKE_CACHE_TTL_MS) return cached.value;
  try {
    const url =
      `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson` +
      `&latitude=${lat}&longitude=${lon}&maxradiuskm=${maxRadiusKm}` +
      `&minmagnitude=${minMagnitude}&orderby=time&limit=5`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return unavailable;
    const data = (await res.json()) as {
      features?: Array<{
        id?: string;
        properties?: { mag?: number; place?: string; time?: number; url?: string };
        geometry?: { coordinates?: [number, number] };
      }>;
    };
    const quakes: QuakeAlert[] = [];
    for (const f of data.features ?? []) {
      const mag = f.properties?.mag;
      const coords = f.geometry?.coordinates;
      if (!Number.isFinite(mag) || !coords || coords.length < 2) continue;
      quakes.push({
        id: String(f.id ?? `${f.properties?.time ?? Date.now()}`),
        magnitude: Math.round((mag as number) * 10) / 10,
        place: f.properties?.place ?? 'Ubicación no reportada',
        timeMs: Number(f.properties?.time ?? Date.now()),
        distanceKm: Math.round(haversineKm(lat, lon, coords[1], coords[0])),
        url: f.properties?.url ?? 'https://earthquake.usgs.gov/',
      });
    }
    const value: SeismicResult =
      quakes.length > 0
        ? { available: true, quakes, note: `${quakes.length} sismo(s) reciente(s) cerca.` }
        : { available: true, quakes: [], note: 'Sin sismos recientes cerca (magnitud 4.0+).' };
    quakeCache.set(key, { atMs: Date.now(), value });
    return value;
  } catch {
    return unavailable;
  }
}

/** Clima + sismos en una sola llamada, para la sección "Alertas" de la app. */
export async function getWeatherAndAlerts(
  lat: number,
  lon: number,
): Promise<{ weather: RouteWeather | null; seismic: SeismicResult }> {
  const [weather, seismic] = await Promise.all([getRouteWeather(lat, lon), getRecentQuakes(lat, lon)]);
  return { weather, seismic };
}
