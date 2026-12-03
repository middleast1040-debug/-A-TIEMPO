/**
 * D' UNA — Proxy /api/tripupdates (viajes cancelados, GTFS-RT oficial).
 *
 * Función serverless de Vercel (Node). El navegador NO puede leer el feed
 * GTFS-Realtime directo: gtfs.transmilenio.gov.co NO envía cabeceras CORS
 * (verificado 2026-11-20). Este proxy hace el fetch del lado del servidor
 * y devuelve SOLO los viajes cancelados en JSON pequeño (no el .pb de
 * ~8 MB: Vercel limita la respuesta de una función a 4,5 MB y el feed
 * completo no cabría). El cliente (serviceAlertsService.ts) acepta esta
 * forma JSON además del protobuf directo (que sigue funcionando en la app
 * nativa Capacitor, donde no hay CORS).
 *
 * Feed VERIFICADO en vivo 2026-11-23 09:55 -05 (curl + gtfs-realtime-bindings):
 * - https://gtfs.transmilenio.gov.co/tripupdates.pb → HTTP 200, 8.061.174 bytes,
 *   78.296 entidades: 1.618 CANCELED (2,1 %), 76.274 SCHEDULED, 404 ADDED.
 *   Todos los cancelados traen trip_id, route_id, start_time y start_date.
 * El feed NO trae stop_time_update (0 en total): no hay retrasos por parada.
 *
 * GET /api/tripupdates
 * Respuesta 200: {available:true, fetchedAt, count, trips:[{tripId, routeId,
 *   startTime, startDate}]}
 * Errores: 502 {available:false, reason} — nunca se inventan viajes.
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

const DEFAULT_FEED_URL = 'https://gtfs.transmilenio.gov.co/tripupdates.pb';
const FETCH_TIMEOUT_MS = 20_000;
const CACHE_TTL_MS = 60_000;
/** ScheduleRelationship.CANCELED = 3 en GTFS-Realtime. */
const CANCELED = 3;

interface CancelledTripJson {
  tripId: string;
  routeId: string;
  startTime: string;
  startDate: string;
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

function decodeCancelledTrips(buffer: ArrayBuffer): CancelledTripJson[] {
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(
    new Uint8Array(buffer),
  ) as unknown as {
    entity?: Array<{
      tripUpdate?: {
        trip?: {
          tripId?: string;
          routeId?: string | number;
          startTime?: string;
          startDate?: string;
          scheduleRelationship?: number;
        };
      };
    }>;
  };
  const trips: CancelledTripJson[] = [];
  for (const entity of feed.entity ?? []) {
    const trip = entity.tripUpdate?.trip;
    if (!trip || trip.scheduleRelationship !== CANCELED) continue;
    const tripId = typeof trip.tripId === 'string' ? trip.tripId : '';
    const routeId = trip.routeId != null ? String(trip.routeId) : '';
    const startTime = typeof trip.startTime === 'string' ? trip.startTime : '';
    const startDate = typeof trip.startDate === 'string' ? trip.startDate : '';
    if (!tripId || !routeId || !startTime || !startDate) continue;
    trips.push({ tripId, routeId, startTime, startDate });
  }
  return trips;
}

let cache: { at: number; trips: CancelledTripJson[] } | null = null;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ available: false, reason: 'method_not_allowed' });
    return;
  }
  try {
    const now = Date.now();
    let trips: CancelledTripJson[];
    let cached = false;
    if (cache && now - cache.at < CACHE_TTL_MS) {
      trips = cache.trips;
      cached = true;
    } else {
      const feedUrl = (process.env.GTFS_RT_TRIPUPDATES_URL ?? '').trim() || DEFAULT_FEED_URL;
      const upstream = await fetchWithTimeout(feedUrl);
      if (!upstream.ok) throw new Error(`gtfs_rt_http_${upstream.status}`);
      trips = decodeCancelledTrips(await upstream.arrayBuffer());
      cache = { at: now, trips };
    }
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.status(200).json({ available: true, fetchedAt: new Date().toISOString(), count: trips.length, cached, trips });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'fetch_failed';
    res.status(502).json({ available: false, reason });
  }
}
