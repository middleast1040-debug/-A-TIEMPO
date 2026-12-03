/**
 * Accesibilidad real de D' UNA (Ajustes → Accesibilidad).
 *
 * Cinco interruptores que funcionan de verdad, no solo de adorno:
 *   - Tamaño de texto (Mediana / Grande / Más grande) → clases
 *     `a11y-text-grande` o `a11y-text-mas-grande` en <html>
 *   - Alto contraste    → clase `a11y-high-contrast` en <html>
 *   - Reducir animaciones → clase `a11y-reduce-motion` en <html>
 *   - Alertas con vibración → guarda de comportamiento (no es visual:
 *     se consulta antes de vibrar; ver `vibrateForAlert`).
 *   - Lectura en voz alta → guarda de comportamiento: cuando el
 *     tablero llega a YA, la app anuncia la salida en voz alta
 *     (Web Speech API, ver `src/utils/textToSpeech.ts` y el efecto
 *     en `FlapBoard.tsx`). Por defecto APAGADA.
 *
 * Cada opción persiste en localStorage con prefijo `duna_a11y_` y se
 * reaplica al arrancar (App.tsx la lee antes del primer render y la
 * aplica con `applyA11ySettings`). Al recargar, las opciones siguen
 * activas porque las clases se ponen en <html> desde el estado inicial.
 *
 * HISTORIA: la voz en alto se rescató del modal viejo "Modo Apoyo &
 * Accesibilidad" (AccessibilitySupportModal.tsx, eliminado el
 * 2026-11-22): era lo único útil que la sección nueva no tenía. El
 * resto del modal se descartó — tema (duplicado), texto grande
 * (duplicado), vibración (duplicada) y la sección de apoyos, que
 * prometía algo que la app no puede otorgar y que además no hace
 * falta: D' UNA ya es 100% gratuita para todos.
 * La clave vieja `atiempo_accessibility_support_v1` ya no la lee
 * nadie y no se migra: era un interruptor sin efecto en la app.
 *
 * No se promete certificación de TalkBack / VoiceOver en ningún texto:
 * lo que se afirma es solo lo que estas clases y guardas hacen.
 */

/** Tamaño de texto: Mediana (100%), Grande (~119%) o Más grande (~131%). */
export type TextSize = 'mediana' | 'grande' | 'mas-grande';

export interface A11ySettings {
  /** Tamaño de texto: sube el tamaño base de la fuente de la app. */
  textSize: TextSize;
  /** Alto contraste: textos y bordes con más contraste, día y noche. */
  highContrast: boolean;
  /** Reducir animaciones: apaga o acorta solapas, transiciones y giros. */
  reduceMotion: boolean;
  /**
   * Alertas con vibración: cuando hay una alerta, vibra el teléfono.
   * Por defecto ACTIVADA (la app ya vibraba en las alertas); el
   * interruptor permite apagarla. Nunca es el único canal de alerta:
   * la alerta siempre se ve en pantalla (el tablero pasa a YA).
   */
  alertVibration: boolean;
  /**
   * Lectura en voz alta: cuando el tablero llega a YA, la app anuncia
   * la salida en voz alta ("Sal ya. Tu bus H27 hacia Portal Tunal sale
   * ahora."). Rescatada del modal viejo (2026-11-22). Por defecto
   * APAGADA: la voz solo suena si el usuario la activa. No es una
   * clase en <html>: es una guarda de comportamiento (ver
   * `isVoiceAnnouncementsEnabled` y el efecto en `FlapBoard.tsx`).
   */
  voiceAnnouncements: boolean;
}

export const A11Y_KEYS = {
  textSize: 'duna_a11y_text_size',
  highContrast: 'duna_a11y_high_contrast',
  reduceMotion: 'duna_a11y_reduce_motion',
  alertVibration: 'duna_a11y_alert_vibration',
  voiceAnnouncements: 'duna_a11y_voice_announcements',
} as const;

/** Clave vieja del interruptor "Texto más grande" (booleano, 2026-11-22):
    solo se lee para migrar una vez (true → 'grande'). */
export const LEGACY_LARGE_TEXT_KEY = 'duna_a11y_large_text';

export const A11Y_CLASSES = {
  textGrande: 'a11y-text-grande',
  textMasGrande: 'a11y-text-mas-grande',
  highContrast: 'a11y-high-contrast',
  reduceMotion: 'a11y-reduce-motion',
} as const;

export const DEFAULT_A11Y_SETTINGS: A11ySettings = {
  textSize: 'mediana',
  highContrast: false,
  reduceMotion: false,
  alertVibration: true,
  voiceAnnouncements: false,
};

