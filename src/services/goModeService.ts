/**
 * D' UNA — Modo GO: "avísame cuando tenga que bajar".
 *
 * Motor del viaje activo. NO toca la identidad ni ningún archivo
 * existente: solo orquesta utilidades que ya existen:
 *   - GPS: @capacitor/geolocation en nativo, navigator.geolocation en web.
 *   - Paradas oficiales: public/data/bogota-stops.json vía
 *     officialStopsService (nombre y código tal como los muestra el GTFS).
 *   - Voz: textToSpeech (solo si la opción duna_a11y_voice_announcements
 *     está activa; por defecto apagada).
 *   - Vibración: vibrateForAlert (respeta el interruptor de Ajustes).
 *   - Notificaciones: sendProximityArrivalNotification (web) para el
 *     aviso de 2 paradas; LocalNotifications de Capacitor (nativo) para
 *     "¡Baja aquí!", con fallback a Web Notification en web.
 *
 * HONESTIDAD (regla del proyecto):
 * - "1 parada antes" NO se deduce del orden de paradas de la ruta:
 *   la app no tiene stop_times del GTFS. Se aproxima por DISTANCIA
 *   (a menos de 900 m del destino, o al pasar junto a la parada
 *   anterior) y el texto lo dice ("a menos de 900 m", nunca "parada
 *   oficial anterior verificada").
 * - El aviso de "2 paradas" también es por distancia (~1.800 m).
 * - Sin GPS o sin datos en vivo, el modo GO sigue con horario
 *   estimado y lo dice en pantalla: "estimado, sin GPS en vivo".
 * - En segundo plano el seguimiento depende del sistema operativo:
 *   si el sistema pausa la app, el aviso puede llegar tarde. El
 *   panel lo avisa y recomienda mantener D' UNA abierta.
 * - Nada de esto se puede probar en la VM: el GPS en movimiento,
 *   las notificaciones en segundo plano y la voz audible necesitan
 *   un teléfono real.
 */

import { Geolocation } from '@capacitor/geolocation';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import { calculateHaversineDistanceMeters } from '../utils/gpsTransitLocator';
import {
  loadOfficialStops,
  findNearestOfficialStop,
  type OfficialStop,
} from './officialStopsService';
import { speakDepartureAnnouncement, stopSpeech } from '../utils/textToSpeech';
import {
  sendProximityArrivalNotification,
  requestNotificationPermission,
} from '../utils/notifications';
import {
  isVoiceAnnouncementsEnabled,
  isAlertVibrationEnabled,
  vibrateForAlert,
  ALERT_VIBRATION_PATTERN,
} from '../utils/a11ySettings';

/** Clave de persistencia del viaje activo (sobrevive a un recargo). */
export const GO_STORAGE_KEY = 'duna_go_v1';

/** A menos de 150 m del destino: llegaste, "¡Baja aquí!". */
export const GO_ARRIVAL_RADIUS_M = 150;
/** A menos de 900 m del destino: "Tu parada es la siguiente". */
export const GO_NEXT_STOP_RADIUS_M = 900;
/** A menos de ~1.800 m: aviso de 2 paradas (aproximación por distancia). */
export const GO_TWO_STOPS_RADIUS_M = 1800;
/** Al pasar a menos de 200 m de la parada anterior: también es "la siguiente". */
export const GO_PREVIOUS_STOP_RADIUS_M = 200;

export type GoPhase = 'inactivo' | 'en_camino' | 'proximo_descenso' | 'llego';

/** Parada de referencia: nombre oficial del GTFS + coordenadas. */
export interface GoStopRef {
  /** Código oficial del paradero (stop_code), si se conoce. */
  code?: string;
  /** Nombre oficial tal como lo muestra el GTFS / el bus. */
  name: string;
  lat: number;
  lon: number;
}

export interface GoTripConfig {
  /** Código de la ruta, p. ej. "H27". Solo el código, sin consorcio. */
  routeCode: string;
  /** Parada donde hay que bajar. */
  destination: GoStopRef;
  /**
   * Parada anterior a la destino en el recorrido (si el usuario la
   * conoce). Opcional: sin ella, "la siguiente" se decide solo por
   * distancia al destino.
   */
  previousStop?: GoStopRef;
  /** Parada de origen (para el mensaje de salida), si se conoce. */
  originName?: string;
  /**
   * Minutos estimados hasta que salga el bus (lo pone el usuario o
   * el tablero; es un ESTIMADO, nunca en vivo). Si no se da, el
   * mensaje previo a abordar es genérico.
   */
  leaveInMinutes?: number;
  cityId?: string;
}

