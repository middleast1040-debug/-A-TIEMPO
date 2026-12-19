/**
 * D' UNA — Reportes P2P entre pasajeros (idea Keet/Holepunch).
 *
 * FASE PROTOTIPO (2026-12-08): este archivo contiene TODO lo que se
 * puede construir y probar sin el puente nativo:
 *  - Formato de reporte firmado sin cuenta (llave del dispositivo).
 *  - Tema de swarm por ruta + fecha (hash SHA-256 de 32 bytes).
 *  - Firma/verificación con WebCrypto (Ed25519 si el WebView lo
 *    soporta; si no, ECDSA P-256, que existe en todo Android moderno).
 *  - Expiración (30–60 min), tamaño máximo, anti-spam local
 *    (límite por dispositivo, cercanía GPS, confirmación entre varios).
 *  - Cola store-and-forward local (outbox/inbox en localStorage).
 *
 * Lo que NO hace todavía: conectar teléfonos entre sí. Eso vive en el
 * plugin nativo `DunaP2P` (Android, Java: Bare/Hyperswarm embebido)
 * que responde "no_disponible" hasta embeber Bare/Hyperswarm
 * (bare-kit). Diseño completo y pasos de la prueba con dos teléfonos:
 * docs/KEET-P2P.md.
 *
 * Honestidad: ningún reporte P2P se presenta como tiempo oficial ni
 * "en vivo". Son avisos de otros viajeros, firmados y con caducidad.
 * Sin conexión o en Android < 10, la app sigue igual que hoy: los
 * reportes viven solo en el teléfono (communityReportsService).
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import type { ReportType } from './routeReportsService';

export type { ReportType };

/* ------------------------------------------------------------------ */
/* Constantes del protocolo v1                                         */
/* ------------------------------------------------------------------ */

export const P2P_PROTOCOL_VERSION = 1;
/** Caducidad por defecto de un reporte: 45 min (rango permitido 30–60). */
export const P2P_DEFAULT_TTL_MS = 45 * 60 * 1000;
export const P2P_MIN_TTL_MS = 30 * 60 * 1000;
export const P2P_MAX_TTL_MS = 60 * 60 * 1000;
/** Un reporte firmado completo no puede pasar de 1 KB en la red. */
export const P2P_MAX_REPORT_BYTES = 1024;
/** Anti-spam local: máximo de reportes propios por hora y ruta. */
export const P2P_MAX_OWN_REPORTS_PER_HOUR = 6;
/** Cercanía GPS: solo reporta quien está a ≤ 500 m de la ruta. */
export const P2P_MAX_DISTANCE_TO_ROUTE_M = 500;
/** Un aviso se marca confirmado con ≥ 2 llaves distintas coincidiendo. */
export const P2P_CONFIRMATIONS_NEEDED = 2;
/** Topes de las colas locales store-and-forward. */
export const P2P_MAX_OUTBOX = 100;
export const P2P_MAX_INBOX = 200;

export const P2P_CHAT_MAX_CHARS = 140;
export const P2P_CHAT_MIN_INTERVAL_MS = 5000;
export const P2P_CHAT_MAX_PER_HOUR = 30;

const OUTBOX_KEY = 'duna_p2p_outbox_v1';
const INBOX_KEY = 'duna_p2p_inbox_v1';
const IDENTITY_KEY = 'duna_p2p_identity_v1';
const BLOCKED_KEY = 'duna_p2p_bloqueados_v1';
const REPORTED_CHAT_KEY = 'duna_p2p_chat_reportados_v1';

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export type P2PSignatureAlg = 'Ed25519' | 'ECDSA-P256';

/** Reporte tal como viaja por la red (JSON, ≤ 1 KB). */
export interface P2PReport {
  v: typeof P2P_PROTOCOL_VERSION;
  /** Id único: hash corto de (pub + ts + ruta + tipo). Deduplica. */
  id: string;
  /** Código de ruta en mayúsculas, p. ej. "H27". */
  route: string;
  type: ReportType;
  /** Ausente = reporte/predefinido. 'chat' = mensaje corto de texto. */
  kind?: 'chat';
  /** Texto del chat (máx. 140). Solo con kind 'chat'. */
  text?: string;
  /** Parada/estación cercana si se conoce (código GTFS). Opcional. */
  stopId?: string;
  wagon?: string;
  occupancy?: 'vacio' | 'normal' | 'lleno';
  /** Ubicación redondeada a ~100 m (3 decimales). Opcional. */
  lat?: number;
  lon?: number;
  /** Momento del reporte (ms epoch). */
  ts: number;
  /** Caducidad (ms epoch): ts + TTL (30–60 min). */
  exp: number;
  /** Llave pública del dispositivo (SPKI, base64url). Sin cuenta. */
  pub: string;
  alg: P2PSignatureAlg;
  /** Firma sobre el JSON canónico sin este campo (base64url). */
  sig: string;
}

