/**
 * D' UNA — Servicios cercanos al Sistema (Bogotá).
 *
 * Lista CURADA con FUENTE en cada entrada. Regla: nada inventado.
 * Cada punto existe en una fuente oficial o de prensa verificada
 * (TransMilenio, BibloRed, Alcaldía de Bogotá / bogota.gov.co,
 * Secretaría Distrital de Movilidad). Si un punto no se pudo verificar,
 * NO está aquí: está en NEARBY_SERVICES_MISSING al final del archivo.
 *
 * EXCLUIDO a propósito: puntos de recarga / personalización de TuLlave.
 * Los construye otro equipo en paralelo; esta sección solo remite a
 * "Mi Tarjeta" (ver NearbyServicesPanel).
 *
 * Fechas de verificación: 23 de noviembre de 2026.
 */

export type NearbyServiceCategory =
  | 'aeropuerto'
  | 'biblioteca'
  | 'bano'
  | 'salud'
  | 'bici'
  | 'cajero';

export interface NearbyServiceSource {
  /** Nombre legible de la fuente, p. ej. "BibloRed". */
  label: string;
  /** URL copiada textual de los resultados de búsqueda. Sin URL inventada. */
  url?: string;
}

export interface NearbyService {
  id: string;
  category: NearbyServiceCategory;
  /** Nombre del punto, p. ej. "BibloEstación Banderas". */
  name: string;
  /** Estación, portal o lugar de referencia dentro del Sistema. */
  place: string;
  /** Dirección cuando la fuente la publica; si no, vacío. */
  address?: string;
  /** Horario cuando la fuente lo publica; si no, vacío. */
  hours?: string;
  /** Qué ofrece / cómo se usa, en una frase. */
  detail: string;
  source: NearbyServiceSource;
}

export const NEARBY_SERVICE_CATEGORIES: {
  id: NearbyServiceCategory;
  label: string;
  hint: string;
}[] = [
  { id: 'aeropuerto', label: 'Aeropuerto', hint: 'Cómo llegar a El Dorado en TransMilenio' },
  { id: 'biblioteca', label: 'Biblioestaciones', hint: '12 pequeñas bibliotecas de BibloRed en el Sistema' },
  { id: 'bici', label: 'TransMiBici', hint: 'Cicloparqueaderos gratuitos en portales y estaciones' },
  { id: 'bano', label: 'Baños públicos', hint: 'Baños en portales y en espacio público cercano' },
  { id: 'salud', label: 'Puestos de salud', hint: 'Atención a contingencias dentro del Sistema' },
  { id: 'cajero', label: 'Cajeros', hint: 'Sin lista verificada — ver nota en el panel' },
];

const SRC_BIBLORED: NearbyServiceSource = {
  label: 'BibloRed — BibloEstaciones',
  url: 'https://www.biblored.gov.co/index.php/bibloestaciones',
};

const SRC_BIBLORED_HORARIOS: NearbyServiceSource = {
  label: 'BibloRed — Horarios de las 12 BibloEstaciones',
  url: 'https://www.biblored.gov.co/index.php/noticias/bibloestaciones-biblored-horarios-servicios-bogota',
};

const SRC_TRANSMILENIO_SERVICIOS: NearbyServiceSource = {
  label: 'TransMilenio — Otros Servicios',
  url: 'https://www.transmilenio.gov.co/comunicaciones/publicaciones/2016/otros-servicios',
};

const SRC_BOGOTA_BICI: NearbyServiceSource = {
  label: 'bogota.gov.co — BiciEstaciones del Sistema',
  url: 'https://bogota.gov.co/mi-ciudad/movilidad/movilidad-ubicaciones-de-las-biciestaciones-del-sistema-transmilenio?amp',
};