export interface GoPosition {
  lat: number;
  lon: number;
  accuracyM?: number;
  atMs: number;
}

export interface GoState {
  phase: GoPhase;
  trip: GoTripConfig | null;
  /** Última posición GPS; null si aún no hay GPS. */
  position: GoPosition | null;
  /** true solo cuando hay posiciones GPS frescas llegando. */
  gpsLive: boolean;
  /** Motivo por el que no hay GPS en vivo (permiso, sin soporte...). */
  gpsError?: string;
  distanceToDestinationM: number | null;
  distanceToPreviousStopM: number | null;
  /** Parada oficial más cercana a la posición actual (GTFS). */
  nearestStopName: string | null;
  nearestStopDistanceM: number | null;
  /** Minutos estimados que faltan para salir (cuenta atrás, si se dio). */
  leaveInMinutes: number | null;
  startedAtMs: number | null;
  /** true cuando el usuario confirma que ya está dentro del bus. */
  boarded: boolean;
  /** El aviso de 2 paradas ya se disparó en este viaje. */
  twoStopsWarned: boolean;
  lastPhaseChangeMs: number | null;
  /** ¿Se pudo pedir/obtener permiso de notificaciones? */
  notificationsGranted: boolean;
}

export type GoStateListener = (state: GoState) => void;

interface PersistedGoTrip {
  trip: GoTripConfig;
  startedAtMs: number;
  boarded: boolean;
  phase: GoPhase;
}

/** Mensajes exactos de cada fase (los que ve y oye el usuario). */
export function getPhaseMessage(
  phase: GoPhase,
  opts: {
    destinationName?: string;
    routeCode?: string;
    distanceM?: number | null;
    leaveInMinutes?: number | null;
  } = {},
): string {
  switch (phase) {
    case 'inactivo':
      return 'Modo GO apagado';
    case 'en_camino': {
      if (opts.leaveInMinutes != null && opts.leaveInMinutes > 0) {
        return `Sal en ${opts.leaveInMinutes} min`;
      }
      if (opts.distanceM != null) {
        return `En camino a ${opts.destinationName ?? 'tu destino'} · ${formatDistanceM(opts.distanceM)}`;
      }
      return `En camino a ${opts.destinationName ?? 'tu destino'}`;
    }
    case 'proximo_descenso':
      return 'Tu parada es la siguiente';
    case 'llego':
      return '¡Baja aquí!';
    default:
      return '';
  }
}

