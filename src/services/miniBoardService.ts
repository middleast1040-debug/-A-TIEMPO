/**
 * D' UNA — Mini tablero en la pantalla del teléfono: avisos de salida.
 *
 * Programa DOS avisos locales para la próxima salida del tablero:
 *   (a) "Sal ya · D' UNA"   — a la hora de salir de casa (leaveAtMs).
 *   (b) "Tu bus sale ahora · D' UNA" — a la hora en que sale el bus
 *       (departAtMs, la llegada del bus al paradero según el tablero).
 *
 * IDs reservados SOLO para esta función: 9100 (salir) y 9101 (bus).
 * Antes de programar, cancela cualquier aviso anterior de esta función.
 *
 * Nativo (teléfono con la app instalada): LocalNotifications de
 * Capacitor. El aviso llega aunque la app esté en segundo plano o
 * cerrada; lo entrega el sistema operativo.
 *
 * Web (navegador / VM): Web Notification con temporizadores locales.
 * Solo suena si D' UNA sigue abierta en esa pestaña: al cerrar la
 * pestaña o el navegador, los temporizadores mueren y el aviso NO
 * llega. El panel lo dice así, sin prometer lo que no puede cumplir.
 *
 * HONESTIDAD (regla del proyecto):
 * - Sin permiso de notificaciones, devuelve { ok: false, reason } y
 *   la UI lo muestra; nunca se promete un aviso que no se programó.
 * - Si una de las dos horas ya pasó, esa notificación no se programa
 *   y el resultado dice cuál sí quedó programada.
 * - En la VM no hay teléfono real ni segundo plano: aquí solo se
 *   verifica el camino web (con permiso concedido). El camino nativo
 *   solo se prueba en un teléfono real con la app instalada.
 * - Todo va con try/catch: un fallo aquí nunca rompe la app.
 */

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { requestNotificationPermission } from '../utils/notifications';

/** ID del aviso "Sal ya". Reservado para esta función. */
export const MINIBOARD_ALERT_LEAVE_ID = 9100;
/** ID del aviso "Tu bus sale ahora". Reservado para esta función. */
export const MINIBOARD_ALERT_DEPART_ID = 9101;

/** Clave donde se guarda el aviso programado (para rearmarlo tras un recargo en web). */
export const MINIBOARD_ALERTS_STORAGE_KEY = 'duna_miniboard_alerts_v1';

export type MiniBoardAlertChannel = 'nativo' | 'web';
export type MiniBoardAlertKind = 'salir' | 'bus';
export type MiniBoardAlertReason =
  | 'sin_permiso'
  | 'no_disponible'
  | 'pasado'
  | 'error';

export interface MiniBoardAlertInput {
  /** Código de la ruta, p. ej. "H27". Solo el código, sin consorcio. */
  routeCode: string;
  /** Nombre del destino tal como lo muestra el tablero / el bus. */
  destinationName: string;
  /** ms (epoch) en que hay que salir de casa. */
  leaveAtMs: number;
  /** ms (epoch) en que sale el bus del paradero. */
  departAtMs: number;
  /** Minutos a pie hasta el paradero (solo para redactar el aviso). */
  walkMinutes?: number;
}

export interface MiniBoardAlertSchedule {
  routeCode: string;
  destinationName: string;
  leaveAtMs: number;
  departAtMs: number;
  walkMinutes?: number;
  channel: MiniBoardAlertChannel;
  scheduledAtMs: number;
}

export interface MiniBoardAlertResult {
  ok: boolean;
  /** Por qué canal quedaron programados los avisos. */
  channel?: MiniBoardAlertChannel;
  /** Qué avisos quedaron realmente programados (puede ser solo uno). */
  scheduled?: MiniBoardAlertKind[];
  /** Motivo legible por máquina cuando ok es false. */
  reason?: MiniBoardAlertReason;
  /** Frase corta para mostrar en la UI. */
  message: string;
}

/** Temporizadores web activos (mueren al cerrar la pestaña). */
let webLeaveTimer: ReturnType<typeof setTimeout> | null = null;
let webDepartTimer: ReturnType<typeof setTimeout> | null = null;

function clearWebTimers(): void {
  if (webLeaveTimer !== null) {
    clearTimeout(webLeaveTimer);
    webLeaveTimer = null;
  }
  if (webDepartTimer !== null) {
    clearTimeout(webDepartTimer);
    webDepartTimer = null;
  }
}

function saveSchedule(schedule: MiniBoardAlertSchedule): void {
  try {
    localStorage.setItem(MINIBOARD_ALERTS_STORAGE_KEY, JSON.stringify(schedule));
  } catch {
    // Sin almacenamiento: el aviso nativo sigue programado en el
    // sistema; solo se pierde el recordatorio en pantalla.
  }
}

