/**
 * Lectura de saldo TuLlave por NFC — solo lectura, nada sale del teléfono.
 *
 * Estado (2026-12-19): puente nativo Android IsoDep implementado; falta probarlo con tarjeta real.
 * - El FORMATO de la tarjeta está determinado desde fuentes públicas:
 *   Paradero (Croma Labs, MIT) lee la TuLlave con comandos ISO 7816
 *   sobre MIFARE DESFire (IsoDep en Android, NFCTagReaderSession en iOS).
 *   Los comandos APDU y el parseo de abajo son ese formato, adaptado de
 *   Paradero con atribución (ver docs/TULLAVE-NFC.md).
 * - El PLUGIN instalado (@capgo/capacitor-nfc 8.3.11, Capacitor 8) sirve
 *   para detectar si el teléfono tiene NFC, si está encendido y para
 *   descubrir la tarjeta (su id y sus tecnologías), PERO su `transceive`
 *   solo habla NfcA/NfcV: NO puede enviar APDUs ISO 7816 por IsoDep, que
 *   es lo que la TuLlave exige. Por eso D' UNA trae su propio puente
 *   nativo IsoDep (DunaNfcPlugin.java), registrado abajo en Android.
 * - El parseo (`parseCardResponses`) es una función pura y está verificado
 *   con vectores sintéticos construidos según el formato documentado
 *   (nunca con datos reales: sin teléfono con NFC no hay lectura real).
 *
 * Una lectura real actualiza Mi Tarjeta y el chip de Rutas; si la
 * tarjeta no responde como TuLlave, no se inventa ningún saldo.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import { CapacitorNfc } from '@capgo/capacitor-nfc';
import type { NfcEvent } from '@capgo/capacitor-nfc';

/* ------------------------------------------------------------------ */
/* Tipos públicos                                                     */
/* ------------------------------------------------------------------ */

export type NfcTripKind = 'trip' | 'topup' | 'topupCancelled' | 'other';

export interface NfcTrip {
  kind: NfcTripKind;
  /** Hora local de Bogotá tal como la escribió la tarjeta, "2026-11-08T07:42:10", o null si no se pudo leer. */
  at: string | null;
  /** Monto del movimiento en COP (positivo en recargas, negativo en viajes según el registro). */
  amount: number;
  /** Saldo después del movimiento, en COP. */
  balanceAfter: number;
}

export interface NfcCardRead {
  /** Número de tarjeta en hex, tal como lo devuelve la tarjeta (16 dígitos). */
  cardNumber: string;
  /** Saldo actual en COP, leído de la tarjeta. */
  balance: number;
  /** Últimos movimientos guardados en la tarjeta (los más recientes primero, hasta 10). */
  lastTrips: NfcTrip[];
  /** Momento de la lectura (ms desde epoch). */
  readAt: number;
  source: 'nfc';
}

/** Respuestas crudas de la tarjeta, en hex con el status word incluido, tal como las envía. */
export interface CardResponses {
  balance: string;
  purse: string;
  card: string;
  records: (string | null)[];
}

export type NfcErrorCode =
  | 'unsupported' // el equipo no tiene hardware NFC
  | 'disabled' // el equipo tiene NFC pero está apagado
  | 'cancelled' // la persona canceló la lectura
  | 'timeout' // se acabó el tiempo esperando la tarjeta
  | 'not_tullave' // la tarjeta acercada no es una TuLlave (o no respondió 9000)
  | 'tag_lost' // la tarjeta se alejó a mitad de lectura
  | 'bridge-pending' // falta el puente nativo IsoDep; la lectura real aún no está lista
  | 'failed'; // otro fallo

export class NfcReadError extends Error {
  readonly code: NfcErrorCode;

  constructor(code: NfcErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'NfcReadError';
    this.code = code;
  }
}

/** Mensaje honesto en español para cada código de error. */
export const NFC_ERROR_MESSAGES: Record<NfcErrorCode, string> = {
  unsupported: 'Este teléfono no tiene NFC, así que no puede leer la tarjeta.',
  disabled: 'El NFC está apagado. Enciéndelo en los ajustes del teléfono e inténtalo de nuevo.',
  cancelled: 'Lectura cancelada.',
  timeout: 'No se detectó ninguna tarjeta a tiempo. Acerca la TuLlave a la parte trasera del teléfono e inténtalo de nuevo.',
  not_tullave: 'Esa tarjeta no parece una TuLlave. Acerca tu tarjeta TuLlave (la verde) e inténtalo de nuevo.',
  tag_lost: 'La tarjeta se alejó durante la lectura. Mantenla quieta contra el teléfono e inténtalo de nuevo.',
  'bridge-pending':
    'La lectura NFC solo está disponible en la app Android instalada.',
  failed: 'No se pudo leer la tarjeta. Inténtalo de nuevo.',
};

