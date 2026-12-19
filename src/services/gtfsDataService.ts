/**
 * D' UNA — Actualización automática de rutas (datos GTFS oficiales).
 *
 * Las rutas NO necesitan pasar por Play Store: un proceso programado
 * (GitHub Actions, .github/workflows/update-gtfs.yml) descarga el GTFS
 * oficial de TransMilenio a diario, regenera los JSON compactos con
 * tools/build-gtfs-data.py y, solo si algo cambió, lo publica en el
 * mismo despliegue de Vercel que ya sirve /api/vehicles.
 *
 * La app, al abrir con internet, revisa el manifiesto versionado
 * máximo 1 vez al día. Si hay versión nueva descarga el paquete
 * (~1,3 MB comprimido), verifica el SHA-256 de cada archivo y lo
 * guarda atómicamente en IndexedDB. Si algo falla —sin red, hash
 * distinto, JSON roto— sigue con los datos incluidos en la app:
 * sin conexión nunca se rompe. En Ajustes se ve la fecha de las
 * rutas y un botón para revisar ya.
 */

export interface GtfsManifest {
  version: string;
  generated: string;
  routeCount?: number;
  stopCount?: number;
  files: Record<string, { sha256: string; bytes: number }>;
}

export interface GtfsDataInfo {
  /** Versión en uso (fecha ISO del GTFS, p. ej. "2026-12-19"). */
  version: string;
  /** true si vino de una actualización descargada, false si es la incluida. */
  downloaded: boolean;
  routeCount?: number;
  stopCount?: number;
}

const DB_NAME = 'duna-gtfs-data';
const STORE = 'files';
const META_KEY = '__manifest__';
const LAST_CHECK_KEY = 'duna_gtfs_last_check';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

const REMOTE_BASE = (
  (import.meta.env?.VITE_GTFS_DATA_BASE_URL as string | undefined) ||
  (import.meta.env?.VITE_LIVE_PROXY_URL as string | undefined) ||
  'https://a-tiempo-colombia.vercel.app'
).replace(/\/$/, '');

/* ------------------------------------------------------------------ */
/* IndexedDB mínimo (sin dependencias)                                 */
/* ------------------------------------------------------------------ */

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () =>
      resolve(typeof req.result === 'string' ? req.result : null);
    req.onerror = () => resolve(null);
  });
}

/** Guarda todos los archivos + manifiesto en UNA transacción (atómico). */
async function idbPutAll(entries: Record<string, string>): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    for (const [key, value] of Object.entries(entries)) store.put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
    tx.onabort = () => resolve(false);
  });
}

/* ------------------------------------------------------------------ */
/* Manifiesto y versión en uso                                         */
/* ------------------------------------------------------------------ */

function isManifest(data: unknown): data is GtfsManifest {
  if (!data || typeof data !== 'object') return false;
  const m = data as GtfsManifest;
  return (
    typeof m.version === 'string' &&
    !!m.files &&
    typeof m.files === 'object' &&
    Object.values(m.files).every(
      (f) => typeof f?.sha256 === 'string' && typeof f?.bytes === 'number',
    )
  );
}

let bundledManifestPromise: Promise<GtfsManifest | null> | null = null;
function bundledManifest(): Promise<GtfsManifest | null> {
  if (!bundledManifestPromise) {
    bundledManifestPromise = (async () => {
      try {
        const res = await fetch('/data/gtfs-manifest.json');
        if (!res.ok) return null;
        const data: unknown = await res.json();
        return isManifest(data) ? data : null;
      } catch {
        return null;
      }
    })();
  }
  return bundledManifestPromise;
}

async function storedManifest(): Promise<GtfsManifest | null> {
  const raw = await idbGet(META_KEY);
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    return isManifest(data) ? data : null;
  } catch {
    return null;
  }
}

/** Versión de rutas en uso, para mostrar en Ajustes. */
export async function getGtfsDataInfo(): Promise<GtfsDataInfo | null> {
  const stored = await storedManifest();
  if (stored) {
    return {
      version: stored.version,
      downloaded: true,
      routeCount: stored.routeCount,
      stopCount: stored.stopCount,
    };
  }
  const bundled = await bundledManifest();
  if (!bundled) return null;
  return {
    version: bundled.version,
    downloaded: false,
    routeCount: bundled.routeCount,
    stopCount: bundled.stopCount,
  };
}

/** "2026-12-19" → "19 de Diciembre de 2026" (mes con mayúscula, regla de Jose). */
export function formatGtfsDate(version: string): string {
  const months = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(version);
  if (!match) return version;
  const month = months[Number(match[2]) - 1];
  if (!month) return version;
  return `${Number(match[3])} de ${month} de ${match[1]}`;
}

