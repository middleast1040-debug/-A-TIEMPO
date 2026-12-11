/**
 * D' UNA — Catálogo COMPLETO de rutas de Bogotá (2026-11-23).
 *
 * Fuente: GTFS estático OFICIAL de TransMilenio
 * (https://gtfs.transmilenio.gov.co/GTFS.zip, feed 2026),
 * `public/data/gtfs-route-stops.json`: 667 rutas (short_name) con
 * paradas, headsigns y códigos. Se sirve en /data/gtfs-route-stops.json.
 *
 * El JSON (4,6 MB) se carga BAJO DEMANDA con fetch, solo cuando se usa
 * el buscador de rutas: NUNCA se importa al bundle ni a la carga
 * inicial. La carga se cachea en memoria una sola vez por sesión.
 *
 * Clasificación por tipo (verificada contra los datos, no adivinada).
 * 6 sistemas (decisión de Jose 2026-11-24: el color del bus cambia por
 * sistema; mapeo en systemColorForKind):
 * - Troncal TM (rojo): CABLE; un dígito (1–8: solo estaciones, 11–27
 *   paradas); letra(s) + 2 dígitos con fracción de paradas de estación
 *   ≥ 0,75 (H27, B18, F28, C15, D20, K43, F63/Z63/Z61, FZ63…).
 * - Dual (naranja): letra(s) + 2 dígitos, o códigos con guion, con
 *   fracción de estación entre 0,20 y 0,75: paran en estaciones Y en
 *   paraderos de calle. En el feed la separación es limpia: zonales
 *   ≤ 0,17 (T52), duales 0,25–0,50, troncales ≥ 0,75. Los 5 duales
 *   conocidos (M82 0,29, M86 0,37, K86 0,25, D81 0,36, L81 0,35) se
 *   reconocen además por código (KNOWN_DUAL_CODES), por si el feed
 *   cambia; los combos de ciclovía / doble código caen por la banda
 *   (M82-L82 0,31, M86-K86 0,25, P85-M85 0,50, MC84 0,31, MK86 0,37,
 *   ML82 0,29). Reparto 2026: 11 duales de 667.
 * - Alimentador (verde): patrón N-N con variantes (1-1, 9-1, 16-3,
 *   6-1C, 10-3C…).
 * - Complementario (amarillo): SOLO por prefijo de código `TC`
 *   (TC10/TC14/TC30: barrio → portal, como TransMilenio define el
 *   servicio complementario). HEURÍSTICA, no verificable en el GTFS:
 *   el JSON no trae route_desc, agencia ni route_type (todo es
 *   route_type 3) y ninguna página oficial etiqueta la serie TC como
 *   complementaria. Los ejemplos oficiales antiguos de complementario
 *   (20-4, 22-3, 18-2, códigos N-N) ya NO están en el feed 2026; si
 *   una complementaria usara otro código hoy, caería en zonal (azul).
 * - Especial (morado): SOLO por prefijo de código `SE` (SE10/SE14:
 *   "Servicio Especial"). Misma advertencia que complementario:
 *   heurística por prefijo, sin campo GTFS que la confirme.
 * - Zonal SITP (azul): todo lo demás (una letra + 3 dígitos, dos
 *   letras + dígitos, solo dígitos de 2–3 cifras…).
 * NOTA DE COLOR: en las páginas oficiales de TransMilenio el
 * complementario es naranja y el especial vinotinto; D' UNA usa
 * amarillo para complementario y naranja para dual por decisión de
 * Jose (2026-11-24). El mapeo que vale en la app es systemColorForKind.
 * La regla ingenua "una letra + dígitos = troncal" es FALSA y aquí NO
 * se usa: Z8 es zonal en INITIAL_BOGOTA_ROUTES (196 paradas barriales),
 * igual que C1 y P7; y 23 códigos letra+2 dígitos son zonales (serie T:
 * T04, T06, T25…, serie E: E25, E44, E61, N16, P24, P39, P44, P49).
 * Por eso la letra+2 dígitos se decide por sus paradas: fracción de
 * paradas de estación (nombres "Portal…", "… A - 2 ó 5", "… T2", "Est.…")
 * en el sentido 0. Dos umbrales: ≥ 0,75 troncal, [0,20, 0,75) dual,
 * < 0,20 zonal. Verificación contra INITIAL_BOGOTA_ROUTES: 11 de las
 * 12 rutas curadas clasifican igual (H27/B18/F28/C15/D20/K43 troncal;
 * Z8/330 zonal; 2-1/16-3 alimentador); la 12ª es M86, que el
 * clasificador viejo ponía en troncal y ahora queda en dual — es la
 * corrección buscada (la ruta curada ya se llama "Dual K7" y su type
 * 'transmilenio' no se toca aquí). C115 no está en el catálogo: es un
 * código curado sin mapeo GTFS (ya documentado en followedLinesService).
 * gtfsColombiaService.ts NO trae tipos de ruta (todo route_type 3).
 *
 * Códigos ambiguos (se reportan, no se adivinan):
 * - CSM: lanzadera de 2 paradas San Mateo ↔ Portal Sur; por patrón
 *   cae en zonal, pero funcionalmente parece alimentador. Sin
 *   route_type en el GTFS no se puede afirmar: queda zonal.
 * - T52: fracción de estación 0,17, justo bajo el umbral 0,20 → zonal.
 * - F63 / Z63 / Z61: fracción 0,75–0,80 → troncal por sus paradas.
 * - M82-L82 / M86-K86 / P85-M85: servicios de ciclovía (domingo) con
 *   dos códigos unidos por guion; se clasifican por sus paradas
 *   (0,25–0,50 → dual).
 * - MC84 / MK86 / ML82: doble código sin guion (M84+C84, M86+K86,
 *   M82+L82); antes caían en zonal por no encajar en ningún patrón,
 *   ahora la banda [0,20, 0,75) los pone en dual. FZ63 (0,75) queda
 *   troncal, como F63/Z63.
 * - SE10/SE14 y TC10/TC14/TC30: ver arriba; su sistema se afirma
 *   solo por el prefijo del código, no por ningún dato del GTFS.
 *
 * headwayMinutes NO está en el GTFS: no se inventa. toAppRoute() deja
 * el campo indefinido (Route.headwayMinutes es opcional) y los cálculos
 * usan el genérico de 6 min que la UI ya usaba como fallback
 * (rankedBuses, BusLocatorSection); la pantalla dice "Horario estimado".
 */

