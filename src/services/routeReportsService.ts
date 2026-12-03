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

export type ReportType = 'lleno' | 'tarde' | 'no_paso';

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  lleno: 'Bus lleno',
  tarde: 'Llega tarde',
  no_paso: 'No pasó',
};

export interface RouteReport {
  id: string;
  routeCode: string;
  routeId?: string;
  type: ReportType;
  timestampMs: number;
}

export interface ReportCounts {
  lleno: number;
  tarde: number;
  no_paso: number;
  total: number;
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
        (r.type === 'lleno' || r.type === 'tarde' || r.type === 'no_paso') &&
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
export function saveReport(routeCode: string, type: ReportType, routeId?: string): RouteReport {
  const report: RouteReport = {
    id: `rep-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    routeCode,
    routeId,
    type,
    timestampMs: Date.now(),
  };
  writeAll([report, ...readAll()]);
  return report;
}

/** Reportes de hoy de este usuario para una ruta (los de hoy, no de otros días). */
export function getTodayReports(routeCode: string): RouteReport[] {
  const today = startOfTodayMs();
  return readAll().filter((r) => r.routeCode === routeCode && r.timestampMs >= today);
}

/** Conteo de hoy de este usuario para una ruta, por tipo. */
export function getTodayReportCounts(routeCode: string): ReportCounts {
  const counts: ReportCounts = { lleno: 0, tarde: 0, no_paso: 0, total: 0 };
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