/** Lee el aviso programado guardado, o null si no hay ninguno vigente. */
export function loadScheduledAlerts(): MiniBoardAlertSchedule | null {
  try {
    const raw = localStorage.getItem(MINIBOARD_ALERTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MiniBoardAlertSchedule;
    if (
      !parsed ||
      typeof parsed.leaveAtMs !== 'number' ||
      typeof parsed.departAtMs !== 'number' ||
      !parsed.routeCode
    ) {
      return null;
    }
    // Si las dos horas ya pasaron, el aviso caducó: se borra.
    if (parsed.departAtMs <= Date.now() && parsed.leaveAtMs <= Date.now()) {
      localStorage.removeItem(MINIBOARD_ALERTS_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedSchedule(): void {
  try {
    localStorage.removeItem(MINIBOARD_ALERTS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function leaveTitle(): string {
  return "Sal ya · D' UNA";
}

function leaveBody(input: MiniBoardAlertInput): string {
  const walk =
    input.walkMinutes != null && Number.isFinite(input.walkMinutes) && input.walkMinutes > 0
      ? ` Son ${input.walkMinutes} min a pie hasta el paradero.`
      : '';
  return `Tu bus ${input.routeCode} hacia ${input.destinationName} sale pronto.${walk}`;
}

function departTitle(): string {
  return "Tu bus sale ahora · D' UNA";
}

function departBody(input: MiniBoardAlertInput): string {
  return `El bus ${input.routeCode} hacia ${input.destinationName} está saliendo del paradero.`;
}

/**
 * Programa los dos avisos de la próxima salida.
 * Cancela primero los avisos anteriores de esta función (9100/9101).
 */
export async function scheduleDepartureAlerts(
  input: MiniBoardAlertInput,
): Promise<MiniBoardAlertResult> {
  const now = Date.now();
  const leaveInFuture = Number.isFinite(input.leaveAtMs) && input.leaveAtMs > now;
  const departInFuture = Number.isFinite(input.departAtMs) && input.departAtMs > now;

  if (!leaveInFuture && !departInFuture) {
    return {
      ok: false,
      reason: 'pasado',
      message: 'Esa salida ya pasó. Elige la próxima salida del tablero para avisar.',
    };
  }

  // Permiso: nativo primero; en web, la Web Notification API.
  let nativeGranted = false;
  let webGranted = false;
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await LocalNotifications.requestPermissions();
      nativeGranted = res.display === 'granted';
    }
  } catch {
    nativeGranted = false;
  }
  try {
    const web = await requestNotificationPermission();
    webGranted = web === 'granted';
  } catch {
    webGranted = false;
  }

  if (!nativeGranted && !webGranted) {
    const supported =
      Capacitor.isNativePlatform() ||
      (typeof window !== 'undefined' && 'Notification' in window);
    return {
      ok: false,
      reason: supported ? 'sin_permiso' : 'no_disponible',
      message: supported
        ? 'Sin permiso de notificaciones. Actívalo en los ajustes del teléfono o del navegador para recibir el aviso.'
        : 'Este dispositivo no admite notificaciones. El conteo en vivo sigue dentro de la app.',
    };
  }

  // Cancela los avisos anteriores de esta función antes de programar.
  await cancelDepartureAlerts();

  const scheduled: MiniBoardAlertKind[] = [];

  // Nativo: el sistema entrega el aviso aunque la app esté cerrada.
  if (nativeGranted) {
    try {
      const notifications: Array<{
        id: number;
        title: string;
        body: string;
        schedule: { at: Date };
        sound: string;
        smallIcon: string;
      }> = [];
      if (leaveInFuture) {
        notifications.push({
          id: MINIBOARD_ALERT_LEAVE_ID,
          title: leaveTitle(),
          body: leaveBody(input),
          schedule: { at: new Date(input.leaveAtMs) },
          sound: 'default',
          smallIcon: 'ic_launcher',
        });
      }
      if (departInFuture) {
        notifications.push({
          id: MINIBOARD_ALERT_DEPART_ID,
          title: departTitle(),
          body: departBody(input),
          schedule: { at: new Date(input.departAtMs) },
          sound: 'default',
          smallIcon: 'ic_launcher',
        });
      }
      if (notifications.length > 0) {
        await LocalNotifications.schedule({ notifications });
        if (leaveInFuture) scheduled.push('salir');
        if (departInFuture) scheduled.push('bus');
      }
    } catch {
      // Cae al camino web si lo hay; si no, se informa el fallo.
    }
  }

  // Web: temporizadores locales. Solo suenan con la app abierta.
  if (scheduled.length === 0 && webGranted) {
    try {
      if (leaveInFuture) {
        webLeaveTimer = setTimeout(() => {
          try {
            const n = new Notification(leaveTitle(), {
              body: leaveBody(input),
              icon: '/icon-192.png',
              tag: 'duna-miniboard-salir',
              requireInteraction: true,
              lang: 'es',
            });
            n.onclick = () => {
              window.focus();
              n.close();
            };
          } catch {
            // Sin Web Notification en este momento: nada que hacer.
          }
          webLeaveTimer = null;
        }, input.leaveAtMs - now);
        scheduled.push('salir');
      }
      if (departInFuture) {
        webDepartTimer = setTimeout(() => {
          try {
            const n = new Notification(departTitle(), {
              body: departBody(input),
              icon: '/icon-192.png',
              tag: 'duna-miniboard-bus',
              requireInteraction: true,
              lang: 'es',
            });
            n.onclick = () => {
              window.focus();
              n.close();
            };
          } catch {
            // Sin Web Notification en este momento: nada que hacer.
          }
          webDepartTimer = null;
        }, input.departAtMs - now);
        scheduled.push('bus');
      }
    } catch {
      clearWebTimers();
      scheduled.length = 0;
    }
  }

  if (scheduled.length === 0) {
    return {
      ok: false,
      reason: 'error',
      message:
        'No se pudo programar el aviso en este dispositivo. El conteo en vivo sigue dentro de la app.',
    };
  }

  const channel: MiniBoardAlertChannel = nativeGranted ? 'nativo' : 'web';
  saveSchedule({
    routeCode: input.routeCode,
    destinationName: input.destinationName,
    leaveAtMs: input.leaveAtMs,
    departAtMs: input.departAtMs,
    walkMinutes: input.walkMinutes,
    channel,
    scheduledAtMs: now,
  });

  const both = scheduled.includes('salir') && scheduled.includes('bus');
  return {
    ok: true,
    channel,
    scheduled,
    message:
      channel === 'nativo'
        ? both
          ? 'Aviso programado en el teléfono: te avisará al salir y cuando salga el bus, aunque la app esté en segundo plano.'
          : 'Aviso programado en el teléfono (solo el que faltaba por llegar).'
        : both
          ? 'Aviso programado en esta pestaña: sonará solo mientras D\' UNA siga abierta en el navegador.'
          : 'Aviso programado en esta pestaña (solo el que faltaba por llegar). Sonará solo mientras D\' UNA siga abierta.',
  };
}

/**
 * Cancela los dos avisos de esta función (IDs 9100 y 9101) y borra el
 * guardado. No toca ningún otro aviso (Modo GO usa 9001, etc.).
 */
export async function cancelDepartureAlerts(): Promise<void> {
  clearWebTimers();
  clearSavedSchedule();
  try {
    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.cancel({
        notifications: [
          { id: MINIBOARD_ALERT_LEAVE_ID },
          { id: MINIBOARD_ALERT_DEPART_ID },
        ],
      });
    }
  } catch {
    // Sin canal nativo: los temporizadores web ya se limpiaron arriba.
  }
}

/**
 * Tras un recargo, rearma los temporizadores web de un aviso que siga
 * vigente (en nativo no hace falta: el sistema ya lo tiene). Devuelve
 * el aviso vigente o null si no había ninguno.
 */
export function restoreScheduledAlerts(): MiniBoardAlertSchedule | null {
  const saved = loadScheduledAlerts();
  if (!saved) return null;
  if (saved.channel !== 'web') return saved;
  const now = Date.now();
  try {
    if (saved.leaveAtMs > now && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        webLeaveTimer = setTimeout(() => {
          try {
            const n = new Notification(leaveTitle(), {
              body: leaveBody(saved),
              icon: '/icon-192.png',
              tag: 'duna-miniboard-salir',
              requireInteraction: true,
              lang: 'es',
            });
            n.onclick = () => {
              window.focus();
              n.close();
            };
          } catch {
            // ignore
          }
          webLeaveTimer = null;
        }, saved.leaveAtMs - now);
      }
    }
    if (saved.departAtMs > now && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        webDepartTimer = setTimeout(() => {
          try {
            const n = new Notification(departTitle(), {
              body: departBody(saved),
              icon: '/icon-192.png',
              tag: 'duna-miniboard-bus',
              requireInteraction: true,
              lang: 'es',
            });
            n.onclick = () => {
              window.focus();
              n.close();
            };
          } catch {
            // ignore
          }
          webDepartTimer = null;
        }, saved.departAtMs - now);
      }
    }
  } catch {
    clearWebTimers();
  }
  return saved;
}
