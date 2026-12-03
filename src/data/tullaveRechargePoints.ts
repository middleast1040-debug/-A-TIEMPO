/**
 * D' UNA — "Dónde recargar TuLlave" (Bogotá, 2026-11-23).
 *
 * Dataset curado desde fuentes OFICIALES. Nada inventado:
 * - Cada punto cita su fuente (nombre + URL) y la fecha de verificación.
 * - Las coordenadas SOLO existen cuando se derivan de una parada
 *   oficial del GTFS de TransMilenio (public/data/bogota-stops.json,
 *   8.171 paradas); el campo `coordsSource` dice de qué parada
 *   (código GTFS) salen. Sin coordenadas verificables, el punto va
 *   sin lat/lon y la lista lo muestra igual, con su dirección.
 * - Solo Bogotá. La estación San Mateo (Soacha) y el punto de
 *   Soacha de las listas oficiales NO están aquí.
 *
 * Qué NO está aquí (a propósito): la red externa de comercios
 * (papelerías, droguerías, tiendas, cafés internet) son cientos de
 * puntos que cambian con frecuencia; la última lista pública por
 * localidad de la Alcaldía es de marzo de 2022 y ya no es fiable
 * punto por punto. El mapa oficial vivo está en
 * TULLAVE_OFFICIAL_MAP_URL y el panel lo enlaza.
 */

export type TullaveRechargeType =
  | 'Taquilla en portal'
  | 'Punto de personalización y recarga'
  | 'Máquina de reciclaje con recarga'
  | 'Activación de recarga digital';

export interface TullaveRechargePoint {
  /** Id estable, único en el dataset. */
  id: string;
  /** Nombre visible, como lo da la fuente. */
  name: string;
  type: TullaveRechargeType;
  /** Localidad de Bogotá (filtro por zona). */
  zone: string;
  /** Dirección textual tal como la da la fuente, si la da. */
  address?: string;
  /** Referencia de ubicación (estación / portal / zona). */
  reference: string;
  /** Coordenadas solo si se derivan de una parada oficial GTFS. */
  lat?: number;
  lon?: number;
  /** De qué parada GTFS salen las coordenadas ("código · nombre"). */
  coordsSource?: string;
  /** Fuente que verifica este punto. */
  sourceName: string;
  sourceUrl: string;
  /** Fecha de verificación (ISO). */
  verifiedAt: string;
  /** Aviso honesto cuando el dato puede haber cambiado. */
  note?: string;
}

/** Mapa oficial vivo de puntos de recarga (TuLlave Plus). */
export const TULLAVE_OFFICIAL_MAP_URL =
  'https://www.tullaveplus.gov.co/puntos-de-recarga';

/** Recarga web oficial (tarjeta personalizada). */
export const TULLAVE_WEB_RECHARGE_URL = 'https://www.tullaveplus.gov.co';

const TM_HERRAMIENTAS = {
  sourceName: 'TransMilenio — Herramientas digitales para viajar en TransMilenio',
  sourceUrl:
    'https://www.transmilenio.gov.co/comunicaciones/publicaciones/2023/herramientas-digitales-para-viajar-en-transmilenio',
};

const TM_ECOTRANSMI = {
  sourceName: 'TransMilenio — Máquinas EcoTransMi (reciclar y recargar)',
  sourceUrl:
    'https://www.transmilenio.gov.co/comunicaciones/noticias-de-transmilenio/comunicados-oficiales/reciclando-empaques-y-botellas-ahora-los-usuarios-podran-recargar-sus-tarjetas',
};

const CARACOL_PUNTOS = {
  sourceName: 'Noticias Caracol — Puntos presenciales TuLlave (lista oficial TuLlave, 9 feb 2023)',
  sourceUrl:
    'https://www.noticiascaracol.com/colombia/bogota/tarjeta-tullave-conozca-donde-y-como-recargarla-por-internet-so35',
};