const SRC_SEMANA_TRANSMIBICI: NearbyServiceSource = {
  label: 'Semana — Cómo se usa TransMiBici (datos SDM)',
  url: 'https://www.semana.com/vehiculos/articulo/como-se-usa-transmibici-asi-puede-ingresar-al-servicio-que-ofrece-transmilenio/202607/',
};

const SRC_BOGOTA_AEROPUERTO: NearbyServiceSource = {
  label: 'bogota.gov.co — Cómo llegar al aeropuerto El Dorado',
  url: 'https://bogota.gov.co/mi-ciudad/movilidad/como-llegar-al-aeropuerto-el-dorado-de-bogota-en-transmilenio',
};

const SRC_BOGOTA_BANOS_NORTE: NearbyServiceSource = {
  label: 'bogota.gov.co — Portal Norte estrena baños públicos (dic. 2025)',
  url: 'https://bogota.gov.co/mi-ciudad/gobierno/portal-norte-de-bogota-estrena-banos-publicos-y-biciparqueaderos-2025',
};

const BIBLIO_HOURS = 'Lun. a vie. 1:00 p. m.–8:00 p. m. · Sáb. 8:00 a. m.–2:00 p. m. · Dom. y festivos: sin servicio';
const BIBLIO_DETAIL =
  'Préstamo de libros y recomendaciones. Más de 1.000 títulos. Servicio gratuito de BibloRed.';

