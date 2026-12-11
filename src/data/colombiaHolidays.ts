/**
 * D' UNA — Calendario de festivos de Colombia + operación en domingos y festivos.
 *
 * Festivos: Ley 51 de 1983 (Ley Emiliani) y Ley 2578 de 2026, que sumó el
 * festivo de Nuestra Señora del Rosario de Chiquinquirá (9 de julio,
 * trasladado al lunes siguiente). Fechas contrastadas en dos fuentes
 * independientes (festivos-colombia.com.co y arkangel.ai, nov. 2026).
 *
 * Operación del Sistema: el GTFS entregado (public/data/
 * gtfs-last-departures.json) NO trae calendar.txt ni excepciones por
 * festivo: solo trae última salida por ruta para día hábil, sábado y
 * domingo. Por eso:
 *  - La operación POR RUTA en domingo sí es dato GTFS verificado
 *    (última salida de domingo; si la ruta no trae entrada de domingo,
 *    el feed no registra servicio ese día).
 *  - La operación en FESTIVO no está verificada por ruta: TransMilenio
 *    opera los festivos con horario de domingo a nivel general
 *    (troncal 5:00 a. m.–10:00 p. m.), pero eso es operación GENERAL,
 *    no una confirmación por ruta. La UI lo etiqueta así.
 */

export interface ColombiaHoliday {
  /** ISO YYYY-MM-DD (fecha en que se disfruta, ya trasladada si aplica). */
  date: string;
  name: string;
  /** Día de la semana en español, verificado con `date -d`. */
  weekday: string;
  /** ¿La fecha se trasladó al lunes por la Ley Emiliani? */
  movedToMonday: boolean;
}

export const COLOMBIA_HOLIDAYS_2026: ColombiaHoliday[] = [
  { date: '2026-01-01', name: 'Año Nuevo', weekday: 'jueves', movedToMonday: false },
  { date: '2026-01-12', name: 'Reyes Magos', weekday: 'lunes', movedToMonday: true },
  { date: '2026-03-23', name: 'Día de San José', weekday: 'lunes', movedToMonday: true },
  { date: '2026-04-02', name: 'Jueves Santo', weekday: 'jueves', movedToMonday: false },
  { date: '2026-04-03', name: 'Viernes Santo', weekday: 'viernes', movedToMonday: false },
  { date: '2026-05-01', name: 'Día del Trabajo', weekday: 'viernes', movedToMonday: false },
  { date: '2026-05-18', name: 'Ascensión del Señor', weekday: 'lunes', movedToMonday: true },
  { date: '2026-06-08', name: 'Corpus Christi', weekday: 'lunes', movedToMonday: true },
  { date: '2026-06-15', name: 'Sagrado Corazón de Jesús', weekday: 'lunes', movedToMonday: true },
  { date: '2026-06-29', name: 'San Pedro y San Pablo', weekday: 'lunes', movedToMonday: true },
  { date: '2026-07-13', name: 'Virgen de Chiquinquirá (nuevo, Ley 2578 de 2026)', weekday: 'lunes', movedToMonday: true },
  { date: '2026-07-20', name: 'Día de la Independencia', weekday: 'lunes', movedToMonday: false },
  { date: '2026-08-07', name: 'Batalla de Boyacá', weekday: 'viernes', movedToMonday: false },
  { date: '2026-08-17', name: 'Asunción de la Virgen', weekday: 'lunes', movedToMonday: true },
  { date: '2026-10-12', name: 'Día de la Raza', weekday: 'lunes', movedToMonday: true },
  { date: '2026-11-02', name: 'Todos los Santos', weekday: 'lunes', movedToMonday: true },
  { date: '2026-11-16', name: 'Independencia de Cartagena', weekday: 'lunes', movedToMonday: true },
  { date: '2026-12-08', name: 'Inmaculada Concepción', weekday: 'martes', movedToMonday: false },
  { date: '2026-12-25', name: 'Navidad', weekday: 'viernes', movedToMonday: false },
];

