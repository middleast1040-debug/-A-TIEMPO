import React, { useEffect, useRef, useState } from 'react';
import type { Map as MapLibreMap, GeoJSONSource, LayerSpecification, StyleSpecification, Popup as MapLibrePopup, MapMouseEvent } from 'maplibre-gl';
import { queryGtfsStops } from '../services/gtfsColombiaService';
import { loadCatalog, systemColorForKind } from '../services/gtfsCatalogService';
import type { CatalogRouteKind, CatalogSystemColor } from '../services/gtfsCatalogService';
import { getMapLibreStyleUrl } from '../services/mapLibreMigration';
import { fetchHighVisStyle } from '../services/mapHighVisStyle';
import { getJourneyStopsForTrip } from '../services/routeJourneyService';
import { liveVehiclesUrl } from '../services/liveTransitService';
import { CITY_CORRIDORS, CITY_DEFAULT_COORDS } from '../data/corridors';
import type { CityCorridor } from '../data/corridors';
import { BusCard, type SelectedBus } from './BusCard';
import { interpolateVehicle } from '../services/anticipationService';

/**
 * D' UNA — Contenedor de mapa MapLibre (PRINCIPAL desde Fase 4).
 *
 * Sustituye a Leaflet + CARTO en CitiesExplorerTab; Leaflet queda como
 * fallback si este contenedor falla (CitiesExplorerTab lo detecta por
 * onError y vuelve a TransitLeafletMapContainer).
 *
 * - SDK: maplibre-gl 6.19.0 (BSD, gratis, sin clave). Import dinámico.
 * - Estilos VERIFICADOS en vivo (style.json v8, HTTP 200):
 *   claro → CARTO Voyager (https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json),
 *   mapa Detallado de OpenStreetMap, por defecto desde 2026-11-24 (decisión de Jose:
 *   el detallado, el que le critican a MoviliXa). Antes: OpenFreeMap Liberty.
 *   oscuro → OpenFreeMap Dark (https://tiles.openfreemap.org/styles/dark)
 *   VITE_MAPLIBRE_STYLE_URL, si está configurado, tiene prioridad.
 * - Dibuja: corredores troncales (mismos datos que Leaflet,
 *   src/data/corridors.ts), paradas GTFS como puntos GeoJSON —OCULTAS
 *   por defecto (mapa simple, Jose 2026-11-23: solo aparecen con el
 *   botón "Mostrar estaciones")— y, solo en Bogotá, los buses EN VIVO
 *   'vehiculos-en-vivo', refresco cada 30 s; si el proxy falla, la capa
 *   se oculta en silencio. Cada bus en vivo es el BUS 3D v4 aprobado
 *   (2026-11-24, Jose: "Ok listo"): el bus 3D sobre la línea, en el
 *   sentido del viaje, con el color de su sistema (rojo troncal, azul
 *   zonal, verde alimentador, amarillo complementario, naranja dual,
 *   morado especial — 6 colores, Jose 2026-11-24) y la pastilla BLANCA
 *   con el código en marino SIEMPRE horizontal encima del bus — la
 *   pastilla NUNCA rota con el bus (si girara, el código se leería
 *   en vertical).
 *   Sin flecha delante del bus (v4: fuera la flecha por completo).
 *   Vista lateral 3/4 por defecto; cenital (desde arriba) cuando el
 *   mapa está inclinado (pitch ≥ 28°: en el teléfono, arrastrar con
 *   dos dedos). El DESTINO lleva el pin amarillo
 *   de D' UNA y el ORIGEN ("Tu paradero", donde el usuario espera el
 *   bus) un pin MARINO con borde blanco (pines elegantes, Jose
 *   2026-11-23: se invierte lo anterior — antes el pin amarillo iba
 *   en el origen y el destino era un punto marino). En la home, por
 *   defecto SOLO se muestra el próximo bus de la ruta seleccionada
 *   (el más cercano a tu paradero); el botón "Ver otros buses"
 *   muestra/oculta los demás buses en vivo de esa ruta (corrección
 *   de Jose 2026-11-23). La píldora del bus seguido se mueve con la
 *   posición en vivo en cada refresco (setData cada 30 s).
 * - Controles: zoom (NavigationControl, solo +/−, sin brújula). NO hay
 *   botón 3D en el mapa principal (verificado 2026-11-23: el botón 3D
 *   solo existió en muestras; en el código real nunca se añadió, así
 *   que no había nada que quitar) y tres píldoras útiles: "Ver otros
 *   buses", "Mostrar estaciones" y "Alta visibilidad" (esta última
 *   desde 2026-11-28).
 * - REDISEÑO MAPA 2026-11-23 (Jose: "acomoda el mapa... excluye lo que
 *   no garantice una experiencia óptima"): base plana local con rejilla
 *   tenue de calles suaves (abstracta, sin letreros).
 * - PINES ELEGANTES 2026-11-23 (Jose, como Google Maps): sin texto
 *   sobre el mapa — pin de origen marino #0A1E4A y pin de destino
 *   amarillo #FFC400, gotas clásicas pequeñas (~30 px) con punto en
 *   el centro; al tocar un pin, burbuja blanca ("Calle 100 · Tu
 *   paradero" / "Portal Tunal · Destino"); los nombres viven en la
 *   tarjeta del viaje BAJO el mapa. La ruta es UNA sola línea marino
 *   #0A1E4A de 5 px con filete blanco fino; el resto de la red va en
 *   gris azulado pálido (parte recorrida); el TRAMO QUE FALTA
 *   (bus/paradero → destino) va en puntos amarillos finos (~6 px)
 *   sobre la línea marino; el bus 3D gira con el rumbo y la pastilla
 *   blanca con el código va SIEMPRE horizontal encima de él; con origen
 *   y destino el mapa encuadra LA RUTA COMPLETA al abrir.
 * - ESTILO PLANO LOCAL (2026-11-23): si el estilo remoto (OpenFreeMap)
 *   no carga —JSON del estilo bloqueado, teselas que fallan o tardan—
 *   el mapa cambia a un estilo local sin teselas (fondo plano + ruta,
 *   paradas y buses dibujados por MapLibre). El mapa se ve bien siempre;
 *   el mensaje "El mapa no cargó ahora mismo" del padre solo aparece si
 *   hasta el estilo plano falla o no carga el SDK. Ver `buildFlatStyle`
 *   y `switchToFlatStyle` abajo. Clave de MapLibre: el evento `load`
 *   solo se dispara UNA vez por mapa, pero `style.load` se dispara en
 *   cada cambio de estilo, así que las capas se montan en `style.load`
 *   (idempotente: `setStyle` borra fuentes/capas/imágenes y el handler
 *   vuelve a correr para el estilo nuevo).
 * - ALTA VISIBILIDAD (2026-11-28, Jose aprobó la muestra): tercer
 *   estilo del mapa, independiente del tema día/noche, con la píldora
 *   "Alta visibilidad" arriba junto al distintivo (persistido en
 *   localStorage 'duna_map_high_vis'). Parte del estilo oscuro y lo
 *   transforma (ver src/services/mapHighVisStyle.ts: fondo #050505,
 *   agua y parques apagados, calles en grises, letreros blancos más
 *   grandes); si la descarga falla, usa el plano de alta visibilidad.
 *   La ruta de tu viaje va en AMARILLO #FFC400 de 9 px con filete
 *   negro de 13 px, la red en gris oscuro apagado y el tramo que falta
 *   se oculta, para que la ruta se lea como UNA sola línea gruesa.
 *   Los pines no cambian (origen marino, destino amarillo). NOTA: la
 *   app NUNCA dibuja nombres de parada sobre el mapa (pines elegantes,
 *   Jose 2026-11-23: los nombres viven en la tarjeta bajo el mapa); la
 *   muestra aprobada sí los rotulaba, pero esa parte no se reproduce:
 *   los letreros que crecen son los del propio estilo remoto (nombres
 *   de lugar y calles). El cambio de modo no recrea el mapa (setStyle)
 *   para no perder el paneo ni el zoom del usuario.
 */

interface TransitMapLibreContainerProps {
  cityId?: string;
  cityName?: string;
  originStop?: string;
  destinationStop?: string;
  height?: string;
  selectedRouteId?: string;
  /**
   * Home (Jose 2026-11-23): la ruta de tu viaje va en azul marino
   * #0A1E4A exacto (capa 'ruta', como en la muestra v12) y el resto
   * de la red en gris azulado pálido. Ciudades NO pasa esta prop:
   * sus corredores se quedan con sus azules como están.
   */
  navyRouteLines?: boolean;
  /**
   * Código de la ruta seleccionada en la home (ej. 'H27'). Solo con
   * esta prop el mapa filtra los buses en vivo: por defecto solo el
   * próximo bus de esa ruta (el más cercano a tu paradero); con
   * "Ver otros buses", todos los buses en vivo de esa ruta.
   * Ciudades NO la pasa: allí se ven todos los buses como antes.
   */
  selectedRouteCode?: string;
  /** Se llama si el mapa no carga (para que el padre use Leaflet). */
  onError?: () => void;
  /**
   * Ficha del bus (2026-11-25): al tocar "Seguir este bus" en la ficha
   * se llama con el código del bus (label tal como lo muestra el bus,
   * o vehicleId si no hay label). Si no se pasa, el CTA de la ficha se
   * oculta (p. ej. Ciudades, donde no hay BusTracker montado).
   */
  onFollowBus?: (code: string) => void;
  /**
   * Minutos estimados del PRÓXIMO bus de la ruta seleccionada, SOLO
   * cuando el dato es en vivo (liveTransitService). Con él, la
   * pastilla del próximo bus dice "B18 · 2 min" (muestra premium
   * 08/09); sin dato en vivo no se inventan minutos.
   */
  nextBusEtaMinutes?: number;
  /**
   * Desplazamiento inferior (px) de los chips Estaciones/Otros buses,
   * para que la tarjeta tablero flotante del mapa ampliado no los tape.
   */
  controlsBottomOffset?: number;
  /**
   * Pantalla completa limpia tipo Uber (mapa ampliado, Jose
   * 2026-12-08): sin bordes redondeados ni sombra de tarjeta y los
   * controles de zoom bajan para no chocar con el buscador flotante.
   */
  fullscreen?: boolean;
  /** Mantener presionado el mapa: punto tocado para origen/destino. */
  onPickPoint?: (lat: number, lon: number) => void;
}

/**
 * Paleta premium tipo Uber/Waze (muestras 08/09, aprobadas por Jose
 * 2026-12-08) aplicada sobre las capas del estilo remoto (CARTO
 * Voyager de día, OpenFreeMap Dark de noche): fondo gris cálido /
 * azul profundo, vías blancas con borde suave / vías #22345A,
 * parques verde suave, agua azul suave y etiquetas discretas.
 * No se toca ninguna capa propia de D' UNA ni el modo alta
 * visibilidad. Cada capa va en try/catch: si un estilo cambia sus
 * ids, el mapa sigue funcionando con sus colores originales.
 */
const OUR_LAYER_IDS = new Set([
  'fondo-plano', 'calles-suaves', 'corredores', 'corredores-casing',
  'ruta', 'ruta-casing', 'ruta-glow', 'tramo-restante', 'paradas',
  'parada-origen', 'parada-destino', 'vehiculos-en-vivo',
  'vehiculos-bus3d-lateral', 'vehiculos-bus3d-cenital',
]);