import type { Route, TransitType } from '../types/transit';

export type CatalogRouteKind =
  | 'troncal'
  | 'zonal'
  | 'alimentador'
  | 'complementario'
  | 'dual'
  | 'especial';

/**
 * Color del bus en el mapa según el sistema (decisión de Jose
 * 2026-11-24). Este es el mapeo canónico junto al clasificador y el
 * mapa (TransitMapLibreContainer) lo importa desde aquí — ya no tiene
 * mapeo propio. Rediseño premium 2026-12-08: Jose decidió ese mismo
 * día que el complementario sigue AMARILLO (no naranja oficial);
 * dual → naranja, especial → morado.
 */
export type CatalogSystemColor =
  | 'rojo'
  | 'azul'
  | 'verde'
  | 'amarillo'
  | 'naranja'
  | 'morado';

export function systemColorForKind(kind: CatalogRouteKind): CatalogSystemColor {
  if (kind === 'zonal') return 'azul';
  if (kind === 'alimentador') return 'verde';
  if (kind === 'complementario') return 'amarillo';
  if (kind === 'dual') return 'naranja';
  if (kind === 'especial') return 'morado';
  return 'rojo';
}

/** Parada de una ruta del catálogo (stop del GTFS oficial). */
export interface CatalogStop {
  stopId: string;
  code: string;
  name: string;
  lat: number;
  lon: number;
}

/** Un sentido de una ruta (direction_id "0" / "1" / …). */
export interface CatalogDirection {
  id: string;
  /** Headsign oficial, p. ej. "hacia Portal Tunal T2". */
  label: string;
  stops: CatalogStop[];
}

