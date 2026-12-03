/**
 * D' UNA — Códigos de ruta de Bogotá → route_id del GTFS oficial.
 *
 * Generado 2026-11-20 desde el GTFS estático OFICIAL de TransMilenio
 * (https://gtfs.transmilenio.gov.co/GTFS.zip, feed_version 1,
 * 2026-01-01–2026-12-31, 1.057 rutas en routes.txt): se cruzó
 * `route_short_name` con los códigos que la app conoce (bogotaRoutes.ts
 * y colombiaTransit.ts). Sin este mapa, el feed GTFS-Realtime no sirve
 * por ruta: sus `routeId` son numéricos (p. ej. H27 → '14079') y la app
 * solo conoce códigos (H27, Z8, B18…).
 *
 * Verificado en vivo 2026-11-20 con positions.pb real: 10 de estas 11
 * rutas tenían buses en vivo en ese momento (H27: 25, Z8: 33, C15: 44,
 * B18: 14; M86: 0 a las 22:40, probablemente fuera de servicio nocturno).
 *
 * Códigos SIN mapeo (no están en el GTFS estático oficial, no se
 * inventan): C115, A8-1, B1, E21. Para ellos el en vivo por ruta no
 * aplica; la app sigue con horario estimado.
 *
 * Una ruta puede tener varios route_id (sentidos/variantes). El proxy
 * /api/vehicles acepta el código y filtra por todos sus route_id.
 * Mantener sincronizado con la tabla equivalente en api/vehicles.ts
 * (el proxy no puede importar de src/ sin arrastrar código de cliente).
 */

/** Código de ruta (H27, Z8…) → lista de route_id GTFS. */
export const BOGOTA_ROUTE_IDS: Record<string, string[]> = {
  '16-3': ['13384', '13385'],
  '2-1': ['13766', '13767'],
  '330': ['11102', '12797', '13146'],
  B18: ['13790'],
  C15: ['14053', '12803', '12982'],
  D20: ['13497'],
  F28: ['14088'],
  H27: ['14079'],
  K43: ['13276'],
  M86: ['13821', '13822', '14066', '14102', '14103'],
  Z8: ['13735'],
};

/** route_id GTFS → código de ruta, para etiquetar vehículos en vivo. */
export const BOGOTA_ROUTE_ID_TO_CODE: Record<string, string> = Object.fromEntries(
  Object.entries(BOGOTA_ROUTE_IDS).flatMap(([code, ids]) => ids.map((id) => [id, code])),
);

/** Devuelve los route_id GTFS de un código de ruta, o undefined si no hay mapeo. */
export function gtfsRouteIdsForCode(routeCode: string): string[] | undefined {
  const ids = BOGOTA_ROUTE_IDS[routeCode.trim().toUpperCase()];
  return ids && ids.length > 0 ? ids : undefined;
}
