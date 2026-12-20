/**
 * Modo Asistente (Jose, 2026-12-20): opción personalizada, apagada
 * por defecto. Solo si la persona la activa en Ajustes, Rutas abre
 * con una tarjeta que le habla claro y anticipa su compromiso.
 * Todo queda en el teléfono: sin cuenta y sin servidor.
 */
export const ASSISTANT_MODE_KEY = 'duna_modo_asistente_v1';
export const ASSISTANT_COMMITMENT_KEY = 'duna_asistente_compromiso_v1';

export interface AssistantCommitment {
  label: string;
  /** Hora de llegada "HH:MM" en hora de Bogotá. */
  time: string;
  /** Duración aprox. del viaje en minutos, puesta por la persona. */
  durationMinutes?: number;
}

export function loadAssistantMode(): boolean {
  try {
    return localStorage.getItem(ASSISTANT_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAssistantMode(enabled: boolean): void {
  try {
    localStorage.setItem(ASSISTANT_MODE_KEY, enabled ? '1' : '0');
  } catch {
    /* solo sesión */
  }
}

export function loadAssistantCommitment(): AssistantCommitment | null {
  try {
    const raw = localStorage.getItem(ASSISTANT_COMMITMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AssistantCommitment>;
    if (typeof parsed.label === 'string' && typeof parsed.time === 'string' && /^\d{2}:\d{2}$/.test(parsed.time)) {
      return { label: parsed.label, time: parsed.time, durationMinutes: typeof parsed.durationMinutes === 'number' ? parsed.durationMinutes : undefined };
    }
  } catch {
    /* sin compromiso guardado */
  }
  return null;
}

export function saveAssistantCommitment(commitment: AssistantCommitment | null): void {
  try {
    if (commitment) localStorage.setItem(ASSISTANT_COMMITMENT_KEY, JSON.stringify(commitment));
    else localStorage.removeItem(ASSISTANT_COMMITMENT_KEY);
  } catch {
    /* solo sesión */
  }
}