/** "350 m" / "1,2 km" (coma decimal, es-CO). */
export function formatDistanceM(meters: number | null | undefined): string {
  if (meters == null || Number.isNaN(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km`;
}

/**
 * Fase que corresponde a una posición, sin efectos secundarios.
 * Regla: llegada (150 m) > parada anterior (200 m) o cercanía
 * (900 m) > en camino. Sin posición no hay fase de proximidad.
 */
export function derivePhaseFromPosition(
  position: GoPosition | null,
  trip: GoTripConfig,
  nearestStop: OfficialStop | null,
  nearestStopDistanceM: number | null,
): GoPhase {
  if (!position) return 'en_camino';
  const distDest = calculateHaversineDistanceMeters(
    position.lat,
    position.lon,
    trip.destination.lat,
    trip.destination.lon,
  );
  if (distDest <= GO_ARRIVAL_RADIUS_M) return 'llego';
  if (trip.previousStop) {
    const distPrev = calculateHaversineDistanceMeters(
      position.lat,
      position.lon,
      trip.previousStop.lat,
      trip.previousStop.lon,
    );
    if (distPrev <= GO_PREVIOUS_STOP_RADIUS_M) return 'proximo_descenso';
  }
  // Pasar junto a cualquier parada oficial cercana mientras nos
  // acercamos al destino también es señal de "la siguiente".
  if (
    nearestStop &&
    nearestStopDistanceM != null &&
    nearestStopDistanceM <= GO_PREVIOUS_STOP_RADIUS_M &&
    nearestStop.code !== trip.destination.code &&
    distDest <= GO_TWO_STOPS_RADIUS_M
  ) {
    return 'proximo_descenso';
  }
  if (distDest <= GO_NEXT_STOP_RADIUS_M) return 'proximo_descenso';
  return 'en_camino';
}

/** Guarda el viaje activo para sobrevivir a un recargo. */
export function savePersistedTrip(state: GoState): void {
  if (!state.trip || !state.startedAtMs) return;
  try {
    const data: PersistedGoTrip = {
      trip: state.trip,
      startedAtMs: state.startedAtMs,
      boarded: state.boarded,
      phase: state.phase,
    };
    localStorage.setItem(GO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Sin almacenamiento: el viaje sigue en esta sesión.
  }
}

/** Lee el viaje guardado, o null si no hay ninguno. */
export function loadPersistedTrip(): PersistedGoTrip | null {
  try {
    const raw = localStorage.getItem(GO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedGoTrip;
    if (!parsed?.trip?.destination?.name || !parsed?.trip?.routeCode) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPersistedTrip(): void {
  try {
    localStorage.removeItem(GO_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function initialState(): GoState {
  return {
    phase: 'inactivo',
    trip: null,
    position: null,
    gpsLive: false,
    gpsError: undefined,
    distanceToDestinationM: null,
    distanceToPreviousStopM: null,
    nearestStopName: null,
    nearestStopDistanceM: null,
    leaveInMinutes: null,
    startedAtMs: null,
    boarded: false,
    twoStopsWarned: false,
    lastPhaseChangeMs: null,
    notificationsGranted: false,
  };
}

/**
 * Motor del Modo GO. Una instancia por panel; el panel se suscribe
 * con `subscribe` y reacciona a cada cambio de estado.
 */
export class GoModeEngine {
  private state: GoState = initialState();
  private listeners = new Set<GoStateListener>();
  private capacitorWatchId: string | null = null;
  private browserWatchId: number | null = null;
  private leaveCountdownTimer: ReturnType<typeof setInterval> | null = null;
  private stopsLoaded = false;

  getState(): GoState {
    return this.state;
  }

  subscribe(listener: GoStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot = { ...this.state };
    this.listeners.forEach((l) => l(snapshot));
  }

  private setState(patch: Partial<GoState>): void {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  /** Inicia (o reanuda) un viaje. Pide permiso de notificaciones sin bloquear. */
  async startTrip(config: GoTripConfig, opts?: { boarded?: boolean }): Promise<GoState> {
    this.stopWatch();
    const startedAtMs = Date.now();
    this.state = {
      ...initialState(),
      phase: 'en_camino',
      trip: config,
      startedAtMs,
      boarded: opts?.boarded ?? false,
      leaveInMinutes:
        config.leaveInMinutes != null && config.leaveInMinutes > 0
          ? config.leaveInMinutes
          : null,
      lastPhaseChangeMs: startedAtMs,
    };
    savePersistedTrip(this.state);

    // Permiso de notificaciones (web y nativo), sin bloquear el inicio.
    void this.requestAlertPermissions();
    // Precarga de paradas oficiales para el "parada más cercana".
    void this.ensureStopsLoaded();
    // Cuenta atrás de "Sal en X min" (si el usuario dio minutos).
    this.startLeaveCountdown();
    // GPS: nativo primero, web como fallback.
    await this.startWatch();
    this.emit();
    return this.getState();
  }

  /** Reanuda el viaje guardado en localStorage tras un recargo. */
  async resumePersistedTrip(): Promise<GoState | null> {
    const saved = loadPersistedTrip();
    if (!saved) return null;
    if (saved.phase === 'llego') {
      // El viaje ya terminó antes del recargo: no se reanuda.
      clearPersistedTrip();
      return null;
    }
    return this.startTrip(saved.trip, { boarded: saved.boarded });
  }

  /** El usuario confirma que ya está dentro del bus. */
  markBoarded(): void {
    if (!this.state.trip) return;
    this.setState({ boarded: true });
    savePersistedTrip(this.getState());
  }

  /** Termina el viaje: para GPS, voz y cuenta atrás; borra el guardado. */
  endTrip(): GoState {
    this.stopWatch();
    this.stopLeaveCountdown();
    try {
      stopSpeech();
    } catch {
      // ignore
    }
    clearPersistedTrip();
    this.state = initialState();
    this.emit();
    return this.getState();
  }

  /** Para uso en pruebas/VM: alimenta una posición falsa sin GPS real. */
  async feedPositionForTest(lat: number, lon: number): Promise<void> {
    await this.handlePosition({ lat, lon, atMs: Date.now() });
  }

  // ---- Permisos y carga perezosa -------------------------------------

  private async requestAlertPermissions(): Promise<void> {
    let granted = false;
    try {
      if (Capacitor.isNativePlatform()) {
        await LocalNotifications.requestPermissions();
        granted = true;
      }
    } catch {
      granted = false;
    }
    try {
      const web = await requestNotificationPermission();
      if (web === 'granted') granted = true;
    } catch {
      // Sin Web Notification API: queda el canal nativo o nada.
    }
    this.setState({ notificationsGranted: granted });
  }

  private async ensureStopsLoaded(): Promise<void> {
    if (this.stopsLoaded) return;
    try {
      await loadOfficialStops();
      this.stopsLoaded = true;
    } catch {
      // Sin paradas oficiales: la distancia al destino sigue
      // funcionando (viene de la parada elegida); solo falta el
      // "parada más cercana".
    }
  }

  // ---- GPS ------------------------------------------------------------

  private async startWatch(): Promise<void> {
    // Nativo (teléfono real): plugin de Capacitor.
    if (Capacitor.isNativePlatform()) {
      try {
        const id = await Geolocation.watchPosition(
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
          (position, err) => {
            if (err) {
              this.setState({
                gpsLive: false,
                gpsError: 'No se pudo leer el GPS. Revisa el permiso de ubicación.',
              });
              return;
            }
            if (!position) return;
            void this.handlePosition({
              lat: position.coords.latitude,
              lon: position.coords.longitude,
              accuracyM: position.coords.accuracy ?? undefined,
              atMs: position.timestamp ?? Date.now(),
            });
          },
        );
        this.capacitorWatchId = id;
        return;
      } catch {
        // Cae al fallback web.
      }
    }

    // Web (navegador / VM): navigator.geolocation. En la VM no hay
    // GPS real: el error queda registrado y el modo sigue estimado.
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      try {
        const id = navigator.geolocation.watchPosition(
          (pos) => {
            void this.handlePosition({
              lat: pos.coords.latitude,
              lon: pos.coords.longitude,
              accuracyM: pos.coords.accuracy ?? undefined,
              atMs: pos.timestamp ?? Date.now(),
            });
          },
          (err) => {
            this.setState({
              gpsLive: false,
              gpsError:
                err.code === err.PERMISSION_DENIED
                  ? 'Permiso de ubicación denegado. Actívalo para el aviso en vivo; mientras tanto el modo GO es estimado.'
                  : 'Sin GPS en vivo. El modo GO sigue con horario estimado.',
            });
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
        );
        this.browserWatchId = id;
        return;
      } catch {
        // Sin geolocalización: modo estimado.
      }
    }

    this.setState({
      gpsLive: false,
      gpsError:
        'Este dispositivo no tiene GPS disponible. El modo GO sigue con horario estimado.',
    });
  }

  private stopWatch(): void {
    if (this.capacitorWatchId !== null) {
      const id = this.capacitorWatchId;
      this.capacitorWatchId = null;
      void Geolocation.clearWatch({ id }).catch(() => undefined);
    }
    if (this.browserWatchId !== null) {
      try {
        navigator.geolocation.clearWatch(this.browserWatchId);
      } catch {
        // ignore
      }
      this.browserWatchId = null;
    }
  }

  private startLeaveCountdown(): void {
    this.stopLeaveCountdown();
    if (this.state.leaveInMinutes == null) return;
    this.leaveCountdownTimer = setInterval(() => {
      const { startedAtMs, trip } = this.state;
      if (!startedAtMs || !trip?.leaveInMinutes) {
        this.stopLeaveCountdown();
        return;
      }
      const elapsedMin = (Date.now() - startedAtMs) / 60000;
      const remaining = Math.max(0, Math.ceil(trip.leaveInMinutes - elapsedMin));
      if (remaining !== this.state.leaveInMinutes) {
        this.setState({ leaveInMinutes: remaining });
      }
      if (remaining <= 0) this.stopLeaveCountdown();
    }, 15000);
  }

  private stopLeaveCountdown(): void {
    if (this.leaveCountdownTimer !== null) {
      clearInterval(this.leaveCountdownTimer);
      this.leaveCountdownTimer = null;
    }
  }

  // ---- Posiciones y cambios de fase -----------------------------------

  private async handlePosition(position: GoPosition): Promise<void> {
    const { trip } = this.state;
    if (!trip) return;

    const distanceToDestinationM = calculateHaversineDistanceMeters(
      position.lat,
      position.lon,
      trip.destination.lat,
      trip.destination.lon,
    );
    const distanceToPreviousStopM = trip.previousStop
      ? calculateHaversineDistanceMeters(
          position.lat,
          position.lon,
          trip.previousStop.lat,
          trip.previousStop.lon,
        )
      : null;

    let nearestStop: OfficialStop | null = null;
    let nearestStopDistanceM: number | null = null;
    try {
      const nearest = await findNearestOfficialStop(position.lat, position.lon);
      if (nearest) {
        nearestStop = nearest;
        nearestStopDistanceM = nearest.distanceM;
      }
    } catch {
      // Sin paradas oficiales: se sigue con la distancia al destino.
    }

    const nextPhase = derivePhaseFromPosition(
      position,
      trip,
      nearestStop,
      nearestStopDistanceM,
    );
    const prevPhase = this.state.phase;

    this.setState({
      position,
      gpsLive: true,
      gpsError: undefined,
      distanceToDestinationM,
      distanceToPreviousStopM,
      nearestStopName: nearestStop?.name ?? null,
      nearestStopDistanceM,
    });

    // Aviso de 2 paradas (por distancia, ~1.800 m): una sola vez.
    if (
      !this.state.twoStopsWarned &&
      prevPhase === 'en_camino' &&
      distanceToDestinationM <= GO_TWO_STOPS_RADIUS_M &&
      distanceToDestinationM > GO_NEXT_STOP_RADIUS_M
    ) {
      this.setState({ twoStopsWarned: true });
      sendProximityArrivalNotification(trip.routeCode, trip.destination.name, 2);
      this.alert('warning');
      void this.announce(
        `Faltan dos paradas para ${trip.destination.name}. Prepárate para bajar.`,
      );
    }

    if (nextPhase !== prevPhase) {
      this.setState({ phase: nextPhase, lastPhaseChangeMs: Date.now() });
      savePersistedTrip(this.getState());
      await this.onPhaseChange(nextPhase);
    }
  }

  /** Vibración + voz + notificación propias de cada cambio de fase. */
  private async onPhaseChange(phase: GoPhase): Promise<void> {
    const { trip } = this.state;
    if (!trip) return;

    if (phase === 'proximo_descenso') {
      this.alert('warning');
      await this.announce(
        `Tu parada es la siguiente: ${trip.destination.name}. Prepárate para bajar.`,
      );
      return;
    }

    if (phase === 'llego') {
      this.alert('final');
      await this.announce(`¡Baja aquí! Llegaste a ${trip.destination.name}.`);
      await this.notifyGetOff(trip);
      // Al llegar, el viaje termina solo: se para el GPS pero se
      // deja la fase "llego" en pantalla hasta que el usuario cierre.
      this.stopWatch();
      this.stopLeaveCountdown();
      clearPersistedTrip();
    }
  }

  /** Vibración de alerta (respeta el interruptor de Ajustes). */
  private alert(kind: 'warning' | 'final'): void {
    if (!isAlertVibrationEnabled()) return;
    try {
      if (kind === 'final') {
        vibrateForAlert(ALERT_VIBRATION_PATTERN);
      } else {
        vibrateForAlert([200, 100, 200]);
      }
    } catch {
      // Sin vibración en este dispositivo.
    }
  }

  /** Voz en alto, solo si el usuario la activó en Ajustes. */
  private async announce(text: string): Promise<void> {
    if (!isVoiceAnnouncementsEnabled()) return;
    try {
      await speakDepartureAnnouncement(text);
    } catch {
      // Sin voz en este dispositivo.
    }
  }

  /**
   * "¡Baja aquí!" — notificación local de Capacitor en nativo;
   * Web Notification en web. Si no hay permiso, la alerta sigue
   * visible en pantalla y con vibración: nunca es solo notificación.
   */
  private async notifyGetOff(trip: GoTripConfig): Promise<void> {
    const title = '¡Baja aquí! · D\' UNA';
    const body = `Llegaste a ${trip.destination.name} (ruta ${trip.routeCode}).`;
    if (Capacitor.isNativePlatform()) {
      try {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: 9001,
              title,
              body,
              schedule: { at: new Date(Date.now() + 1000) },
              sound: 'default',
              smallIcon: 'ic_launcher',
            },
          ],
        });
        return;
      } catch {
        // Cae al fallback web.
      }
    }
    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'granted') {
          const n = new Notification(title, {
            body,
            icon: '/icon-192.png',
            tag: 'duna-go-llego',
            requireInteraction: true,
            lang: 'es',
          });
          n.onclick = () => {
            window.focus();
            n.close();
          };
        }
      }
    } catch {
      // Sin notificaciones: la pantalla y la vibración ya avisaron.
    }
  }
}

/** Instancia compartida (un solo viaje activo a la vez en toda la app). */
export const goMode = new GoModeEngine();
