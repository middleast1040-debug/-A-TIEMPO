/**
 * D' UNA — Reportes compartidos con la comunidad (store-and-forward).
 *
 * Fase: cola local lista para Firebase/Supabase. HOY NO HAY BACKEND:
 * no existe proyecto Firebase ni Supabase en este repo, así que ningún
 * reporte sale de este teléfono. Lo que sí hace este archivo, y es real:
 *
 *  1. Cada reporte que el usuario guarda (routeReportsService.saveReport)
 *     entra también en una cola de salida (outbox) en localStorage.
 *  2. La cola guarda el estado de cada reporte: pendiente / enviado /
 *     fallido, con reintentos. Si no hay conexión o no hay backend, el
 *     reporte espera en el teléfono: no se pierde y no se finge enviado.
 *  3. `syncReportsToBackend()` intenta vaciar la cola a través de un
 *     adaptador (`ReportSyncAdapter`). HOY no hay adaptador configurado
 *     y la función lo dice honestamente:
 *     `{ ok: false, reason: 'backend_no_configurado' }`.
 *     Cuando Jose cree el proyecto Firebase, la implementación real del
 *     adaptador vive en un archivo nuevo (ver docs/FIREBASE-REPORTES.md)
 *     y se enchufa aquí sin tocar este archivo ni la UI.
 *  4. Tipos y fusión local + comunidad (`CommunityReport`,
 *     `mergeLocalAndCommunity`): listos para cuando lleguen datos de
 *     otros viajeros. REGLA DE HONESTIDAD: si no hay datos de comunidad,
 *     el conteo de comunidad es 0 y `hasCommunityData` es false. Nunca
 *     se inventan conteos ni reportes ajenos.
 *
 * Privacidad: sin cuentas, sin nombre, sin teléfono. Cada teléfono usa
 * un identificador anónimo aleatorio (`duna_device_id_v1`) solo para
 * que Firestore pueda limitar abusos; no identifica a la persona.
 */

import {
  getTodayReportCounts,
  getTodayReports,
  saveReport,
  emptyReportCounts,
  REPORT_TYPE_LABELS,
  type ReportCounts,
  type ReportType,
  type RouteReport,
} from './routeReportsService';
import { getInbox, shareReportViaP2P } from './p2pReports';

export { REPORT_TYPE_LABELS };
export type { ReportCounts, ReportType, RouteReport };

/* ------------------------------------------------------------------ */
/* Identificador anónimo del teléfono (no es una cuenta ni un dato    */
/* personal: un azar guardado en localStorage, solo para limitar      */
/* abusos en Firestore cuando exista el backend).                     */
/* ------------------------------------------------------------------ */

const DEVICE_ID_KEY = 'duna_device_id_v1';

