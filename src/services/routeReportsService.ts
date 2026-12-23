/**
 * D' UNA — Reportes de la comunidad en 2 toques (Fase 3, 2026-11-20).
 *
 * Para superar a Moovit+ / MoviliXa: lo que más se quejan sus usuarios es
 * que los tiempos no son reales y que no hay dónde reportar. D' UNA no
 * promete datos de otros usuarios que no tiene: cada reporte vive SOLO
 * en el teléfono de quien lo hace (localStorage), sin backend, sin
 * cuentas y sin inventar conteos ajenos. Lo que sí muestra es honesto:
 * cuántos reportes ha hecho ESTE usuario hoy en ESTA ruta y qué reportó
 * la última vez.
 *
 * Tipos: "bus lleno" / "tarde" / "no pasó". Se guardan con timestamp y
 * ruta. Se podan los de más de 7 días y se guardan como máximo 100.
 */

import { enviarReporteSupabase } from './supabaseReportsService';

export type ReportType =
  | 'lleno'
  | 'tarde'
  | 'no_paso'
  // Mensajes predefinidos de la red de pasajeros (2026-12-08):
  // viajan firmados igual que los reportes y caducan a los 45 min.
  | 'ya_viene'
  | 'viene_vacio'
  | 'trancon'
  | 'estacion_cerrada'
  | 'desvio'
  | 'accidente';

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  lleno: 'Bus lleno',
  tarde: 'Llega tarde',
  no_paso: 'No pasó',
  ya_viene: 'Ya viene',
  viene_vacio: 'Viene vacío',
  trancon: 'Hay trancón',
  estacion_cerrada: 'Estación cerrada',
  desvio: 'Desvío en la vía',
  accidente: 'Accidente en la vía',
};

export const PREDEFINED_MESSAGE_TYPES: ReportType[] = [
  'ya_viene',
  'viene_vacio',
  'trancon',
  'estacion_cerrada',
  'desvio',
  'accidente',
];

export type OccupancyLevel = 'vacio' | 'normal' | 'lleno';
export const OCCUPANCY_LABELS: Record<OccupancyLevel,string> = { vacio:'Vacío', normal:'Normal', lleno:'Lleno' };
export interface RouteReport {
  id: string;
  routeCode: string;
  routeId?: string;
  type: ReportType;
  timestampMs: number;
  /** Vagón reportado por el pasajero (A-D o delantero/medio/trasero). */
  wagon?: string;
  occupancy?: OccupancyLevel;
}

export type ReportCounts = Record<ReportType, number> & { total: number };

export function emptyReportCounts(): ReportCounts {
  return {
    lleno: 0, tarde: 0, no_paso: 0, ya_viene: 0, viene_vacio: 0,
    trancon: 0, estacion_cerrada: 0, desvio: 0, accidente: 0, total: 0,
  };
}

const STORAGE_KEY = 'duna_reportes_v1';
const MAX_REPORTS = 100;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readAll(): RouteReport[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return (parsed as RouteReport[]).filter(
      (r) =>
        r &&
        typeof r.id === 'string' &&
        typeof r.routeCode === 'string' &&
        (r.type in REPORT_TYPE_LABELS) &&
        Number.isFinite(r.timestampMs) &&
        now - r.timestampMs <= RETENTION_MS,
    );
  } catch {
    return [];
  }
}

function writeAll(reports: RouteReport[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(reports.slice(0, MAX_REPORTS)));
  } catch {
    // Almacenamiento lleno o bloqueado: el reporte simplemente no se guarda.
  }
}

function startOfTodayMs(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Guarda un reporte de este usuario para una ruta. Devuelve el reporte guardado. */
export function saveReport(routeCode: string, type: ReportType, routeId?: string, extra?: { wagon?: string; occupancy?: OccupancyLevel }): RouteReport {
  const report: RouteReport = {
    id: `rep-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    routeCode,
    routeId,
    type,
    timestampMs: Date.now(),
    ...(extra?.wagon ? { wagon: extra.wagon } : {}),
    ...(extra?.occupancy ? { occupancy: extra.occupancy } : {}),
  };
  writeAll([report, ...readAll()]);
  // Compartido anónimo en Supabase solo si la clave pública está
  // configurada; sin ella no se envía nada y todo sigue local/P2P.
  void enviarReporteSupabase(routeCode, type);
  return report;
}

/** Reportes de hoy de este usuario para una ruta (los de hoy, no de otros días). */
export function getTodayReports(routeCode: string): RouteReport[] {
  const today = startOfTodayMs();
  return readAll().filter((r) => r.routeCode === routeCode && r.timestampMs >= today);
}

/** Conteo de hoy de este usuario para una ruta, por tipo. */
export function getTodayReportCounts(routeCode: string): ReportCounts {
  const counts = emptyReportCounts();
  for (const r of getTodayReports(routeCode)) {
    counts[r.type] += 1;
    counts.total += 1;
  }
  return counts;
}

/** Último reporte de hoy de este usuario para una ruta, si lo hay. */
export function getMyLastReportToday(routeCode: string): RouteReport | undefined {
  const today = getTodayReports(routeCode);
  return today.length > 0 ? today[0] : undefined;
}