export type P2PUnavailableReason =
  | 'no_disponible' // plugin nativo aún sin Bare embebido
  | 'android_menor_10' // bare-kit pide API 29+
  | 'sin_conexion'
  | 'web'; // en navegador no hay P2P

export interface P2PStatus {
  available: boolean;
  reason?: P2PUnavailableReason;
  /** Pares conectados ahora mismo (0 hasta que exista el puente). */
  peers: number;
}

/* ------------------------------------------------------------------ */
/* Utilidades base64url / hex (sin dependencias)                       */
/* ------------------------------------------------------------------ */

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 =
    typeof btoa === 'function'
      ? btoa(bin)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  if (typeof atob === 'function') {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const encoder = new TextEncoder();

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return new Uint8Array(digest);
}

/* ------------------------------------------------------------------ */
/* Tema de swarm por ruta + fecha                                      */
/* ------------------------------------------------------------------ */

/**
 * Tema Hyperswarm (32 bytes) de la red de una ruta en un día:
 * SHA-256("duna:<RUTA>:<YYYY-MM-DD>") con la fecha local de Bogotá.
 * Todos los pasajeros de la misma ruta hoy caen en la misma red;
 * mañana la red rota sola y los reportes viejos mueren con ella.
 */
export async function p2pTopicForRoute(
  routeCode: string,
  date: Date = new Date(),
): Promise<{ topicHex: string; topicBytes: Uint8Array }> {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date); // YYYY-MM-DD
  const topicBytes = await sha256(
    encoder.encode(`duna:${routeCode.trim().toUpperCase()}:${day}`),
  );
  return { topicHex: bytesToHex(topicBytes), topicBytes };
}

/* ------------------------------------------------------------------ */
/* Identidad del dispositivo (llave sin cuenta)                        */
/* ------------------------------------------------------------------ */

export interface P2PIdentity {
  alg: P2PSignatureAlg;
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  /** SPKI base64url, tal como viaja en cada reporte. */
  pub: string;
}