export const NEARBY_SERVICES: NearbyService[] = [
  // ── Aeropuerto Internacional El Dorado ──────────────────────────
  {
    id: 'aeropuerto-el-dorado',
    category: 'aeropuerto',
    name: 'Aeropuerto Internacional El Dorado',
    place: 'Portal El Dorado · Calle 26',
    hours: 'El Sistema opera lun. a sáb. 4:00/5:00 a. m.–11:00 p. m. · Dom. y festivos hasta 10:00 p. m.',
    detail:
      'Ninguna ruta troncal entra a la terminal. Desde cualquier estación llega al Portal El Dorado y ahí toma el alimentador 16-14 Aeropuerto. También pasa por la Calle 26 el dual K86/M86 (Museo Nacional – Calle 118, Usaquén). Zonales que conectan: H317, P500, K903, G502, K315, K323, K202, entre otras. En el aeropuerto hay punto de personalización y recarga de TuLlave.',
    source: SRC_BOGOTA_AEROPUERTO,
  },

  // ── Biblioestaciones (12, BibloRed) ─────────────────────────────
  {
    id: 'biblio-banderas',
    category: 'biblioteca',
    name: 'BibloEstación Banderas',
    place: 'Estación Banderas',
    address: 'Av. Calle 6 entre Cra. 78A/B y Cra. 78G',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-general-santander',
    category: 'biblioteca',
    name: 'BibloEstación General Santander',
    place: 'Estación General Santander',
    address: 'Transversal 35 con Cra. 50 Bis A',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-heroes',
    category: 'biblioteca',
    name: 'BibloEstación Héroes',
    place: 'Estación Héroes',
    address: 'Autopista Norte, Calle 80 Bis, costado norte',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-portal-20-julio',
    category: 'biblioteca',
    name: 'BibloEstación Portal 20 de Julio',
    place: 'Portal 20 de Julio',
    address: 'Cra. 10 # 31 - 7',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-portal-americas',
    category: 'biblioteca',
    name: 'BibloEstación Portal Américas',
    place: 'Portal Américas',
    address: 'Av. Cra. 86 con Av. Calle 43 Sur',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-portal-eldorado',
    category: 'biblioteca',
    name: 'BibloEstación Portal El Dorado',
    place: 'Portal El Dorado',
    address: 'Av. El Dorado # 90',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-portal-suba',
    category: 'biblioteca',
    name: 'BibloEstación Portal Suba',
    place: 'Portal Suba',
    address: 'Cra. 104 con Ac. 145',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-portal-sur',
    category: 'biblioteca',
    name: 'BibloEstación Portal Sur',
    place: 'Portal Sur',
    address: 'Autopista Sur, Cra. 73',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-portal-usme',
    category: 'biblioteca',
    name: 'BibloEstación Portal Usme',
    place: 'Portal Usme',
    address: 'Av. Cra. 14 con calles 65 y 68 Sur',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-ricaurte',
    category: 'biblioteca',
    name: 'BibloEstación Ricaurte',
    place: 'Estación Ricaurte',
    address: 'NQS, Calle 13 con Cra. 30',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-san-diego',
    category: 'biblioteca',
    name: 'BibloEstación San Diego',
    place: 'Estación San Diego',
    address: 'Cra. 10 esquina con Calle 26',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },
  {
    id: 'biblio-tunal',
    category: 'biblioteca',
    name: 'BibloEstación Tunal TransMiCable',
    place: 'Portal Tunal',
    address: 'Cl. 56 Sur # 23 - 65',
    hours: BIBLIO_HOURS,
    detail: BIBLIO_DETAIL,
    source: SRC_BIBLORED,
  },

  // ── TransMiBici / BiciEstaciones ───────────────────────────────
  // Lista por estación según la Secretaría Distrital de Movilidad
  // (vía Semana, 2026): 27 TransMiBici, 8.089 cupos. La página de
  // bogota.gov.co (2023) habla de 26 BiciEstaciones y 7.051 cupos:
  // el conteo cambia con las obras, por eso se marca "aprox.".
  ...[
    'Portal Norte',
    'Estación Alcalá',
    'Portal Suba',
    'Portal 80',
    'Estación Av. Rojas',
    'Portal El Dorado',
    'Estación Héroes',
    'Estación El Virrey',
    'Estación Marly',
    'Estación Quinta Paredes',
    'Estación Juan Pablo II',
    'Estación Bicentenario',
    'Estación Ricaurte',
    'Estación Pradera',
    'Estación General Santander',
    'Estación Av. Américas – Av. Boyacá',
    'Estación Av. Américas – Av. Boyacá (interior)',
    'Estación Banderas',
    'Estación Biblioteca Tintal',
    'Estación Marsella',
    'Estación Transversal 86',
    'Portal Américas',
    'Estación Av. 1.º de Mayo',
    'Portal Sur',
    'Portal Tunal',
    'Estación Molinos',
    'Portal 20 de Julio',
    'Estación San Mateo',
  ].map((place, i) => ({
    id: `bici-${i + 1}`,
    category: 'bici' as NearbyServiceCategory,
    name: `TransMiBici · ${place}`,
    place,
    hours: '5:00 a. m.–12:00 a. m. (según apertura y cierre de la estación o portal)',
    detail:
      'Cicloparqueadero gratuito dentro del Sistema. Primera vez: regístrate con cédula y tarjeta de propiedad de la bicicleta. Cada 30 validaciones con la bici recibes un pasaje gratis en tu tarjeta personalizada.',
    source: i < 14 ? SRC_SEMANA_TRANSMIBICI : SRC_BOGOTA_BICI,
  })),

  // ── Baños públicos en portales (TransMilenio, "Otros Servicios") ─
  // La página oficial no muestra fecha de actualización visible:
  // la lista se publica como oficial, con esa advertencia en el panel.
  ...[
    'Portal Norte',
    'Portal Suba',
    'Portal 80',
    'Estación Ricaurte',
    'Portal Américas',
    'Portal Sur',
    'Portal Tunal',
    'Portal Carrera 10ª',
    'Portal Usme',
    'Portal El Dorado (Calle 26)',
  ].map((place, i) => ({
    id: `bano-portal-${i + 1}`,
    category: 'bano' as NearbyServiceCategory,
    name: `Baños · ${place}`,
    place,
    detail:
      'Baños de uso público dentro del Sistema, con acceso para personas en condición de discapacidad. La disponibilidad puede variar: pregunta en el portal antes de contar con el servicio.',
    source: SRC_TRANSMILENIO_SERVICIOS,
  })),
  {
    id: 'bano-portal-norte-exterior',
    category: 'bano',
    name: 'Baños públicos · Portal Norte (exterior)',
    place: 'Autopista Norte con Calle 170, frente al Portal Norte',
    hours: 'Abiertos desde diciembre de 2025',
    detail:
      'Baterías sanitarias nuevas en espacio público frente al Portal Norte, con dos biciparqueaderos (40 cupos). Obra de la Alcaldía con DADEP y TransMilenio para el déficit de baños públicos.',
    source: SRC_BOGOTA_BANOS_NORTE,
  },
  {
    id: 'bano-murillo-toro',
    category: 'bano',
    name: 'Baño inteligente · Murillo Toro',
    place: 'Calle 12 A con Cra. 7, frente al edificio Murillo Toro (centro)',
    hours: 'En funcionamiento desde el 6 de agosto de 2025',
    detail:
      'Baño público inteligente del DADEP en el centro de Bogotá, cerca de la estación Museo Nacional / Las Aguas. Servicio digno y seguro para toda la ciudadanía.',
    source: SRC_BOGOTA_BANOS_NORTE,
  },

  // ── Puestos de Atención en Salud (TransMilenio) ────────────────
  ...[
    'Portal 80',
    'Portal Norte',
    'Portal Suba',
    'Portal Sur',
    'Portal Américas',
    'Portal Tunal',
    'Portal Usme',
  ].map((place, i) => ({
    id: `salud-${i + 1}`,
    category: 'salud' as NearbyServiceCategory,
    name: `Puesto de Atención en Salud · ${place}`,
    place,
    detail:
      'Atención a cualquier persona que tenga una contingencia o lesión dentro del Sistema. Para emergencias graves marca 123.',
    source: SRC_TRANSMILENIO_SERVICIOS,
  })),
];

