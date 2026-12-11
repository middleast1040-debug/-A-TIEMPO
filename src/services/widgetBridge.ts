import { Capacitor, registerPlugin } from '@capacitor/core';
import { systemColorForKind } from './gtfsCatalogService';
import { busKindForRoute } from '../utils/busColor';
import type { Route } from '../types/transit';

/**
 * Puente app → widget Android estilo tablero (muestra 10, 2026-12-08).
 * Plugin nativo propio (DunaWidgetPlugin.java): guarda la próxima
 * salida en SharedPreferences y redibuja el widget. En web no hace
 * nada. Android actualiza widgets periódicamente como máximo cada
 * 30 min; el widget se refresca al instante cuando la app calcula
 * una salida y muestra minutos + hora exacta (sin segundero continuo).
 */
interface DunaWidgetPlugin {
  updateNextDeparture(options: {
    routeCode: string;
    destination: string;
    originStop: string;
    chipColor: string;
    live: boolean;
    departAtMs: number;
    nextDepartAtMs?: number;
  }): Promise<void>;
}

const DunaWidget = registerPlugin<DunaWidgetPlugin>('DunaWidget');

export interface WidgetDeparture {
  route: Route;
  destination: string;
  originStop: string;
  /** true solo con vehículo real confirmado (liveSource 'en_vivo'). */
  live: boolean;
  departAtMs: number;
  nextDepartAtMs?: number;
}

export async function updateHomeWidget(dep: WidgetDeparture): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const color = systemColorForKind(busKindForRoute(dep.route));
  try {
    await DunaWidget.updateNextDeparture({
      routeCode: dep.route.code,
      destination: dep.destination,
      originStop: dep.originStop,
      // El widget tiene chip naranja para complementario/dual.
      chipColor: color === 'amarillo' ? 'naranja' : color,
      live: dep.live,
      departAtMs: dep.departAtMs,
      nextDepartAtMs: dep.nextDepartAtMs,
    });
  } catch {
    // Sin widget instalado o plugin ausente: la app sigue igual.
  }
}