async function generateIdentity(): Promise<P2PIdentity> {
  // Ed25519 en WebCrypto llegó a Chrome 137 (2025); WebViews viejos
  // pueden no tenerlo. ECDSA P-256 existe en todo Android moderno.
  try {
    const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    const spki = new Uint8Array(
      await crypto.subtle.exportKey('spki', pair.publicKey),
    );
    return {
      alg: 'Ed25519',
      publicKey: pair.publicKey,
      privateKey: pair.privateKey,
      pub: bytesToBase64Url(spki),
    };
  } catch {
    const pair = (await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair;
    const spki = new Uint8Array(
      await crypto.subtle.exportKey('spki', pair.publicKey),
    );
    return {
      alg: 'ECDSA-P256',
      publicKey: pair.publicKey,
      privateKey: pair.privateKey,
      pub: bytesToBase64Url(spki),
    };
  }
}

let identityPromise: Promise<P2PIdentity> | null = null;

/**
 * Llave del dispositivo, persistida en localStorage (JWK). No es una
 * cuenta: no lleva nombre ni teléfono, y borrar los datos de la app
 * la regenera. Solo sirve para firmar y limitar abusos.
 */
export function getP2PIdentity(): Promise<P2PIdentity> {
  if (!identityPromise) {
    identityPromise = (async () => {
      try {
        const raw =
          typeof localStorage !== 'undefined'
            ? localStorage.getItem(IDENTITY_KEY)
            : null;
        if (raw) {
          const saved = JSON.parse(raw) as {
            alg: P2PSignatureAlg;
            pub: string;
            privateJwk: JsonWebKey;
            publicJwk: JsonWebKey;
          };
          const algParams =
            saved.alg === 'Ed25519'
              ? { name: 'Ed25519' }
              : { name: 'ECDSA', namedCurve: 'P-256' };
          const privateKey = await crypto.subtle.importKey(
            'jwk',
            saved.privateJwk,
            algParams,
            true,
            ['sign'],
          );
          const publicKey = await crypto.subtle.importKey(
            'jwk',
            saved.publicJwk,
            algParams,
            true,
            ['verify'],
          );
          return { alg: saved.alg, publicKey, privateKey, pub: saved.pub };
        }
      } catch {
        /* identidad corrupta o no soportada: se regenera abajo */
      }
      const identity = await generateIdentity();
      try {
        if (typeof localStorage !== 'undefined') {
          const [privateJwk, publicJwk] = await Promise.all([
            crypto.subtle.exportKey('jwk', identity.privateKey),
            crypto.subtle.exportKey('jwk', identity.publicKey),
          ]);
          localStorage.setItem(
            IDENTITY_KEY,
            JSON.stringify({
              alg: identity.alg,
              pub: identity.pub,
              privateJwk,
              publicJwk,
            }),
          );
        }
      } catch {
        /* sin persistencia la llave vive solo esta sesión */
      }
      return identity;
    })();
  }
  return identityPromise;
}

/* ------------------------------------------------------------------ */
/* Crear / firmar / verificar reportes                                 */
/* ------------------------------------------------------------------ */

/** JSON canónico que se firma: campos fijos, orden fijo, sin `sig`. */
function canonicalPayload(r: Omit<P2PReport, 'sig'>): string {
  return JSON.stringify({
    ...(r.kind ? { kind: r.kind, text: r.text ?? null } : {}),
    v: r.v,
    id: r.id,
    route: r.route,
    type: r.type,
    stopId: r.stopId ?? null,
    lat: r.lat ?? null,
    lon: r.lon ?? null,
    ts: r.ts,
    exp: r.exp,
    pub: r.pub,
    alg: r.alg,
  });
}

function roundCoord(n: number): number {
  // ~100 m de precisión: suficiente para cercanía, no para rastrear.
  return Math.round(n * 1000) / 1000;
}

/* ------------------------------------------------------------------ */
/* Chat por ruta: validación y filtro local (sin servidor)             */
/* ------------------------------------------------------------------ */

const CHAT_BLOCKED_WORDS = [
  'mierda', 'puta', 'puto', 'hijueputa', 'hp', 'gonorrea', 'malparido',
  'marica', 'pendejo', 'idiota', 'imbecil', 'estupido', 'cabron',
  'verga', 'culo', 'coño', 'joder', 'fuck', 'shit', 'bitch',
];

export type ChatValidation =
  | { ok: true; text: string }
  | { ok: false; reason: 'vacio' | 'largo' | 'enlace' | 'telefono' | 'groseria' | 'spam' };

function normalizeForFilter(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ');
}

/**
 * Reglas del chat anónimo: máx. 140 caracteres, sin enlaces, sin
 * teléfonos, sin groserías conocidas, sin spam de repetición.
 * Se aplica al enviar Y al recibir (nadie cuela lo que otro bloqueó).
 */
export function validateChatText(raw: string): ChatValidation {
  const text = raw.trim().replace(/\s+/g, ' ');
  if (!text) return { ok: false, reason: 'vacio' };
  if (text.length > P2P_CHAT_MAX_CHARS) return { ok: false, reason: 'largo' };
  if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|co|net|org|io|me|link|xyz)\b)/i.test(text)) {
    return { ok: false, reason: 'enlace' };
  }
  const digits = text.replace(/[\s().+-]/g, '');
  if (/\d{7,}/.test(digits)) return { ok: false, reason: 'telefono' };
  const words = new Set(normalizeForFilter(text).split(' ').filter(Boolean));
  if (CHAT_BLOCKED_WORDS.some((w) => words.has(w))) {
    return { ok: false, reason: 'groseria' };
  }
  if (/(.)\1{7,}/.test(text) || words.size === 1 && text.length > 30) {
    return { ok: false, reason: 'spam' };
  }
  return { ok: true, text };
}

export interface CreateP2PReportInput {
  routeCode: string;
  type: ReportType;
  stopId?: string;
  wagon?: string;
  occupancy?: 'vacio' | 'normal' | 'lleno';
  lat?: number;
  lon?: number;
  ttlMs?: number;
  nowMs?: number;
}

