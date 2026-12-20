/**
 * Hora de Bogotá para la tarjeta y sus movimientos.
 *
 * La TuLlave guarda cada movimiento como hora de pared de Bogotá
 * ("2026-12-19T20:41:00"), sin zona horaria. No es UTC: tratarla como
 * UTC y luego mostrarla en America/Bogota resta 5 horas (ese era el
 * error que vio Jose). Aquí se interpreta siempre como UTC-5, sin
 * importar la zona horaria configurada en el teléfono.
 */
export const BOGOTA_TIME_ZONE = 'America/Bogota';
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;

const WALL_TIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/** "2026-12-19T20:41:00" (hora de pared Bogotá) -> ms absolutos. */
export function parseBogotaWallTimeMs(at: string | null | undefined): number {
  if (!at) return Number.NaN;
  const m = WALL_TIME_RE.exec(at.trim());
  if (!m) return Number.NaN;
  const [, y, mo, d, h, mi, s] = m;
  const utcMs = Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0));
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== +y ||
    check.getUTCMonth() !== +mo - 1 ||
    check.getUTCDate() !== +d ||
    check.getUTCHours() !== +h ||
    check.getUTCMinutes() !== +mi
  ) {
    return Number.NaN;
  }
  return utcMs + BOGOTA_OFFSET_MS;
}

/** Fecha y hora de un instante, siempre en hora de Bogotá. */
export function formatBogotaDateTime(ms: number): string {
  if (!Number.isFinite(ms)) return 'Fecha no registrada en la tarjeta';
  return new Date(ms).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: BOGOTA_TIME_ZONE,
  });
}

/** Lunes 00:00 de la semana actual en Bogotá, en ms absolutos. */
export function startOfBogotaWeekMs(nowMs: number = Date.now()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BOGOTA_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(nowMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const civilUtcMs = Date.UTC(get('year'), get('month') - 1, get('day'));
  const dow = (new Date(civilUtcMs).getUTCDay() + 6) % 7; // lunes = 0
  return civilUtcMs - dow * 24 * 60 * 60 * 1000 + BOGOTA_OFFSET_MS;
}