/** Una ruta del catálogo GTFS oficial de Bogotá. */
export interface CatalogRoute {
  /** Código corto oficial (short_name): H27, Z8, 1-1, CABLE… */
  code: string;
  /** route_id GTFS (p. ej. "14079" para H27). */
  routeId: string;
  /** Nombre largo oficial (long_name): "Portal Tunal". */
  longName: string;
  kind: CatalogRouteKind;
  directions: CatalogDirection[];
}

/** Total de rutas del catálogo oficial (667 en el feed 2026). */
export const CATALOG_ROUTE_COUNT = 667;

/**
 * Códigos cuya clasificación por patrón es ambigua y se deja como está
 * (ver cabecera): CSM parece alimentador pero no hay dato que lo afirme.
 */
export const CATALOG_AMBIGUOUS_CODES = ['CSM'] as const;

const CATALOG_URL = '/data/gtfs-route-stops.json';

/** Parada con nombre de estación troncal ("Portal…", "Calle 100 A - 2 ó 5", "… T2", "Est.…"). */
const STATION_STOP_RE = /\s[A-E] - \d|Portal| T\d|Est\./;

/** Fracción de paradas de estación en el sentido 0 (0 si no hay paradas). */
function stationStopFraction(entry: GtfsRouteJson): number {
  const stops = entry.directions?.[0]?.stops ?? [];
  if (stops.length === 0) return 0;
  let station = 0;
  for (const stop of stops) {
    if (typeof stop.name === 'string' && STATION_STOP_RE.test(stop.name)) station += 1;
  }
  return station / stops.length;
}

/** Duales conocidos (M82/M86/K86/D81/L81): se reconocen por código además
 * de por la banda de fracción, por si el feed cambia. Ver cabecera. */
const KNOWN_DUAL_CODES = new Set(['M82', 'M86', 'K86', 'D81', 'L81']);

/** Series por prefijo, HEURÍSTICA sin campo GTFS que la confirme (ver
 * cabecera): SE = Servicio Especial, TC = serie complementaria
 * (barrio → portal). Solo existen SE10/SE14 y TC10/TC14/TC30 en el
 * feed 2026; cualquier otra ruta de esos sistemas con otro código
 * caerá en zonal. */
const ESPECIAL_PREFIX_RE = /^SE\d+[A-Z]?$/;
const COMPLEMENTARIO_PREFIX_RE = /^TC\d+[A-Z]?$/;

/**
 * Decide letra(s)+2 dígitos (o código con guion / doble código) por su
 * fracción de paradas de estación: ≥ 0,75 troncal (solo estaciones),
 * [0,20, 0,75) dual (estaciones + paraderos de calle), < 0,20 zonal.
 * Sin paradas (entry ausente o vacío) la fracción es 0 → zonal.
 */
function kindByStationFraction(entry?: GtfsRouteJson): CatalogRouteKind {
  const frac = entry ? stationStopFraction(entry) : 0;
  if (frac >= 0.75) return 'troncal';
  if (frac >= 0.2) return 'dual';
  return 'zonal';
}

/**
 * Clasifica un código por patrón + paradas. `entry` solo se usa para
 * decidir la letra+2 dígitos y los códigos con guion / doble código.
 * DEFECTO: todo lo que no encaja en ningún patrón cae en 'zonal'
 * (último `return 'zonal'`); el defecto del MAPA es otro (rojo, el
 * `return 'rojo'` de systemColorForKind, que el mapa aplica cuando no
 * conoce el tipo con `?? 'troncal'`).
 */
export function classifyCatalogRoute(code: string, entry?: GtfsRouteJson): CatalogRouteKind {
  if (code === 'CABLE') return 'troncal';
  if (/^\d+-\d+[A-Z]?$/.test(code)) return 'alimentador';
  if (/^\d$/.test(code)) return 'troncal';
  if (/^[A-Z]\d$/.test(code)) return 'troncal'; // C1, P7, Z8: servicios troncales
  if (ESPECIAL_PREFIX_RE.test(code)) return 'especial';
  if (COMPLEMENTARIO_PREFIX_RE.test(code)) return 'complementario';
  if (KNOWN_DUAL_CODES.has(code)) return 'dual';
  if (/^[A-Z]{1,2}\d{2}[A-Z]?$/.test(code)) return kindByStationFraction(entry);
  if (code.includes('-')) return kindByStationFraction(entry);
  return 'zonal';
}