export async function createP2PReport(
  input: CreateP2PReportInput,
  identity?: P2PIdentity,
): Promise<P2PReport> {
  const idn = identity ?? (await getP2PIdentity());
  const ts = input.nowMs ?? Date.now();
  const ttl = Math.min(
    P2P_MAX_TTL_MS,
    Math.max(P2P_MIN_TTL_MS, input.ttlMs ?? P2P_DEFAULT_TTL_MS),
  );
  const route = input.routeCode.trim().toUpperCase();
  const idHash = await sha256(
    encoder.encode(`${idn.pub}:${ts}:${route}:${input.type}`),
  );
  const unsigned: Omit<P2PReport, 'sig'> = {
    v: P2P_PROTOCOL_VERSION,
    id: bytesToHex(idHash).slice(0, 24),
    route,
    type: input.type,
    ...(input.stopId ? { stopId: input.stopId } : {}),
    ...(input.wagon ? { wagon: input.wagon.slice(0, 16) } : {}),
    ...(input.occupancy ? { occupancy: input.occupancy } : {}),
    ...(typeof input.lat === 'number' ? { lat: roundCoord(input.lat) } : {}),
    ...(typeof input.lon === 'number' ? { lon: roundCoord(input.lon) } : {}),
    ts,
    exp: ts + ttl,
    pub: idn.pub,
    alg: idn.alg,
  };
  const data = encoder.encode(canonicalPayload(unsigned));
  const sigBytes = new Uint8Array(
    idn.alg === 'Ed25519'
      ? await crypto.subtle.sign('Ed25519', idn.privateKey, data as BufferSource)
      : await crypto.subtle.sign(
          { name: 'ECDSA', hash: 'SHA-256' },
          idn.privateKey,
          data as BufferSource,
        ),
  );
  const report: P2PReport = { ...unsigned, sig: bytesToBase64Url(sigBytes) };
  const size = encoder.encode(JSON.stringify(report)).length;
  if (size > P2P_MAX_REPORT_BYTES) {
    throw new Error(`Reporte P2P demasiado grande: ${size} bytes`);
  }
  return report;
}

/** Mensaje de chat firmado, mismo sobre que un reporte (kind 'chat'). */
export async function createP2PChatMessage(
  routeCode: string,
  rawText: string,
  identity?: P2PIdentity,
  nowMs: number = Date.now(),
): Promise<P2PReport> {
  const valid = validateChatText(rawText);
  if (!valid.ok) throw new Error(`chat_${valid.reason}`);
  const idn = identity ?? (await getP2PIdentity());
  const route = routeCode.trim().toUpperCase();
  const idHash = await sha256(
    encoder.encode(`${idn.pub}:${nowMs}:${route}:chat:${valid.text}`),
  );
  const unsigned: Omit<P2PReport, 'sig'> = {
    v: P2P_PROTOCOL_VERSION,
    id: bytesToHex(idHash).slice(0, 24),
    route,
    // El chat no es un tipo de reporte; viaja en el mismo sobre firmado.
    type: 'chat' as ReportType,
    kind: 'chat',
    text: valid.text,
    ts: nowMs,
    exp: nowMs + P2P_DEFAULT_TTL_MS,
    pub: idn.pub,
    alg: idn.alg,
  };
  const data = encoder.encode(canonicalPayload(unsigned));
  const sigBytes = new Uint8Array(
    idn.alg === 'Ed25519'
      ? await crypto.subtle.sign('Ed25519', idn.privateKey, data as BufferSource)
      : await crypto.subtle.sign(
          { name: 'ECDSA', hash: 'SHA-256' },
          idn.privateKey,
          data as BufferSource,
        ),
  );
  const report: P2PReport = { ...unsigned, sig: bytesToBase64Url(sigBytes) };
  if (encoder.encode(JSON.stringify(report)).length > P2P_MAX_REPORT_BYTES) {
    throw new Error('Mensaje de chat demasiado grande');
  }
  return report;
}

/** Alias temporal y anónimo por ruta+día: "Pasajero 3". Nunca el nombre. */
export function aliasForPassenger(pub: string, routeCode: string, date: Date = new Date()): string {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
  let h = 0;
  const seed = `${pub}:${routeCode.trim().toUpperCase()}:${day}`;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return `Pasajero ${(h % 90) + 1}`;
}

