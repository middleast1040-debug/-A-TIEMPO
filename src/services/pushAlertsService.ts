/**
 * D' UNA — Push / alertas (Fase 2: cliente nativo conectado, envío pendiente).
 *
 * Estado real, verificado en el código:
 * - Android nativo: proyecto Firebase existe (google-services.json en
 *   android/app/, paquete com.duna.app) y el plugin google-services se
 *   aplica en la compilación. El registro FCM usa
 *   @capacitor/push-notifications y guarda el token SOLO en este teléfono
 *   (localStorage). Nada sale del teléfono hasta que exista un servidor.
 * - Web: NO hay app Web registrada en la consola de Firebase, así que
 *   no hay VITE_FIREBASE_APP_ID y el push web sigue sin configurar.
 * - Envío: NADIE envía push hoy. Publicar avisos de línea ("tu bus llega
 *   en 5 min") necesita un servidor (Firebase Functions o equivalente)
 *   que use la Admin SDK con una cuenta de servicio. Ese es el paso
 *   posterior y no se inventa aquí.
 *
 * Las notificaciones locales de `src/utils/notifications.ts` (API
 * Notification del navegador y LocalNotifications en nativo) siguen
 * intactas como respaldo: son las que avisan hoy sin ningún servidor.
 */

import { Capacitor } from '@capacitor/core';
import {
  PushNotifications,
  type ActionPerformed,
  type PushNotificationSchema,
  type RegistrationError,
  type Token,
} from '@capacitor/push-notifications';

export interface PushSetupResult {
  configured: boolean;
  /** Paso que falta, para mostrar en ajustes o en el resumen de Fase 2. */
  missingStep: string;
}

export interface StoredPushNotification {
  title?: string;
  body?: string;
  receivedAtMs: number;
  data?: Record<string, unknown>;
}

export type PushPermissionState = 'granted' | 'denied' | 'default';

/** Token FCM guardado solo en este teléfono. */
const FCM_TOKEN_KEY = 'duna_fcm_token_v1';
/** Marca de permiso denegado en nativo, para no volver a preguntar. */
const FCM_DENIED_KEY = 'duna_fcm_denied_v1';
/** Último push recibido en primer plano, para mostrarlo en la app. */
const FCM_LAST_PUSH_KEY = 'duna_fcm_last_push_v1';

function readEnv(): Record<string, string | undefined> {
  try {
    return (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
  } catch {
    return {};
  }
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Sin almacenamiento local: el token no se guarda. */
  }
}

function removeStored(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* noop */
  }
}

/** Token FCM guardado localmente, o null si este teléfono aún no se registró. */
export function getStoredFcmToken(): string | null {
  return readStored(FCM_TOKEN_KEY);
}

/** Borra el token guardado (al cerrar sesión o restablecer avisos). */
export function clearFcmToken(): void {
  removeStored(FCM_TOKEN_KEY);
  removeStored(FCM_DENIED_KEY);
}

/** Último push recibido con la app abierta, o null si no ha llegado ninguno. */
export function getLastPushNotification(): StoredPushNotification | null {
  const raw = readStored(FCM_LAST_PUSH_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredPushNotification;
  } catch {
    return null;
  }
}

/** ¿Hay config web de Firebase? Exige también el app id web (aún no existe). */
function hasWebFirebaseConfig(): boolean {
  const env = readEnv();
  return Boolean(
    env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID,
  );
}

/**
 * ¿Hay un canal push real? Token nativo guardado, o config web completa.
 * En la vista previa web es falso: no hay app Web registrada en Firebase.
 */
export function isPushConfigured(): boolean {
  return getStoredFcmToken() !== null || hasWebFirebaseConfig();
}

/** Estado del permiso push para la UI de Ajustes. */
export function getPushPermissionState(): PushPermissionState {
  if (Capacitor.isNativePlatform()) {
    if (getStoredFcmToken()) return 'granted';
    if (readStored(FCM_DENIED_KEY) === '1') return 'denied';
    return 'default';
  }
  try {
    if (typeof Notification === 'undefined') return 'default';
    const p = Notification.permission;
    return p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'default';
  } catch {
    return 'default';
  }
}

/**
 * Estado actual del push, sin pedir permisos ni tocar nada. Lo usa
 * `getLinePushStatus()` para decir si las líneas seguidas pueden avisar.
 */
