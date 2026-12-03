/**
 * D' UNA — Migración de mapa a MapLibre (PREPARADO, no aplicado en Fase 1).
 *
 * Estado actual (no se toca): Leaflet + teselas raster de CARTO
 * (Positron en claro / Dark Matter en oscuro) en
 * src/components/TransitLeafletMapContainer.tsx. Funciona y el build
 * pasa; romperlo por un cambio de SDK no es "poco a poco".
 *
 * Objetivo a largo plazo (investigación 2026-11-20):
 * MapLibre GL (BSD, gratis, sin clave) + teselas vectoriales $0:
 * OpenFreeMap o CARTO Basemaps (1M req/mes comercial / 5M no comercial).
 * Ventajas: mapa vectorial nítido, estilos propios día/noche, mejor
 * rendimiento en móvil y mapas offline con PMTiles/Protomaps.
 *
 * Por qué no se instala en Fase 1:
 * - `maplibre-gl` no está en package.json y añadirlo + reescribir el
 *   contenedor del mapa es un cambio grande que puede romper el build
 *   y el mapa actual. La Fase 1 prioriza datos reales (GTFS-RT, clima,
 *   geocodificación) sobre el SDK del mapa.
 * - Las URLs de estilo NO se hardcodean aquí: hay que confirmarlas en
 *   la documentación oficial de OpenFreeMap / CARTO antes de usarlas.
 *   La URL del estilo se configura con VITE_MAPLIBRE_STYLE_URL.
 *
 * Plan de migración (Fase 3, 2026-11-20): `maplibre-gl` 6.19.0 YA instalado
 * y `TransitMapLibreContainer.tsx` creado en paralelo (import dinámico,
 * no cableado en App: el mapa sigue siendo Leaflet). Falta probarlo en
 * claro y oscuro y confirmar la URL del estilo en la documentación
 * oficial de OpenFreeMap / CARTO antes de sustituir Leaflet.
 * Fase 4 (2026-11-20): COMPLETADO. Estilos verificados en vivo
 * (OpenFreeMap Liberty en claro, Dark en oscuro, style.json v8 HTTP 200),
 * corredores compartidos con Leaflet (src/data/corridors.ts), capa de
 * buses en vivo desde /api/vehicles (solo Bogotá, cada 30 s) y cableado
 * como mapa principal en CitiesExplorerTab con fallback a Leaflet si falla.
 * 1. Probar `TransitMapLibreContainer` en una ruta de prueba. HECHO Fase 4.
 * 2. Confirmar el estilo oscuro (hoy usa Liberty en ambos modos). HECHO
 *    Fase 4: OpenFreeMap Dark verificado en vivo.
 * 3. Sustituir el contenedor en RadarTacticoModal solo después de (1) y (2).
 *    NOTA: RadarTacticoModal usa un iframe de Waze, no el contenedor
 *    Leaflet; no hay nada que sustituir ahí. El cambio se hizo en
 *    CitiesExplorerTab, que es donde vive el mapa de la app.
 */



/**
 * URL del estilo MapLibre, solo si está configurada en el entorno.
 * Sin configurar devuelve undefined: el mapa sigue siendo Leaflet.
 */
export function getMapLibreStyleUrl(): string | undefined {
  let metaEnv: Record<string, string | undefined> | undefined;
  try {
    metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  } catch {
    metaEnv = undefined;
  }
  const value = metaEnv?.VITE_MAPLIBRE_STYLE_URL;
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}


