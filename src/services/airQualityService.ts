/**
 * D' UNA — Calidad del aire (Fase 2, 2026-11-20).
 *
 * OpenAQ v3 (https://docs.openaq.org): mediciones de estaciones
 * gubernamentales en 100+ países, Colombia incluida (Bogotá y Medellín
 * tienen estaciones). Clave GRATIS con solo un email (header X-API-Key).
 *
 * REGLA DE ORO: sin clave configurada NO se llama a la API y la app no
 * muestra nada de aire. Nunca se inventan valores. La clave es opcional:
 * VITE_OPENAQ_API_KEY (ver .env.example).
 *
 * Categoría de PM2.5 (µg/m³, referencia OMS/EPA simplificada):
 * ≤12 Buena · ≤35 Moderada · ≤55 Dañina para grupos sensibles ·
 * ≤150 Dañina · más, Muy dañina.
 */

export interface AirQuality {
  available: boolean;
  pm25?: number;
  pm10?: number;
  /** Categoría en español según PM2.5 (o PM10 si no hay PM2.5). */
  category: string;
  /** Nota honesta para la UI. */
  note: string;
  source: 'openaq';
}

const FETCH_TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 15 * 60 * 1000;

function readEnv(key: string): string | undefined {
  try {
    const metaEnv = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    ).env;
    return metaEnv?.[key] || undefined;
  } catch {
    return undefined;
  }
}

function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

function pm25Category(pm25: number): string {
  if (pm25 <= 12) return 'Buena';
  if (pm25 <= 35) return 'Moderada';
  if (pm25 <= 55) return 'Dañina para grupos sensibles';
  if (pm25 <= 150) return 'Dañina';
  return 'Muy dañina';
}

interface AirCacheEntry {
  atMs: number;
  value: AirQuality;
}
const airCache = new Map<string, AirCacheEntry>();

/**
 * Calidad del aire cerca de una coordenada. Sin clave OpenAQ devuelve
 * available:false y la UI no muestra la sección. Cache en memoria: 15 min.
 */
export async function getAirQuality(lat: number, lon: number): Promise<AirQuality> {
  const unavailable: AirQuality = {
    available: false,
    category: '',
    note: 'Calidad del aire no disponible (falta la clave gratuita de OpenAQ).',
    source: 'openaq',
  };
  const apiKey = readEnv('VITE_OPENAQ_API_KEY');
  if (!apiKey) return unavailable;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return unavailable;

  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = airCache.get(key);
  if (cached && Date.now() - cached.atMs < CACHE_TTL_MS) return cached.value;

  try {
    const url =
      `https://api.openaq.org/v3/latest?coordinates=${lat},${lon}` +
      `&radius=25000&limit=100`;
    const res = await fetchWithTimeout(url, { headers: { 'X-API-Key': apiKey } });
    if (!res.ok) return unavailable;
    const data = (await res.json()) as {
      results?: Array<{
        parameter?: { name?: string };
        value?: number;
      }>;
    };
    let pm25: number | undefined;
    let pm10: number | undefined;
    for (const r of data.results ?? []) {
      const name = r.parameter?.name;
      if (name === 'pm25' && Number.isFinite(r.value)) pm25 = Math.round(r.value as number);
      if (name === 'pm10' && Number.isFinite(r.value)) pm10 = Math.round(r.value as number);
    }
    if (pm25 === undefined && pm10 === undefined) return unavailable;
    const reference = pm25 ?? pm10 as number;
    const value: AirQuality = {
      available: true,
      pm25,
      pm10,
      category: pm25Category(reference),
      note:
        pm25 !== undefined
          ? `PM2.5 ${pm25} µg/m³ · ${pm25Category(pm25)}`
          : `PM10 ${pm10} µg/m³`,
      source: 'openaq',
    };
    airCache.set(key, { atMs: Date.now(), value });
    return value;
  } catch {
    return unavailable;
  }
}