/* ------------------------------------------------------------------ */
/* Carga de datos: descargados si existen, incluidos si no             */
/* ------------------------------------------------------------------ */

/**
 * Carga un JSON de datos GTFS (p. ej. "gtfs-route-stops.json"):
 * primero la copia actualizada guardada en el teléfono y, si no hay,
 * la incluida en la app. Devuelve null si ninguna carga.
 */
export async function loadGtfsJson<T>(name: string): Promise<T | null> {
  if (name === 'gtfs-route-stops.json') {
    const storedParts = await Promise.all(
      [1, 2, 3, 4].map((i) => idbGet(`gtfs-route-stops-${i}.json`)),
    );
    if (storedParts.every(Boolean)) {
      try {
        const parsed = storedParts.map(
          (s) => JSON.parse(s as string) as Record<string, unknown>,
        );
        const merged: Record<string, unknown> = { ...parsed[0] };
        merged.routes = Object.assign(
          {},
          ...parsed.map((p) => (p as { routes: object }).routes),
        );
        return merged as T;
      } catch {
        /* copia dañada: se cae a la incluida */
      }
    }
  }
  const stored = await idbGet(name);
  if (stored) {
    try {
      return JSON.parse(stored) as T;
    } catch {
      /* copia dañada: se cae a la incluida */
    }
  }
  try {
    // gtfs-route-stops viaja en 4 partes (el archivo completo supera
    // el límite de subida del conector); se unen al cargar.
    if (name === 'gtfs-route-stops.json') {
      const parts = await Promise.all(
        [1, 2, 3, 4].map(async (i) => {
          const r = await fetch(`/data/gtfs-route-stops-${i}.json`);
          return r.ok ? ((await r.json()) as Record<string, unknown>) : null;
        }),
      );
      if (parts.every(Boolean)) {
        const merged: Record<string, unknown> = { ...parts[0] };
        merged.routes = Object.assign(
          {},
          ...parts.map((p) => (p as { routes: object }).routes),
        );
        return merged as T;
      }
    }
    const res = await fetch(`/data/${name}`);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Chequeo de actualización (máx. 1 vez al día)                        */
/* ------------------------------------------------------------------ */

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export type GtfsUpdateResult =
  | { state: 'updated'; version: string }
  | { state: 'current'; version: string }
  | { state: 'skipped' }
  | { state: 'error' };

let checkPromise: Promise<GtfsUpdateResult> | null = null;

/**
 * Revisa si hay rutas nuevas y las descarga. Sin `force` respeta el
 * límite de 1 chequeo al día. Nunca lanza: ante cualquier fallo la
 * app sigue con los datos que ya tenía.
 */
export function checkGtfsDataUpdate(force = false): Promise<GtfsUpdateResult> {
  if (checkPromise) return checkPromise;
  checkPromise = (async (): Promise<GtfsUpdateResult> => {
    try {
      if (!force) {
        const last = Number(localStorage.getItem(LAST_CHECK_KEY) ?? 0);
        if (Date.now() - last < CHECK_INTERVAL_MS) return { state: 'skipped' };
      }
      localStorage.setItem(LAST_CHECK_KEY, String(Date.now()));

      const res = await fetch(`${REMOTE_BASE}/data/gtfs-manifest.json`, {
        cache: 'no-cache',
      });
      if (!res.ok) return { state: 'error' };
      const remote: unknown = await res.json();
      if (!isManifest(remote)) return { state: 'error' };

      const current =
        (await storedManifest()) ?? (await bundledManifest());
      if (current && remote.version <= current.version) {
        return { state: 'current', version: current.version };
      }

      // Descarga y verifica TODO antes de guardar nada.
      const entries: Record<string, string> = {};
      for (const [name, meta] of Object.entries(remote.files)) {
        const fileRes = await fetch(`${REMOTE_BASE}/data/${name}`);
        if (!fileRes.ok) return { state: 'error' };
        const buffer = await fileRes.arrayBuffer();
        if (buffer.byteLength !== meta.bytes) return { state: 'error' };
        if ((await sha256Hex(buffer)) !== meta.sha256) {
          return { state: 'error' };
        }
        const text = new TextDecoder().decode(buffer);
        JSON.parse(text); // si no parsea, no se guarda
        entries[name] = text;
      }
      entries[META_KEY] = JSON.stringify(remote);
      if (!(await idbPutAll(entries))) return { state: 'error' };

      window.dispatchEvent(
        new CustomEvent('duna:gtfs-updated', { detail: remote.version }),
      );
      return { state: 'updated', version: remote.version };
    } catch {
      return { state: 'error' };
    } finally {
      checkPromise = null;
    }
  })();
  return checkPromise;
}