/** Tipo Route de la app que corresponde a cada tipo de catálogo.
 * Dual, complementario y especial son buses SITP: caen en 'sitp'
 * (el `return 'sitp'` final). */
export function transitTypeForKind(kind: CatalogRouteKind, code: string): TransitType {
  if (code === 'CABLE') return 'cable';
  if (kind === 'troncal') return 'transmilenio';
  if (kind === 'alimentador') return 'alimentador';
  return 'sitp';
}

interface GtfsStopJson {
  stop_id: string;
  code: string;
  name: string;
  lat: number;
  lon: number;
}

interface GtfsDirectionJson {
  id: string;
  label: string;
  stops: GtfsStopJson[];
}

export interface GtfsRouteJson {
  route_id: string;
  short_name: string;
  long_name: string;
  directions: GtfsDirectionJson[];
}

interface GtfsCatalogJson {
  count?: number;
  routes: Record<string, GtfsRouteJson>;
}

let catalogCache: CatalogRoute[] | null = null;
let catalogPromise: Promise<CatalogRoute[]> | null = null;

function normalizeForSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/** Carga el catálogo completo (una sola vez por sesión). [] si no se puede cargar. */
export async function loadCatalog(): Promise<CatalogRoute[]> {
  if (catalogCache) return catalogCache;
  if (catalogPromise) return catalogPromise;
  catalogPromise = (async (): Promise<CatalogRoute[]> => {
    try {
      const res = await fetch(CATALOG_URL);
      if (!res.ok) return [];
      const data = (await res.json()) as GtfsCatalogJson;
      const raw = data?.routes;
      if (!raw || typeof raw !== 'object') return [];
      const list: CatalogRoute[] = [];
      for (const [code, entry] of Object.entries(raw)) {
        if (!entry || typeof entry.long_name !== 'string') continue;
        list.push({
          code,
          routeId: String(entry.route_id ?? ''),
          longName: entry.long_name,
          kind: classifyCatalogRoute(code, entry),
          directions: (entry.directions ?? []).map((d) => ({
            id: String(d.id ?? ''),
            label: typeof d.label === 'string' ? d.label : '',
            stops: (d.stops ?? []).map((s) => ({
              stopId: String(s.stop_id ?? ''),
              code: typeof s.code === 'string' ? s.code : '',
              name: typeof s.name === 'string' ? s.name : '',
              lat: typeof s.lat === 'number' ? s.lat : 0,
              lon: typeof s.lon === 'number' ? s.lon : 0,
            })),
          })),
        });
      }
      list.sort((a, b) => a.code.localeCompare(b.code));
      catalogCache = list;
      return list;
    } catch {
      // Sin catálogo no se inventa nada: el llamador usa las rutas curadas.
      catalogPromise = null;
      return [];
    }
  })();
  return catalogPromise;
}

/** ¿Cuántas rutas trae el catálogo cargado? (0 si aún no cargó o falló.) */
export async function getCatalogCount(): Promise<number> {
  return (await loadCatalog()).length;
}

/** Desglose del catálogo por tipo (6 sistemas). */
export async function getCatalogKindCounts(): Promise<Record<CatalogRouteKind, number>> {
  const counts: Record<CatalogRouteKind, number> = {
    troncal: 0,
    zonal: 0,
    alimentador: 0,
    complementario: 0,
    dual: 0,
    especial: 0,
  };
  for (const route of await loadCatalog()) counts[route.kind] += 1;
  return counts;
}