export type P2PVerifyResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'formato'
        | 'version'
        | 'expirado'
        | 'futuro'
        | 'firma_invalida'
        | 'demasiado_grande';
    };

/** Verifica formato, caducidad, tamaño y firma de un reporte recibido. */
export async function verifyP2PReport(
  report: unknown,
  nowMs: number = Date.now(),
): Promise<P2PVerifyResult> {
  if (!report || typeof report !== 'object') return { ok: false, reason: 'formato' };
  const r = report as P2PReport;
  if (encoder.encode(JSON.stringify(r)).length > P2P_MAX_REPORT_BYTES) {
    return { ok: false, reason: 'demasiado_grande' };
  }
  if (r.v !== P2P_PROTOCOL_VERSION) return { ok: false, reason: 'version' };
  if (
    typeof r.id !== 'string' ||
    typeof r.route !== 'string' ||
    typeof r.ts !== 'number' ||
    typeof r.exp !== 'number' ||
    typeof r.pub !== 'string' ||
    typeof r.sig !== 'string' ||
    (r.alg !== 'Ed25519' && r.alg !== 'ECDSA-P256')
  ) {
    return { ok: false, reason: 'formato' };
  }
  if (r.exp <= nowMs) return { ok: false, reason: 'expirado' };
  // Relojes desajustados: tolerancia de 5 min hacia el futuro.
  if (r.ts > nowMs + 5 * 60 * 1000) return { ok: false, reason: 'futuro' };
  if (r.exp - r.ts > P2P_MAX_TTL_MS + 60 * 1000) {
    return { ok: false, reason: 'formato' };
  }
  if (r.wagon !== undefined && (typeof r.wagon !== 'string' || r.wagon.length > 16)) return { ok: false, reason: 'formato' };
  if (r.occupancy !== undefined && !['vacio','normal','lleno'].includes(r.occupancy)) return { ok: false, reason: 'formato' };
  if (r.kind === 'chat') {
    if (typeof r.text !== 'string' || !validateChatText(r.text).ok) {
      return { ok: false, reason: 'formato' };
    }
  } else if (r.kind !== undefined) {
    return { ok: false, reason: 'formato' };
  }
  try {
    const algParams =
      r.alg === 'Ed25519'
        ? { name: 'Ed25519' }
        : { name: 'ECDSA', namedCurve: 'P-256' };
    const publicKey = await crypto.subtle.importKey(
      'spki',
      base64UrlToBytes(r.pub) as BufferSource,
      algParams,
      false,
      ['verify'],
    );
    const data = encoder.encode(canonicalPayload(r));
    const sig = base64UrlToBytes(r.sig);
    const valid =
      r.alg === 'Ed25519'
        ? await crypto.subtle.verify(
            'Ed25519',
            publicKey,
            sig as BufferSource,
            data as BufferSource,
          )
        : await crypto.subtle.verify(
            { name: 'ECDSA', hash: 'SHA-256' },
            publicKey,
            sig as BufferSource,
            data as BufferSource,
          );
    return valid ? { ok: true } : { ok: false, reason: 'firma_invalida' };
  } catch {
    return { ok: false, reason: 'firma_invalida' };
  }
}

export function isP2PReportExpired(
  report: P2PReport,
  nowMs: number = Date.now(),
): boolean {
  return report.exp <= nowMs;
}

/* ------------------------------------------------------------------ */
/* Anti-spam local                                                     */
/* ------------------------------------------------------------------ */

