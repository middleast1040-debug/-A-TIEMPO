/**
 * D' UNA — Líneas seguidas (2026-11-23).
 *
 * "Seguir una línea" NO es lo mismo que guardarla en favoritos: seguir
 * significa recibir avisos solo de esa línea (retraso, cancelación o
 * desvío) cuando aparezcan en el feed oficial GTFS-Realtime. Sin
 * cuentas, sin backend: la lista vive en el teléfono de quien la hace
 * (localStorage), igual que los reportes de `routeReportsService.ts`.
 *
 * Reglas de honestidad:
 * - El route_id GTFS solo se toma del mapa OFICIAL generado desde el
 *   GTFS estático de TransMilenio (`gtfsRoutesAll.ts` /
 *   `gtfsRouteIdsBogota.ts`). NUNCA se inventa un mapeo.
 * - Códigos SIN mapeo en el GTFS oficial (C115, A8-1, B1, E21) se
 *   pueden seguir igual, pero quedan con `routeIds: []` y el panel lo
 *   dice claro: sin avisos en vivo para esa línea hasta que aparezca
 *   en el GTFS oficial.
 * - El nombre del operador concesionario NO viene en el feed y NO se
 *   guarda ni se muestra: solo el código de la línea.
 */

import { ROUTE_ID_TO_CODE_ALL, routeLongNameForId } from '../data/gtfsRoutesAll';
import { BOGOTA_ROUTE_IDS } from '../data/gtfsRouteIdsBogota';

/** Clave de la lista de líneas seguidas en localStorage. */
export const FOLLOWED_LINES_STORAGE_KEY = 'duna_lineas_seguidas_v1';

/** Máximo de líneas seguidas (para no convertir la lista en ruido). */
export const MAX_FOLLOWED_LINES = 20;

/** Códigos sin mapeo en el GTFS oficial: seguirlos no da avisos en vivo. */
export const ROUTE_CODES_WITHOUT_GTFS_MAPPING = ['C115', 'A8-1', 'B1', 'E21'] as const;

export interface FollowedLine {
  /** Código de la línea tal como lo conoce el usuario (p. ej. "H27"). */
  routeCode: string;
  /** route_id GTFS oficiales de esa línea (varios por sentidos/variantes). Vacío si no hay mapeo. */
  routeIds: string[];
  /** Destino oficial del GTFS (route_long_name), si se conoce. */
  routeLongName?: string;
  /** Cuándo se empezó a seguir (ms epoch). */
  followedAtMs: number;
}

/** Código → route_id GTFS, invertido del mapa oficial completo. */
const CODE_TO_ROUTE_IDS: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};
  for (const [routeId, code] of Object.entries(ROUTE_ID_TO_CODE_ALL)) {
    if (!map[code]) map[code] = [];
    if (!map[code].includes(routeId)) map[code].push(routeId);
  }
  // La tabla corta de Bogotá es el mismo origen; se mezcla por si el
  // mapa completo se regenera sin alguna de estas 11 rutas.
  for (const [code, ids] of Object.entries(BOGOTA_ROUTE_IDS)) {
    if (!map[code]) map[code] = [];
    for (const id of ids) {
      if (!map[code].includes(id)) map[code].push(id);
    }
  }
  // Suplemento 2026-11-23: el mapa completo (1.057 route_id, feed
  // anterior) no trae A426 ni F426, pero el catálogo GTFS vigente
  // (public/data/gtfs-route-stops.json, 667 rutas) sí: A426 → 14167,
  // F426 → 14168. Sin este suplemento la búsqueda de líneas seguidas
  // cubría 665 códigos en vez de 667 y ambas quedaban como "sin mapeo".
  map['A426'] = ['14167'];
  map['F426'] = ['14168'];
  return map;
})();

/** Destinos oficiales de los dos códigos del suplemento (no están en ROUTE_ID_TO_LONG_NAME_ALL). */
const EXTRA_LONG_NAMES: Record<string, string> = {
  A426: 'Estación Comuneros',
  F426: 'Galán',
};

/** Normaliza un código de línea (" h27 " → "H27"). */
export function normalizeRouteCode(routeCode: string): string {
  return routeCode.trim().toUpperCase();
}

/** ¿El código tiene forma de código de línea (letras/números/guion)? */
export function isValidRouteCode(routeCode: string): boolean {
  const code = normalizeRouteCode(routeCode);
  return code.length >= 1 && code.length <= 12 && /^[A-Z0-9][A-Z0-9-]*$/.test(code);
}

/**
 * route_id GTFS oficiales de un código, o [] si el código no está en el
 * GTFS oficial. Nunca inventa: si no hay mapeo, devuelve [].
 */