const TM_TUYAPAY = {
  sourceName: 'TransMilenio — Nuevo canal de recarga digital (TuyaPay / Smart One)',
  sourceUrl:
    'https://www.transmilenio.gov.co/comunicaciones/noticias-de-transmilenio/especiales-transmilenio/la-tarjeta-tullave-tendra-nuevo-canal-de-recarga-digital',
};

const VERIFIED_AT = '2026-11-23';

const ECOTRANSMI_NOTE =
  'Piloto EcoTransMi de TransMilenio (2022): reciclas envases y te abonan mínimo $50 en la tarjeta. Confirma en la estación que la máquina siga operando.';

const TUYAPAY_NOTE =
  'Punto de activación de la alianza TuyaPay / Smart One (2021): aquí se activaba la recarga comprada por medios digitales. Confirma vigencia en el almacén.';

export const TULLAVE_RECHARGE_POINTS: TullaveRechargePoint[] = [
  // ── Taquillas en los 9 portales ──────────────────────────────────────
  // TransMilenio: taquillas en estaciones y portales + 180 dispositivos
  // de consulta de saldo / activación de recarga web en estaciones y
  // portales (despliegue previsto: 139 estaciones + 9 portales).
  {
    id: 'portal-norte',
    name: 'Portal Norte',
    type: 'Taquilla en portal',
    zone: 'Usaquén',
    reference: 'Portal Norte · Autopista Norte',
    lat: 4.754124,
    lon: -74.046001,
    coordsSource: 'B096 · Portal Norte T1 (GTFS oficial)',
    ...TM_HERRAMIENTAS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'portal-suba',
    name: 'Portal Suba',
    type: 'Taquilla en portal',
    zone: 'Suba',
    reference: 'Portal Suba · Av. Suba',
    lat: 4.747875,
    lon: -74.095356,
    coordsSource: '586A03_TM · Portal Suba (GTFS oficial)',
    ...TM_HERRAMIENTAS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'portal-80',
    name: 'Portal 80',
    type: 'Taquilla en portal',
    zone: 'Engativá',
    reference: 'Portal 80 · Calle 80',
    lat: 4.709998,
    lon: -74.110531,
    coordsSource: 'PA73223 · Portal 80 T-1A (GTFS oficial)',
    ...TM_HERRAMIENTAS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'portal-dorado',
    name: 'Portal Dorado',
    type: 'Taquilla en portal',
    zone: 'Fontibón',
    reference: 'Portal Dorado · Calle 26',
    lat: 4.683231,
    lon: -74.122244,
    coordsSource: 'Portal Dorado Eng Regulación (GTFS oficial)',
    ...TM_HERRAMIENTAS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'portal-americas',
    name: 'Portal Américas',
    type: 'Taquilla en portal',
    zone: 'Kennedy',
    reference: 'Portal Américas · Av. Ciudad de Cali',
    lat: 4.627663,
    lon: -74.172076,
    coordsSource: '022A08_TM · Portal Américas (GTFS oficial)',
    ...TM_HERRAMIENTAS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'portal-sur',
    name: 'Portal Sur',
    type: 'Taquilla en portal',
    zone: 'Bosa',
    reference: 'Portal Sur (Portal del Sur) · Autopista Sur con Calle 73',
    lat: 4.596977,
    lon: -74.167512,
    coordsSource: '623A09_TM · Portal Sur (GTFS oficial)',
    ...TM_HERRAMIENTAS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'portal-tunal',
    name: 'Portal Tunal',
    type: 'Taquilla en portal',
    zone: 'Tunjuelito',
    reference: 'Portal Tunal · Av. Boyacá',
    lat: 4.57202,
    lon: -74.139535,
    coordsSource: '418A11_TM · Portal Tunal (GTFS oficial)',
    ...TM_HERRAMIENTAS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'portal-usme',
    name: 'Portal Usme',
    type: 'Taquilla en portal',
    zone: 'Usme',
    reference: 'Portal Usme · Av. Caracas',
    lat: 4.52986,
    lon: -74.121498,
    coordsSource: '011A12_TM · Portal Usme (GTFS oficial)',
    ...TM_HERRAMIENTAS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'portal-20-julio',
    name: 'Portal 20 de Julio',
    type: 'Taquilla en portal',
    zone: 'San Cristóbal',
    reference: 'Portal 20 de Julio · Carrera 10',
    lat: 4.563285,
    lon: -74.097352,
    coordsSource: '047A13_TM · Portal 20 de Julio (GTFS oficial)',
    ...TM_HERRAMIENTAS,
    verifiedAt: VERIFIED_AT,
  },

  // ── Máquinas EcoTransMi (reciclaje con recarga) ──────────────────────
  // TransMilenio, comunicado oficial: 9 máquinas piloto; 8 en Bogotá
  // (San Mateo es Soacha y NO se incluye).
  {
    id: 'eco-tunal',
    name: 'EcoTransMi · Portal Tunal',
    type: 'Máquina de reciclaje con recarga',
    zone: 'Tunjuelito',
    reference: 'Portal Tunal',
    lat: 4.57202,
    lon: -74.139535,
    coordsSource: '418A11_TM · Portal Tunal (GTFS oficial)',
    ...TM_ECOTRANSMI,
    verifiedAt: VERIFIED_AT,
    note: ECOTRANSMI_NOTE,
  },
  {
    id: 'eco-usme',
    name: 'EcoTransMi · Portal Usme',
    type: 'Máquina de reciclaje con recarga',
    zone: 'Usme',
    reference: 'Portal Usme',
    lat: 4.52986,
    lon: -74.121498,
    coordsSource: '011A12_TM · Portal Usme (GTFS oficial)',
    ...TM_ECOTRANSMI,
    verifiedAt: VERIFIED_AT,
    note: ECOTRANSMI_NOTE,
  },
  {
    id: 'eco-americas',
    name: 'EcoTransMi · Portal Américas',
    type: 'Máquina de reciclaje con recarga',
    zone: 'Kennedy',
    reference: 'Portal Américas',
    lat: 4.627663,
    lon: -74.172076,
    coordsSource: '022A08_TM · Portal Américas (GTFS oficial)',
    ...TM_ECOTRANSMI,
    verifiedAt: VERIFIED_AT,
    note: ECOTRANSMI_NOTE,
  },
  {
    id: 'eco-sur',
    name: 'EcoTransMi · Portal Sur',
    type: 'Máquina de reciclaje con recarga',
    zone: 'Bosa',
    reference: 'Portal Sur',
    lat: 4.596977,
    lon: -74.167512,
    coordsSource: '623A09_TM · Portal Sur (GTFS oficial)',
    ...TM_ECOTRANSMI,
    verifiedAt: VERIFIED_AT,
    note: ECOTRANSMI_NOTE,
  },
  {
    id: 'eco-mirador-paraiso',
    name: 'EcoTransMi · Mirador del Paraíso',
    type: 'Máquina de reciclaje con recarga',
    zone: 'Ciudad Bolívar',
    reference: 'Estación Mirador del Paraíso · TransMiCable',
    ...TM_ECOTRANSMI,
    verifiedAt: VERIFIED_AT,
    note: `${ECOTRANSMI_NOTE} Sin coordenadas: la estación de TransMiCable no está en el GTFS de paradas usado por la app.`,
  },
  {
    id: 'eco-dorado',
    name: 'EcoTransMi · Portal Dorado',
    type: 'Máquina de reciclaje con recarga',
    zone: 'Fontibón',
    reference: 'Portal Dorado',
    lat: 4.683231,
    lon: -74.122244,
    coordsSource: 'Portal Dorado Eng Regulación (GTFS oficial)',
    ...TM_ECOTRANSMI,
    verifiedAt: VERIFIED_AT,
    note: ECOTRANSMI_NOTE,
  },
  {
    id: 'eco-calle-187',
    name: 'EcoTransMi · Calle 187',
    type: 'Máquina de reciclaje con recarga',
    zone: 'Usaquén',
    reference: 'Estación Calle 187 · Autopista Norte',
    lat: 4.769574,
    lon: -74.043813,
    coordsSource: '338B02_TM · Estación Calle 187 (GTFS oficial)',
    ...TM_ECOTRANSMI,
    verifiedAt: VERIFIED_AT,
    note: ECOTRANSMI_NOTE,
  },
  {
    id: 'eco-toberin',
    name: 'EcoTransMi · Toberín',
    type: 'Máquina de reciclaje con recarga',
    zone: 'Usaquén',
    reference: 'Estación Toberín · Autopista Norte',
    lat: 4.746919,
    lon: -74.047543,
    coordsSource: '364A02_TM · Estación Toberín (GTFS oficial)',
    ...TM_ECOTRANSMI,
    verifiedAt: VERIFIED_AT,
    note: ECOTRANSMI_NOTE,
  },

  // ── Puntos de personalización y recarga (con dirección) ─────────────
  // Lista oficial de TuLlave recogida por Noticias Caracol (9 feb 2023)
  // y El Tiempo. Son los puntos donde se personaliza la tarjeta y
  // también se recarga. Sin dirección verificada, el punto va sin ella.
  {
    id: 'pers-centro-mayor',
    name: 'Centro Comercial Centro Mayor',
    type: 'Punto de personalización y recarga',
    zone: 'Antonio Nariño',
    address: 'Cl. 38A Sur #34D-51',
    reference: 'C.C. Centro Mayor',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-calle-76',
    name: 'Estación Calle 76 · Taquilla externa',
    type: 'Punto de personalización y recarga',
    zone: 'Barrios Unidos',
    address: 'Cr. 14 #76',
    reference: 'Estación Calle 76',
    lat: 4.663211,
    lon: -74.061034,
    coordsSource: '707A00_TM · Estación Calle 76 (GTFS oficial)',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-iserra-100',
    name: 'Centro Comercial Iserra 100',
    type: 'Punto de personalización y recarga',
    zone: 'Barrios Unidos',
    address: 'Tv. 55 #98A-66, sótano 1',
    reference: 'C.C. Iserra 100',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-floresta',
    name: 'Centro Comercial Floresta',
    type: 'Punto de personalización y recarga',
    zone: 'Barrios Unidos',
    address: 'Cr. 68 #90-88, piso 2',
    reference: 'C.C. Floresta',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-metropolis',
    name: 'Centro Comercial Metrópolis',
    type: 'Punto de personalización y recarga',
    zone: 'Barrios Unidos',
    reference: 'C.C. Metrópolis',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
    note: 'La fuente confirma el centro comercial y la localidad, sin dirección de calle verificada.',
  },
  {
    id: 'pers-san-martin',
    name: 'Centro Comercial San Martín',
    type: 'Punto de personalización y recarga',
    zone: 'Chapinero',
    reference: 'C.C. San Martín',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
    note: 'La fuente confirma el centro comercial y la localidad, sin dirección de calle verificada.',
  },
  {
    id: 'pers-virrey',
    name: 'Estación Virrey',
    type: 'Punto de personalización y recarga',
    zone: 'Chapinero',
    address: 'Cr. 20 con Cl. 88',
    reference: 'Estación Virrey',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-mirador-paraiso',
    name: 'Estación Mirador del Paraíso',
    type: 'Punto de personalización y recarga',
    zone: 'Ciudad Bolívar',
    address: 'Cl. 71H Bis Sur #27-02',
    reference: 'Estación Mirador del Paraíso · TransMiCable',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
    note: 'Sin coordenadas: la estación de TransMiCable no está en el GTFS de paradas usado por la app.',
  },
  {
    id: 'pers-aeropuerto',
    name: 'Aeropuerto El Dorado · Terminal 1',
    type: 'Punto de personalización y recarga',
    zone: 'Fontibón',
    address: 'Cl. 26 #103-09, entrada 4, primer piso',
    reference: 'Aeropuerto El Dorado, Terminal 1',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-zona-franca',
    name: 'Zona Franca',
    type: 'Punto de personalización y recarga',
    zone: 'Fontibón',
    address: 'Cr. 106 #15A-25',
    reference: 'Zona Franca',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-salitre-plaza',
    name: 'Centro Comercial Salitre Plaza',
    type: 'Punto de personalización y recarga',
    zone: 'Fontibón',
    address: 'Cr. 68B #24-39, sótano -1, entrada occidental',
    reference: 'C.C. Salitre Plaza',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-hayuelos',
    name: 'Centro Comercial Hayuelos',
    type: 'Punto de personalización y recarga',
    zone: 'Fontibón',
    address: 'Cl. 20 #82-52',
    reference: 'C.C. Hayuelos',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-normandia',
    name: 'Estación Normandía',
    type: 'Punto de personalización y recarga',
    zone: 'Fontibón',
    address: 'Cl. 26 con Cr. 74',
    reference: 'Estación Normandía',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-plaza-americas',
    name: 'Centro Comercial Plaza de las Américas',
    type: 'Punto de personalización y recarga',
    zone: 'Kennedy',
    address: 'Tv. 71D #6-94 Sur, primer piso',
    reference: 'C.C. Plaza de las Américas',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-milenio-plaza',
    name: 'Centro Comercial Milenio Plaza',
    type: 'Punto de personalización y recarga',
    zone: 'Kennedy',
    address: 'Cr. 86 #42B-51 Sur',
    reference: 'C.C. Milenio Plaza',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-banderas',
    name: 'Estación Banderas',
    type: 'Punto de personalización y recarga',
    zone: 'Kennedy',
    address: 'Av. Américas con Cr. 78G',
    reference: 'Estación Banderas',
    lat: 4.631299,
    lon: -74.152977,
    coordsSource: '064A08_TM · Estación Banderas (GTFS oficial)',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-el-eden',
    name: 'Centro Comercial El Edén',
    type: 'Punto de personalización y recarga',
    zone: 'Kennedy',
    address: 'Cr. 72 #12B-18',
    reference: 'C.C. El Edén',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-ricaurte',
    name: 'Estación Ricaurte',
    type: 'Punto de personalización y recarga',
    zone: 'Los Mártires',
    address: 'Cl. 13 con Cr. 27 y Cr. 29',
    reference: 'Estación Ricaurte',
    lat: 4.610813,
    lon: -74.094838,
    coordsSource: '070A07_TM · Estación Ricaurte (GTFS oficial)',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-distrito-grafitti',
    name: 'Estación Distrito Grafitti',
    type: 'Punto de personalización y recarga',
    zone: 'Puente Aranda',
    address: 'Av. Américas con Cr. 54',
    reference: 'Estación Distrito Grafitti',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-plaza-central',
    name: 'Centro Comercial Plaza Central',
    type: 'Punto de personalización y recarga',
    zone: 'Puente Aranda',
    address: 'Cr. 65 #11-50, entrada 2',
    reference: 'C.C. Plaza Central',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-40-sur',
    name: 'Estación 40 Sur',
    type: 'Punto de personalización y recarga',
    zone: 'Rafael Uribe Uribe',
    address: 'Cr. 20 con Cl. 40 Sur',
    reference: 'Estación 40 Sur',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-general-santander',
    name: 'Estación General Santander',
    type: 'Punto de personalización y recarga',
    zone: 'Rafael Uribe Uribe',
    address: 'Dg. 39A Sur #45A',
    reference: 'Estación General Santander',
    lat: 4.593788,
    lon: -74.130038,
    coordsSource: '060A09_TM · Estación General Santander (GTFS oficial)',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-1-mayo',
    name: 'Estación 1 de Mayo',
    type: 'Punto de personalización y recarga',
    zone: 'San Cristóbal',
    address: 'Cr. 10 con Cl. 20 Sur',
    reference: 'Estación 1 de Mayo',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
  },
  {
    id: 'pers-can',
    name: 'Estación CAN',
    type: 'Punto de personalización y recarga',
    zone: 'Teusaquillo',
    reference: 'Estación CAN',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
    note: 'La fuente confirma la estación y la localidad, sin dirección de calle verificada.',
  },
  {
    id: 'pers-cdc-simon-bolivar',
    name: 'CDC Simón Bolívar',
    type: 'Punto de personalización y recarga',
    zone: 'Usaquén',
    reference: 'CDC Simón Bolívar',
    ...CARACOL_PUNTOS,
    verifiedAt: VERIFIED_AT,
    note: 'La fuente confirma el punto y la localidad, sin dirección de calle verificada.',
  },

  // ── Activación de recarga digital (Éxito / TuyaPay) ──────────────────
  // TransMilenio (2021): primeros puntos de activación de la recarga
  // comprada por TuyaPay / Smart One. No son taquillas de recarga en
  // efectivo: son puntos donde se ACTIVA la recarga digital.
  {
    id: 'act-exito-villa-mayor',
    name: 'Éxito Villa Mayor',
    type: 'Activación de recarga digital',
    zone: 'Antonio Nariño',
    address: 'Autopista Sur #32-84',
    reference: 'Almacén Éxito Villa Mayor',
    ...TM_TUYAPAY,
    verifiedAt: VERIFIED_AT,
    note: TUYAPAY_NOTE,
  },
  {
    id: 'act-exito-norte',
    name: 'Éxito Norte',
    type: 'Activación de recarga digital',
    zone: 'Usaquén',
    address: 'Calle 175 #22-13',
    reference: 'Almacén Éxito Norte',
    ...TM_TUYAPAY,
    verifiedAt: VERIFIED_AT,
    note: TUYAPAY_NOTE,
  },
  {
    id: 'act-exito-bosa',
    name: 'Éxito Bosa',
    type: 'Activación de recarga digital',
    zone: 'Bosa',
    address: 'Calle 65 Sur #78A-54',
    reference: 'Almacén Éxito Bosa',
    ...TM_TUYAPAY,
    verifiedAt: VERIFIED_AT,
    note: TUYAPAY_NOTE,
  },
  {
    id: 'act-exito-fontibon',
    name: 'Éxito Fontibón',
    type: 'Activación de recarga digital',
    zone: 'Fontibón',
    address: 'Av. Centenario #06-104',
    reference: 'Almacén Éxito Fontibón',
    ...TM_TUYAPAY,
    verifiedAt: VERIFIED_AT,
    note: TUYAPAY_NOTE,
  },
  {
    id: 'act-exito-occidente',
    name: 'Éxito Occidente',
    type: 'Activación de recarga digital',
    zone: 'Engativá',
    address: 'Cr. 114A #78B-35',
    reference: 'Almacén Éxito Occidente',
    ...TM_TUYAPAY,
    verifiedAt: VERIFIED_AT,
    note: TUYAPAY_NOTE,
  },
  {
    id: 'act-exito-salitre',
    name: 'Éxito Salitre Plaza',
    type: 'Activación de recarga digital',
    zone: 'Fontibón',
    address: 'Calle 68B #24-39',
    reference: 'Almacén Éxito Salitre Plaza',
    ...TM_TUYAPAY,
    verifiedAt: VERIFIED_AT,
    note: TUYAPAY_NOTE,
  },
];

/** Tipos presentes en el dataset, en orden para los filtros. */
export const TULLAVE_RECHARGE_TYPES: TullaveRechargeType[] = [
  'Taquilla en portal',
  'Punto de personalización y recarga',
  'Máquina de reciclaje con recarga',
  'Activación de recarga digital',
];

/** Localidades presentes en el dataset, en orden alfabético. */
export const TULLAVE_RECHARGE_ZONES: string[] = Array.from(
  new Set(TULLAVE_RECHARGE_POINTS.map((p) => p.zone)),
).sort((a, b) => a.localeCompare(b, 'es-CO'));

/** Puntos con coordenadas verificables (los que se dibujan en el mapa). */
export const TULLAVE_RECHARGE_WITH_COORDS: TullaveRechargePoint[] =
  TULLAVE_RECHARGE_POINTS.filter(
    (p) => typeof p.lat === 'number' && typeof p.lon === 'number',
  );
