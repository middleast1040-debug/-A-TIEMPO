/**
 * D' UNA — Proxy /api/alerts (avisos / desvíos, GTFS-RT oficial).
 *
 * Función serverless de Vercel (Node). El navegador NO puede leer el feed
 * GTFS-Realtime directo: gtfs.transmilenio.gov.co NO envía cabeceras CORS
 * (verificado 2026-11-20). Este proxy hace el fetch del lado del servidor
 * y devuelve los avisos en JSON pequeño. El cliente
 * (serviceAlertsService.ts) acepta esta forma JSON además del protobuf
 * directo (que sigue funcionando en la app nativa Capacitor, donde no
 * hay CORS).
 *
 * Feed VERIFICADO en vivo 2026-11-23 09:55 -05 (curl + gtfs-realtime-bindings):
 * - https://gtfs.transmilenio.gov.co/alerts.pb → HTTP 200, 55.981 bytes,
 *   230 ServiceAlert, TODAS con cause = UNKNOWN_CAUSE y effect = DETOUR,
 *   con texto (header y description) y informed_entity con route_id.
 *   LÍMITE HONESTO: en el momento de la verificación, 0 de las 230
 *   estaban VIGENTES según su active_period (ventanas de minutos). El
 *   cliente filtra por active_period: el banner solo se muestra si la
 *   alerta está vigente AHORA; en la práctica aparecerá poco.
 *
 * GET /api/alerts
 * Respuesta 200: {available:true, fetchedAt, count, alerts:[{id, headerText,
 *   descriptionText, cause, effect, routeIds, stopIds,
 *   activePeriods:[{startMs, endMs}], url}]}
 * Errores: 502 {available:false, reason} — nunca se inventan avisos.
 *
 * Cache: 60 s en memoria (el feed se regenera cada ~60 s).
 */

// @types/node no está en "types" del tsconfig (solo vite/client), así que
// se declara el mínimo de process.env que usa esta función.
declare const process: { env: Record<string, string | undefined> };

import GtfsRealtimeBindings from 'gtfs-realtime-bindings';

/** Tipos mínimos de Vercel (sin instalar @vercel/node). */
interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
}
interface VercelResponse {
  status(code: number): VercelResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

const DEFAULT_FEED_URL = 'https://gtfs.transmilenio.gov.co/alerts.pb';
const FETCH_TIMEOUT_MS = 20_000;
const CACHE_TTL_MS = 60_000;

interface AlertJson {
  id: string;
  headerText: string;
  descriptionText: string;
  cause: number;
  effect: number;
  routeIds: string[];
  stopIds: string[];
  activePeriods: Array<{ startMs: number | null; endMs: number | null }>;
  url?: string;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const maybeLong = value as { toNumber?: () => number } | null | undefined;
  if (maybeLong && typeof maybeLong.toNumber === 'function') {
    const n = maybeLong.toNumber();
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function translatedText(field: { translation?: Array<{ text?: string }> } | undefined): string {
  const parts = (field?.translation ?? [])
    .map((t) => (typeof t.text === 'string' ? t.text : ''))
    .filter(Boolean);
  return parts.join(' ').trim();
}

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: { Accept: 'application/x-protobuf', 'User-Agent': 'DUNA/0.1 (+https://a-tiempo-colombia.vercel.app)' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function decodeAlerts(buffer: ArrayBuffer): AlertJson[] {
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(
    new Uint8Array(buffer),
  ) as unknown as {
    entity?: Array<{
      id?: string;
      alert?: {
        cause?: number;
        effect?: number;
        headerText?: { translation?: Array<{ text?: string }> };
        descriptionText?: { translation?: Array<{ text?: string }> };
        url?: { translation?: Array<{ text?: string }> };
        informedEntity?: Array<{
          routeId?: string | number;
          stopId?: string | number;
          trip?: { routeId?: string | number };
        }>;
        activePeriod?: Array<{ start?: unknown; end?: unknown }>;
      };
    }>;
  };
  const alerts: AlertJson[] = [];
  for (const entity of feed.entity ?? []) {
    const a = entity.alert;
    if (!a) continue;
    const headerText = translatedText(a.headerText);
    const descriptionText = translatedText(a.descriptionText);
    if (!headerText && !descriptionText) continue;
    const routeIds: string[] = [];
    const stopIds: string[] = [];
    for (const ie of a.informedEntity ?? []) {
      if (ie.routeId != null && String(ie.routeId)) routeIds.push(String(ie.routeId));
      if (ie.trip?.routeId != null && String(ie.trip.routeId)) routeIds.push(String(ie.trip.routeId));
      if (ie.stopId != null && String(ie.stopId)) stopIds.push(String(ie.stopId));
    }
    alerts.push({
      id: String(entity.id ?? `alert-${alerts.length}`),
      headerText,
      descriptionText,
      cause: typeof a.cause === 'number' ? a.cause : 0,
      effect: typeof a.effect === 'number' ? a.effect : 0,
      routeIds: [...new Set(routeIds)],
      stopIds: [...new Set(stopIds)],
      activePeriods: (a.activePeriod ?? []).map((p) => {
        const startSec = toNumber(p.start);
        const endSec = toNumber(p.end);
        return {
          startMs: startSec !== undefined ? startSec * 1000 : null,
          endMs: endSec !== undefined ? endSec * 1000 : null,
        };
      }),
      url: translatedText(a.url) || undefined,
    });
  }
  return alerts;
}

let cache: { at: number; alerts: AlertJson[] } | null = null;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ available: false, reason: 'method_not_allowed' });
    return;
  }
  try {
    const now = Date.now();
    let alerts: AlertJson[];
    let cached = false;
    if (cache && now - cache.at < CACHE_TTL_MS) {
      alerts = cache.alerts;
      cached = true;
    } else {
      const feedUrl = (process.env.GTFS_RT_ALERTS_URL ?? '').trim() || DEFAULT_FEED_URL;
      const upstream = await fetchWithTimeout(feedUrl);
      if (!upstream.ok) throw new Error(`gtfs_rt_http_${upstream.status}`);
      alerts = decodeAlerts(await upstream.arrayBuffer());
      cache = { at: now, alerts };
    }
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.status(200).json({ available: true, fetchedAt: new Date().toISOString(), count: alerts.length, cached, alerts });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'fetch_failed';
    res.status(502).json({ available: false, reason });
  }
}