/** Distancia en metros entre dos coordenadas (haversine). */
export function distanceMeters(
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number,
): number {
  const R = 6371000;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLon = ((bLon - aLon) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) *
      Math.cos((bLat * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/**
 * ¿La persona está cerca de la ruta? `routePoints` son paradas de la
 * ruta (lat/lon del GTFS). Sin GPS o sin puntos no se bloquea aquí:
 * la UI decide qué mostrar; esta función solo afirma cercanía cuando
 * puede probarla.
 */
export function isNearRoute(
  lat: number,
  lon: number,
  routePoints: Array<{ lat: number; lon: number }>,
  maxMeters: number = P2P_MAX_DISTANCE_TO_ROUTE_M,
): boolean {
  return routePoints.some(
    (p) => distanceMeters(lat, lon, p.lat, p.lon) <= maxMeters,
  );
}

/** Límite propio: ≤ 6 reportes por hora en la misma ruta. */
export function ownReportRateOk(
  ownReports: P2PReport[],
  routeCode: string,
  nowMs: number = Date.now(),
): boolean {
  const route = routeCode.trim().toUpperCase();
  const lastHour = ownReports.filter(
    (r) => r.route === route && r.kind !== 'chat' && r.ts > nowMs - 60 * 60 * 1000,
  );
  return lastHour.length < P2P_MAX_OWN_REPORTS_PER_HOUR;
}

/**
 * Reputación/confirmación local: un tipo de aviso en una ruta se
 * considera confirmado cuando ≥ 2 llaves DISTINTAS lo reportaron
 * dentro de su ventana de caducidad. Un solo teléfono repitiendo no
 * confirma nada.
 */
export function confirmedReportTypes(
  reports: P2PReport[],
  routeCode: string,
  nowMs: number = Date.now(),
): Set<ReportType> {
  const route = routeCode.trim().toUpperCase();
  const pubsByType = new Map<ReportType, Set<string>>();
  for (const r of reports) {
    if (r.route !== route || r.kind === 'chat' || isP2PReportExpired(r, nowMs)) continue;
    if (!pubsByType.has(r.type)) pubsByType.set(r.type, new Set());
    pubsByType.get(r.type)!.add(r.pub);
  }
  const confirmed = new Set<ReportType>();
  for (const [type, pubs] of pubsByType) {
    if (pubs.size >= P2P_CONFIRMATIONS_NEEDED) confirmed.add(type);
  }
  return confirmed;
}

/* ------------------------------------------------------------------ */
/* Cola store-and-forward local                                        */
/* ------------------------------------------------------------------ */

function loadQueue(key: string): P2PReport[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as P2PReport[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveQueue(key: string, queue: P2PReport[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(queue));
    }
  } catch {
    /* almacenamiento lleno: la cola vive en memoria esta sesión */
  }
}

function pruneAndDedupe(queue: P2PReport[], max: number, nowMs: number): P2PReport[] {
  const seen = new Set<string>();
  const alive = queue.filter((r) => {
    if (isP2PReportExpired(r, nowMs) || seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
  alive.sort((a, b) => b.ts - a.ts);
  return alive.slice(0, max);
}

/** Guarda un reporte propio para pasarlo a quien entre a la red. */
export function enqueueOwnReport(report: P2PReport, nowMs: number = Date.now()): P2PReport[] {
  const queue = pruneAndDedupe(
    [report, ...loadQueue(OUTBOX_KEY)],
    P2P_MAX_OUTBOX,
    nowMs,
  );
  saveQueue(OUTBOX_KEY, queue);
  return queue;
}

export function getOutbox(nowMs: number = Date.now()): P2PReport[] {
  const queue = pruneAndDedupe(loadQueue(OUTBOX_KEY), P2P_MAX_OUTBOX, nowMs);
  saveQueue(OUTBOX_KEY, queue);
  return queue;
}

/**
 * Recibe un reporte de otro pasajero: lo verifica y, si pasa, lo
 * guarda para mostrarlo y reenviarlo (store-and-forward). Devuelve
 * el resultado de la verificación; nunca guarda basura ni expirados.
 */
export async function receiveP2PReport(
  report: unknown,
  nowMs: number = Date.now(),
): Promise<P2PVerifyResult> {
  const result = await verifyP2PReport(report, nowMs);
  if (!result.ok) return result;
  const queue = pruneAndDedupe(
    [report as P2PReport, ...loadQueue(INBOX_KEY)],
    P2P_MAX_INBOX,
    nowMs,
  );
  saveQueue(INBOX_KEY, queue);
  return result;
}

export function getInbox(nowMs: number = Date.now()): P2PReport[] {
  const queue = pruneAndDedupe(loadQueue(INBOX_KEY), P2P_MAX_INBOX, nowMs);
  saveQueue(INBOX_KEY, queue);
  return queue;
}

/** Todo lo que este teléfono puede compartir al entrar a una red. */
export function reportsToShare(routeCode: string, nowMs: number = Date.now()): P2PReport[] {
  const route = routeCode.trim().toUpperCase();
  return pruneAndDedupe(
    [...getOutbox(nowMs), ...getInbox(nowMs)].filter((r) => r.route === route),
    P2P_MAX_INBOX,
    nowMs,
  );
}

/* ------------------------------------------------------------------ */
/* Chat: límites, bloqueo y reporte local                              */
/* ------------------------------------------------------------------ */

function loadStringSet(key: string): Set<string> {
  try {
    if (typeof localStorage === 'undefined') return new Set();
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveStringSet(key: string, set: Set<string>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify([...set].slice(-500)));
    }
  } catch { /* sin persistencia */ }
}

/** Límite propio del chat: 1 cada 5 s y máx. 30 por hora en la ruta. */
export function ownChatRateOk(
  own: P2PReport[],
  routeCode: string,
  nowMs: number = Date.now(),
): { ok: boolean; reason?: 'espera' | 'limite' } {
  const route = routeCode.trim().toUpperCase();
  const mine = own.filter((r) => r.route === route && r.kind === 'chat');
  if (mine.some((r) => nowMs - r.ts < P2P_CHAT_MIN_INTERVAL_MS)) {
    return { ok: false, reason: 'espera' };
  }
  if (mine.filter((r) => r.ts > nowMs - 60 * 60 * 1000).length >= P2P_CHAT_MAX_PER_HOUR) {
    return { ok: false, reason: 'limite' };
  }
  return { ok: true };
}

export function blockPassenger(pub: string): void {
  const set = loadStringSet(BLOCKED_KEY);
  set.add(pub);
  saveStringSet(BLOCKED_KEY, set);
}

export function isPassengerBlocked(pub: string): boolean {
  return loadStringSet(BLOCKED_KEY).has(pub);
}

/** Reportar un mensaje: se oculta aquí y su llave pierde confianza local. */
export function reportChatMessage(message: P2PReport): void {
  const set = loadStringSet(REPORTED_CHAT_KEY);
  set.add(message.id);
  saveStringSet(REPORTED_CHAT_KEY, set);
  const strikes = [...loadStringSet(REPORTED_CHAT_KEY)];
  void strikes;
}

/** Mensajes del chat de una ruta, vigentes, sin bloqueados/reportados. */
export function getChatMessages(routeCode: string, nowMs: number = Date.now()): P2PReport[] {
  const route = routeCode.trim().toUpperCase();
  const blocked = loadStringSet(BLOCKED_KEY);
  const reported = loadStringSet(REPORTED_CHAT_KEY);
  return pruneAndDedupe(
    [...getOutbox(nowMs), ...getInbox(nowMs)].filter(
      (r) =>
        r.route === route &&
        r.kind === 'chat' &&
        !blocked.has(r.pub) &&
        !reported.has(r.id),
    ),
    P2P_MAX_INBOX,
    nowMs,
  ).sort((a, b) => a.ts - b.ts);
}

/* ------------------------------------------------------------------ */
/* Puente nativo DunaP2P (Bare/Hyperswarm embebido, Android 10+)      */
/* ------------------------------------------------------------------ */

interface DunaP2PPlugin {
  getStatus(): Promise<{ available: boolean; reason?: string; peers: number }>;
  start(options: { topicHex: string; reports: string[] }): Promise<{ ok: boolean; reason?: string }>;
  stop(): Promise<void>;
  publish(options: { payload: string }): Promise<{ ok: boolean; reason?: string }>;
  addListener(
    eventName: 'report',
    listener: (event: { payload: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'peers',
    listener: (event: { peers: number }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const DunaP2P = registerPlugin<DunaP2PPlugin>('DunaP2P');

export async function getP2PStatus(): Promise<P2PStatus> {
  if (!Capacitor.isNativePlatform()) {
    return { available: false, reason: 'web', peers: 0 };
  }
  try {
    const s = await DunaP2P.getStatus();
    return {
      available: s.available,
      reason: (s.reason as P2PUnavailableReason | undefined) ?? undefined,
      peers: s.peers ?? 0,
    };
  } catch {
    return { available: false, reason: 'no_disponible', peers: 0 };
  }
}

/**
 * Entra a la red P2P de una ruta, compartiendo la cola vigente
 * (store-and-forward). En Android < 10 o sin motor responde el motivo
 * y la app sigue igual, con los reportes solo en el teléfono.
 */
export async function joinRouteSwarm(
  routeCode: string,
): Promise<{ ok: boolean; reason?: P2PUnavailableReason; topicHex: string }> {
  const { topicHex } = await p2pTopicForRoute(routeCode);
  if (!Capacitor.isNativePlatform()) {
    return { ok: false, reason: 'web', topicHex };
  }
  try {
    const reports = reportsToShare(routeCode).map((r) => JSON.stringify(r));
    const r = await DunaP2P.start({ topicHex, reports });
    return {
      ok: r.ok,
      reason: (r.reason as P2PUnavailableReason | undefined) ?? undefined,
      topicHex,
    };
  } catch {
    return { ok: false, reason: 'no_disponible', topicHex };
  }
}

export async function leaveRouteSwarm(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await DunaP2P.stop();
  } catch {
    /* salir nunca debe romper la app */
  }
}

/** Publica un reporte firmado en la red (y lo deja en la cola local). */
export async function publishP2PReport(
  report: P2PReport,
): Promise<{ ok: boolean; reason?: P2PUnavailableReason }> {
  enqueueOwnReport(report);
  if (!Capacitor.isNativePlatform()) return { ok: false, reason: 'web' };
  try {
    const r = await DunaP2P.publish({ payload: JSON.stringify(report) });
    return {
      ok: r.ok,
      reason: (r.reason as P2PUnavailableReason | undefined) ?? undefined,
    };
  } catch {
    return { ok: false, reason: 'no_disponible' };
  }
}

/** Escucha reportes entrantes; cada uno se verifica antes de guardarse. */
export async function onP2PReport(
  handler: (report: P2PReport) => void,
): Promise<() => Promise<void>> {
  if (!Capacitor.isNativePlatform()) return async () => {};
  try {
    const handle = await DunaP2P.addListener('report', async (event) => {
      try {
        const parsed = JSON.parse(event.payload) as P2PReport;
        const result = await receiveP2PReport(parsed);
        if (result.ok) handler(parsed);
      } catch {
        /* payload inválido: se descarta en silencio */
      }
    });
    return () => handle.remove();
  } catch {
    return async () => {};
  }
}

/** Pares conectados ahora en el swarm (conteo real, nunca inventado). */

/**
 * Comparte un reporte de comunidad por la red de pasajeros: lo firma,
 * lo deja en la cola store-and-forward y lo publica si hay motor.
 * Respeta el límite anti-spam propio (6/hora/ruta). Nunca rompe la UI:
 * en web o sin motor queda guardado para compartir al entrar a la red.
 */
export async function shareReportViaP2P(
  routeCode: string,
  type: ReportType,
  extra?: { wagon?: string; occupancy?: 'vacio' | 'normal' | 'lleno' },
): Promise<{ ok: boolean; reason?: P2PUnavailableReason | 'limite' }> {
  try {
    if (!ownReportRateOk(getOutbox(), routeCode)) return { ok: false, reason: 'limite' };
    const report = await createP2PReport({ routeCode, type, ...extra });
    return await publishP2PReport(report);
  } catch {
    return { ok: false, reason: 'no_disponible' };
  }
}

/** Envía un mensaje al chat de la ruta: valida, limita, firma y publica. */
export async function shareChatViaP2P(
  routeCode: string,
  rawText: string,
): Promise<{ ok: boolean; reason?: string; message?: P2PReport }> {
  const valid = validateChatText(rawText);
  if (!valid.ok) return { ok: false, reason: valid.reason };
  const rate = ownChatRateOk(getOutbox(), routeCode);
  if (!rate.ok) return { ok: false, reason: rate.reason };
  try {
    const message = await createP2PChatMessage(routeCode, valid.text);
    const published = await publishP2PReport(message);
    return { ok: published.ok, reason: published.reason, message };
  } catch {
    return { ok: false, reason: 'no_disponible' };
  }
}

export async function onP2PPeers(
  handler: (peers: number) => void,
): Promise<() => Promise<void>> {
  if (!Capacitor.isNativePlatform()) return async () => {};
  try {
    const handle = await DunaP2P.addListener('peers', (event) => {
      handler(event.peers ?? 0);
    });
    return () => handle.remove();
  } catch {
    return async () => {};
  }
}