export function resolveRouteIdsForCode(routeCode: string): string[] {
  const ids = CODE_TO_ROUTE_IDS[normalizeRouteCode(routeCode)];
  return ids ? [...ids] : [];
}

/** Destino oficial del GTFS para un código (primer route_id con nombre), o undefined. */
export function routeLongNameForCode(routeCode: string): string | undefined {
  const code = normalizeRouteCode(routeCode);
  if (EXTRA_LONG_NAMES[code]) return EXTRA_LONG_NAMES[code];
  const ids = resolveRouteIdsForCode(routeCode);
  for (const id of ids) {
    const name = routeLongNameForId(id);
    if (name) return name;
  }
  return undefined;
}

/** ¿Este código está en el GTFS oficial de Bogotá? */
export function hasGtfsMapping(routeCode: string): boolean {
  return resolveRouteIdsForCode(routeCode).length > 0;
}

function storageAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readStored(): FollowedLine[] {
  if (!storageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(FOLLOWED_LINES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const lines: FollowedLine[] = [];
    for (const item of parsed) {
      const entry = item as Partial<FollowedLine>;
      if (typeof entry?.routeCode !== 'string' || !isValidRouteCode(entry.routeCode)) continue;
      lines.push({
        routeCode: normalizeRouteCode(entry.routeCode),
        routeIds: Array.isArray(entry.routeIds)
          ? entry.routeIds.filter((id): id is string => typeof id === 'string')
          : resolveRouteIdsForCode(entry.routeCode),
        routeLongName: typeof entry.routeLongName === 'string' ? entry.routeLongName : undefined,
        followedAtMs:
          typeof entry.followedAtMs === 'number' && Number.isFinite(entry.followedAtMs)
            ? entry.followedAtMs
            : Date.now(),
      });
    }
    return lines;
  } catch {
    return [];
  }
}

function writeStored(lines: FollowedLine[]): void {
  if (!storageAvailable()) return;
  try {
    window.localStorage.setItem(FOLLOWED_LINES_STORAGE_KEY, JSON.stringify(lines.slice(0, MAX_FOLLOWED_LINES)));
  } catch {
    // Sin almacenamiento: la lista vive solo en esta sesión.
  }
}

/** Lista de líneas seguidas, en el orden en que se siguieron. */
export function getFollowedLines(): FollowedLine[] {
  return readStored();
}

/** ¿Ya se sigue esta línea? */
export function isFollowed(routeCode: string): boolean {
  const code = normalizeRouteCode(routeCode);
  return readStored().some((line) => line.routeCode === code);
}

export type FollowLineResult =
  | { ok: true; line: FollowedLine; alreadyFollowed: boolean }
  | { ok: false; reason: 'codigo_invalido' | 'limite_alcanzado' };

/**
 * Empieza a seguir una línea. Si ya se seguía, no duplica.
 * `routeId` opcional: un route_id concreto cuando el llamador ya lo
 * conoce (p. ej. desde el feed en vivo); si no se pasa, se resuelve
 * desde el mapa oficial. Nunca se guarda un route_id que no venga de
 * una de esas dos fuentes.
 */
export function followLine(routeCode: string, routeId?: string): FollowLineResult {
  const code = normalizeRouteCode(routeCode);
  if (!isValidRouteCode(code)) return { ok: false, reason: 'codigo_invalido' };
  const lines = readStored();
  const existing = lines.find((line) => line.routeCode === code);
  if (existing) return { ok: true, line: existing, alreadyFollowed: true };
  if (lines.length >= MAX_FOLLOWED_LINES) return { ok: false, reason: 'limite_alcanzado' };
  const routeIds = resolveRouteIdsForCode(code);
  if (routeId && /^\d+$/.test(routeId.trim()) && !routeIds.includes(routeId.trim())) {
    routeIds.push(routeId.trim());
  }
  const line: FollowedLine = {
    routeCode: code,
    routeIds,
    routeLongName: routeLongNameForCode(code),
    followedAtMs: Date.now(),
  };
  lines.push(line);
  writeStored(lines);
  return { ok: true, line, alreadyFollowed: false };
}

/** Deja de seguir una línea. Devuelve true si estaba seguida. */
export function unfollowLine(routeCode: string): boolean {
  const code = normalizeRouteCode(routeCode);
  const lines = readStored();
  const next = lines.filter((line) => line.routeCode !== code);
  if (next.length === lines.length) return false;
  writeStored(next);
  return true;
}

/** Todos los route_id GTFS de las líneas seguidas (para filtrar el feed). */
export function getFollowedRouteIds(): string[] {
  const ids: string[] = [];
  for (const line of readStored()) {
    for (const id of line.routeIds) {
      if (!ids.includes(id)) ids.push(id);
    }
  }
  return ids;
}