export function getAnonymousDeviceId(): string {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return 'sin-dispositivo';
  }
  try {
    let id = window.localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      const bytes = new Uint8Array(16);
      if (typeof window.crypto !== 'undefined' && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      }
      id = `duna-${Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
      window.localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'sin-dispositivo';
  }
}

/* ------------------------------------------------------------------ */
/* Outbox (cola store-and-forward) en localStorage.                    */
/* ------------------------------------------------------------------ */

export const OUTBOX_STORAGE_KEY = 'duna_reportes_outbox_v1';
const MAX_OUTBOX_ENTRIES = 100;
const OUTBOX_RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // igual que los reportes locales
export const MAX_SYNC_ATTEMPTS = 5;

export type OutboxStatus = 'pendiente' | 'enviado' | 'fallido';

export interface OutboxEntry {
  /** Mismo id que el reporte local (RouteReport.id): un reporte, una entrada. */
  id: string;
  report: RouteReport;
  status: OutboxStatus;
  attempts: number;
  queuedAtMs: number;
  lastAttemptMs?: number;
  lastError?: string;
}

export interface OutboxSummary {
  pendientes: number;
  enviados: number;
  fallidos: number;
  total: number;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readOutbox(): OutboxEntry[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return (parsed as OutboxEntry[]).filter(
      (e) =>
        e &&
        typeof e.id === 'string' &&
        e.report &&
        typeof e.report.routeCode === 'string' &&
        (e.status === 'pendiente' || e.status === 'enviado' || e.status === 'fallido') &&
        Number.isFinite(e.queuedAtMs) &&
        now - e.queuedAtMs <= OUTBOX_RETENTION_MS,
    );
  } catch {
    return [];
  }
}

function writeOutbox(entries: OutboxEntry[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_OUTBOX_ENTRIES)));
  } catch {
    // Almacenamiento lleno o bloqueado: la cola simplemente no se guarda.
  }
}

/** Toda la cola, de más reciente a más antigua. */
export function getOutbox(): OutboxEntry[] {
  return readOutbox();
}

/** Resumen de la cola para la UI (cuántos esperan, cuántos fallaron…). */
export function getOutboxStatus(): OutboxSummary {
  const summary: OutboxSummary = { pendientes: 0, enviados: 0, fallidos: 0, total: 0 };
  for (const e of readOutbox()) {
    summary[e.status === 'pendiente' ? 'pendientes' : e.status === 'enviado' ? 'enviados' : 'fallidos'] += 1;
    summary.total += 1;
  }
  return summary;
}

/** Reportes de la cola que aún no se han enviado (pendientes + fallidos). */
export function getPendingOutbox(): OutboxEntry[] {
  return readOutbox().filter((e) => e.status !== 'enviado');
}

/**
 * Mete un reporte ya guardado en la cola de salida. Si ya estaba
 * (mismo id), no se duplica: un reporte, una entrada.
 */
export function queueReport(report: RouteReport): OutboxEntry {
  const entries = readOutbox();
  const existing = entries.find((e) => e.id === report.id);
  if (existing) return existing;
  const entry: OutboxEntry = {
    id: report.id,
    report,
    status: 'pendiente',
    attempts: 0,
    queuedAtMs: Date.now(),
  };
  writeOutbox([entry, ...entries]);
  return entry;
}

/**
 * Atajo: guarda el reporte en local (routeReportsService) Y lo mete en
 * la cola de salida. Es el único camino que debe usar la UI para
 * reportar: así ningún reporte se queda fuera de la cola.
 */
export function saveReportAndQueue(
  routeCode: string,
  type: ReportType,
  routeId?: string,
  extra?: { wagon?: string; occupancy?: 'vacio' | 'normal' | 'lleno' },
): { report: RouteReport; entry: OutboxEntry } {
  const report = saveReport(routeCode, type, routeId, extra);
  const entry = queueReport(report);
  // Red de pasajeros (Keet/P2P, 2026-12-08): el mismo reporte sale
  // firmado teléfono a teléfono si el motor está activo; si no, queda
  // en la cola P2P para compartirlo al entrar a la red de la ruta.
  void shareReportViaP2P(routeCode, type, extra);
  return { report, entry };
}

/** Marca una entrada como enviada (el backend la aceptó). */
export function markEntrySent(id: string): void {
  writeOutbox(readOutbox().map((e) => (e.id === id ? { ...e, status: 'enviado' as const, lastError: undefined } : e)));
}

/** Marca una entrada como fallida, con el motivo, y suma un intento. */
export function markEntryFailed(id: string, error: string): void {
  writeOutbox(
    readOutbox().map((e) =>
      e.id === id
        ? { ...e, status: 'fallido' as const, attempts: e.attempts + 1, lastAttemptMs: Date.now(), lastError: error }
        : e,
    ),
  );
}

/**
 * Vuelve a poner los fallidos en "pendiente" para reintentarlo.
 * No resetea el contador de intentos: a los 5 intentos fallidos la
 * entrada se queda en "fallido" y ya no se reintenta sola.
 */
export function retryFailedEntries(): number {
  const entries = readOutbox();
  let retried = 0;
  writeOutbox(
    entries.map((e) => {
      if (e.status === 'fallido' && e.attempts < MAX_SYNC_ATTEMPTS) {
        retried += 1;
        return { ...e, status: 'pendiente' as const };
      }
      return e;
    }),
  );
  return retried;
}

/** Borra de la cola los ya enviados (los reportes locales se quedan). */
export function clearSentEntries(): void {
  writeOutbox(readOutbox().filter((e) => e.status !== 'enviado'));
}

/* ------------------------------------------------------------------ */
/* Sincronización con el backend (adaptador enchufable).               */
/* ------------------------------------------------------------------ */

/**
 * Contrato que debe cumplir la implementación real cuando exista el
 * backend (Firestore, Supabase o el que sea). Este archivo NO trae
 * ninguna implementación: la real vive en un archivo nuevo y se pasa
 * a `syncReportsToBackend()`. Así el resto de la app no cambia cuando
 * llegue Firebase.
 */
export interface ReportSyncAdapter {
  /** Nombre legible, p. ej. "Firestore". Solo para depurar y mostrar. */
  readonly name: string;
  /** false mientras no haya proyecto, claves o google-services.json. */
  isConfigured(): boolean;
  /**
   * Envía UN reporte al backend. Debe resolver `{ ok: true }` solo
   * cuando el backend lo aceptó de verdad (no vale "lo intenté").
   */
  sendReport(report: RouteReport): Promise<{ ok: true } | { ok: false; error: string }>;
  /**
   * Opcional: trae los reportes agregados de la comunidad para una
   * ruta. Si el adaptador no lo implementa, la comunidad es 0.
   */
  fetchCommunityReports?(routeCode: string): Promise<CommunityReport[]>;
}

export type SyncReason = 'backend_no_configurado' | 'sin_conexion' | 'error_backend' | 'ok';

export interface SyncResult {
  ok: boolean;
  reason: SyncReason;
  /** Cuántos se enviaron en este intento. */
  sent: number;
  /** Cuántos fallaron en este intento. */
  failed: number;
  /** Cuántos quedan pendientes después del intento. */
  pending: number;
  /** Mensaje honesto para la UI, sin prometer nada. */
  message: string;
}

/**
 * Vacía la cola de salida. HOY, sin adaptador, devuelve honestamente
 * `{ ok: false, reason: 'backend_no_configurado' }` SIN tocar la red
 * y SIN marcar nada como enviado: los reportes se quedan en "pendiente"
 * en este teléfono hasta que exista el backend.
 */
export async function syncReportsToBackend(adapter?: ReportSyncAdapter): Promise<SyncResult> {
  const pendingBefore = getPendingOutbox().length;

  if (!adapter || !adapter.isConfigured()) {
    return {
      ok: false,
      reason: 'backend_no_configurado',
      sent: 0,
      failed: 0,
      pending: pendingBefore,
      message:
        'La comunidad aún no está activa: tus reportes se guardan solo en este teléfono y se enviarán cuando se conecte el servidor.',
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      reason: 'sin_conexion',
      sent: 0,
      failed: 0,
      pending: pendingBefore,
      message: 'Sin conexión: tus reportes se quedan guardados en este teléfono y se enviarán cuando vuelva internet.',
    };
  }

  let sent = 0;
  let failed = 0;
  for (const entry of getPendingOutbox()) {
    if (entry.attempts >= MAX_SYNC_ATTEMPTS) continue;
    try {
      const result = await adapter.sendReport(entry.report);
      if (result.ok) {
        markEntrySent(entry.id);
        sent += 1;
      } else {
        markEntryFailed(entry.id, result.error);
        failed += 1;
      }
    } catch (err) {
      markEntryFailed(entry.id, err instanceof Error ? err.message : 'Error desconocido al enviar');
      failed += 1;
    }
  }

  const pending = getPendingOutbox().length;
  if (failed > 0 && sent === 0) {
    return {
      ok: false,
      reason: 'error_backend',
      sent,
      failed,
      pending,
      message: 'No se pudieron enviar tus reportes. Se quedan guardados en este teléfono para intentarlo luego.',
    };
  }
  return {
    ok: true,
    reason: 'ok',
    sent,
    failed,
    pending,
    message:
      sent > 0
        ? `Se compartieron ${sent} ${sent === 1 ? 'reporte' : 'reportes'} con la comunidad.`
        : 'No había reportes pendientes de envío.',
  };
}

/* ------------------------------------------------------------------ */
/* Feed de comunidad: tipos y fusión local + comunidad.                */
/* ------------------------------------------------------------------ */

/**
 * Un reporte agregado de la comunidad para una ruta: NO es un reporte
 * individual con nombre ni datos personales, es un conteo ("3 viajeros
 * reportaron bus lleno hoy"). `count` es cuántos viajeros lo
 * reportaron; si no hay datos, la lista viene vacía y el conteo es 0.
 */
export interface CommunityReport {
  id: string;
  routeCode: string;
  type: ReportType;
  /** Momento del reporte más reciente de ese grupo (ms desde epoch). */
  timestampMs: number;
  /** Cuántos viajeros reportaron esto. Nunca se inventa: sin datos, no hay entrada. */
  count?: number;
  wagon?: string;
  occupancy?: 'vacio' | 'normal' | 'lleno';
  source: 'comunidad';
}

export interface MergedReportCounts {
  /** Lo que reportó ESTE usuario hoy (siempre real, en este teléfono). */
  local: ReportCounts;
  /** Lo que reportó la comunidad hoy. 0 si no hay datos: nunca inventado. */
  community: ReportCounts;
  /** Suma de ambos, solo para mostrar un total honesto. */
  total: ReportCounts;
  /** false mientras no haya llegado ningún dato de comunidad. */
  hasCommunityData: boolean;
}

function emptyCounts(): ReportCounts {
  return emptyReportCounts();
}

/**
 * Fusiona mis reportes de hoy con los de la comunidad, sin mezclarlos:
 * la UI puede decir "tú reportaste X" y "la comunidad reportó Y" por
 * separado. Si `community` viene vacío, la parte de comunidad es 0 y
 * `hasCommunityData` es false: la UI debe decir que no hay datos, no
 * mostrar un cero como si fuera un dato.
 */
export function mergeLocalAndCommunity(
  routeCode: string,
  community: CommunityReport[],
): MergedReportCounts {
  const local = getTodayReportCounts(routeCode);
  const communityCounts = emptyCounts();
  let hasCommunityData = false;
  for (const c of community) {
    if (c.routeCode !== routeCode) continue;
    hasCommunityData = true;
    const n = c.count ?? 1;
    communityCounts[c.type] += n;
    communityCounts.total += n;
  }
  const total = emptyCounts();
  for (const type of Object.keys(REPORT_TYPE_LABELS) as ReportType[]) {
    total[type] = local[type] + communityCounts[type];
  }
  total.total = local.total + communityCounts.total;
  return { local, community: communityCounts, total, hasCommunityData };
}

/**
 * Trae los reportes de comunidad de hoy para una ruta. HOY devuelve
 * siempre `[]`: no hay backend y no se inventa ningún reporte ajeno.
 * Cuando exista el adaptador, se pasa aquí y se usa su
 * `fetchCommunityReports`; si el adaptador no lo implementa, sigue
 * siendo `[]`.
 */
/**
 * Reportes recibidos por la red de pasajeros (P2P): ya verificados por
 * firma al entrar, dedupados y con caducidad de 45 min (p2pReports).
 * Se agrupan por tipo contando llaves distintas: nadie infla el conteo
 * repitiendo desde el mismo teléfono.
 */
export function getP2PCommunityReports(routeCode: string): CommunityReport[] {
  const route = routeCode.trim().toUpperCase();
  const byKey = new Map<string, { type: ReportType; wagon?: string; occupancy?: 'vacio'|'normal'|'lleno'; pubs: Set<string>; latest: number }>();
  for (const r of getInbox()) {
    if (r.route !== route || r.kind === 'chat') continue;
    const key = `${r.type}|${r.wagon ?? ''}|${r.occupancy ?? ''}`;
    const g = byKey.get(key) ?? { type: r.type, wagon: r.wagon, occupancy: r.occupancy, pubs: new Set<string>(), latest: 0 };
    g.pubs.add(r.pub);
    g.latest = Math.max(g.latest, r.ts);
    byKey.set(key, g);
  }
  return [...byKey.entries()].map(([key, g]) => ({
    id: `p2p-${route}-${key}`,
    routeCode,
    type: g.type,
    wagon: g.wagon,
    occupancy: g.occupancy,
    timestampMs: g.latest,
    count: g.pubs.size,
    source: 'comunidad' as const,
  }));
}

export async function getCommunityReports(
  routeCode: string,
  adapter?: ReportSyncAdapter,
): Promise<CommunityReport[]> {
  const p2p = getP2PCommunityReports(routeCode);
  if (!adapter || !adapter.isConfigured() || typeof adapter.fetchCommunityReports !== 'function') {
    return p2p;
  }
  try {
    const reports = await adapter.fetchCommunityReports(routeCode);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return [...p2p, ...reports].filter(
      (r) =>
        r &&
        r.routeCode === routeCode &&
        r.source === 'comunidad' &&
        Number.isFinite(r.timestampMs) &&
        r.timestampMs >= todayStart.getTime(),
    );
  } catch {
    return [];
  }
}

/** Mis reportes de hoy para una ruta (re-exportado para la UI). */
export function getMyTodayReports(routeCode: string): RouteReport[] {
  return getTodayReports(routeCode);
}