function readBool(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

function readTextSize(): TextSize {
  try {
    const raw = localStorage.getItem(A11Y_KEYS.textSize);
    if (raw === 'grande' || raw === 'mas-grande' || raw === 'mediana') return raw;
    // Migración una vez: el interruptor viejo "Texto más grande"
    // (true) equivale a 'grande'.
    if (raw === null && localStorage.getItem(LEGACY_LARGE_TEXT_KEY) === 'true') {
      return 'grande';
    }
    return DEFAULT_A11Y_SETTINGS.textSize;
  } catch {
    return DEFAULT_A11Y_SETTINGS.textSize;
  }
}

/** Lee las cinco opciones de localStorage (con sus valores por defecto). */
export function loadA11ySettings(): A11ySettings {
  return {
    textSize: readTextSize(),
    highContrast: readBool(A11Y_KEYS.highContrast, DEFAULT_A11Y_SETTINGS.highContrast),
    reduceMotion: readBool(A11Y_KEYS.reduceMotion, DEFAULT_A11Y_SETTINGS.reduceMotion),
    alertVibration: readBool(A11Y_KEYS.alertVibration, DEFAULT_A11Y_SETTINGS.alertVibration),
    voiceAnnouncements: readBool(A11Y_KEYS.voiceAnnouncements, DEFAULT_A11Y_SETTINGS.voiceAnnouncements),
  };
}

/** Guarda las cinco opciones en localStorage. */
export function saveA11ySettings(settings: A11ySettings): void {
  try {
    localStorage.setItem(A11Y_KEYS.textSize, settings.textSize);
    localStorage.setItem(A11Y_KEYS.highContrast, String(settings.highContrast));
    localStorage.setItem(A11Y_KEYS.reduceMotion, String(settings.reduceMotion));
    localStorage.setItem(A11Y_KEYS.alertVibration, String(settings.alertVibration));
    localStorage.setItem(A11Y_KEYS.voiceAnnouncements, String(settings.voiceAnnouncements));
  } catch {
    // Sin almacenamiento: las clases se aplican igual en esta sesión.
  }
}

/**
 * Aplica las opciones como clases en <html> (la raíz de la app).
 * Las reglas que hacen el trabajo están en src/index.css
 * (bloque "ACCESIBILIDAD").
 */
export function applyA11ySettings(settings: A11ySettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  // Limpieza de la clase vieja (2026-12-01): el interruptor único
  // "Texto más grande" pasó a tres tamaños.
  root.classList.remove('a11y-large-text');
  root.classList.toggle(A11Y_CLASSES.textGrande, settings.textSize === 'grande');
  root.classList.toggle(A11Y_CLASSES.textMasGrande, settings.textSize === 'mas-grande');
  root.classList.toggle(A11Y_CLASSES.highContrast, settings.highContrast);
  root.classList.toggle(A11Y_CLASSES.reduceMotion, settings.reduceMotion);
}

/** ¿Este dispositivo puede vibrar? (guarda: escritorio no vibra). */
export function isVibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && 'vibrate' in navigator;
}

/** ¿El usuario tiene activada la vibración de alertas? (por defecto sí). */
export function isAlertVibrationEnabled(): boolean {
  return readBool(A11Y_KEYS.alertVibration, DEFAULT_A11Y_SETTINGS.alertVibration);
}

/** ¿El usuario tiene activada la lectura en voz alta? (por defecto no). */
export function isVoiceAnnouncementsEnabled(): boolean {
  return readBool(A11Y_KEYS.voiceAnnouncements, DEFAULT_A11Y_SETTINGS.voiceAnnouncements);
}

/**
 * Vibra con el patrón dado SOLO si el usuario tiene activada la
 * vibración de alertas Y el dispositivo lo soporta. Devuelve true
 * si vibró, false si no (apagado o sin soporte). Es la única vía por
 * la que una alerta debe vibrar: así el interruptor de Ajustes
 * apaga de verdad todas las vibraciones de alerta.
 */
export function vibrateForAlert(pattern: number | number[]): boolean {
  if (!isAlertVibrationEnabled()) return false;
  if (!isVibrationSupported()) return false;
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

/** Patrón de alerta de salida (el mismo que usaba el haptic final). */
export const ALERT_VIBRATION_PATTERN: number[] = [350, 120, 350, 120, 600];

/** Patrón corto para el botón "Probar" de Ajustes. */
export const TEST_VIBRATION_PATTERN: number[] = [150, 80, 150];