/**
 * Busca rutas por código o nombre. Orden: código empieza-con, luego
 * nombre EXACTO, luego nombre empieza-con, luego contiene (código o
 * nombre). Insensible a mayúsculas y tildes. Desempate dentro de cada
 * rango por código. Se acumulan TODOS los matches antes de cortar a
 * `limit`: cortar el bucle al llenar el tope dejaba fuera a rutas de
 * código tardío con mejor rango (p. ej. buscar "Portal Tunal" llenaba
 * los 8 con alimentadores 6-x que "contienen" y nunca evaluaba a H27,
 * cuyo long_name es exactamente "Portal Tunal"). Consulta vacía →
 * primeras `limit` del tipo pedido (para hojear por chips). `kind`
 * filtra por tipo.
 */
export async function searchRoutes(
  query: string,
  limit = 8,
  kind: CatalogRouteKind | 'all' = 'all',
): Promise<CatalogRoute[]> {
  const routes = await loadCatalog();
  const pool = kind === 'all' ? routes : routes.filter((r) => r.kind === kind);
  const q = normalizeForSearch(query);
  if (!q) return pool.slice(0, limit);
  const scored: Array<{ route: CatalogRoute; rank: number }> = [];
  for (const route of pool) {
    const code = normalizeForSearch(route.code);
    const name = normalizeForSearch(route.longName);
    let rank = -1;
    if (code.startsWith(q)) rank = 0;
    else if (name === q) rank = 1;
    else if (name.startsWith(q)) rank = 2;
    else if (code.includes(q) || name.includes(q)) rank = 3;
    if (rank >= 0) scored.push({ route, rank });
  }
  scored.sort(
    (a, b) => a.rank - b.rank || a.route.code.localeCompare(b.route.code),
  );
  return scored.slice(0, limit).map((s) => s.route);
}

/** Una ruta por su código (insensible a mayúsculas/espacios), o undefined. */
export async function getRouteByCode(code: string): Promise<CatalogRoute | undefined> {
  const wanted = code.trim().toUpperCase();
  if (!wanted) return undefined;
  const routes = await loadCatalog();
  return routes.find((r) => r.code.toUpperCase() === wanted);
}

/** Sentidos de una ruta (o [] si el código no está en el catálogo). */
export async function getRouteDirections(code: string): Promise<CatalogDirection[]> {
  const route = await getRouteByCode(code);
  return route ? route.directions : [];
}

/** Paradas de una ruta en un sentido (por defecto "0"), o []. */
export async function getStopsForRoute(
  code: string,
  directionId = '0',
): Promise<CatalogStop[]> {
  const route = await getRouteByCode(code);
  if (!route) return [];
  const dir =
    route.directions.find((d) => d.id === directionId) ?? route.directions[0];
  return dir ? dir.stops : [];
}

/**
 * Adapta una ruta del catálogo al tipo Route que espera el resto de
 * la app. id `gtfs-<route_id>` (distinto de los curados `tm-…`).
 * - name = long_name oficial; destination = headsign del sentido 0 sin
 *   el "hacia " (o el long_name si no hay headsign).
 * - origin / popularStop = primera parada del sentido 0.
 * - zone = "GTFS oficial · Bogotá" (no hay corredor conocido en el GTFS).
 * - headwayMinutes NO está en el GTFS: queda indefinido a propósito.
 *   Los cálculos usan el genérico de 6 min y la UI dice "Horario estimado".
 */
export function toAppRoute(entry: CatalogRoute): Route {
  const dir0 = entry.directions[0];
  const firstStop = dir0?.stops[0];
  const headsign = (dir0?.label ?? '').replace(/^hacia\s+/i, '').trim();
  return {
    id: `gtfs-${entry.routeId || entry.code}`,
    code: entry.code,
    type: transitTypeForKind(entry.kind, entry.code),
    name: entry.longName,
    origin: firstStop?.name ?? entry.longName,
    destination: headsign || entry.longName,
    popularStop: firstStop?.name ?? entry.longName,
    zone: 'GTFS oficial · Bogotá',
    // headwayMinutes: sin dato en el GTFS — no se inventa (ver cabecera).
    accentColor: '#0A1E4A',
  };
}
