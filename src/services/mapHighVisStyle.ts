/**
 * D' UNA — Modo "Alta visibilidad" del mapa (2026-11-28, Jose aprobó la
 * muestra: fondo casi negro, calles apagadas, ruta amarilla gruesa,
 * letreros grandes; inspirado en el modo que Google prueba en Android
 * Auto, pero con los colores propios de D' UNA — la ruta sigue
 * #FFC400, no morado).
 *
 * Este módulo es PURO (sin DOM ni React): transforma un estilo vectorial
 * MapLibre (style.json v8) en su variante de alta visibilidad. Se puede
 * probar bajo Node con tsx contra el JSON real del estilo oscuro.
 *
 * El modo es una elección de ESTILO, independiente del tema día/noche:
 * en los dos casos se parte del estilo oscuro y se transforma. Si la
 * descarga o la transformación falla, el mapa cae al estilo plano local
 * de alta visibilidad (buildFlatStyle con highVis).
 */
import type { StyleSpecification } from 'maplibre-gl';

/** Fondo casi negro, como en la muestra aprobada. */
export const HIGH_VIS_BACKGROUND = '#050505';
/** Agua apagada, sin reflejos. */
export const HIGH_VIS_WATER = '#0A121C';
/** Parques y vegetación: verde muy oscuro y apagado, nunca vivo. */
export const HIGH_VIS_PARK = '#0F1A11';
/** Calles principales: gris apagado que se lee sobre el negro. */
export const HIGH_VIS_ROAD_MAJOR = '#3D3D44';
/** Calles menores: gris más oscuro, con definición. */
export const HIGH_VIS_ROAD_MINOR = '#26262B';
/** Letreros del estilo remoto: blancos con halo negro. */
export const HIGH_VIS_LABEL_TEXT = '#FFFFFF';
export const HIGH_VIS_LABEL_HALO = '#000000';

const WATER_ID = /water|ocean|sea|lake|river|canal/i;
const PARK_ID = /park|green|grass|vegetation|forest|wood|meadow|garden|pitch|playground|golf|cemetery|nature/i;
const ROAD_ID =
  /road|street|highway|motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|path|cycleway|footway|pedestrian|living|track/i;
const ROAD_MAJOR_ID = /motorway|trunk|primary|highway_major|main/i;

/** Clona un estilo sin tocar el original (el fetch se cachea). */
function cloneStyle(style: StyleSpecification): StyleSpecification {
  return JSON.parse(JSON.stringify(style)) as StyleSpecification;
}

/**
 * Devuelve una copia del estilo con los colores de alta visibilidad.
 * No toca fuentes, glifos, sprites ni capas de datos: solo pintura y
 * tamaño de letra. Las capas que no reconoce (edificios, límites, etc.)
 * se dejan como vienen del estilo oscuro, que ya es oscuro.
 */
export function transformStyleToHighVis(style: StyleSpecification): StyleSpecification {
  const out = cloneStyle(style);
  for (const layer of out.layers) {
    const paint = (layer as { paint?: Record<string, unknown> }).paint ?? {};
    const layout = (layer as { layout?: Record<string, unknown> }).layout ?? {};
    if (layer.type === 'background') {
      paint['background-color'] = HIGH_VIS_BACKGROUND;
    } else if (layer.type === 'fill') {
      if (WATER_ID.test(layer.id)) {
        paint['fill-color'] = HIGH_VIS_WATER;
      } else if (PARK_ID.test(layer.id)) {
        paint['fill-color'] = HIGH_VIS_PARK;
      }
    } else if (layer.type === 'line') {
      if (ROAD_ID.test(layer.id)) {
        paint['line-color'] = ROAD_MAJOR_ID.test(layer.id)
          ? HIGH_VIS_ROAD_MAJOR
          : HIGH_VIS_ROAD_MINOR;
      }
    } else if (layer.type === 'symbol') {
      // Letreros del estilo (nombres de lugar, calles): blancos, con
      // halo negro y letra ~3 px más grande, para que se lean de un
      // vistazo. Solo se toca el tamaño cuando es un número; las
      // expresiones (interpolate/stops por zoom) se dejan como están.
      if (layout['text-field'] !== undefined) {
        paint['text-color'] = HIGH_VIS_LABEL_TEXT;
        paint['text-halo-color'] = HIGH_VIS_LABEL_HALO;
        paint['text-halo-width'] = 2;
        const size = layout['text-size'];
        if (typeof size === 'number') {
          layout['text-size'] = size + 3;
        }
      }
    }
    (layer as { paint?: Record<string, unknown> }).paint = paint;
    (layer as { layout?: Record<string, unknown> }).layout = layout;
  }
  return out;
}

/** Cache por URL: el estilo transformado se descarga una sola vez. */
const styleCache = new Map<string, StyleSpecification>();

/**
 * Descarga el estilo base (URL ya resuelta: VITE_MAPLIBRE_STYLE_URL si
 * está configurado, si no el oscuro de OpenFreeMap) y lo transforma.
 * Devuelve null si algo falla: el llamador usa entonces el estilo plano
 * local de alta visibilidad. Nunca lanza.
 */
export async function fetchHighVisStyle(baseStyleUrl: string): Promise<StyleSpecification | null> {
  const cached = styleCache.get(baseStyleUrl);
  if (cached) return cached;
  try {
    const res = await fetch(baseStyleUrl);
    if (!res.ok) return null;
    const json: unknown = await res.json();
    const style = json as StyleSpecification;
    if (!style || style.version !== 8 || !Array.isArray(style.layers)) return null;
    const transformed = transformStyleToHighVis(style);
    styleCache.set(baseStyleUrl, transformed);
    return transformed;
  } catch {
    return null;
  }
}