function applyPremiumMapPalette(map: MapLibreMap, isDark: boolean): void {
  const c = isDark
    ? {
        bg: '#0B1428', land: '#101B33', water: '#14304D', park: '#10241B',
        building: '#16223C', casing: '#0A1120', road: '#22345A',
        highway: '#3A2E12', label: '#5E7199', boundary: '#2A3C63',
      }
    : {
        bg: '#FFFFFF', land: '#F5F7FB', water: '#C9DDF0', park: '#DCE8D2',
        building: '#E8EDF5', casing: '#D9E1EE', road: '#FFFFFF',
        highway: '#F5D9A0', label: '#7A8199', boundary: '#D9E1EE',
      };
  let layers: LayerSpecification[] = [];
  try {
    layers = map.getStyle()?.layers ?? [];
  } catch {
    return;
  }
  for (const layer of layers) {
    if (OUR_LAYER_IDS.has(layer.id)) continue;
    const id = layer.id.toLowerCase();
    const set = (prop: string, value: string | number) => {
      try {
        map.setPaintProperty(
          layer.id,
          prop as Parameters<MapLibreMap['setPaintProperty']>[1],
          value,
        );
      } catch {
        /* capa sin esa propiedad: se deja como está */
      }
    };
    if (layer.type === 'background') {
      set('background-color', c.bg);
    } else if (layer.type === 'fill') {
      if (/water|ocean|sea|lake|river/.test(id)) set('fill-color', c.water);
      else if (/park|grass|wood|forest|green|garden|cemetery|pitch|golf/.test(id)) set('fill-color', c.park);
      else if (/building/.test(id)) set('fill-color', c.building);
      else if (/land|earth|residential|commercial|industrial|school|hospital|aeroway|apron/.test(id)) set('fill-color', c.land);
    } else if (layer.type === 'line') {
      if (/water|river|stream|canal/.test(id)) set('line-color', c.water);
      else if (/boundary|admin/.test(id)) {
        set('line-color', c.boundary);
        set('line-opacity', 0.6);
      } else if (/casing|outline/.test(id)) set('line-color', c.casing);
      else if (/motorway|trunk|primary|highway/.test(id)) set('line-color', c.highway);
      else if (/road|street|bridge|tunnel|path|track|rail|aeroway|runway|taxiway/.test(id)) set('line-color', c.road);
    } else if (layer.type === 'symbol') {
      set('text-color', c.label);
      set('text-halo-color', c.bg);
      set('text-halo-width', 1.2);
    }
  }
}

/**
 * Edificios 3D suaves (mapa fluido premium, gratis): si el estilo
 * vectorial trae capa de edificios con altura, se extruye bajita.
 * Si el estilo no la trae, no pasa nada: nunca se inventa geometría.
 */
function addSoftBuildings3d(map: MapLibreMap, isDark: boolean): void {
  try {
    if (map.getLayer('edificios-3d')) return;
    const layers = map.getStyle()?.layers ?? [];
    const building = layers.find(
      (l) => l.type === 'fill' && /building/i.test(l.id) && 'source-layer' in l && l['source-layer'],
    ) as (LayerSpecification & { source: string; 'source-layer': string }) | undefined;
    if (!building) return;
    map.addLayer({
      id: 'edificios-3d',
      type: 'fill-extrusion',
      source: building.source,
      'source-layer': building['source-layer'],
      minzoom: 15,
      paint: {
        'fill-extrusion-color': isDark ? '#1B2A4A' : '#E3DED2',
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 8],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.55,
      },
    } as LayerSpecification);
  } catch {
    /* estilo sin edificios extruibles: mapa plano como antes */
  }
}

const LIGHT_STYLE_URL = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';
const DARK_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
const LIVE_REFRESH_MS = 30_000;
/** Si el estilo remoto no ha cargado en este tiempo, se usa el plano. */
const STYLE_LOAD_TIMEOUT_MS = 8_000;

/**
 * Bus 3D v4 (aprobado 2026-11-24) + 6 colores (Jose 2026-11-24):
 * imágenes solo-bus (SIN pastilla) en public/, bus mirando a la
 * derecha (rumbo 0° = este). La pastilla con el código se dibuja
 * aparte (createRoutePillImageData) y NUNCA rota: solo la imagen del
 * bus gira con el rumbo del vehículo. Nombres de imagen en el mapa:
 * `bus3d-<color>-<vista>`. Color por sistema: el mapeo canónico vive
 * en gtfsCatalogService.systemColorForKind y se importa (antes el mapa
 * tenía su propio mapeo de 3 colores y ponía rojo por defecto a dual /
 * complementario / especial). La pastilla es blanca con letras marino
 * en los 6 colores, siempre horizontal, nunca gira.
 * Los 6 cenitales son de bus CORTO (un solo vagón): lienzo 402×234,
 * cuerpo del bus ~358×135 px medido por píxel (la sombra suave llega
 * al borde del lienzo). El tamaño en pantalla se iguala por vista
 * (ver BUS_SIZE_*_STOPS), así que en el mapa los 6 se ven del mismo
 * tamaño. Antes los 3 viejos (rojo/azul/verde) usaban el cenital
 * LARGO articulado (~700 px) con su propia capa e interpolación;
 * Jose aprobó el cambio al corto el 2026-11-25 y esa capa se eliminó.
 */
type BusSystemColor = CatalogSystemColor;
type BusView = 'lateral' | 'cenital';
const BUS3D_IMAGE_FILES: Array<{ name: string; url: string }> = [
  { name: 'bus3d-rojo-lateral', url: '/bus3d-solo-rojo.png' },
  { name: 'bus3d-azul-lateral', url: '/bus3d-solo-azul.png' },
  { name: 'bus3d-verde-lateral', url: '/bus3d-solo-verde.png' },
  { name: 'bus3d-amarillo-lateral', url: '/bus3d-solo-amarillo.png' },
  { name: 'bus3d-naranja-lateral', url: '/bus3d-solo-naranja.png' },
  { name: 'bus3d-morado-lateral', url: '/bus3d-solo-morado.png' },
  { name: 'bus3d-rojo-cenital', url: '/bus3d-solo-cenital-rojo.png' },
  { name: 'bus3d-azul-cenital', url: '/bus3d-solo-cenital-azul.png' },
  { name: 'bus3d-verde-cenital', url: '/bus3d-solo-cenital-verde.png' },
  { name: 'bus3d-amarillo-cenital', url: '/bus3d-solo-cenital-amarillo.png' },
  { name: 'bus3d-naranja-cenital', url: '/bus3d-solo-cenital-naranja.png' },
  { name: 'bus3d-morado-cenital', url: '/bus3d-solo-cenital-morado.png' },
];
/** Pitch a partir del cual el bus se ve cenital (desde arriba). */
const BUS_PITCH_THRESHOLD_DEG = 28;
/**
 * BUS MÁS PEQUEÑO, TAMAÑO POR ZOOM (Jose 2026-11-24: "luce grande al
 * transitar y no se percibe en qué calle va"). Medido en la app antes
 * del cambio (zoom por defecto): bus lateral ~93 px de ancho, pastilla
 * ~88×48 px. Jose 2026-12-08: "los buses no pueden ser del tamaño de
 * las cuadras" — el bus queda SIEMPRE entre ~32 y ~45 px de largo en
 * todo el rango de zoom (lateral 462 px visibles × 0,07–0,098;
 * cenital 358 × 0,095–0,125), proporcionado con la vía, centrado
 * sobre la línea y orientado en su dirección. La pastilla queda en
 * ~24–36 px de alto con el código legible. Paradas [zoom, tamaño] planas, compartidas
 * por la expresión de la capa y por el cálculo JS del desplazamiento
 * de la pastilla (sizeAtZoom): si se cambia un número, cambia en los
 * dos sitios a la vez. Anchos visibles medidos por píxel en los PNG:
 * lateral ~462 px en los 6; cenital (corto, los 6 colores) ~383 px
 * visibles con sombra (~358 px de cuerpo) — por eso el cenital tiene
 * su propio juego de paradas y en pantalla los 6 quedan del mismo
 * tamaño aparente.
 */
const BUS_SIZE_LATERAL_STOPS = [11, 0.07, 12, 0.078, 13, 0.085, 15, 0.092, 17, 0.098] as const;
const BUS_SIZE_CENITAL_STOPS = [11, 0.095, 12, 0.103, 13, 0.11, 15, 0.118, 17, 0.125] as const;
/** Pastilla: 48 px de alto a tamaño 1,0; a zoom 12–13 queda en ~30–34 px. */
const PILL_SIZE_STOPS = [11, 0.5, 12, 0.55, 13, 0.6, 15, 0.68, 17, 0.75] as const;

/** Interpolación lineal entre paradas [zoom, tamaño, zoom, tamaño…]. */
function sizeAtZoom(stops: readonly number[], zoom: number): number {
  if (zoom <= stops[0]) return stops[1];
  for (let i = 0; i + 3 < stops.length; i += 2) {
    const z0 = stops[i];
    const s0 = stops[i + 1];
    const z1 = stops[i + 2];
    const s1 = stops[i + 3];
    if (zoom <= z1) return s0 + ((s1 - s0) * (zoom - z0)) / (z1 - z0);
  }
  return stops[stops.length - 1];
}

/**
 * Los 3 colores nuevos usan renders laterales de 792×208; los 3
 * viejos, de 792×182. Solo afecta al alto aparente en vista lateral
 * (el cenital ya es corto en los 6 colores).
 */
function isNewSystemColor(color: BusSystemColor): boolean {
  return color === 'amarillo' || color === 'naranja' || color === 'morado';
}

function busIconSizeStops(view: BusView): readonly number[] {
  return view === 'cenital' ? BUS_SIZE_CENITAL_STOPS : BUS_SIZE_LATERAL_STOPS;
}

function busViewForPitch(pitch: number): BusView {
  return pitch >= BUS_PITCH_THRESHOLD_DEG ? 'cenital' : 'lateral';
}

/**
 * Ancho/alto aparentes del bus 3D en pantalla (px) por vista, color y
 * zoom: el PNG lateral mide 792×208 (nuevo) / 792×182 (viejo) con el
 * bus en x ~165–627 (~462 px visibles); el cenital (corto, los 6)
 * 402×234 con el bus ~383 px visibles con sombra (~358 px de cuerpo).
 */
function busPxAtZoom(view: BusView, color: BusSystemColor, zoom: number): { w: number; h: number } {
  const size = sizeAtZoom(busIconSizeStops(view), zoom);
  if (view === 'cenital') {
    // Imagen limpia 2026-12-08: 358×134, sin la sombra/velo gris que
    // traían los cenitales viejos (Jose: "quitar esa sombra tan fea").
    return { w: 358 * size, h: 134 * size };
  }
  return isNewSystemColor(color)
    ? { w: 462 * size, h: 208 * size }
    : { w: 462 * size, h: 182 * size };
}

/**
 * Desplazamiento vertical de la pastilla (px, negativo = hacia arriba)
 * para que quede justo encima del bus sin taparlo: mitad vertical del
 * bus girado (icon-rotate = rumbo − 90°) + mitad de la pastilla
 * (24 px × tamaño por zoom, la pastilla mide 48 px de alto) + 6 px de
 * aire. Depende del zoom porque el bus cambia de tamaño con el zoom:
 * se recalcula en cada refresco y al terminar un zoom (zoomend).
 */
function pillOffsetYFor(bearing: number, view: BusView, color: BusSystemColor, zoom: number): number {
  const { w, h } = busPxAtZoom(view, color, zoom);
  const rad = ((bearing - 90) * Math.PI) / 180;
  const halfV = (Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad))) / 2;
  return -(halfV + 24 * sizeAtZoom(PILL_SIZE_STOPS, zoom) + 6);
}