export const COLOMBIA_HOLIDAYS_2027: ColombiaHoliday[] = [
  { date: '2027-01-01', name: 'Año Nuevo', weekday: 'viernes', movedToMonday: false },
  { date: '2027-01-11', name: 'Reyes Magos', weekday: 'lunes', movedToMonday: true },
  { date: '2027-03-22', name: 'Día de San José', weekday: 'lunes', movedToMonday: true },
  { date: '2027-03-25', name: 'Jueves Santo', weekday: 'jueves', movedToMonday: false },
  { date: '2027-03-26', name: 'Viernes Santo', weekday: 'viernes', movedToMonday: false },
  { date: '2027-05-01', name: 'Día del Trabajo', weekday: 'sábado', movedToMonday: false },
  { date: '2027-05-10', name: 'Ascensión del Señor', weekday: 'lunes', movedToMonday: true },
  { date: '2027-05-31', name: 'Corpus Christi', weekday: 'lunes', movedToMonday: true },
  { date: '2027-06-07', name: 'Sagrado Corazón de Jesús', weekday: 'lunes', movedToMonday: true },
  { date: '2027-07-05', name: 'San Pedro y San Pablo', weekday: 'lunes', movedToMonday: true },
  { date: '2027-07-12', name: 'Virgen de Chiquinquirá (Ley 2578 de 2026)', weekday: 'lunes', movedToMonday: true },
  { date: '2027-07-20', name: 'Día de la Independencia', weekday: 'martes', movedToMonday: false },
  { date: '2027-08-07', name: 'Batalla de Boyacá', weekday: 'sábado', movedToMonday: false },
  { date: '2027-08-16', name: 'Asunción de la Virgen', weekday: 'lunes', movedToMonday: true },
  { date: '2027-10-18', name: 'Día de la Raza', weekday: 'lunes', movedToMonday: true },
  { date: '2027-11-01', name: 'Todos los Santos', weekday: 'lunes', movedToMonday: true },
  { date: '2027-11-15', name: 'Independencia de Cartagena', weekday: 'lunes', movedToMonday: true },
  { date: '2027-12-08', name: 'Inmaculada Concepción', weekday: 'miércoles', movedToMonday: false },
  { date: '2027-12-25', name: 'Navidad', weekday: 'sábado', movedToMonday: false },
];

/**
 * Horario GENERAL de operación del Sistema (no por ruta).
 * Fuente: TransMilenio vía Caracol / Portal Bogotá, 2026.
 * Troncal: lun. a vie. 4:00 a. m.–11:00 p. m.; sáb. 5:00 a. m.–11:00 p. m.;
 * dom. y festivos 5:00 a. m.–10:00 p. m. Cada ruta tiene su propio horario.
 */
export const GENERAL_OPERATION = {
  weekday: 'Lun. a vie. · 4:00 a. m. – 11:00 p. m.',
  saturday: 'Sábado · 5:00 a. m. – 11:00 p. m.',
  sundayHoliday: 'Domingo y festivo · 5:00 a. m. – 10:00 p. m.',
  note: 'Horario general del componente troncal. El componente zonal (TransMiZonal) y los alimentadores tienen horarios propios por ruta; consulta la última salida de tu ruta abajo.',
  sourceLabel: 'TransMilenio, horario general (vía Caracol, 2026)',
  sourceUrl:
    'https://caracol.com.co/2026/08/21/hasta-que-hora-funciona-transmilenio-horarios-oficiales-segun-dia-de-la-semana-y-zona/',
};

/**
 * Resumen del GTFS entregado, calculado el 2026-11-23 desde
 * public/data/gtfs-last-departures.json (667 rutas con última salida):
 * 526 rutas traen entrada de domingo; 141 NO traen entrada de domingo
 * (en este feed no registran servicio dominical). Ejemplos verificados:
 * H27 y B70 solo tienen día hábil; K10, día hábil y sábado.
 * El feed NO distingue festivo de domingo: no hay calendar.txt.
 */
export const GTFS_SUNDAY_SUMMARY = {
  totalRoutes: 667,
  withSunday: 526,
  withoutSunday: 141,
  dataFile: 'public/data/gtfs-last-departures.json',
};

/** Festivo que cae en una fecha ISO (YYYY-MM-DD), o null si no es festivo. */
export function holidayOn(isoDate: string): ColombiaHoliday | null {
  const all = [...COLOMBIA_HOLIDAYS_2026, ...COLOMBIA_HOLIDAYS_2027];
  return all.find((h) => h.date === isoDate) ?? null;
}

/** Próximo festivo a partir de una fecha ISO (YYYY-MM-DD). */
export function nextHoliday(fromIsoDate: string): ColombiaHoliday | null {
  const all = [...COLOMBIA_HOLIDAYS_2026, ...COLOMBIA_HOLIDAYS_2027];
  return all.find((h) => h.date >= fromIsoDate) ?? null;
}

/** Días que faltan desde hoy (fecha local del teléfono) hasta el festivo. */
export function daysUntil(dateIso: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = dateIso.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}