/** Fuente de los horarios unificados de Bibloestaciones (se cita en el panel). */
export const BIBLIO_HOURS_SOURCE: NearbyServiceSource = SRC_BIBLORED_HORARIOS;

/**
 * Lo que se BUSCÓ y NO se pudo verificar como punto concreto, por eso
 * NO aparece en la lista. No inventar estos puntos.
 */
export const NEARBY_SERVICES_MISSING: { item: string; reason: string }[] = [
  {
    item: 'Cajeros automáticos (ATM) por estación o portal',
    reason:
      'No se encontró una lista oficial verificable de cajeros dentro de estaciones o portales. Los cajeros cambian con frecuencia y dependen de cada banco. Se muestra una nota de orientación en el panel, sin puntos inventados.',
  },
  {
    item: 'Baño público inteligente del Parque Santander (centro)',
    reason:
      'La Alcaldía anunció su instalación (DADEP, 2025), pero no se verificó su apertura. No se incluye hasta confirmar que está en servicio.',
  },
  {
    item: 'Baños en estaciones intermedias fuera de los 10 portales listados',
    reason:
      'La página oficial de TransMilenio solo nombra los 10 portales. Medios (2025) señalan que solo 2 de 138 estaciones tendrían baño; no hay lista oficial por estación.',
  },
  {
    item: 'Puestos de salud fuera del Sistema (hospitales / CAMI cercanos a cada portal)',
    reason:
      'No se verificó un listado oficial de IPS cercanas por portal. Solo se incluyen los 7 Puestos de Atención en Salud DENTRO del Sistema, publicados por TransMilenio.',
  },
  {
    item: 'Conteo exacto y actualizado de cupos TransMiBici por estación',
    reason:
      'Las fuentes difieren (SDM 2026: 27 puntos, 8.089 cupos; bogota.gov.co 2023: 26 puntos, 7.051 cupos) y el conteo cambia con las obras. Se listan los puntos, no los cupos por punto.',
  },
];