export function requestPushSetup(): PushSetupResult {
  if (isPushConfigured()) {
    return { configured: true, missingStep: '' };
  }
  if (Capacitor.isNativePlatform()) {
    return {
      configured: false,
      missingStep:
        'Aún no hay token FCM en este teléfono: abre Ajustes y activa las alertas para registrar este dispositivo.',
    };
  }
  return {
    configured: false,
    missingStep:
      'Falta agregar una app Web en la consola de Firebase y configurar VITE_FIREBASE_APP_ID (la app web aún no existe).',
  };
}

let listenersReady = false;

function toStoredPush(n: PushNotificationSchema): StoredPushNotification {
  return {
    title: n.title,
    body: n.body,
    receivedAtMs: Date.now(),
    data: (n.data ?? undefined) as Record<string, unknown> | undefined,
  };
}

/**
 * Escuchas FCM, una sola vez por sesión. El token se guarda cada vez que
 * Firebase lo entrega (también cuando rota). Un push en primer plano se
 * guarda y se anuncia con el evento `duna:push-received` para que la app
 * lo muestre; un toque en un push anuncia `duna:push-action`.
 */
function ensureListeners(): void {
  if (listenersReady) return;
  listenersReady = true;
  void PushNotifications.addListener('registration', (token: Token) => {
    if (token.value) {
      writeStored(FCM_TOKEN_KEY, token.value);
      removeStored(FCM_DENIED_KEY);
    }
  });
  void PushNotifications.addListener('registrationError', (error: RegistrationError) => {
    try {
      window.dispatchEvent(
        new CustomEvent('duna:push-error', { detail: { message: error.error } }),
      );
    } catch {
      /* noop */
    }
  });
  void PushNotifications.addListener(
    'pushNotificationReceived',
    (notification: PushNotificationSchema) => {
      const stored = toStoredPush(notification);
      writeStored(FCM_LAST_PUSH_KEY, JSON.stringify(stored));
      try {
        window.dispatchEvent(new CustomEvent('duna:push-received', { detail: stored }));
      } catch {
        /* noop */
      }
    },
  );
  void PushNotifications.addListener(
    'pushNotificationActionPerformed',
    (action: ActionPerformed) => {
      const stored = toStoredPush(action.notification);
      try {
        window.dispatchEvent(
          new CustomEvent('duna:push-action', {
            detail: { ...stored, actionId: action.actionId },
          }),
        );
      } catch {
        /* noop */
      }
    },
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** Espera a que el listener de registro guarde el token (máx. timeoutMs). */
async function waitForStoredToken(timeoutMs: number): Promise<string | null> {
  const started = Date.now();
  for (;;) {
    const token = getStoredFcmToken();
    if (token) return token;
    if (Date.now() - started > timeoutMs) return null;
    await sleep(250);
  }
}

/**
 * Registra este teléfono en FCM y guarda el token localmente.
 * Solo hace algo en Android nativo y solo cuando el usuario lo pide
 * (botón "Activar" en Ajustes): nunca pregunta al arrancar la app.
 * En web devuelve el paso que falta (app Web de Firebase sin crear).
 * No envía nada a ningún servidor: el envío es un paso posterior.
 */
export async function registerForPush(): Promise<PushSetupResult> {
  const existing = getStoredFcmToken();
  if (existing) {
    return { configured: true, missingStep: '' };
  }
  if (!Capacitor.isNativePlatform()) {
    return {
      configured: false,
      missingStep:
        'El registro push web necesita una app Web en la consola de Firebase (aún no creada). En este teléfono Android sí se puede registrar.',
    };
  }
  try {
    ensureListeners();
    const check = await PushNotifications.checkPermissions();
    if (check.receive === 'denied') {
      writeStored(FCM_DENIED_KEY, '1');
      return {
        configured: false,
        missingStep:
          'Permiso de notificaciones denegado en este teléfono. Actívalo en Ajustes del sistema > D\' UNA > Notificaciones.',
      };
    }
    if (check.receive === 'prompt') {
      const asked = await PushNotifications.requestPermissions();
      if (asked.receive !== 'granted') {
        writeStored(FCM_DENIED_KEY, '1');
        return {
          configured: false,
          missingStep: 'Sin permiso de notificaciones no se puede registrar este teléfono para avisos.',
        };
      }
    }
    await PushNotifications.register();
    const token = await waitForStoredToken(15000);
    if (!token) {
      return {
        configured: false,
        missingStep:
          'Firebase no devolvió el token a tiempo. Revisa la conexión e inténtalo de nuevo.',
      };
    }
    return { configured: true, missingStep: '' };
  } catch {
    return {
      configured: false,
      missingStep: 'No se pudo registrar este teléfono para avisos push. Inténtalo de nuevo.',
    };
  }
}