/**
 * Estilo local sin teselas: solo un fondo plano (día: gris azulado claro,
 * noche: marino profundo de la app). No hace ninguna petición de red, así
 * que siempre carga. Sobre él se dibujan las mismas capas GeoJSON
 * (corredores, paradas, buses en vivo) que con el estilo remoto.
 */
function buildFlatStyle(isDark: boolean, highVis = false): StyleSpecification {
  return {
    version: 8,
    sources: {},
    layers: [
      {
        id: 'fondo-plano',
        type: 'background',
        // Alta visibilidad (2026-11-28, muestra aprobada): fondo casi
        // negro, como el modo que Google prueba en Android Auto.
        paint: { 'background-color': highVis ? '#050505' : isDark ? '#0B1428' : '#FFFFFF' },
      },
    ],
  };
}

/**
 * La línea de la ruta nunca va en rojo (paleta azul D' UNA): el rojo
 * heredado de Troncal Caracas (antes en src/data/corridors.ts) se
 * cambia a azul marino #0A1E4A (corrección de Jose 2026-11-23: la
 * línea va en marino, como en la muestra v12). La normalización vive
 * aquí —no en los datos compartidos— para no tocar el fallback Leaflet.
 */
function routeLineColor(color: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return color;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  if (r >= 0xc0 && g <= 0x70 && b <= 0x70) return '#0A1E4A';
  return color;
}

interface LiveVehiclePoint {
  vehicleId: string;
  routeCode?: string;
  /** Color del bus 3D según el sistema de la ruta (rojo troncal por defecto). */
  systemColor: BusSystemColor;
  lat: number;
  lon: number;
  /** Rumbo en grados (0–359, 0 = norte). 0 si el feed no lo trae. */
  bearing: number;
  /** Campos del feed para la ficha del bus (2026-11-25): opcionales,
      solo se copian si el proxy los trae con el tipo esperado. */
  label?: string;
  licensePlate?: string;
  routeLongName?: string;
  speedKmh?: number;
  timestampMs?: number;
}

/**
 * Pin de DESTINO (el mismo del logo D' UNA), dibujado en un canvas
 * 64×64 y devuelto como ImageData (lo que acepta Map.addImage).
 * Gota clásica pequeña: #FFC400 con borde marino fino #071733 (1,5 px
 * en pantalla) y punto marino pequeño en el centro, sin texto — el
 * nombre vive en la tarjeta del viaje bajo el mapa (pines elegantes,
 * Jose 2026-11-23). Con pixelRatio 2 se ve a ~30 px en pantalla.
 * Exportada para poder renderizarla fuera del mapa (p. ej. para
 * mostrarla grande en una captura de verificación).
 */
export function createBusPinImageData(): ImageData | null {
  const SIZE = 64;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // Gota del pin (misma forma que el apóstrofo del logo), punta abajo.
  ctx.beginPath();
  ctx.moveTo(32, 2);
  ctx.bezierCurveTo(20, 2, 12, 11, 12, 21);
  ctx.bezierCurveTo(12, 33, 32, 62, 32, 62);
  ctx.bezierCurveTo(32, 62, 52, 33, 52, 21);
  ctx.bezierCurveTo(52, 11, 44, 2, 32, 2);
  ctx.closePath();
  ctx.fillStyle = '#FFC400';
  ctx.fill();
  ctx.strokeStyle = '#071733';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Punto marino pequeño en el centro.
  ctx.beginPath();
  ctx.arc(32, 21, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#071733';
  ctx.fill();
  return ctx.getImageData(0, 0, SIZE, SIZE);
}

/**
 * Pin de ORIGEN (tu paradero), misma forma de gota que el pin
 * amarillo del logo pero en AZUL MARINO #0A1E4A, borde blanco de
 * 2 px en pantalla y punto blanco pequeño en el centro, sin texto
 * (pines elegantes, Jose 2026-11-23). Nota: el marino se pidió antes
 * y se descartó porque de noche no se leía (fondo #050F2A + línea
 * marino); ahora el borde blanco es más grueso (2 px en pantalla) y
 * el punto blanco central lo ancla, así se lee sólido en los dos
 * modos — verificado en captura de noche en esta ronda.
 */
export function createOriginPinImageData(): ImageData | null {
  const SIZE = 64;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // Gota del pin (misma forma que el apóstrofo del logo), punta abajo.
  ctx.beginPath();
  ctx.moveTo(32, 2);
  ctx.bezierCurveTo(20, 2, 12, 11, 12, 21);
  ctx.bezierCurveTo(12, 33, 32, 62, 32, 62);
  ctx.bezierCurveTo(32, 62, 52, 33, 52, 21);
  ctx.bezierCurveTo(52, 11, 44, 2, 32, 2);
  ctx.closePath();
  ctx.fillStyle = '#0A1E4A';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Punto blanco pequeño en el centro.
  ctx.beginPath();
  ctx.arc(32, 21, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  return ctx.getImageData(0, 0, SIZE, SIZE);
}

/**
 * Distancia en metros entre dos puntos (para elegir el bus en vivo
 * más próximo a tu paradero). Haversine, suficiente para este uso.
 */
function distanceMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const R = 6371000;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLon = ((bLon - aLon) * Math.PI) / 180;
  const la1 = (aLat * Math.PI) / 180;
  const la2 = (bLat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Píldora con el código de la ruta (ej. B18) para cada bus en vivo.
 * Bus 3D v4 (2026-11-24): pastilla SIEMPRE BLANCA con letras marino
 * #0A1E4A y borde marino fino — el mismo alto contraste en día y
 * noche, y NO cambia con el color del sistema (el color solo va en
 * la carrocería del bus). Canvas a 2x (pixelRatio 2 al añadirla).
 * Una imagen por código distinto; se cachean en el mapa. La píldora
 * es una capa de símbolos APARTE del bus y con alineación 'viewport':
 * nunca recibe la rotación del bus, así el código siempre se lee
 * horizontal (si girara con el bus se leería en vertical).
 */
export function createRoutePillImageData(code: string, isDark = false): ImageData | null {
  const SCALE = 2;
  const FONT_PX = 32;
  const PAD_X = 16;
  const HEIGHT = 48;
  const measurer = document.createElement('canvas').getContext('2d');
  if (!measurer) return null;
  measurer.font = `700 ${FONT_PX}px Quicksand, sans-serif`;
  const textW = Math.ceil(measurer.measureText(code).width);
  const w = (textW + PAD_X * 2) * SCALE;
  const h = HEIGHT * SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const r = (HEIGHT / 2) * SCALE;
  ctx.beginPath();
  ctx.roundRect(2 * SCALE, 2 * SCALE, w - 4 * SCALE, h - 4 * SCALE, r);
  // Pastilla premium (muestras 08/09): marino con letras blancas de
  // día, amarilla #FFC400 con letras marino de noche.
  ctx.fillStyle = isDark ? '#FFC400' : '#0A1E4A';
  ctx.fill();
  ctx.strokeStyle = isDark ? '#0A1E4A' : '#FFFFFF';
  ctx.lineWidth = 2 * SCALE;
  ctx.stroke();
  ctx.font = `700 ${FONT_PX * SCALE}px Quicksand, sans-serif`;
  ctx.fillStyle = isDark ? '#0A1E4A' : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, w / 2, h / 2 + 1 * SCALE);
  return ctx.getImageData(0, 0, w, h);
}

/**
 * Rejilla tenue de "calles suaves" para el estilo plano local: líneas
 * finas ABSTRACTAS (no son calles reales) que dan textura de mapa sin
 * letreros ni nombres pequeños. Solo se dibuja sobre el fondo plano
 * (sin teselas); con el estilo remoto (OpenFreeMap) las calles reales
 * ya están. Rediseño mapa 2026-11-23 (Jose): base limpia y apagada.
 */
function buildStreetGrid(
  centerLon: number,
  centerLat: number,
): {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: Record<string, never>;
    geometry: { type: 'LineString'; coordinates: number[][] };
  }>;
} {
  const features: Array<{
    type: 'Feature';
    properties: Record<string, never>;
    geometry: { type: 'LineString'; coordinates: number[][] };
  }> = [];
  const EXTENT = 0.12;
  const STEP = 0.01;
  for (let d = -EXTENT; d <= EXTENT + 1e-9; d += STEP) {
    features.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [centerLon - EXTENT, centerLat + d],
          [centerLon + EXTENT, centerLat + d],
        ],
      },
    });
    features.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [centerLon + d, centerLat - EXTENT],
          [centerLon + d, centerLat + EXTENT],
        ],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Tramo que falta: porción de la red de corredores entre dos puntos
 * (tu posición/bus → destino), siguiendo la geometría de los corredores
 * con el camino más corto (BFS) sobre sus vértices compartidos. Si no
 * hay camino por la red, línea recta origen → destino. Devuelve pares
 * [lon, lat]. Rediseño mapa 2026-11-23 (Jose): el tramo que falta se
 * distingue claramente del resto de la red.
 */
function computeRemainingSegment(
  corridors: CityCorridor[],
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
): [number, number][] {
  const key = (lat: number, lon: number) => `${lat.toFixed(5)},${lon.toFixed(5)}`;
  const nodes = new Map<string, [number, number]>();
  const adj = new Map<string, string[]>();
  const link = (a: [number, number], b: [number, number]) => {
    const ka = key(a[0], a[1]);
    const kb = key(b[0], b[1]);
    nodes.set(ka, a);
    nodes.set(kb, b);
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka)!.push(kb);
    adj.get(kb)!.push(ka);
  };
  for (const c of corridors) {
    for (let i = 0; i + 1 < c.path.length; i++) link(c.path[i], c.path[i + 1]);
  }
  const nearest = (lat: number, lon: number): string | null => {
    let best: string | null = null;
    let bestD = Infinity;
    for (const [k, [la, lo]] of nodes) {
      const d = (la - lat) ** 2 + (lo - lon) ** 2;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    return best;
  };
  const start = nearest(fromLat, fromLon);
  const end = nearest(toLat, toLon);
  const straight: [number, number][] = [
    [fromLon, fromLat],
    [toLon, toLat],
  ];
  if (!start || !end) return straight;
  const prev = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === end) break;
    for (const nb of adj.get(cur) ?? []) {
      if (!prev.has(nb)) {
        prev.set(nb, cur);
        queue.push(nb);
      }
    }
  }
  if (!prev.has(end)) return straight;
  const pathKeys: string[] = [];
  let cur: string | null = end;
  while (cur !== null) {
    pathKeys.unshift(cur);
    cur = prev.get(cur) ?? null;
  }
  const coords: [number, number][] = [[fromLon, fromLat]];
  for (const k of pathKeys) {
    const [la, lo] = nodes.get(k)!;
    coords.push([lo, la]);
  }
  coords.push([toLon, toLat]);
  // Recorta el final del tramo 700 m antes del destino: la punta
  // redonda de la línea no asoma por debajo del pin del destino (se
  // veía como una gotita oscura bajo el pin amarillo). Solo si el
  // último tramo es largo; si es corto, el pin ya lo tapa.
  const TRIM_M = 700;
  if (coords.length >= 2) {
    const last = coords[coords.length - 1];
    const prev = coords[coords.length - 2];
    const midLat = ((last[1] + prev[1]) / 2) * (Math.PI / 180);
    const dx = (last[0] - prev[0]) * 111320 * Math.cos(midLat);
    const dy = (last[1] - prev[1]) * 111320;
    const len = Math.hypot(dx, dy);
    if (len > TRIM_M + 100) {
      const t = (len - TRIM_M) / len;
      coords[coords.length - 1] = [
        prev[0] + (last[0] - prev[0]) * t,
        prev[1] + (last[1] - prev[1]) * t,
      ];
    }
  }
  return coords;
}