/* ------------------------------------------------------------------ */
/* Comandos APDU — formato TuLlave, según Paradero (Croma Labs, MIT)  */
/* modules/tullave/ios/TullaveModule.swift y                          */
/* modules/tullave/android/.../co/usecroma/tullave/TullaveModule.kt   */
/* ------------------------------------------------------------------ */

/**
 * La tarjeta es MIFARE DESFire y responde a APDUs ISO 7816 sobre
 * IsoDep (Android) o sesión de etiqueta ISO 14443 (iOS).
 * - selectApp: selecciona la aplicación TuLlave por su AID
 *   D4100000030001. Debe responder con status word 9000.
 * - balance: INS propietario 0x4C, lee el saldo.
 * - purse: READ BINARY del archivo SFI 6 (0x86). Si su primer byte es
 *   01, los 4 bytes del offset 4 se restan del saldo.
 * - selectCard: selecciona el archivo 0x4200; el número de tarjeta son
 *   los bytes 8-15, en hex.
 * - record(n): READ RECORD n del archivo SFI 4 (0x24), 10 registros.
 */
export const TULLAVE_APDU = {
  selectApp: [0x00, 0xa4, 0x04, 0x00, 0x07, 0xd4, 0x10, 0x00, 0x00, 0x03, 0x00, 0x01],
  balance: [0x90, 0x4c, 0x00, 0x00, 0x04],
  purse: [0x00, 0xb0, 0x86, 0x00, 0x42],
  selectCard: [0x00, 0xa4, 0x00, 0x00, 0x02, 0x42, 0x00],
  record: (n: number): number[] => [0x00, 0xb2, n, 0x24, 0x2e],
} as const;

/* ------------------------------------------------------------------ */
/* Parseo — adaptado de Paradero, src/transit/tullave.ts (MIT)        */
/*                                                                    */
/* Layout, desde la propia tarjeta:                                   */
/* - balance: valor big-endian de 4 bytes (un segundo valor de 3      */
/*   bytes después de él se suma cuando está presente)                */
/* - purse (archivo SFI 6): si su primer byte es 01, los 4 bytes del  */
/*   offset 4 se restan                                               */
/* - número de tarjeta: bytes 8-15 del archivo 4200, en hex           */
/* - registros (SFI 4, 1 a 10): tipo en 0, saldo después en 3-5,      */
/*   monto en 11-13, fecha en BCD en 26-32                           */
/* ------------------------------------------------------------------ */

const TRIP_KINDS: Record<number, NfcTripKind> = { 1: 'trip', 2: 'topup', 4: 'topupCancelled' };

function hexToBytes(hex: string): number[] {
  const clean = hex.replace(/[^0-9a-f]/gi, '');
  const out: number[] = [];
  for (let i = 0; i + 1 < clean.length; i += 2) out.push(parseInt(clean.slice(i, i + 2), 16));
  return out;
}

function rangeBytes(b: number[], from: number, to: number): number[] {
  return Array.from({ length: to - from }, (_, i) => b[from + i] ?? 0);
}

function bigEndian(b: number[]): number {
  return b.reduce((n, x) => n * 256 + x, 0);
}

