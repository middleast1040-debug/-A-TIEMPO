/**
 * D' UNA — Paraderos OFICIALES de Bogotá (Fase 5, 2026-11-20).
 *
 * Fuente: GTFS estático OFICIAL de TransMilenio
 * (https://gtfs.transmilenio.gov.co/GTFS.zip, feed 2026, stops.txt).
 * Se usan el nombre y el código OFICIALES tal como vienen en el GTFS
 * (stop_name y stop_code), NO los nombres cortos inventados que la app
 * tenía puestos a mano (CL100, HER…). Ejemplos verificados:
 * - "Escuela de Caballería", código 165A01_TM (4.684098, -74.036300)
 * - "K7  - CL106", código BD-048A (4.684454, -74.036137)
 *
 * El GTFS NO trae la dirección del paradero (no hay columna de dirección
 * en stops.txt): la dirección se obtiene aparte con geocodificación
 * inversa (Nominatim) y siempre se etiqueta como aproximada, nunca se
 * inventa. El texto exacto del aviso dentro del bus tampoco está en
 * ningún feed verificado: no se muestra como si fuera oficial.
 *
 * El archivo public/data/bogota-stops.json (500 KB, 8.171 paraderos con
 * código + nombre + coordenadas; 164 filas del stops.txt se descartaron
 * por no tener código, nombre o coordenadas) se carga BAJO DEMANDA con
 * fetch, solo cuando se usa el buscador de bus: no pesa el bundle ni la
 * carga inicial de la app.
 */

export interface OfficialStop {
  /** Código oficial del paradero (stop_code, p. ej. "165A01_TM"). */
  code: string;
  /** stop_id del GTFS (p. ej. "56549"). */
  id: string;
  /** Nombre oficial del paradero (stop_name, p. ej. "Escuela de Caballería"). */
  name: string;
  lat: number;
  lon: number;
}

export interface NearestStop extends OfficialStop {
  /** Distancia en metros desde el punto consultado. */
  distanceM: number;
}

let stopsCache: OfficialStop[] | null = null;
let stopsPromise: Promise<OfficialStop[]> | null = null;

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Carga los paraderos oficiales (una sola vez por sesión). Devuelve []
 * si el JSON no se puede cargar: el llamador muestra solo nombre/código
 * del bus, nunca inventa un paradero.
 */
export async function loadOfficialStops(): Promise<OfficialStop[]> {
  if (stopsCache) return stopsCache;
  if (stopsPromise) return stopsPromise;
  stopsPromise = (async (): Promise<OfficialStop[]> => {
    try {
      const res = await fetch('/data/bogota-stops.json');
      if (!res.ok) return [];
      const data: unknown = await res.json();
      const list = (data as { stops?: unknown }).stops;
      if (!Array.isArray(list)) return [];
      const stops: OfficialStop[] = [];
      for (const row of list) {
        if (!Array.isArray(row) || row.length < 5) continue;
        const [code, id, name, lat, lon] = row as [unknown, unknown, unknown, unknown, unknown];
        if (typeof code !== 'string' || typeof name !== 'string') continue;
        if (typeof lat !== 'number' || typeof lon !== 'number') continue;
        stops.push({ code, id: String(id ?? ''), name, lat, lon });
      }
      stopsCache = stops;
      return stops;
    } catch {
      return [];
    }
  })();
  return stopsPromise;
}

/** Normaliza texto para buscar: minúsculas y sin tildes. */
function normalizeForSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Busca paraderos oficiales por nombre o código (8.171 de Bogotá).
 * Orden: nombre empieza-con primero, luego nombre contiene, luego
 * código empieza-con/contiene. Consulta vacía → []. Usa la caché de
 * loadOfficialStops(): el JSON se carga bajo demanda una sola vez.
 */
export async function searchOfficialStops(query: string, limit = 8): Promise<OfficialStop[]> {
  const q = normalizeForSearch(query);
  if (!q) return [];
  const stops = await loadOfficialStops();
  if (stops.length === 0) return [];
  const scored: Array<{ stop: OfficialStop; rank: number }> = [];
  for (const stop of stops) {
    const name = normalizeForSearch(stop.name);
    const code = normalizeForSearch(stop.code);
    let rank = -1;
    if (name.startsWith(q)) rank = 0;
    else if (name.includes(q)) rank = 1;
    else if (code.startsWith(q)) rank = 2;
    else if (code.includes(q)) rank = 3;
    if (rank >= 0) scored.push({ stop, rank });
  }
  scored.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.stop.name.length - b.stop.name.length ||
      a.stop.name.localeCompare(b.stop.name),
  );
  return scored.slice(0, limit).map((s) => s.stop);
}

/** El paradero oficial más cercano a una posición, o null si no hay datos. */
export async function findNearestOfficialStop(lat: number, lon: number): Promise<NearestStop | null> {
  const stops = await loadOfficialStops();
  if (stops.length === 0) return null;
  let best: OfficialStop | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const stop of stops) {
    const d = haversineM(lat, lon, stop.lat, stop.lon);
    if (d < bestD) {
      bestD = d;
      best = stop;
    }
  }
  if (!best) return null;
  return { ...best, distanceM: Math.round(bestD) };
}
