import {
  classifyCatalogRoute,
  systemColorForKind,
  type CatalogRouteKind,
  type CatalogSystemColor,
} from '../services/gtfsCatalogService';
import type { Route } from '../types/transit';

/**
 * Colores reales de bus en Bogotá (rediseño premium aprobado por Jose
 * 2026-12-08): el chip del código y el marcador llevan el color de su
 * bus. Troncal rojo, zonal azul, alimentador verde, complementario
 * AMARILLO (decisión de Jose 2026-12-08, como antes del rediseño),
 * dual naranja, especial morado.
 *
 * La clasificación por tipo de ruta vive en gtfsCatalogService
 * (classifyCatalogRoute, con la fracción de paradas de estación del
 * GTFS oficial); aquí solo se traduce tipo → color de chip.
 */
export const BUS_CHIP_COLORS: Record<CatalogRouteKind, { bg: string; fg: string }> = {
  troncal: { bg: '#D62828', fg: '#FFFFFF' },
  zonal: { bg: '#0B4FFF', fg: '#FFFFFF' },
  alimentador: { bg: '#1FA85C', fg: '#FFFFFF' },
  complementario: { bg: '#FFC400', fg: '#0A1E4A' },
  dual: { bg: '#F97316', fg: '#FFFFFF' },
  especial: { bg: '#7C3AED', fg: '#FFFFFF' },
};

/** Tipo de ruta de una ruta de la app (curada o del catálogo). */
export function busKindForRoute(route: Pick<Route, 'code' | 'type'>): CatalogRouteKind {
  if (route.type === 'alimentador') return 'alimentador';
  if (route.type === 'transmilenio' || route.type === 'brt' || route.type === 'cable') {
    return 'troncal';
  }
  // SITP / metro / tranvía: clasifica por patrón de código (A426 zonal,
  // 16-3 alimentador, TC complementario, SE especial, duales conocidos).
  // Letra+2 dígitos sin paradas cae en zonal: para las rutas curadas el
  // type ya decidió arriba, así que aquí no se inventa un troncal.
  return classifyCatalogRoute(route.code);
}

/** Códigos letra+dígitos que NO son troncal (ver gtfsCatalogService). */
const KNOWN_ZONAL_CODES = new Set(['Z8', 'C1', 'P7']);

/**
 * Tipo de ruta solo desde el código (cuando no hay objeto Route ni
 * entrada del catálogo con paradas). Alimentador/complementario/
 * especial/dual salen del patrón oficial; letra+2 dígitos es troncal
 * salvo la serie T (zonal) y las excepciones conocidas. Donde el
 * catálogo GTFS está cargado (mapa), manda su clasificación real.
 */
export function busKindForCode(code: string): CatalogRouteKind {
  const c = code.trim().toUpperCase();
  if (KNOWN_ZONAL_CODES.has(c)) return 'zonal';
  const byPattern = classifyCatalogRoute(c);
  if (byPattern !== 'zonal') return byPattern;
  if (/^[A-SU-Z]\d{2}$/.test(c)) return 'troncal';
  return 'zonal';
}

/** Estilo inline del chip de código en el color de su bus. */
export function busChipStyle(
  code: string,
  route?: Pick<Route, 'code' | 'type'>,
): { backgroundColor: string; color: string } {
  const kind = route ? busKindForRoute(route) : busKindForCode(code);
  const c = BUS_CHIP_COLORS[kind];
  return { backgroundColor: c.bg, color: c.fg };
}

/** Color de carrocería (imagen cenital/lateral) para un tipo de ruta. */
export function busImageColorForKind(kind: CatalogRouteKind): CatalogSystemColor {
  return systemColorForKind(kind);
}