function bytesToHex(b: number[]): string {
  return b.map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** La respuesta termina en el status word 90 00. */
function isOk(b: number[]): boolean {
  return b.length >= 2 && b[b.length - 2] === 0x90 && b[b.length - 1] === 0x00;
}

/** Un byte BCD leído como los dos dígitos que lleva impresos: 0x26 es 26. */
function bcd(x: number): number | null {
  const hi = x >> 4;
  const lo = x & 0x0f;
  return hi > 9 || lo > 9 ? null : hi * 10 + lo;
}

/** Fecha del registro: día=b29, mes=b28, siglo=b26, año=b27, hora=b30, min=b31, seg=b32. */
function recordDate(b: number[]): string | null {
  const [day, month, century, year, hour, minute, second] = [b[29], b[28], b[26], b[27], b[30], b[31], b[32]].map((x) =>
    x == null ? null : bcd(x),
  );
  if ([day, month, century, year, hour, minute, second].some((x) => x == null)) return null;
  if (month! < 1 || month! > 12 || day! < 1 || day! > 31 || hour! > 23 || minute! > 59 || second! > 59) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(century!)}${pad(year!)}-${pad(month!)}-${pad(day!)}T${pad(hour!)}:${pad(minute!)}:${pad(second!)}`;
}

function parseMovement(hex: string | null): NfcTrip | null {
  if (!hex) return null;
  const b = hexToBytes(hex);
  if (!isOk(b) || b.length < 35) return null;
  const at = recordDate(b);
  const amount = bigEndian(rangeBytes(b, 11, 14));
  const balanceAfter = bigEndian(rangeBytes(b, 3, 6));
  if (at == null && amount === 0 && balanceAfter === 0) return null;
  return { kind: TRIP_KINDS[b[0]] ?? 'other', at, amount, balanceAfter };
}

/**
 * Convierte las respuestas crudas de la tarjeta en saldo, número y
 * movimientos. Función pura: no toca NFC ni red.
 * Lanza NfcReadError('not_tullave') si la respuesta de saldo no es válida.
 */
export function parseCardResponses(r: CardResponses): Omit<NfcCardRead, 'readAt' | 'source'> {
  const balance = hexToBytes(r.balance);
  if (!isOk(balance)) throw new NfcReadError('not_tullave');

  let value = bigEndian(rangeBytes(balance, 0, 4)) + bigEndian(rangeBytes(balance, 5, 8));
  const purse = hexToBytes(r.purse);
  if (isOk(purse) && purse[0] === 0x01) value -= bigEndian(rangeBytes(purse, 4, 8));

  const card = hexToBytes(r.card);
  const number = isOk(card) ? bytesToHex(rangeBytes(card, 8, 16)) : '';

  const lastTrips = r.records.map(parseMovement).filter((m): m is NfcTrip => m != null);
  return { cardNumber: number, balance: value, lastTrips };
}

/* ------------------------------------------------------------------ */
/* Puente nativo IsoDep Android (DunaNfcPlugin.java)                  */
/*                                                                    */
/* El plugin genérico de Capacitor no expone IsoDep. La lectura real  */
/* necesita un módulo nativo pequeño que haga exactamente lo que hace  */
/* Paradero: en Android, `IsoDep.get(tag)` + `transceive(apdu)` con   */
/* timeout de 5 s; en iOS, NFCTagReaderSession con polling ISO 14443  */
/* y `sendCommand` / `sendMiFareISO7816Command` para DESFire.         */
/* En Android nativo se registra solo al cargar este servicio.        */
/* ------------------------------------------------------------------ */

export interface TuLlaveNfcBridge {
  /** true si el teléfono puede leer tarjetas (NFC disponible y encendido). */
  isAvailable(): boolean;
  /**
   * Sesión completa de lectura: espera la tarjeta, envía los APDU de
   * TULLAVE_APDU en orden y devuelve las respuestas crudas en hex
   * (con el status word incluido), igual que Paradero.
   */
  read(): Promise<CardResponses>;
  /** Cancela la sesión de lectura en curso, si la hay. */
  cancel(): void;
}

let nfcBridge: TuLlaveNfcBridge | null = null;

export function setNfcBridge(bridge: TuLlaveNfcBridge | null): void {
  nfcBridge = bridge;
}

export function hasNfcBridge(): boolean {
  return nfcBridge != null;
}

interface DunaNfcNativePlugin {
  isAvailable(): Promise<NfcSupport>;
  read(): Promise<CardResponses>;
  cancel(): Promise<void>;
}

const DunaNfc = registerPlugin<DunaNfcNativePlugin>('DunaNfc');

if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
  setNfcBridge({
    isAvailable: () => true,
    read: async () => {
      const raw = await DunaNfc.read();
      return {
        balance: raw.balance ?? '',
        purse: raw.purse ?? '',
        card: raw.card ?? '',
        records: Array.isArray(raw.records) ? raw.records : [],
      };
    },
    cancel: () => {
      void DunaNfc.cancel().catch(() => undefined);
    },
  });
}

/* ------------------------------------------------------------------ */
/* Disponibilidad y descubrimiento — esto SÍ funciona hoy con el       */
/* plugin @capgo/capacitor-nfc (solo Android/iOS real, no web).        */
/* ------------------------------------------------------------------ */

export interface NfcSupport {
  /** El equipo tiene hardware NFC. */
  supported: boolean;
  /** El NFC está encendido ahora mismo. */
  enabled: boolean;
}

export async function checkNfcSupport(): Promise<NfcSupport> {
  try {
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      return await DunaNfc.isAvailable();
    }
    const { supported } = await CapacitorNfc.isSupported();
    if (!supported) return { supported: false, enabled: false };
    const { status } = await CapacitorNfc.getStatus();
    return { supported: true, enabled: status === 'NFC_OK' };
  } catch {
    // En web o sin puente nativo el plugin no está disponible.
    return { supported: false, enabled: false };
  }
}

/** Abre los ajustes del sistema donde se enciende el NFC (Android). */
export async function openNfcSettings(): Promise<void> {
  await CapacitorNfc.showSettings();
}

export interface DiscoveredTag {
  /** Identificador de la tarjeta (UID), en hex, si el plugin lo expone. */
  idHex: string | null;
  /** Tecnologías que la tarjeta anuncia (p. ej. android.nfc.tech.IsoDep). */
  techTypes: string[];
  /** Tipo legible cuando el plugin lo conoce (p. ej. "MIFARE DESFire"). */
  type: string | null;
}

let discoveryListeners: { remove: () => Promise<void> }[] = [];
let discoveryActive = false;

function tagToDiscovered(event: NfcEvent): DiscoveredTag {
  const tag = event.tag ?? {};
  const id = Array.isArray(tag.id) && tag.id.length > 0 ? bytesToHex(tag.id) : null;
  return { idHex: id, techTypes: tag.techTypes ?? [], type: tag.type ?? null };
}

/**
 * Empieza a escuchar tarjetas NFC cercanas y avisa con cada tarjeta
 * detectada. No lee el saldo: solo confirma que el teléfono VE la
 * tarjeta y qué tecnologías anuncia (útil para verificar en un teléfono
 * real que la TuLlave presenta IsoDep). Llama a `stopTagDiscovery()`
 * para parar.
 */
export async function startTagDiscovery(onTag: (tag: DiscoveredTag) => void): Promise<void> {
  await stopTagDiscovery();
  const handle = await CapacitorNfc.addListener('tagDiscovered', (event) => onTag(tagToDiscovered(event)));
  discoveryListeners = [handle];
  discoveryActive = true;
  await CapacitorNfc.startScanning({ invalidateAfterFirstRead: false });
}

export async function stopTagDiscovery(): Promise<void> {
  if (discoveryActive) {
    discoveryActive = false;
    await CapacitorNfc.stopScanning().catch(() => undefined);
  }
  for (const l of discoveryListeners) {
    await l.remove().catch(() => undefined);
  }
  discoveryListeners = [];
}

/* ------------------------------------------------------------------ */
/* Lectura completa                                                   */
/* ------------------------------------------------------------------ */

/**
 * Lee la TuLlave por NFC y devuelve saldo + últimos viajes.
 *
 * En Android instalado usa el puente IsoDep propio y devuelve saldo,
 * número y últimos movimientos leídos de la tarjeta. En web falla con
 * `bridge-pending`, sin inventar saldo. Nada se envía a un servidor.
 */
export async function readTuLlaveCard(): Promise<NfcCardRead> {
  const support = await checkNfcSupport();
  if (!support.supported) throw new NfcReadError('unsupported');
  if (!support.enabled) throw new NfcReadError('disabled');
  if (!nfcBridge) throw new NfcReadError('bridge-pending');

  let raw: CardResponses;
  try {
    raw = await nfcBridge.read();
  } catch (err) {
    if (err instanceof NfcReadError) throw err;
    const e = err as { code?: string; data?: { code?: string } };
    const code = e?.data?.code ?? e?.code;
    if (code === 'cancelled') throw new NfcReadError('cancelled');
    if (code === 'timeout') throw new NfcReadError('timeout');
    if (code === 'not_tullave') throw new NfcReadError('not_tullave');
    if (code === 'lost') throw new NfcReadError('tag_lost');
    throw new NfcReadError('failed');
  }

  const parsed = parseCardResponses(raw);
  return { ...parsed, readAt: Date.now(), source: 'nfc' };
}

/** Cancela una lectura en curso (puente nativo, si lo hay). */
export function cancelNfcRead(): void {
  nfcBridge?.cancel();
}