export const TransitMapLibreContainer: React.FC<TransitMapLibreContainerProps> = ({
  cityId = 'bogota',
  cityName = 'Bogotá',
  originStop,
  destinationStop,
  height = '360px',
  navyRouteLines = false,
  selectedRouteCode,
  onError,
  onFollowBus,
  nextBusEtaMinutes,
  controlsBottomOffset = 12,
  fullscreen = false,
  onPickPoint,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const errorReportedRef = useRef(false);
  /** Última (ciudad|origen) sobre la que el mapa ya se centró: evita
      recentrar cuando el estilo cambia a plano o el usuario panea. */
  const centeredOriginRef = useRef('');
  const [error, setError] = useState<string | null>(null);
  const [liveCount, setLiveCount] = useState<number>(0);
  /** true cuando el mapa dibuja sobre el estilo plano local (sin teselas). */
  const [flatMode, setFlatMode] = useState(false);
  /** "Ver otros buses": por defecto false — solo el próximo bus. */
  const [showOtherBuses, setShowOtherBuses] = useState(false);
  /** "Mostrar estaciones": por defecto false — MAPA SIMPLE (Jose
      2026-11-23: "¿Qué significan esos círculos?"): sin círculos de
      estaciones por defecto; solo pin azul del paradero, pin amarillo
      del destino, línea de ruta y buses pedidos. */
  const [showStations, setShowStations] = useState(false);
  /**
   * "Alta visibilidad" (2026-11-28, Jose aprobó la muestra): tercer
   * estilo del mapa, independiente del tema día/noche — en los dos
   * casos el fondo va casi negro, las calles apagadas y la ruta
   * amarilla gruesa. Persistido en localStorage, por defecto OFF.
   * La píldora vive arriba junto al distintivo (la muestra la ponía
   * arriba; la tarjeta del viaje vive en el padre, así que las
   * opciones del mapa viven como píldoras sobre el mapa).
   */
  const [highVis, setHighVis] = useState<boolean>(() => {
    try {
      return (
        typeof localStorage !== 'undefined' &&
        localStorage.getItem('duna_map_high_vis') === '1'
      );
    } catch {
      return false;
    }
  });
  const highVisRef = useRef(highVis);
  /** Bus tocado en el mapa: su ficha (BusCard) se muestra encima del
      mapa. v1: la ficha muestra los datos del toque, sin auto-actualizar
      en cada refresco de 30 s; si el vehículo desaparece del feed, la
      ficha NO se cierra sola. */
  const [selectedBus, setSelectedBus] = useState<SelectedBus | null>(null);
  /** onFollowBus cambia con cada render del padre; la ref evita que el
      handler de clic (registrado una sola vez por instancia) quede
      con una prop vieja. */
  const onFollowBusRef = useRef(onFollowBus);
  useEffect(() => {
    onFollowBusRef.current = onFollowBus;
  }, [onFollowBus]);
  const onPickPointRef = useRef(onPickPoint);
  useEffect(() => { onPickPointRef.current = onPickPoint; }, [onPickPoint]);
  const showStationsRef = useRef(false);
  /** Instancia del mapa para cambiar la visibilidad de 'paradas'. */
  const mapRef = useRef<MapLibreMap | null>(null);
  /** Puntos en vivo crudos del último refresh (sin filtrar). */
  const livePointsRef = useRef<LiveVehiclePoint[]>([]);
  /** Mapa fluido: última posición dibujada por bus + animación en curso. */
  const displayedPointsRef = useRef<Map<string, LiveVehiclePoint>>(new Map());
  const busAnimationRef = useRef<number | null>(null);
  /** Vista del bus 3D según la inclinación del mapa ('lateral' por
      defecto; 'cenital' con pitch ≥ 28°). La escucha el evento pitch. */
  const busViewRef = useRef<BusView>('lateral');
  /** Código de ruta → tipo del catálogo GTFS (troncal/zonal/
      alimentador), para el color del bus 3D. null = aún no cargado;
      se carga UNA vez (loadCatalog cachea por sesión) en el primer
      refresh de buses en vivo. Código sin clasificar → rojo. */
  const kindByCodeRef = useRef<Map<string, CatalogRouteKind> | null>(null);
  /** Burbuja del pin tocado (se cierra al tocar otro pin o el mapa). */
  const pinPopupRef = useRef<MapLibrePopup | null>(null);
  /** Coordenadas del origen (tu paradero) para elegir el bus más próximo. */
  const originCoordsRef = useRef<{ lat: number; lon: number } | null>(null);
  /** Coordenadas del destino (para el tramo que falta y el encuadre). */
  const destCoordsRef = useRef<{ lat: number; lon: number } | null>(null);
  /** Reaplica el tramo que falta desde un punto (lo define el efecto del mapa). */
  const updateRemainingSegmentRef = useRef<((fromLat: number, fromLon: number) => void) | null>(null);
  const routeCodeRef = useRef<string | undefined>(undefined);
  /** ETA en vivo del próximo bus (pastilla "B18 · 2 min"). */
  const etaRef = useRef<number | undefined>(undefined);
  const showOtherBusesRef = useRef(false);
  /** Reaplica el filtro de buses visibles (lo define el efecto del mapa). */
  const applyLiveFilterRef = useRef<((showOthers: boolean) => void) | null>(null);
  const [isDark, setIsDark] = useState(
    () =>
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'),
  );

  // Seguir el tema (App pone la clase dark/light en <html>).
  useEffect(() => {
    const update = () =>
      setIsDark(document.documentElement.classList.contains('dark'));
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  // El interruptor "Mostrar estaciones" cambia sin recrear el mapa:
  // se guarda en ref (la capa 'paradas' se remonta en cada style.load)
  // y se aplica la visibilidad sobre la capa si ya existe.
  useEffect(() => {
    showStationsRef.current = showStations;
    const m = mapRef.current;
    if (m && m.getLayer('paradas')) {
      m.setLayoutProperty('paradas', 'visibility', showStations ? 'visible' : 'none');
    }
  }, [showStations]);

  // "Alta visibilidad": cambia el estilo SIN recrear el mapa (el
  // usuario no pierde su paneo ni su zoom). El estilo remoto se
  // transforma (fondo casi negro, calles apagadas, letreros grandes)
  // y se aplica con setStyle: el handler de style.load remonta las
  // capas GeoJSON y las pinta según highVisRef. Si el mapa está en
  // estilo plano, se cambia a su variante de alta visibilidad (se
  // detecta por la capa 'fondo-plano', no por el estado flatMode,
  // que puede quedar viejo tras un cambio de tema). En el montaje
  // inicial mapRef es null y no hace nada: el estilo inicial ya lo
  // elige el efecto del mapa según highVisRef.
  useEffect(() => {
    highVisRef.current = highVis;
    try {
      localStorage.setItem('duna_map_high_vis', highVis ? '1' : '0');
    } catch {
      /* sin almacenamiento: el modo solo vive en esta sesión */
    }
    const m = mapRef.current;
    if (!m) return;
    let cancelled = false;
    const apply = async () => {
      const darkNow = document.documentElement.classList.contains('dark');
      // Estilo plano local: variante de alta visibilidad, sin red.
      if (m.getLayer('fondo-plano')) {
        m.setStyle(buildFlatStyle(darkNow, highVis));
        return;
      }
      if (highVis) {
        const transformed = await fetchHighVisStyle(
          getMapLibreStyleUrl() ?? DARK_STYLE_URL,
        );
        if (cancelled || mapRef.current !== m) return;
        if (transformed) {
          m.setStyle(transformed);
          return;
        }
        // Sin estilo remoto: plano de alta visibilidad.
        m.setStyle(buildFlatStyle(darkNow, true));
        setFlatMode(true);
        return;
      }
      m.setStyle(getMapLibreStyleUrl() ?? (darkNow ? DARK_STYLE_URL : LIGHT_STYLE_URL));
    };
    void apply();
    return () => {
      cancelled = true;
    };
  }, [highVis]);

  // El código de ruta y el interruptor "Ver otros buses" cambian sin
  // recrear el mapa: se guardan en refs y se reaplica el filtro sobre
  // los puntos en vivo que ya se tienen.
  useEffect(() => {
    routeCodeRef.current = selectedRouteCode;
    showOtherBusesRef.current = showOtherBuses;
    etaRef.current = nextBusEtaMinutes;
    applyLiveFilterRef.current?.(showOtherBuses);
  }, [selectedRouteCode, showOtherBuses, nextBusEtaMinutes]);

  /** "Seguir este bus" (ficha → BusTracker): cierra la ficha y pasa el
      código tal como lo muestra el bus (label) o el vehicleId. */
  const handleFollowBus = (bus: SelectedBus) => {
    setSelectedBus(null);
    onFollowBusRef.current?.(bus.label ?? bus.vehicleId);
  };

  // Tecla Escape cierra la ficha del bus (no había patrón global de
  // Escape en src/; el listener solo vive mientras hay ficha abierta).
  useEffect(() => {
    if (!selectedBus) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedBus(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedBus]);

  const reportError = (message: string) => {
    setError(message);
    if (!errorReportedRef.current) {
      errorReportedRef.current = true;
      onError?.();
    }
  };

  useEffect(() => {
    let map: MapLibreMap | null = null;
    let cancelled = false;
    let loaded = false;
    let triedFlat = false;
    let liveTimer: ReturnType<typeof setInterval> | undefined;
    let styleTimer: ReturnType<typeof setTimeout> | undefined;

    const init = async () => {
      if (!containerRef.current) return;
      try {
        // Paradas del viaje (2026-11-28, B18): la lista curada de 10
        // paradas no cubre los terminales de la mayoría de rutas; si
        // el origen o el destino no están en ella, se resuelven con
        // las paradas reales del recorrido GTFS (caché en memoria).
        // La descarga arranca en paralelo con el SDK del mapa.
        const baseStops = queryGtfsStops(cityId);
        const needsJourney =
          !!selectedRouteCode &&
          ((originStop &&
            !baseStops.some((s) =>
              s.stop_name.toLowerCase().includes(originStop.toLowerCase()),
            )) ||
            (destinationStop &&
              !baseStops.some((s) =>
                s.stop_name
                  .toLowerCase()
                  .includes(destinationStop.toLowerCase()),
              )));
        const journeyPromise = needsJourney
          ? getJourneyStopsForTrip(
              selectedRouteCode ?? '',
              originStop ?? '',
              destinationStop ?? '',
            )
          : Promise.resolve(null);
        const maplibregl = await import('maplibre-gl');
        await import('maplibre-gl/dist/maplibre-gl.css');
        // Worker de MapLibre: Vite NO emite maplibre-gl-worker.mjs en
        // dist/, así que la URL por defecto (/assets/maplibre-gl-worker.mjs)
        // cae en el fallback SPA (index.html) y el worker falla con
        // "Worker failed to load" → el mapa nunca dibuja (bug preexistente,
        // descubierto en la verificación v10: el mapa principal no
        // renderizaba ni en preview ni, presumiblemente, en Vercel).
        // El worker oficial (540 KB, autocontenido, sin imports) se sirve
        // desde public/maplibre-gl-worker.mjs y se fija aquí.
        maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');
        if (cancelled || !containerRef.current) return;
        const trip = await journeyPromise;
        if (cancelled || !containerRef.current) return;
        // Paradas del mapa: la lista curada más las del recorrido, sin
        // duplicados. Sin recorrido (o sin coincidencia) se conserva
        // la lista curada y no se inventa ninguna parada.
        let stops = baseStops;
        if (trip && trip.stops.length > 0) {
          const seen = new Set(baseStops.map((s) => s.stop_id));
          const extra = trip.stops
            .filter((s) => !seen.has(s.stop_id))
            .map((s) => ({
              stop_id: s.stop_id,
              stop_code: s.code,
              stop_name: s.name,
              stop_lat: s.lat,
              stop_lon: s.lon,
              zone_id: '',
              platform_code: '',
              wheelchair_boarding: 0,
              city_id: cityId,
            }));
          if (extra.length > 0) stops = [...baseStops, ...extra];
        }
        const corridors = CITY_CORRIDORS[cityId] ?? CITY_CORRIDORS.bogota;
        const [centerLat, centerLon] = CITY_DEFAULT_COORDS[cityId] ?? CITY_DEFAULT_COORDS.bogota;
        // Estilo inicial: con "Alta visibilidad" se parte del estilo
        // oscuro transformado (o del plano de alta visibilidad si la
        // descarga falla); sin él, la URL configurada o claro/oscuro.
        let style: string | StyleSpecification =
          getMapLibreStyleUrl() ?? (isDark ? DARK_STYLE_URL : LIGHT_STYLE_URL);
        if (highVisRef.current) {
          const transformed = await fetchHighVisStyle(
            getMapLibreStyleUrl() ?? DARK_STYLE_URL,
          );
          if (transformed) {
            style = transformed;
          } else {
            style = buildFlatStyle(isDark, true);
            triedFlat = true;
            setFlatMode(true);
          }
        }
        const mapInstance = new maplibregl.Map({
          container: containerRef.current,
          style,
          center: [centerLon, centerLat],
          zoom: cityId === 'bogota' ? 12 : 13,
          attributionControl: false,
        });
        map = mapInstance;
        mapRef.current = mapInstance;
        mapInstance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        // Bus 3D v4: vista lateral o cenital según la inclinación del
        // mapa. No hay botón 3D en el mapa principal; en el teléfono
        // se inclina arrastrando con dos dedos (touchPitch de MapLibre,
        // maxPitch 60° por defecto) y en escritorio con Ctrl+arrastrar.
        // Solo se reaplica el filtro cuando la vista CAMBIA (no en
        // cada evento pitch), así no se reescribe la fuente en vano.
        mapInstance.on('pitch', () => {
          const view = busViewForPitch(mapInstance.getPitch());
          if (view !== busViewRef.current) {
            busViewRef.current = view;
            applyLiveFilterRef.current?.(showOtherBusesRef.current);
          }
        });
        // Al terminar un zoom se recolocan las pastillas: su
        // desplazamiento depende del tamaño del bus, que depende del
        // zoom (pillOffsetYFor). Se reaplica el mismo filtro que al
        // cambiar la vista (pitch); durante el gesto el desplazamiento
        // queda con el zoom anterior y se corrige al soltar.
        mapInstance.on('zoomend', () => {
          if (cancelled) return;
          applyLiveFilterRef.current?.(showOtherBusesRef.current);
        });
        // Burbuja al tocar un pin (pines elegantes, Jose 2026-11-23):
        // sin tocar, no hay texto sobre el mapa; al tocar, una
        // burbuja blanca con sombra suave ("Calle 100 · Tu paradero"
        // / "Portal Tunal · Destino"). Se registra una sola vez por
        // instancia (fuera de style.load) con queryRenderedFeatures,
        // así no se duplica si el estilo se recarga.
        const showPinBubble = (e: MapMouseEvent): boolean => {
          if (
            !mapInstance.getLayer('parada-origen') &&
            !mapInstance.getLayer('parada-destino')
          ) {
            return false;
          }
          const feats = mapInstance.queryRenderedFeatures(e.point, {
            layers: ['parada-origen', 'parada-destino'],
          });
          if (feats.length === 0) return false;
          const feat = feats[0];
          const isDest = feat.layer.id === 'parada-destino';
          const rawName = String(feat.properties?.name ?? '');
          const name = rawName.replace(/^estación\s+/i, '').trim() || rawName;
          const label = isDest ? `${name} · Destino` : `${name} · Tu paradero`;
          if (pinPopupRef.current) pinPopupRef.current.remove();
          const geom = feat.geometry;
          const lngLat =
            geom.type === 'Point'
              ? (geom.coordinates as [number, number])
              : ([e.lngLat.lng, e.lngLat.lat] as [number, number]);
          pinPopupRef.current = new maplibregl.Popup({
            closeButton: false,
            closeOnClick: true,
            offset: 18,
          })
            .setLngLat(lngLat)
            .setHTML(
              `<div style="font-family: Quicksand, sans-serif; font-size: 13px; font-weight: 600; color: #0A1E4A; white-space: nowrap;">${label}</div>`,
            )
            .addTo(mapInstance);
          return true;
        };
        // Clic en el mapa (UN SOLO handler por instancia, fuera de
        // style.load): (1) si cae en un bus en vivo (pastilla o bus
        // 3D, las tres capas comparten el mismo feature) → abre su
        // ficha y cierra la burbuja del pin; (2) si no, la lógica de
        // la burbuja del pin; (3) si tampoco hay pin → tocar fuera
        // cierra la ficha. Un solo on('click'): dos handlers correrían
        // los dos.
        const onMapClick = (e: MapMouseEvent) => {
          const vehicleLayers = [
            'vehiculos-bus3d-lateral',
            'vehiculos-bus3d-cenital',
            'vehiculos-en-vivo',
          ].filter((id) => mapInstance.getLayer(id));
          if (vehicleLayers.length > 0) {
            const hits = mapInstance.queryRenderedFeatures(e.point, {
              layers: vehicleLayers,
            });
            if (hits.length > 0) {
              const feat = hits[0];
              const props = (feat.properties ?? {}) as Record<string, unknown>;
              const geom = feat.geometry;
              const coords =
                geom.type === 'Point'
                  ? (geom.coordinates as [number, number])
                  : ([e.lngLat.lng, e.lngLat.lat] as [number, number]);
              if (pinPopupRef.current) pinPopupRef.current.remove();
              setSelectedBus({
                vehicleId: String(props.vehicleId ?? ''),
                label:
                  typeof props.label === 'string' && props.label
                    ? props.label
                    : undefined,
                routeCode: String(props.routeCode ?? ''),
                licensePlate:
                  typeof props.licensePlate === 'string' && props.licensePlate
                    ? props.licensePlate
                    : undefined,
                routeLongName:
                  typeof props.routeLongName === 'string' && props.routeLongName
                    ? props.routeLongName
                    : undefined,
                speedKmh:
                  typeof props.speedKmh === 'number' && Number.isFinite(props.speedKmh)
                    ? props.speedKmh
                    : undefined,
                timestampMs:
                  typeof props.timestampMs === 'number' && Number.isFinite(props.timestampMs)
                    ? props.timestampMs
                    : undefined,
                lat: coords[1],
                lon: coords[0],
              });
              return;
            }
          }
          showPinBubble(e);
          // Ni bus ni pin (o burbuja de pin abierta): la ficha se cierra.
          setSelectedBus(null);
        };
        mapInstance.on('click', onMapClick);
        // Mantener presionado (o clic derecho): elegir origen/destino
        // tocando el mapa, como Paradero/MoviliXa. El padre resuelve la
        // parada oficial más cercana; aqui solo van las coordenadas.
        mapInstance.on('contextmenu', (e: MapMouseEvent) => {
          onPickPointRef.current?.(e.lngLat.lat, e.lngLat.lng);
        });
        const pinHover = (entering: boolean) => () => {
          mapInstance.getCanvas().style.cursor = entering ? 'pointer' : '';
        };
        mapInstance.on('mouseenter', 'parada-origen', pinHover(true));
        mapInstance.on('mouseleave', 'parada-origen', pinHover(false));
        mapInstance.on('mouseenter', 'parada-destino', pinHover(true));
        mapInstance.on('mouseleave', 'parada-destino', pinHover(false));
        // Cursor de puntero también sobre los buses en vivo (mismo
        // patrón que los pines): indica que se pueden tocar.
        for (const layer of [
          'vehiculos-bus3d-lateral',
          'vehiculos-bus3d-cenital',
          'vehiculos-en-vivo',
        ]) {
          mapInstance.on('mouseenter', layer, pinHover(true));
          mapInstance.on('mouseleave', layer, pinHover(false));
        }
        // Cambio al estilo plano local: es un JSON en memoria, sin red,
        // así que siempre carga; el handler de `style.load` vuelve a
        // montar las capas GeoJSON sobre él.
        const switchToFlatStyle = () => {
          if (triedFlat || !mapInstance) return;
          triedFlat = true;
          setFlatMode(true);
          mapInstance.setStyle(buildFlatStyle(isDark, highVisRef.current));
        };
        // Si el estilo remoto tarda (petición colgada sin error), a los
        // 8 s se usa el plano en vez de dejar el mapa en blanco.
        styleTimer = setTimeout(() => {
          if (!cancelled && !loaded) switchToFlatStyle();
        }, STYLE_LOAD_TIMEOUT_MS);
        // Fallo del estilo remoto → estilo plano local, NO error al
        // padre. Solo es fatal si hasta el plano falla (o falla el SDK).
        // Errores de teselas/fuentes sueltas (llevan `tile` o
        // `sourceId`) nunca tumban el mapa: el fondo del estilo y
        // nuestras capas GeoJSON se dibujan igual.
        mapInstance.on('error', (e) => {
          if (cancelled || loaded) return;
          const ev = e as { tile?: unknown; sourceId?: unknown; error?: unknown };
          if (ev.tile || ev.sourceId) return;
          if (!triedFlat) {
            switchToFlatStyle();
            return;
          }
          if (ev.error) reportError('No se pudo cargar el mapa MapLibre.');
        });
        // `style.load` (no `load`): `load` solo se dispara una vez por
        // mapa, pero `style.load` se dispara en cada cambio de estilo,
        // incluido el cambio al plano tras un fallo del remoto.
        mapInstance.on('style.load', () => {
          loaded = true;
          if (styleTimer) clearTimeout(styleTimer);
          if (cancelled) return;
          // Paleta premium Uber/Waze sobre el estilo remoto (no en
          // alta visibilidad, que tiene su propio estilo aprobado).
          if (!highVisRef.current) applyPremiumMapPalette(mapInstance, isDark);
            addSoftBuildings3d(mapInstance, isDark);
          // Idempotente: `setStyle` borra fuentes, capas e imágenes; si
          // el handler vuelve a correr para el estilo nuevo, se remontan.
          if (mapInstance.getSource('corredores')) return;
          // Origen y destino resueltos UNA vez aquí: los usan el tramo
          // que falta, los letreros y el encuadre de la ruta.
          const originStopMatch = originStop
            ? stops.find((s) => s.stop_name.toLowerCase().includes(originStop.toLowerCase()))
            : undefined;
          const destStopMatch = destinationStop
            ? stops.find((s) =>
                s.stop_name.toLowerCase().includes(destinationStop.toLowerCase()),
              )
            : undefined;
          // Sin coincidencia las coordenadas se ponen a null: si no,
          // el mapa dibujaría la ruta del viaje ANTERIOR (refs
          // obsoletas, bug B18 2026-11-28). Sin ruta no se inventa nada.
          originCoordsRef.current = originStopMatch
            ? {
                lat: originStopMatch.stop_lat,
                lon: originStopMatch.stop_lon,
              }
            : null;
          destCoordsRef.current = destStopMatch
            ? { lat: destStopMatch.stop_lat, lon: destStopMatch.stop_lon }
            : null;
          // Rejilla tenue de "calles suaves" (SOLO estilo plano local:
          // el estilo remoto ya trae sus calles reales). Líneas
          // abstractas, sin nombres ni letreros.
          if (mapInstance.getLayer('fondo-plano')) {
            const c = mapInstance.getCenter();
            mapInstance.addSource('calles-suaves', {
              type: 'geojson',
              data: buildStreetGrid(c.lng, c.lat),
            });
            mapInstance.addLayer({
              id: 'calles-suaves',
              type: 'line',
              source: 'calles-suaves',
              paint: {
                // Alta visibilidad: la rejilla se ve un poco más que
                // en el plano normal, para que las calles mantengan
                // definición sobre el fondo casi negro.
                'line-color': highVisRef.current ? '#9AA0AB' : isDark ? '#22345A' : '#FFFFFF',
                'line-width': 1.5,
                'line-opacity': highVisRef.current ? 0.28 : isDark ? 0.9 : 0.95,
              },
            });
          }
          mapInstance.addSource('corredores', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: corridors.map((c) => ({
                type: 'Feature' as const,
                // La línea nunca va en rojo (paleta azul D' UNA).
                properties: { name: c.name, color: routeLineColor(c.color) },
                geometry: {
                  type: 'LineString' as const,
                  coordinates: c.path.map(([lat, lon]) => [lon, lat]),
                },
              })),
            },
          });
          // Filete blanco FINO bajo las líneas (pines elegantes, Jose
          // 2026-11-23): 1 px a cada lado de la línea, suficiente para
          // que se lea de noche sobre el fondo #050F2A.
          mapInstance.addLayer({
            id: 'corredores-casing',
            type: 'line',
            source: 'corredores',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              // Alta visibilidad: filete oscuro tenue; la red va
              // apagada en gris y solo la ruta brilla en amarillo.
              'line-color': highVisRef.current ? '#000000' : '#FFFFFF',
              'line-width': highVisRef.current ? 5 : 6,
              'line-opacity': highVisRef.current ? 0.5 : isDark ? 0.22 : 0.7,
            },
          });
          const corridorsLayer: LayerSpecification = {
            id: 'corredores',
            type: 'line',
            source: 'corredores',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              // Home: el resto de la red va en GRIS AZULADO PÁLIDO
              // (la parte recorrida / contexto, apagada); la ruta de
              // tu viaje es la capa 'ruta' en marino (ver abajo).
              // Ciudades: el color propio del corredor.
              // Alta visibilidad: toda la red en gris oscuro apagado;
              // solo la ruta de tu viaje va en amarillo grueso.
              'line-color': highVisRef.current
                ? '#4A4A50'
                : navyRouteLines
                  ? isDark
                    ? '#2A3C63'
                    : '#D5DCE8'
                  : ['get', 'color'],
              'line-width': highVisRef.current ? 3.5 : 4,
              'line-opacity': highVisRef.current ? 0.8 : isDark ? 0.55 : 0.9,
            },
          };
          mapInstance.addLayer(corridorsLayer);
          // RUTA DE TU VIAJE (pines elegantes, Jose 2026-11-23): UNA
          // sola línea marino #0A1E4A de 5 px con filete blanco fino,
          // del origen al destino por la red (el mismo BFS del tramo
          // que falta). Va encima de la red apagada; el tramo que
          // falta se dibuja encima en puntos amarillos.
          if (
            navyRouteLines &&
            originCoordsRef.current &&
            destCoordsRef.current &&
            !mapInstance.getLayer('ruta')
          ) {
            const rutaCoords = computeRemainingSegment(
              corridors,
              originCoordsRef.current.lat,
              originCoordsRef.current.lon,
              destCoordsRef.current.lat,
              destCoordsRef.current.lon,
            );
            if (!mapInstance.getSource('ruta')) {
              mapInstance.addSource('ruta', {
                type: 'geojson',
                data: {
                  type: 'FeatureCollection',
                  features: [
                    {
                      type: 'Feature' as const,
                      properties: {},
                      geometry: {
                        type: 'LineString' as const,
                        coordinates: rutaCoords,
                      },
                    },
                  ],
                },
              });
            }
            // Línea de ruta premium cerámica mate (Jose 2026-12-11):
            // SOLO se acomoda la línea; buses, logo, iconos y colores
            // de día/noche quedan como ya estaban aprobados. Cinta
            // elegante en tres capas: sombra suave desplazada (relieve
            // neumórfico, sin brillo), filete cerámico y trazo central
            // mate. Día: filete marino + amarillo mate. Noche: filete
            // porcelana + azul oscuro del eslogan (sin amarillo
            // chillón). Anchos por zoom para que nunca se vea gruesa
            // ni barata. Alta visibilidad conserva su filete negro de
            // 13 px y su amarillo de 9 px, como en su muestra aprobada.
            if (!highVisRef.current) {
              mapInstance.addLayer({
                id: 'ruta-glow',
                type: 'line',
                source: 'ruta',
                layout: { 'line-cap': 'round', 'line-join': 'round' },
                paint: {
                  'line-color': isDark ? '#000000' : '#0A1E4A',
                  'line-width': ['interpolate', ['linear'], ['zoom'], 11, 7, 13, 9, 16, 12],
                  'line-opacity': isDark ? 0.38 : 0.16,
                  'line-blur': 4,
                  'line-translate': [0, 2.5],
                },
              });
            }
            mapInstance.addLayer({
              id: 'ruta-casing',
              type: 'line',
              source: 'ruta',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': highVisRef.current
                  ? '#000000'
                  : isDark
                    ? '#E8EEF8'
                    : '#0A1E4A',
                'line-width': highVisRef.current
                  ? 13
                  : ['interpolate', ['linear'], ['zoom'], 11, 6.5, 13, 8.5, 16, 11],
                'line-opacity': highVisRef.current ? 1 : isDark ? 0.92 : 1,
              },
            });
            mapInstance.addLayer({
              id: 'ruta',
              type: 'line',
              source: 'ruta',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': highVisRef.current
                  ? '#FFC400'
                  : isDark
                    ? '#0A1E4A'
                    : '#E3B505',
                'line-width': highVisRef.current
                  ? 9
                  : ['interpolate', ['linear'], ['zoom'], 11, 3.8, 13, 5, 16, 6.8],
                'line-opacity': 1,
              },
            });
          }
          // TRAMO QUE FALTA (pines elegantes, Jose 2026-11-23): puntos
          // amarillos FINOS (~6 px) sobre la línea marino de la ruta,
          // sin filete blanco — la línea marino se lee entre los
          // puntos. Sin el bus en vivo arranca en tu paradero; con
          // bus, en el bus seguido.
          const updateRemainingSegment = (fromLat: number, fromLon: number) => {
            const dest = destCoordsRef.current;
            if (!dest) return;
            const src = mapInstance.getSource('tramo-restante') as
              | GeoJSONSource
              | undefined;
            if (!src) return;
            const coords = computeRemainingSegment(
              corridors,
              fromLat,
              fromLon,
              dest.lat,
              dest.lon,
            );
            src.setData({
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature' as const,
                  properties: {},
                  geometry: { type: 'LineString' as const, coordinates: coords },
                },
              ],
            });
          };
          updateRemainingSegmentRef.current = updateRemainingSegment;
          mapInstance.addSource('tramo-restante', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
          // Tramo que falta: puntos amarillos finos como en la muestra
          // aprobada (v21), no marino sólido: debe distinguirse del
          // tramo recorrido (la red en gris azulado pálido).
          mapInstance.addLayer({
            id: 'tramo-restante',
            type: 'line',
            source: 'tramo-restante',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              // Alta visibilidad: el tramo que falta se OCULTA, para
              // que la ruta se lea como UNA sola línea amarilla gruesa,
              // como en la muestra aprobada (los puntos amarillos
              // romperían esa lectura).
              visibility: highVisRef.current ? 'none' : 'visible',
            },
            paint: {
              // Puntos finos del tramo que falta sobre la cinta mate:
              // marino de día sobre el amarillo mate; amarillo mate
              // de noche sobre el azul oscuro del eslogan.
              'line-color': isDark ? '#DFAF0A' : '#0A1E4A',
              'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2, 13, 2.6, 16, 3.4],
              'line-dasharray': [0.1, 3.2],
              'line-opacity': 1,
            },
          });
          if (originCoordsRef.current) {
            updateRemainingSegment(
              originCoordsRef.current.lat,
              originCoordsRef.current.lon,
            );
          }
          // Pin amarillo del logo, ahora en el DESTINO (Portal Tunal):
          // corrección de Jose 2026-11-23 — se invierte lo anterior
          // (antes el pin iba en el origen). El origen lleva pin azul.
          const pinImage = createBusPinImageData();
          if (pinImage) mapInstance.addImage('bus-pin', pinImage, { pixelRatio: 2 });
          const originPinImage = createOriginPinImageData();
          if (originPinImage) mapInstance.addImage('parada-pin', originPinImage, { pixelRatio: 2 });
          mapInstance.addSource('paradas', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: stops.map((s) => ({
                type: 'Feature' as const,
                properties: {
                  name: s.stop_name,
                  isOrigin: originStop ? s.stop_name.toLowerCase().includes(originStop.toLowerCase()) : false,
                  isDestination: destinationStop
                    ? s.stop_name.toLowerCase().includes(destinationStop.toLowerCase())
                    : false,
                },
                geometry: { type: 'Point' as const, coordinates: [s.stop_lon, s.stop_lat] },
              })),
            },
          });
          mapInstance.addLayer({
            id: 'paradas',
            type: 'circle',
            source: 'paradas',
            // MAPA SIMPLE (Jose 2026-11-23): las estaciones están
            // OCULTAS por defecto — sin círculos ni puntos en el mapa
            // hasta que el usuario toque "Mostrar estaciones". Ni el
            // ORIGEN ni el DESTINO se dibujan como círculo: cada uno
            // lleva su pin (azul el origen, amarillo el destino).
            layout: {
              visibility: showStationsRef.current ? 'visible' : 'none',
            },
            filter: ['!', ['any', ['get', 'isOrigin'], ['get', 'isDestination']]],
            paint: {
              'circle-radius': 4,
              'circle-color': '#64748B',
              'circle-stroke-width': 2,
              'circle-stroke-color': '#ffffff',
            },
          });
          // "Tu paradero": pin MARINO #0A1E4A con borde blanco de 2 px
          // sobre la parada de ORIGEN, donde el usuario espera el bus
          // (pines elegantes, Jose 2026-11-23: gota clásica pequeña,
          // sin letrero; el nombre vive en la tarjeta bajo el mapa y
          // en la burbuja al tocar el pin).
          if (originPinImage) {
            mapInstance.addLayer({
              id: 'parada-origen',
              type: 'symbol',
              source: 'paradas',
              filter: ['get', 'isOrigin'],
              layout: {
                'icon-image': 'parada-pin',
                'icon-size': 0.85,
                'icon-anchor': 'bottom',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              },
            });
          }
          // Destino: el pin amarillo del logo de D' UNA (gota clásica
          // pequeña, borde marino fino, sin letrero).
          if (pinImage) {
            mapInstance.addLayer({
              id: 'parada-destino',
              type: 'symbol',
              source: 'paradas',
              filter: ['get', 'isDestination'],
              layout: {
                'icon-image': 'bus-pin',
                'icon-size': 0.85,
                'icon-anchor': 'bottom',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              },
            });
          }
          // Encuadre de la ruta (rediseño mapa 2026-11-23): con origen
          // y destino conocidos el mapa muestra LA RUTA COMPLETA, con
          // los dos pines dentro; sin destino, centra en tu paradero
          // como antes. Sin letreros sobre el mapa, el margen es
          // simétrico: solo que los pines no queden pegados al borde.
          // No reencuadra si el usuario ya paneó ni al cambiar al
          // estilo plano; al recrearse el mapa (cambio de tema) sí,
          // porque el cleanup resetea la clave.
          const centerKey = `${cityId}|${originStop ?? ''}|${destinationStop ?? ''}`;
          if (centeredOriginRef.current !== centerKey) {
            centeredOriginRef.current = centerKey;
            if (originStopMatch && destStopMatch) {
              mapInstance.fitBounds(
                [
                  [
                    Math.min(originStopMatch.stop_lon, destStopMatch.stop_lon),
                    Math.min(originStopMatch.stop_lat, destStopMatch.stop_lat),
                  ],
                  [
                    Math.max(originStopMatch.stop_lon, destStopMatch.stop_lon),
                    Math.max(originStopMatch.stop_lat, destStopMatch.stop_lat),
                  ],
                ],
                {
                  // Margen inferior mayor (48): la punta del pin del
                  // destino queda por encima de los botones "Mostrar
                  // estaciones" / "Ver otros buses" (rediseño mapa
                  // 2026-11-23: antes la rozaba).
                  padding: { top: 72, bottom: 48, left: 90, right: 90 },
                  duration: 0,
                },
              );
            } else if (originStopMatch) {
              mapInstance.jumpTo({
                center: [originStopMatch.stop_lon, originStopMatch.stop_lat],
                zoom: 13,
              });
            }
          }
          mapInstance.addSource('vehiculos-en-vivo', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
          // Buses en vivo — BUS 3D v4 (2026-11-24): DOS capas sobre la
          // misma fuente, para que la pastilla NUNCA rote con el bus:
          // (a) 'vehiculos-bus3d-*' (dos capas, una por vista):
          // solo la imagen del bus, que ROTA con
          // el rumbo (icon-rotation-alignment 'map'; el PNG mira a la
          // derecha = este, así que icon-rotate es rumbo − 90°: con
          // rumbo 0 (norte) el bus apunta hacia arriba). La imagen se
          // elige por sistema ('bus3d-rojo-lateral', …) y por vista
          // ('lateral' por defecto, 'cenital' con pitch ≥ 28°).
          // (b) 'vehiculos-en-vivo' (esta capa): SOLO la pastilla
          // blanca con el código en marino, SIEMPRE horizontal
          // (icon-rotation-alignment 'viewport', sin icon-rotate) y
          // ENCIMA del bus. El desplazamiento vertical es POR BUS
          // (propiedad 'pillOffsetY'): depende del rumbo, porque el
          // bus gira y su alto aparente cambia (bus horizontal ~36 px
          // de alto; bus vertical, ~93 px de largo en vertical). Así
          // la pastilla nunca tapa la punta del bus ni flota lejos.
          // (v4: fuera la flecha por completo).
          // Las imágenes del bus se cargan de /bus3d-solo-*.png; si
          // alguna falla, esa vista simplemente no se dibuja y la
          // pastilla sigue mostrando el código (nunca se rompe el mapa).
          const liveLayer: LayerSpecification = {
            id: 'vehiculos-en-vivo',
            type: 'symbol',
            source: 'vehiculos-en-vivo',
            layout: {
              'icon-image': ['concat', 'bus-', ['get', 'pillLabel']],
              'icon-anchor': 'center',
              // Offset por bus (propiedad 'pillOffset', [0, y]): el
              // array literal [0, ['get', ...]] NO es una expresión
              // válida (MapLibre lo leería como valor literal), así
              // que el desplazamiento viaja en la propiedad del punto.
              'icon-offset': ['get', 'pillOffset'],
              'icon-rotation-alignment': 'viewport',
              // Pastilla más pequeña, también por zoom (Jose 2026-11-24):
              // a zoom 12–13 queda en ~30–34 px de alto con el código
              // legible a simple vista (~20–22 px de letra); de cerca
              // vuelve a su tamaño completo (48 px).
              'icon-size': [
                'interpolate',
                ['linear'],
                ['zoom'],
                ...PILL_SIZE_STOPS,
              ],
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            },
          };
          mapInstance.addLayer(liveLayer);
          // DOS capas de bus (no una): 'icon-size' admite expresiones
          // de zoom O de datos, pero NO compuestas (zoom dentro de un
          // 'case' por vista/color): con la expresión compuesta
          // MapLibre rechazaba la capa entera y ningún bus se dibujaba
          // (verificado: solo se veían las pastillas). Cada capa filtra
          // por vista y su 'icon-size' es una interpolación SOLO por
          // zoom. Las dos comparten fuente e 'icon-image' (sistema +
          // vista). El cenital es CORTO en los 6 colores (antes había
          // una tercera capa para el cenital largo de rojo/azul/verde,
          // eliminada el 2026-11-25 al aprobar Jose el bus corto).
          const bus3dLayers: Array<LayerSpecification> = [
            {
              id: 'vehiculos-bus3d-lateral',
              type: 'symbol',
              source: 'vehiculos-en-vivo',
              filter: ['==', ['get', 'busView'], 'lateral'],
              layout: {
                'icon-image': ['concat', 'bus3d-', ['get', 'systemColor'], '-', ['get', 'busView']],
                'icon-anchor': 'center',
                'icon-size': ['interpolate', ['linear'], ['zoom'], ...BUS_SIZE_LATERAL_STOPS],
                'icon-rotate': ['-', ['get', 'bearing'], 90],
                'icon-rotation-alignment': 'map',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              },
            },
            {
              id: 'vehiculos-bus3d-cenital',
              type: 'symbol',
              source: 'vehiculos-en-vivo',
              filter: ['==', ['get', 'busView'], 'cenital'],
              layout: {
                'icon-image': ['concat', 'bus3d-', ['get', 'systemColor'], '-', ['get', 'busView']],
                'icon-anchor': 'center',
                'icon-size': ['interpolate', ['linear'], ['zoom'], ...BUS_SIZE_CENITAL_STOPS],
                'icon-rotate': ['-', ['get', 'bearing'], 90],
                'icon-rotation-alignment': 'map',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              },
            },
          ];
          void Promise.all(
            BUS3D_IMAGE_FILES.map(({ name, url }) =>
              mapInstance
                .loadImage(url)
                .then((res) => {
                  if (!mapInstance.hasImage(name)) {
                    mapInstance.addImage(name, res.data);
                  }
                  return true;
                })
                .catch(() => false),
            ),
          ).then((loaded) => {
            if (cancelled || !loaded.some(Boolean)) return;
            if (!mapInstance.getSource('vehiculos-en-vivo')) return;
            if (mapInstance.getLayer('vehiculos-bus3d-lateral')) return;
            try {
              for (const layer of bus3dLayers) {
                if (!mapInstance.getLayer(layer.id)) mapInstance.addLayer(layer);
              }
            } catch {
              // Si el estilo cambió entre medias, la capa ya no cabe:
              // la pastilla sigue mostrando el código.
            }
          });
          // Filtro de buses en vivo (home, Jose 2026-11-23): por
          // defecto SOLO el próximo bus de la ruta seleccionada —el
          // más cercano a tu paradero— y con "Ver otros buses" todos
          // los buses en vivo de esa ruta. Sin código de ruta
          // (Ciudades) se muestran todos como antes. Se reaplica en
          // cada refresh: el bus seguido cambia de posición y el
          // "próximo" se recalcula, así la píldora sigue al bus en
          // vivo en cada actualización sin quedarse quieta. La
          // etiqueta es honesta: es el próximo bus por cercanía al
          // paradero, no un bus "tuyo" confirmado por el dato.
          const applyLiveFilter = (showOthers: boolean) => {
            const routeCode = routeCodeRef.current;
            const src = mapInstance.getSource('vehiculos-en-vivo') as
              | GeoJSONSource
              | undefined;
            if (!src) return;
            let visible = livePointsRef.current;
            if (routeCode) {
              visible = visible.filter((p) => p.routeCode === routeCode);
              if (!showOthers && visible.length > 0) {
                const refPt =
                  originCoordsRef.current ??
                  (() => {
                    const c = mapInstance.getCenter();
                    return { lat: c.lat, lon: c.lng };
                  })();
                let best = visible[0];
                let bestD = distanceMeters(refPt.lat, refPt.lon, best.lat, best.lon);
                for (const p of visible.slice(1)) {
                  const d = distanceMeters(refPt.lat, refPt.lon, p.lat, p.lon);
                  if (d < bestD) {
                    best = p;
                    bestD = d;
                  }
                }
                visible = [best];
              }
            }
            // Pastilla premium: "B18 · 2 min" solo para el próximo bus
            // con ETA en vivo confirmado; los demás, solo el código.
            const eta = etaRef.current;
            const pillLabelFor = (p: LiveVehiclePoint): string => {
              const code = p.routeCode ?? '';
              if (
                !showOthers &&
                routeCode &&
                code === routeCode &&
                typeof eta === 'number' &&
                Number.isFinite(eta)
              ) {
                return `${code} · ${Math.max(0, Math.round(eta))} min`;
              }
              return code;
            };
            for (const p of visible) {
              const label = pillLabelFor(p);
              if (label && !mapInstance.hasImage(`bus-${label}`)) {
                const img = createRoutePillImageData(label, isDark);
                if (img) mapInstance.addImage(`bus-${label}`, img, { pixelRatio: 2 });
              }
            }
            const renderVisible = (points: LiveVehiclePoint[]) => {
              src.setData({
                type: 'FeatureCollection',
                features: points.map((p) => ({
                  type: 'Feature' as const,
                  properties: {
                    vehicleId: p.vehicleId,
                    routeCode: p.routeCode ?? '',
                    pillLabel: pillLabelFor(p),
                    bearing: p.bearing,
                    // Campos del feed para la ficha del bus (2026-11-25):
                    // sin ellos la ficha no tendría placa ni destino.
                    label: p.label ?? '',
                    licensePlate: p.licensePlate ?? '',
                    routeLongName: p.routeLongName ?? '',
                    speedKmh: p.speedKmh ?? null,
                    timestampMs: p.timestampMs ?? null,
                    // Color del sistema y vista lateral/cenital: los lee
                    // la capa 'vehiculos-bus3d-*'. La pastilla (capa
                    // 'vehiculos-en-vivo') solo usa routeCode y NUNCA rota.
                    systemColor: p.systemColor,
                    busView: busViewRef.current,
                    pillOffset: [
                      0,
                      pillOffsetYFor(
                        p.bearing,
                        busViewRef.current,
                        p.systemColor,
                        mapInstance.getZoom(),
                      ),
                    ],
                  },
                  geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
                })),
              });
            };
            // Mapa fluido: el bus se desliza entre reportes (1,2 s,
            // easing) en vez de saltar cada 30 s. Solo interpola si es
            // el mismo vehículo y se movió menos de 2 km; si no, aparece.
            if (busAnimationRef.current !== null) cancelAnimationFrame(busAnimationRef.current);
            const fromById = displayedPointsRef.current;
            const canAnimate = visible.some((p) => {
              const from = fromById.get(p.vehicleId);
              return from && distanceMeters(from.lat, from.lon, p.lat, p.lon) > 5 && distanceMeters(from.lat, from.lon, p.lat, p.lon) < 2000;
            });
            if (canAnimate && typeof requestAnimationFrame === 'function') {
              const started = performance.now();
              const step = (now: number) => {
                const t = Math.min(1, (now - started) / 1200);
                renderVisible(visible.map((p) => {
                  const from = fromById.get(p.vehicleId);
                  return from ? interpolateVehicle(from, p, t) : p;
                }));
                if (t < 1) busAnimationRef.current = requestAnimationFrame(step);
                else busAnimationRef.current = null;
              };
              busAnimationRef.current = requestAnimationFrame(step);
            } else {
              renderVisible(visible);
            }
            displayedPointsRef.current = new Map(visible.map((p) => [p.vehicleId, p]));
            setLiveCount(visible.length);
            // El tramo que falta arranca en el bus seguido (si lo hay)
            // y si no, en tu paradero (rediseño mapa 2026-11-23).
            if (visible.length > 0) {
              updateRemainingSegment(visible[0].lat, visible[0].lon);
            } else if (originCoordsRef.current) {
              updateRemainingSegment(
                originCoordsRef.current.lat,
                originCoordsRef.current.lon,
              );
            }
          };
          applyLiveFilterRef.current = applyLiveFilter;
          // Buses en vivo (solo Bogotá: el proxy solo cubre TransMilenio).
          if (cityId === 'bogota') {
            const refreshLive = async () => {
              if (cancelled) return;
              try {
                const center = mapInstance.getCenter();
                const res = await fetch(
                  liveVehiclesUrl(
                    `lat=${center.lat.toFixed(4)}&lon=${center.lng.toFixed(4)}&limit=200`,
                  ),
                );
                if (!res.ok) return;
                const data: unknown = await res.json();
                const obj = data as Record<string, unknown>;
                if (obj?.available !== true || !Array.isArray(obj?.vehicles)) return;
                const points: LiveVehiclePoint[] = [];
                // Color del bus 3D por sistema (catálogo GTFS oficial):
                // se carga UNA vez por sesión (loadCatalog cachea) y se
                // guarda código → tipo. Sin catálogo o sin clasificar,
                // el bus queda ROJO (troncal) por defecto — nunca sin
                // color ni con un sistema inventado.
                if (!kindByCodeRef.current) {
                  try {
                    const routes = await loadCatalog();
                    kindByCodeRef.current = new Map(
                      routes.map((r) => [r.code, r.kind]),
                    );
                  } catch {
                    kindByCodeRef.current = new Map();
                  }
                }
                for (const item of obj.vehicles as unknown[]) {
                  const v = item as Record<string, unknown>;
                  if (typeof v.lat !== 'number' || typeof v.lon !== 'number') continue;
                  // Sin código de ruta el bus no se puede rotular:
                  // solo se dibujan los que tienen código (pastilla).
                  if (typeof v.routeCode !== 'string' || !v.routeCode) continue;
                  const rawBearing = typeof v.bearing === 'number' && Number.isFinite(v.bearing) ? v.bearing : 0;
                  points.push({
                    vehicleId: String(v.vehicleId ?? ''),
                    routeCode: v.routeCode,
                    systemColor: systemColorForKind(
                      kindByCodeRef.current.get(v.routeCode) ?? 'troncal',
                    ),
                    lat: v.lat,
                    lon: v.lon,
                    bearing: ((rawBearing % 360) + 360) % 360,
                    // Campos del feed para la ficha del bus
                    // (2026-11-25): solo con el tipo esperado.
                    label:
                      typeof v.label === 'string' && v.label ? v.label : undefined,
                    licensePlate:
                      typeof v.licensePlate === 'string' && v.licensePlate
                        ? v.licensePlate
                        : undefined,
                    routeLongName:
                      typeof v.routeLongName === 'string' && v.routeLongName
                        ? v.routeLongName
                        : undefined,
                    speedKmh:
                      typeof v.speedKmh === 'number' && Number.isFinite(v.speedKmh)
                        ? v.speedKmh
                        : undefined,
                    timestampMs:
                      typeof v.timestampMs === 'number' && Number.isFinite(v.timestampMs)
                        ? v.timestampMs
                        : undefined,
                  });
                }
                if (cancelled) return;
                // Píldora por código de ruta (una imagen por ruta
                // distinta). Se intenta la Quicksand Bold antes de
                // dibujar; si no está lista, usa la de respaldo.
                try {
                  await Promise.race([
                    document.fonts?.load('700 32px Quicksand'),
                    new Promise((r) => setTimeout(r, 300)),
                  ]);
                } catch {
                  /* tipografía de respaldo */
                }
                for (const code of new Set(
                  points.map((p) => p.routeCode).filter((c): c is string => typeof c === 'string'),
                )) {
                  if (!mapInstance.hasImage(`bus-${code}`)) {
                    const img = createRoutePillImageData(code, isDark);
                    if (img) mapInstance.addImage(`bus-${code}`, img, { pixelRatio: 2 });
                  }
                }
                // Se guardan los puntos crudos y se aplica el filtro
                // (por defecto solo el próximo bus de la ruta): así la
                // píldora del bus seguido se mueve con la posición en
                // vivo en cada actualización de 30 s.
                livePointsRef.current = points;
                applyLiveFilter(showOtherBusesRef.current);
              } catch {
                // Sin red o sin proxy: la capa queda vacía, sin romper el mapa.
              }
            };
            void refreshLive();
            liveTimer = setInterval(() => void refreshLive(), LIVE_REFRESH_MS);
          }
        });
      } catch {
        if (!cancelled) reportError('No se pudo cargar el mapa MapLibre.');
      }
    };

    void init();
    return () => {
      cancelled = true;
      mapRef.current = null;
      if (pinPopupRef.current) {
        pinPopupRef.current.remove();
        pinPopupRef.current = null;
      }
      // Al recrearse el mapa (cambio de tema, ciudad u origen/destino)
      // vuelve a encuadrar la ruta completa; dentro de la misma
      // instancia el usuario ya paneó y no se reencuadra.
      centeredOriginRef.current = '';
      if (liveTimer) clearInterval(liveTimer);
      if (styleTimer) clearTimeout(styleTimer);
      if (map) map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityId, originStop, destinationStop, isDark]);

  return (
    <div className={fullscreen ? 'map-fullscreen relative h-full w-full overflow-hidden' : 'relative w-full rounded-[22px] overflow-hidden shadow-[0_14px_34px_rgba(10,30,74,0.14)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.45)]'}>
      <div
        ref={containerRef}
        style={{ height }}
        className="w-full"
        aria-label={`Mapa MapLibre de ${cityName}`}
      />
      {/* Distintivo + "Alta visibilidad" (arriba a la izquierda): la
          píldora vive aquí, como en la muestra aprobada (que la pone
          arriba), y NO abajo — abajo tapaba el pin del origen en el
          mapa ampliado, donde el pin cae bajo la columna de píldoras.
          Abajo queda solo "Mostrar estaciones", que el margen inferior
          del encuadre (48 px) ya despeja. */}
      <div className="map-top-controls absolute top-3 left-3 z-30 flex flex-col items-start gap-1.5 max-w-[calc(100%-76px)]">
        <div className="px-2.5 py-1 rounded-full bg-[#050F2A]/85 text-[#F4F6FF] text-[11px] font-bold tracking-wide shadow-sm flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#FFC400] animate-pulse" />
          <span>
            {liveCount > 0
              ? selectedRouteCode
                ? showOtherBuses
                  ? `${liveCount} ${liveCount === 1 ? 'bus' : 'buses'} ${selectedRouteCode}`
                  : `Próximo ${selectedRouteCode}`
                : `${liveCount} ${liveCount === 1 ? 'bus' : 'buses'}`
              : 'Mapa'}
          </span>
          {/* Sin buses en vivo el distintivo solo indica el modo
              local ("Mapa local") cuando el mapa es el plano sin
              conexión; los nombres de las fuentes ya no se muestran
              (Jose, 2026-12-01). */}
          {liveCount === 0 && flatMode && (
            <span className="font-semibold text-[#B9C6E8]">· Mapa local</span>
          )}
        </div>
        {/* "Alta visibilidad" (2026-11-28, muestra aprobada por Jose):
            tercer estilo del mapa — fondo casi negro, calles apagadas,
            ruta amarilla gruesa. Activa: amarilla con texto marino. */}
        <button
          type="button"
          aria-pressed={highVis}
          onClick={() => setHighVis((v) => !v)}
          className={
            highVis
              ? 'px-3 py-1.5 rounded-full bg-[#FFC400] text-[#0A1E4A] text-[12px] font-bold shadow-[0_6px_16px_rgba(10,30,74,0.18)] whitespace-nowrap'
              : 'px-3 py-1.5 rounded-full bg-white/95 dark:bg-[#101C34]/95 text-[#0A1E4A] dark:text-white text-[12px] font-bold shadow-[0_6px_16px_rgba(10,30,74,0.18)] whitespace-nowrap'
          }
        >
          Alta visibilidad
        </button>
      </div>
      {selectedRouteCode && (
        <button
          type="button"
          aria-pressed={showOtherBuses}
          onClick={() => setShowOtherBuses((v) => !v)}
          style={{ bottom: controlsBottomOffset }}
          className={`absolute right-3 z-30 px-3.5 py-2 rounded-full text-[12.5px] font-bold shadow-[0_6px_16px_rgba(10,30,74,0.18)] ${
            showOtherBuses
              ? 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#0A1E4A]'
              : 'bg-white/95 dark:bg-[#101C34]/95 text-[#0A1E4A] dark:text-white'
          }`}
        >
          Otros buses
        </button>
      )}
      {/* "Mostrar estaciones" (abajo a la izquierda): solo esta píldora
          queda abajo — "Alta visibilidad" vive arriba junto al
          distintivo, como en la muestra aprobada. */}
      <button
        type="button"
        aria-pressed={showStations}
        onClick={() => setShowStations((v) => !v)}
        style={{ bottom: controlsBottomOffset }}
        className={`absolute left-3 z-30 px-3.5 py-2 rounded-full text-[12.5px] font-bold shadow-[0_6px_16px_rgba(10,30,74,0.18)] ${
          showStations
            ? 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#0A1E4A]'
            : 'bg-white/95 dark:bg-[#101C34]/95 text-[#0A1E4A] dark:text-white'
        }`}
      >
        Estaciones
      </button>
      {error && (
        <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-xl bg-[#FFC400] text-[#050F2A] text-xs font-bold shadow-lg">
          {error}
        </div>
      )}
      {/* Ficha del bus tocado en el mapa (2026-11-25): la ficha va en
          bottom-14 (BusCard) para NO tapar los botones "Ver otros
          buses" / "Mostrar estaciones" (bottom-3, z-30), que siguen
          visibles y clicables con la ficha abierta. */}
      {selectedBus && (
        <BusCard
          bus={selectedBus}
          onFollow={onFollowBus ? () => handleFollowBus(selectedBus) : undefined}
          onClose={() => setSelectedBus(null)}
        />
      )}
    </div>
  );
};
