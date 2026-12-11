export type TransitType =
  | 'transmilenio'
  | 'sitp'
  | 'alimentador'
  | 'metro'
  | 'tranvia'
  | 'cable'
  | 'brt';

export interface Route {
  id: string;
  code: string;
  type: TransitType;
  name: string;
  origin: string;
  destination: string;
  popularStop: string;
  zone: string;
  /**
   * Frecuencia teórica en minutos. OPCIONAL: el GTFS oficial no trae
   * frecuencia por ruta, así que las rutas del catálogo completo
   * (gtfsCatalogService) lo dejan indefinido a propósito — no se
   * inventa. Los cálculos usan el genérico de 6 min (mismo fallback
   * que rankedBuses) y la UI dice "Horario estimado".
   */
  headwayMinutes?: number;
  accentColor: string;
  corridor?: string;
  cityId?: string;
  transitMinutes?: number; // estimated ride duration on vehicle
  stationsList?: string[]; // stations along line
}

export type TravelActivityState = 'inactive' | 'monitoring' | 'arrived';

export interface FavoriteDestination {
  id: string;
  routeId: string;
  /** Título que se muestra (p. ej. "H27 Portal Tunal"). */
  customTitle: string;
  /** Parada de origen desde la que se calcula la salida. */
  stopName: string;
  walkingMinutes: number;
  bufferMinutes: number;
  /**
   * Campos de compatibilidad con el alta de favoritos de App.tsx.
   * Son alias de stopName / customTitle: originStop = stopName,
   * destinationStop = parada destino, label = customTitle.
   * El código nuevo debe usar customTitle/stopName.
   */
  originStop?: string;
  destinationStop?: string;
  label?: string;
}

export type UrgencyLevel = 'safe' | 'get-ready' | 'leave-now' | 'just-missed';

export interface DepartureCalculation {
  route: Route;
  stopName: string;
  walkingMinutes: number;
  bufferMinutes: number;
  targetBusArrivalMs: number;
  nextBusArrivalMs: number;
  mustLeaveAtMs: number;
  totalSecondsRemaining: number;
  urgency: UrgencyLevel;
  /**
   * Siempre false mientras no haya GTFS-Realtime conectado: los tiempos
   * son estimaciones simuladas a partir de la frecuencia teórica.
   * No usar para afirmar "GPS en vivo".
   */
  isLiveGps?: boolean;
}

export interface SuggestedTripTimeline {
  originStop: string;
  destinationStop: string;
  walkingMinutes: number;
  bufferMinutes: number;
  waitMinutes: number;
  rideMinutes: number;
  totalDurationMinutes: number;
  departureTimeFormatted: string;
  boardTimeFormatted: string;
  arrivalTimeFormatted: string;
  route: Route;
  fare: number;
  corridor: string;
  trafficStatus: 'fluido' | 'moderado' | 'congestionado';
  weatherCondition: string;
  temperatureC: number;
  rainProbability: number;
  weatherAdvisory: string;
  activeAlerts: string[];
}

export interface ExitChecklistItem {
  id: string;
  label: string;
  sublabel: string;
  checked: boolean;
  iconName: string;
}

export interface ScheduledWeeklyRoute {
  id: string;
  routeId: string;
  routeCode: string;
  routeName: string;
  originStop: string;
  destinationStop: string;
  targetDepartureTime: string; // "HH:MM" e.g. "06:45"
  daysOfWeek: number[]; // 1 = Lunes, 2 = Martes, 3 = Miércoles, 4 = Jueves, 5 = Viernes, 6 = Sábado, 0 = Domingo
  autoReminderEnabled: boolean;
  label?: string;
  color?: string;
}

