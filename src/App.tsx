import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { Route, FavoriteDestination, ExitChecklistItem, TravelActivityState } from './types/transit';
import { INITIAL_BOGOTA_ROUTES, INITIAL_FAVORITES, INITIAL_CHECKLIST } from './data/bogotaRoutes';
import { calculateDeparture } from './utils/transitCalculator';
import { playDepartureChime } from './utils/audioAlert';
import { Header } from './components/Header';
import { RouteSelector } from './components/RouteSelector';
import { DepartureResultCard, DepartureActions } from './components/DepartureResultCard';
import { PassengerNetwork } from './components/PassengerNetwork';
import { CitiesExplorerTab } from './components/CitiesExplorerTab';
import { BogotaNewsSection } from './components/BogotaNewsSection';
import { FavoritesList } from './components/FavoritesList';
import { ChecklistDrawer } from './components/ChecklistDrawer';
import { AppSettingsModal, type DunaFunctionKey } from './components/AppSettingsModal';
import { AppFooter, SupportEntry } from './components/AppFooter';
import { LegalReaderModal } from './components/LegalReaderModal';
import { getLegalDoc, LegalDocId } from './data/legal';
import { FocusDepartureMode } from './components/FocusDepartureMode';
import { COLOMBIA_SYSTEMS, TransitCitySystem } from './data/colombiaTransit';
import { TuLlaveCard, TuLlaveTransaction } from './types/tullave';
import { getStoredCards, saveStoredCards, getStoredTransactions, saveStoredTransactions } from './utils/tullaveStorage';
import { parseBogotaWallTimeMs } from './utils/bogotaTime';
import { Emergency123Button, MultipleCardsSelector, RechargeExternalButtons, ShareBusImageButton, WagonExactChip, WeeklySpendCard } from './components/FreeIntegrations';
import { findNearestOfficialStop } from './services/officialStopsService';
import { MiTarjetaSimple } from './components/MiTarjetaSimple';
import { TullaveRechargePanel } from './components/TullaveRechargePanel';
import { QuickDestinationHub } from './components/QuickDestinationHub';
import { SelectionSummary } from './components/SelectionSummary';
import { TransferWindowWidget } from './components/TransferWindowWidget';
import { BottomNavDock } from './components/BottomNavDock';
import { RadarTacticoModal } from './components/RadarTacticoModal';
import { holidayOn } from './data/colombiaHolidays';
import { updateHomeWidget } from './services/widgetBridge';
import { TuLlaveManagerModal, TuLlaveTab } from './components/TuLlaveManagerModal';
import { LiveRoutePanel } from './components/LiveRoutePanel';
import { SeismicAlertsPanel } from './components/SeismicAlertsPanel';
import { WeatherChip } from './components/WeatherChip';
import { BusTracker } from './components/BusTracker';
import { SplashScreen } from './components/SplashScreen';
import { AppTutorialModal } from './components/AppTutorialModal';
import { SubscriptionModal } from './components/SubscriptionModal';
import { MonthlySupportCard } from './components/MonthlySupportCard';
const TransitMapLibreContainer = lazy(() =>
  import('./components/TransitMapLibreContainer').then((m) => ({ default: m.TransitMapLibreContainer })),
);
import {
  Map as MapIcon,
  ArrowLeftRight,
  CalendarClock,
  Route as RouteIcon,
  ChevronRight,
  Wallet,
  ChevronDown,
  BellRing,
  Users,
  Bell,
  Clock,
  Smartphone,
  MapPin,
  Phone,
} from 'lucide-react';
import { getLiveArrivals, LiveSource } from './services/liveTransitService';
import { parseSharedTrip, shareTripViaWhatsApp } from './utils/shareTrip';
import { loadA11ySettings, applyA11ySettings, saveA11ySettings, A11ySettings } from './utils/a11ySettings';
import { RouteCompare } from './components/RouteCompare';
import { WeeklyRouteSchedule } from './components/WeeklyRouteSchedule';
import { GTFS_STOPS } from './services/gtfsColombiaService';
import { getRouteByCode, toAppRoute } from './services/gtfsCatalogService';
import { GoModePanel } from './components/GoModePanel';
/* BRECHAS vs TransMi App 2026-11-23 (agente B): servicios cercanos
   y festivos (solo Bogotá). TransMiPass vive en Mi Tarjeta y PQR en
   Ajustes → Contacto desde la simplificación 2026-11-24. */
import { NearbyServicesPanel } from './components/NearbyServicesPanel';
import { HolidayCalendarPanel } from './components/HolidayCalendarPanel';
import { TransMiPassPanel } from './components/TransMiPassPanel';
import { StopDetailPanel } from './components/StopDetailPanel';
/* RECORRIDO DEL VIAJE 2026-11-23 */
import { RouteJourneyPanel } from './components/RouteJourneyPanel';
import { Geolocation } from '@capacitor/geolocation';
import {
  getPushPermissionState,
  registerForPush,
  type PushPermissionState,
} from './services/pushAlertsService';
import { requestNotificationPermission } from './utils/notifications';
import {
  getJourney,
  haversineDistanceMeters,
  type JourneyPosition,
} from './services/routeJourneyService';
import { loadOfficialStops } from './services/officialStopsService';
/* NUEVAS FUNCIONES 2026-11-23: último bus / mini tablero («cerca»
   vive en Detalle de paradero desde la simplificación 2026-11-24) */
import { MiniBoardPanel } from './components/MiniBoardPanel';
import { LastBusBanner } from './components/LastBusBanner';
import { CommunityReportsPanel } from './components/CommunityReportsPanel';
import { FollowedLinesPanel } from './components/FollowedLinesPanel';
import { MultimodalPlanner } from './components/MultimodalPlanner';
/* HUB "MÁS SERVICIOS" 2026-11-23: contenido de la pestaña
   «Más servicios» (2 grupos cerrados, sin sexta pestaña). */
import { MoreServicesHub } from './components/MoreServicesHub';
import { TuLlaveNfcPanel } from './components/TuLlaveNfcPanel';
import { SchematicMapPanel, BackupPanel, LanguagePanel } from './components/QueMasPanels';
import type { NfcCardRead } from './services/tullaveNfcService';
import { ServiceAlertsForRoute } from './components/ServiceAlertBanner';
import { AssistantModeCard } from './components/AssistantModeCard';
import { HorizonteCiudad } from './components/HorizonteCiudad';
import { loadHorizonte, saveHorizonte, horizonteDeHoy, type HorizonteChoice } from './utils/horizonte';
import { RecorridoCerca } from './components/RecorridoCerca';
import { loadAssistantMode, saveAssistantMode } from './utils/assistantMode';
import { CancelledTripList } from './components/CancelledTripRow';
import {
  getCancelledTripsForRoute,
  setServiceAlertsFeedUrls,
} from './services/serviceAlertsService';
import type { CancelledTrip } from './services/serviceAlertsService';
import { Capacitor } from '@capacitor/core';
/* HONESTIDAD — último bus (2026-11-23): la tabla oficial se precarga
   al arrancar para que calculateDeparture pueda cortar las salidas
   fantasma después del último bus; sin ella, el cálculo sigue como
   antes (nunca se inventa silencio). */
import { loadLastDepartures, hasLastBusPassed } from './services/lastDepartureService';
import { loadFirstDepartures } from './services/firstDepartureService';

/**
 * D' UNA — interfaz minimalista.
 * Jerarquía de la pantalla principal, en orden:
 *   1. D' UNA + ciudad (header)
 *   2. "¿A dónde vas?" (una sola pregunta)
 *   3. Tablero split-flap: "SAL EN 04:32"
 *   4. Favoritas (H27, Z8, B18) en lista simple
 * Todo lo secundario —cambiar ruta/origen, radar/mapa, noticias,
 * suscripción— vive detrás de un tab, de "Más opciones"
 * o de la pestaña "Más servicios"; compartir el viaje y la pantalla
 * grande viven junto al tablero, solo con un viaje calculado.
 * Un solo acento: azul rey #0B4FFF, amarillo #FFC400; pin amarillo #FFC400 solo para el pin.
 * Sin anuncios. Los horarios son ESTIMADOS (datos de ejemplo, sin datos
 * en vivo) salvo que el servicio en vivo confirme un vehículo real.
 */
export default function App() {
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('duna_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(themeMode);
    root.setAttribute('data-theme', themeMode);
    localStorage.setItem('duna_theme', themeMode);
    // La barra del navegador sigue al tema (sin franja oscura de día).
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', themeMode === 'dark' ? '#050F2A' : '#FFFFFF');
  }, [themeMode]);

  // Accesibilidad real (Ajustes → Accesibilidad): se lee de
  // localStorage antes del primer render y se aplica como clases en
  // <html>; cada cambio persiste y se reaplica. Al recargar, las
  // opciones siguen activas.
  const [a11ySettings, setA11ySettings] = useState<A11ySettings>(() => loadA11ySettings());
  useEffect(() => {
    applyA11ySettings(a11ySettings);
    saveA11ySettings(a11ySettings);
  }, [a11ySettings]);
  const handleChangeA11ySettings = (next: A11ySettings) => setA11ySettings(next);

  // Modo Asistente (Jose, 2026-12-20): opción personalizada, apagada
  // por defecto; solo quien la activa en Ajustes la ve en Rutas.
  const [assistantMode, setAssistantMode] = useState<boolean>(() => loadAssistantMode());
  const handleChangeAssistantMode = (enabled: boolean) => {
    setAssistantMode(enabled);
    saveAssistantMode(enabled);
  };
  // Horizonte de tu ciudad (Jose, 2026-12-20): automático rota cada
  // día entre los 20 lugares; fijo o ninguno, en Ajustes.
  const [horizonte, setHorizonte] = useState<HorizonteChoice>(() => loadHorizonte());
  const handleChangeHorizonte = (next: HorizonteChoice) => { setHorizonte(next); saveHorizonte(next); };
  const horizonteHoy = horizonteDeHoy(horizonte);

  const handleToggleTheme = () => {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Alertas push (Ajustes → "Alertas al Momento de Salir"): en Android
  // nativo registra el teléfono en FCM y guarda el token local; en web
  // pide el permiso de notificaciones del navegador. Sin token ni
  // permiso, el botón de Ajustes queda como "Activar".
  const [pushPermission, setPushPermission] = useState<PushPermissionState>(() =>
    getPushPermissionState(),
  );
  const handleRequestPushPermission = async () => {
    if (Capacitor.isNativePlatform()) {
      await registerForPush();
    } else {
      await requestNotificationPermission();
    }
    setPushPermission(getPushPermissionState());
  };

  const [selectedCityId, setSelectedCityId] = useState<string>('bogota');
  const currentCitySystem: TransitCitySystem = useMemo(() => {
    return COLOMBIA_SYSTEMS[selectedCityId] || COLOMBIA_SYSTEMS.bogota;
  }, [selectedCityId]);

  // Multi-ciudad: al cambiar de ciudad cambian las rutas, la tarifa y la
  // parada seleccionada. Si una ciudad no tuviera rutas, se avisa en la UI
  // en lugar de mostrar silenciosamente las de Bogotá.
  const routesForCity = (cityId: string): Route[] => {
    if (cityId === 'bogota') return INITIAL_BOGOTA_ROUTES;
    const system = COLOMBIA_SYSTEMS[cityId];
    return system && system.routes.length > 0 ? system.routes : [];
  };

  const [activeTab, setActiveTab] = useState<string>(()=>{const a=new URLSearchParams(location.search).get('duna_action');return a==='nfc'||a==='tarjeta'?'tarjetas':a==='reportar'?'servicios':'planear'});
  const dunaSwipeRef = useRef<{x:number;y:number}|null>(null);
  const dunaTabs=['planear','ciudades','servicios','tarjetas','alertas'];
  const swipeTab=(dx:number,dy:number)=>{if(Math.abs(dx)<70||Math.abs(dx)<Math.abs(dy)*1.6)return;const i=dunaTabs.indexOf(activeTab);const n=dunaTabs[i+(dx<0?1:-1)];if(n){setActiveTab(n);try{navigator.vibrate?.(12)}catch{}}};
  const [isRadarOpen, setIsRadarOpen] = useState(false);
  /** Ficha del bus → "Seguir este bus": código a cargar en BusTracker
      (2026-11-25). El nonce cambia en cada petición, aunque el código
      se repita, para que BusTracker vuelva a buscar. */
  const [trackedBusCode, setTrackedBusCode] = useState<string | null>(null);
  const [trackedBusNonce, setTrackedBusNonce] = useState(0);
  const handleFollowBus = (code: string) => {
    setIsRadarOpen(false);
    setTrackedBusCode(code.toUpperCase());
    setTrackedBusNonce((n) => n + 1);
    document
      .querySelector('#busTracker')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [tutorialInitialStep, setTutorialInitialStep] = useState(0);
  // Panel de la red de pasajeros → «Ver cómo funciona»: abre el tutorial
  // directo en su paso dedicado (paso 4, índice 3).
  useEffect(() => {
    const onOpenTutorial = (event: Event) => {
      const step = (event as CustomEvent<{ step?: string }>).detail?.step;
      setTutorialInitialStep(step === 'red-pasajeros' ? 3 : 0);
      setIsTutorialOpen(true);
    };
    window.addEventListener('duna:open-tutorial', onOpenTutorial);
    return () => window.removeEventListener('duna:open-tutorial', onOpenTutorial);
  }, []);
  // Documentos legales (Ajustes §8 → lector): mismo patrón de modal.
  const [isLegalOpen, setIsLegalOpen] = useState(false);
  const [legalDocId, setLegalDocId] = useState<LegalDocId | null>(null);
  const handleOpenLegal = (docId: LegalDocId) => {
    setLegalDocId(docId);
    setIsLegalOpen(true);
  };
  /** Ajustes → Funciones: abre el panel de la función elegida en su
      lugar actual y cierra Ajustes. En «Más servicios»: go, reportes,
      mini tablero, servicios cercanos, festivos y Emergencia 123. En
      Rutas: planear, seguir una línea, último bus, recorrido, detalle
      de paradero (en «Más opciones») y «cerca» (Detalle de paradero
      con la parada más cercana por GPS). TransMiPass vive en la
      pestaña Mi Tarjeta; PQR la maneja el propio modal de Ajustes
      (scroll a Contacto, sin cerrar). Los cancelados/desvíos viven
      bajo el tablero. El NFC vive en la pestaña Mi Tarjeta. Nada
      apunta a la pestaña Transbordo, que ya no existe. */
  const handleOpenFunction = (key: DunaFunctionKey) => {
    setIsSettingsOpen(false);
    if (key === 'nfc') {
      setActiveTab('tarjetas');
      return;
    }
    /* TransMiPass vive en la pestaña Mi Tarjeta (simplificación
       2026-11-24): se cambia de pestaña y se baja hasta el panel. */
    if (key === 'transmipass') {
      setActiveTab('tarjetas');
    }
    /* Las funciones que viven en «Más servicios» abren esa pestaña;
       planear, seguir una línea, último bus, recorrido, detalle de
       paradero y «cerca» siguen en Rutas. 'pqr' no llega aquí: la
       maneja el modal de Ajustes (scroll interno a Contacto).
       OJO: TransMiPass ya puso 'tarjetas' arriba: el else de abajo
       NO debe pisarlo con 'planear' (bug 2026-11-25: el atajo
       caía en Rutas en vez de en Mi Tarjeta). */
    if (
      key === 'go' ||
      key === 'reports' ||
      key === 'minitab' ||
      key === 'servicios-cercanos' ||
      key === 'festivos' ||
      key === 'emergencia'
    ) {
      setActiveTab('servicios');
    } else if (key !== 'transmipass') {
      setActiveTab('planear');
    }
    if (key === 'go') setOpenServicePanel('goMode');
    if (key === 'planner') { setOpenRutasPanel('planner'); scrollToRutasPanel('planner', 350); }
    if (key === 'reports') setOpenServicePanel('communityReports');
    if (key === 'followed') { setOpenRutasPanel('followed'); scrollToRutasPanel('followed', 350); }
    /* NUEVAS FUNCIONES 2026-11-23 (3): cerca / último bus / mini tablero.
       «Cerca» ya no tiene panel propio: abre Detalle de paradero con
       la búsqueda de la parada más cercana (autoNearest). El flag se
       apaga y se enciende para que el efecto dispare aunque el panel
       ya estuviera abierto. */
    if (key === 'cerca') {
      setShowMore(true);
      setOpenRutasPanel('stopDetail');
      scrollToRutasPanel('stopDetail', 350);
      setStopDetailAutoNearest(false);
      window.setTimeout(() => setStopDetailAutoNearest(true), 0);
    }
    if (key === 'ultimo') setShowLastBusBanner(true);
    if (key === 'minitab') setOpenServicePanel('miniBoard');
    /* RECORRIDO DEL VIAJE 2026-11-23 */
    if (key === 'recorrido') {
      setShowMore(true);
      setOpenRutasPanel('journey');
      window.setTimeout(() => {
        document.querySelector('section[aria-label="Recorrido del viaje"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 350);
    }
    /* FUNCIONES DEL HUB 2026-11-23 (6): servicios cercanos, festivos,
       TransMiPass, PQR, detalle de paradero y Emergencia 123. La
       emergencia es una fila tel:123 dentro del grupo
       «Ayuda y servicios», que empieza cerrado: se pide abrirlo al hub.
       TransMiPass y PQR ya no viven en el hub (simplificación
       2026-11-24); «detalle de paradero» salió de Ajustes → Funciones
       el 2026-11-25 (vive en Rutas → «Más opciones» y «cerca» lo abre
       por GPS), pero el panel sigue existiendo. */
    if (key === 'servicios-cercanos') setOpenServicePanel('nearbyServices');
    if (key === 'festivos') setOpenServicePanel('holidays');
    if (key === 'emergencia') setHubOpenGroup({ id: 'ayuda-servicios', at: Date.now() });
    window.setTimeout(() => {
      // Los paneles nuevos titulan con h2; el planeador con p y
      // «Seguir una línea» con h3.
      const byText = (text: string) =>
        [...document.querySelectorAll('p, h2, h3')].find((el) =>
          el.textContent?.trim().startsWith(text),
        ) ?? null;
      let target: Element | null = null;
      if (key === 'go') target = document.querySelector('section[aria-label^="Modo GO"]');
      else if (key === 'reports')
        target = document.querySelector('section[aria-label^="Reportes de la comunidad"]');
      else if (key === 'planner') target = byText('Planeador multimodal');
      else if (key === 'followed') target = byText('Seguir una línea');
      else if (key === 'cerca')
        target = document.querySelector('section[aria-label="Detalle de paradero"]');
      else if (key === 'minitab')
        target = document.querySelector('section[aria-label="Mini tablero en tu teléfono"]');
      else if (key === 'recorrido')
        target = document.querySelector('section[aria-label="Recorrido del viaje"]');
      else if (key === 'servicios-cercanos') target = byText('Servicios cercanos');
      else if (key === 'festivos') target = byText('Festivos y domingos');
      else if (key === 'transmipass') target = byText('TransMiPass');
      else if (key === 'emergencia') target = document.querySelector('a[href="tel:123"]');
      else if (key === 'cancelled')
        // La lista es silenciosa sin cancelados: si no está, se
        // baja al tablero, justo encima de donde vive.
        target =
          document.querySelector('[aria-label="Viajes cancelados"]') ??
          document.querySelector('#resultadoCard');
      else target = document.querySelector('#resultadoCard');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  };
  /* Apoyo voluntario a D' UNA (Jose, 19:15 -05): el modal existía
     pero nunca se montaba ni se abría desde ningún sitio. */
  const [isSubscriptionOpen, setIsSubscriptionOpen] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('atiempo_aporte_activo_v1') === 'true';
    } catch {
      return false;
    }
  });
  const handleActivateSubscription = () => {
    setIsSubscribed(true);
    try {
      localStorage.setItem('atiempo_aporte_activo_v1', 'true');
    } catch {
      // sin almacenamiento: el estado queda solo en memoria
    }
  };

  // Pantalla inicial (aprobada por Jose 2026-12-04): las ciudades
  // se van formando poco a poco y se leen con calma (BOG → BUC →
  // MED → CAL → BUS → COL → UNA, cada una 1050 ms con su nombre
  // en claro; D' UNA queda ~7,1 s), pin y eslogan "Muévete, sin
  // cuenta", la última palabra cambia como solapa (anuncios →
  // complicaciones, aterriza ~9,4 s). Al terminar de cargarse
  // las solapas y el eslogan, el inicio se DETIENE ~7 s en
  // quietud total para poder leerlo (Jose 2026-12-08; la
  // formación de las solapas no se alarga, solo la pausa) y
  // luego entra a la app. Total ~16,4 s + fundido. Con movimiento
  // reducido se muestra el estado final y sale antes.
  const [splashState, setSplashState] = useState<'show' | 'leaving' | 'done'>('show');
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t1 = setTimeout(() => setSplashState('leaving'), reduced ? 1400 : 16400);
    const t2 = setTimeout(() => setSplashState('done'), reduced ? 2000 : 17000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // Primera vez: al terminar el splash, se abre el tutorial una sola
  // vez. Al cerrarlo se guarda 'atiempo_tutorial_seen_v1' y no vuelve
  // a aparecer solo; después solo se abre desde Ajustes.
  useEffect(() => {
    if (splashState !== 'done') return;
    try {
      if (!localStorage.getItem('atiempo_tutorial_seen_v1')) {
        setIsTutorialOpen(true);
      }
    } catch {
      // Sin localStorage, no se auto-abre; sigue disponible en Ajustes.
    }
  }, [splashState]);
  const [routes, setRoutes] = useState<Route[]>(INITIAL_BOGOTA_ROUTES);

  /**
   * Catálogo completo (2026-11-23): una ruta elegida en el buscador
   * (RouteSelector "Por Ruta Directa" o una línea seguida) no está en
   * las 12 curadas; se registra en `routes` con id `gtfs-<route_id>` y
   * se selecciona. Sin este registro App resolvía `routes.find(...) ||
   * routes[0]` y la elección no pegaba. Al cambiar de ciudad el efecto
   * de selectedCityId vuelve a las rutas de esa ciudad.
   */
  const handlePickCatalogRoute = (route: Route) => {
    setRoutes((prev) => (prev.some((r) => r.id === route.id) ? prev : [...prev, route]));
    setSelectedRouteId(route.id);
    setOriginStop(route.popularStop);
    setDestinationStop(route.destination);
  };

  useEffect(() => {
    const nextRoutes = routesForCity(selectedCityId);
    setRoutes(nextRoutes);
    if (nextRoutes.length > 0) {
      const first = nextRoutes[0];
      setSelectedRouteId(first.id);
      setOriginStop(first.popularStop);
      setDestinationStop(first.destination);
    }
    setFavorites((prev) =>
      prev.filter((f) => nextRoutes.some((r) => r.id === f.routeId)),
    );
  }, [selectedCityId]);
  const [selectedRouteId, setSelectedRouteId] = useState<string>('tm-h27');
  const [originStop, setOriginStop] = useState<string>('Estación Calle 100');
  const [destinationStop, setDestinationStop] = useState<string>('Portal Tunal');
  const [travelState, setTravelState] = useState<TravelActivityState>('inactive');
  const [walkingMinutes, setWalkingMinutes] = useState<number>(5);
  const [bufferMinutes, setBufferMinutes] = useState<number>(1);
  const [intermediateStops, setIntermediateStops] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<FavoriteDestination[]>(() => {
    try { const raw = localStorage.getItem('duna_favoritas_v1'); if (raw) return JSON.parse(raw); } catch { /* sin respaldo */ }
    return INITIAL_FAVORITES;
  });
  useEffect(() => { try { localStorage.setItem('duna_favoritas_v1', JSON.stringify(favorites)); } catch { /* solo sesión */ } }, [favorites]);
  const [checklist, setChecklist] = useState<ExitChecklistItem[]>(INITIAL_CHECKLIST);
  const [isAlarmActive, setIsAlarmActive] = useState<boolean>(true);
  /** La alarma y el monitoreo van juntos: si no está monitoreando, el
      toque los enciende; si sí, los apaga. La usan el tablero y la
      Pantalla grande. */
  const toggleDepartureAlarm = () => {
    const nextMonitoring = travelState !== 'monitoring';
    setIsAlarmActive(nextMonitoring);
    setTravelState(nextMonitoring ? 'monitoring' : 'inactive');
  };
  const [currentTimeMs, setCurrentTimeMs] = useState<number>(Date.now());
  // Rótulo del héroe premium (muestra 06): "Bogotá · martes festivo".
  const heroDayLabel = useMemo(() => {
    const d = new Date(currentTimeMs);
    const weekday = d.toLocaleDateString('es-CO', { weekday: 'long' });
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return holidayOn(iso) ? `${weekday} festivo` : weekday;
  }, [currentTimeMs]);
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
  const [isFocusModeOpen, setIsFocusModeOpen] = useState(false);
  const [hasCalculated, setHasCalculated] = useState(true);
  const [isConsulting, setIsConsulting] = useState(false);
  // Lo secundario, colapsado por defecto (salvo "Más opciones",
  // visible como en la muestra).
  // Acordeón (Jose, 2026-12-01): al abrir una sección, las demás se
  // cierran solas, para que la app no se vea abrumadora. Una sola
  // sección abierta por pestaña: en Rutas (planear / seguir / detalle
  // de paradero / recorrido / cambiar ruta) y en Más servicios
  // (horarios / mini tablero / GO / cercanos / festivos / reportes).
  type RutasPanel = 'planner' | 'followed' | 'stopDetail' | 'journey' | 'routeEditor' | null;
  const [openRutasPanel, setOpenRutasPanel] = useState<RutasPanel>(null);
  // Lógica de Rutas (Jose, 2026-12-06): al seleccionar una opción,
  // lo seleccionado se ve de una vez — el panel se abre bajo el
  // tablero y la pantalla baja sola hasta él, sin que el usuario
  // tenga que desplazarse a buscarlo.
  const RUTAS_PANEL_SELECTORS: Record<Exclude<RutasPanel, null>, string> = {
    planner: '#panel-planificador',
    followed: '#panel-seguir',
    stopDetail: '#panel-paradero',
    journey: '#panel-recorrido',
    routeEditor: '#panel-ruta',
  };
  const scrollToRutasPanel = (p: Exclude<RutasPanel, null>, delayMs = 90) => {
    window.setTimeout(() => {
      document
        .querySelector(RUTAS_PANEL_SELECTORS[p])
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, delayMs);
  };
  const toggleRutasPanel = (p: Exclude<RutasPanel, null>) => {
    const opening = openRutasPanel !== p;
    setOpenRutasPanel(opening ? p : null);
    if (opening) scrollToRutasPanel(p);
  };
  type ServicePanel =
    | 'schedule'
    | 'miniBoard'
    | 'goMode'
    | 'nearbyServices'
    | 'holidays'
    | 'communityReports'
    | 'schematic'
    | 'backupLang'
    | null;
  const [openServicePanel, setOpenServicePanel] = useState<ServicePanel>(null);
  const toggleServicePanel = (p: Exclude<ServicePanel, null>) =>
    setOpenServicePanel((prev) => (prev === p ? null : p));
  const [showMore, setShowMore] = useState(true);
  const [showCompare, setShowCompare] = useState(false);
  // Seis funciones nuevas (2026-11-23): cada una con su propio estado.
  /* Detalle de paradero 2026-11-23: todas las rutas de una parada. */
  /* HUB "MÁS SERVICIOS" 2026-11-23: Rutas queda con 3 filas; el resto
     vive en la pestaña «Más servicios» (2 grupos cerrados desde la
     simplificación 2026-11-24). Estos estados abren los paneles que
     antes vivían siempre visibles. */
  /* Detalle de paradero — parada más cercana por GPS (simplificación
     2026-11-24): true solo cuando se abre desde Ajustes → Funciones
     → «¿Qué sale cerca de mí?»; el panel lo dispara al montar. */
  const [stopDetailAutoNearest, setStopDetailAutoNearest] = useState(false);
  /* Grupo del hub «Más servicios» que se abre desde fuera (Ajustes →
     Funciones → Emergencia 123, dentro de «Ayuda y servicios»). */
  const [hubOpenGroup, setHubOpenGroup] = useState<{ id: string; at: number } | null>(null);
  /* NUEVAS FUNCIONES 2026-11-23 (3): último bus / mini tablero.
     «Cerca» ya no tiene estado propio: vive en Detalle de paradero
     (stopDetailAutoNearest). */
  // El banner de último bus vive siempre bajo el tablero (el
  // componente es silencioso sin aviso); el estado solo lo reasegura
  // al abrirlo desde Ajustes → Funciones.
  const [showLastBusBanner, setShowLastBusBanner] = useState(true);
  /* RECORRIDO DEL VIAJE 2026-11-23 */
  /* Posición GPS mientras el recorrido está abierto (null = sin
     permiso / sin GPS: el panel muestra su aviso honesto "El
     progreso se activará cuando haya posición en vivo o GPS").
     Nunca se guarda ni se reutiliza una posición vieja: al abrir
     se pide una lectura nueva y al cerrar se descarta. */
  const [journeyPosition, setJourneyPosition] = useState<JourneyPosition | null>(null);
  /* Origen resuelto a una parada que SÍ está en el recorrido real
     (ver el efecto más abajo: para H27/Calle 100 es B034, stop_id
     61173, "Calle 100 A - 2 ó 5"). undefined = el origen no tiene
     ninguna parada del recorrido a menos de 400 m: el panel no
     marca "Estás aquí". El código curado 759A00_TM (Estación Calle
     100) NO está en el recorrido de H27, así que ya no se pasa tal
     cual. */
  const [journeyOriginStopId, setJourneyOriginStopId] = useState<string | undefined>(undefined);
  /* Destino del Recorrido: 73460 = Portal Tunal T2 (stop_id oficial
     del GTFS 2026; su código es PA73460). El panel lo busca por
     stop_id o por código, así que cualquiera de los dos vale. Solo
     se marca si está en el recorrido; el panel ya lo ignora si no
     está. */
  const journeyDestinationStopId =
    destinationStop === 'Portal Tunal' ? '73460' : undefined;
  /* «Ya me subí» (Jose, 2026-12-02): llegada estimada al destino (ms
     epoch) que se muestra en el recorrido. null = sin estimación: el
     panel no inventa una hora. Se borra al cerrar el recorrido. */
  const [boardedEtaMs, setBoardedEtaMs] = useState<number | null>(null);
  // Viajes cancelados de hoy para la ruta actual (feed oficial GTFS-RT).
  const [cancelledTrips, setCancelledTrips] = useState<CancelledTrip[]>([]);
  // Mapa en vivo en la home (muestra): si MapLibre falla, se oculta
  // con un aviso discreto en vez de romper la pantalla.
  const [mapError, setMapError] = useState(false);
  useEffect(() => {
    setMapError(false);
  }, [selectedCityId]);
  // Mapa perezoso (2026-12-03, Jose: el inicio se traba): el mapa
  // con MapLibre (1,1 MB) + el JSON de paradas por ruta (4,6 MB)
  // NO se cargan al arrancar. Solo cuando la sección del mapa se
  // acerca a la pantalla, el mapa se descarga y se monta.
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const [mapInView, setMapInView] = useState(false);
  useEffect(() => {
    setMapInView(false);
    const el = mapWrapRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setMapInView(true);
          io.disconnect();
        }
      },
      { rootMargin: '400px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [activeTab, selectedCityId]);

  // Fase 1 — datos en vivo (honestos): 'estimado' salvo que
  // liveTransitService confirme posiciones reales. El efecto solo se
  // dispara al cambiar ruta/origen/ciudad, no cada segundo.
  const [liveSource, setLiveSource] = useState<LiveSource>('estimado');
  const [liveEtaMinutes, setLiveEtaMinutes] = useState<number | undefined>(undefined);
  const [liveVehicleDistanceKm, setLiveVehicleDistanceKm] = useState<number | undefined>(undefined);

  useEffect(() => {
    let mounted = true;
    const route = routes.find((r) => r.id === selectedRouteId) || routes[0];
    if (!route) {
      setLiveSource('estimado');
      setLiveEtaMinutes(undefined);
      setLiveVehicleDistanceKm(undefined);
      return;
    }
    const stops = GTFS_STOPS[selectedCityId] || GTFS_STOPS.bogota || [];
    const stop =
      stops.find((s) => s.stop_name.toLowerCase() === originStop.toLowerCase()) ||
      stops.find((s) => s.stop_name.toLowerCase().includes(originStop.toLowerCase())) ||
      stops.find((s) => originStop.toLowerCase().includes(s.stop_name.toLowerCase()));
    getLiveArrivals(route.id, route.code, route.destination, stop?.stop_lat, stop?.stop_lon, route.headwayMinutes ?? 6)
      .then((arrivals) => {
        if (!mounted) return;
        const first = arrivals[0];
        setLiveSource(first.source);
        if (first.source === 'en_vivo') {
          setLiveEtaMinutes(first.etaMinutes);
          setLiveVehicleDistanceKm(first.vehicleDistanceKm);
        } else {
          setLiveEtaMinutes(undefined);
          setLiveVehicleDistanceKm(undefined);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setLiveSource('estimado');
        setLiveEtaMinutes(undefined);
        setLiveVehicleDistanceKm(undefined);
      });
    return () => {
      mounted = false;
    };
  }, [selectedRouteId, originStop, selectedCityId, routes]);

  const [sharedTrip] = useState(() => (typeof window !== 'undefined' ? parseSharedTrip(window.location.search) : null));
  const [tullaveCards, setTullaveCards] = useState<TuLlaveCard[]>(() => getStoredCards());
  const [activeCardId, setActiveCardId] = useState<string | null>(() => {
    try { return localStorage.getItem('duna_active_card_id'); } catch { return null; }
  });
  const [mapPickMode, setMapPickMode] = useState<'origin' | 'destination'>('destination');
  const [mapPickNote, setMapPickNote] = useState<string | null>(null);
  const [tullaveTransactions, setTullaveTransactions] = useState<TuLlaveTransaction[]>(() => getStoredTransactions());
  const [isTuLlaveModalOpen, setIsTuLlaveModalOpen] = useState(false);
  const [tuLlaveInitialTab, setTuLlaveInitialTab] = useState<TuLlaveTab | 'totems'>('saldo');
  // Un solo toque (2026-11-25): el botón amarillo de Mi Tarjeta abre
  // el modal ya con el formulario de añadir visible.
  const [tuLlaveStartAdding, setTuLlaveStartAdding] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTimeMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const currentRoute = useMemo(() => {
    return routes.find((r) => r.id === selectedRouteId) || routes[0];
  }, [routes, selectedRouteId]);

  const departureCalculation = useMemo(() => {
    if (!currentRoute) return null;
    return calculateDeparture(currentRoute, originStop || currentRoute.popularStop, walkingMinutes, bufferMinutes, currentTimeMs);
  }, [currentRoute, originStop, walkingMinutes, bufferMinutes, currentTimeMs]);

  // Widget Android estilo tablero (2026-12-08): recibe la próxima
  // salida real del tablero. Solo se escribe cuando cambia la salida
  // (ruta/parada/hora), no cada segundo.
  const widgetKeyRef = useRef('');
  useEffect(() => {
    if (!departureCalculation || !currentRoute) return;
    const key = [
      currentRoute.code,
      departureCalculation.stopName,
      departureCalculation.targetBusArrivalMs,
      liveSource,
    ].join('|');
    if (widgetKeyRef.current === key) return;
    widgetKeyRef.current = key;
    void updateHomeWidget({
      route: currentRoute,
      destination: destinationStop,
      originStop: departureCalculation.stopName,
      live: liveSource === 'en_vivo',
      departAtMs: departureCalculation.targetBusArrivalMs,
      nextDepartAtMs: departureCalculation.nextBusArrivalMs,
    });
  }, [departureCalculation, currentRoute, destinationStop, liveSource]);

  // HONESTIDAD — último bus (2026-11-23): la tabla oficial se precarga
  // al arrancar; el memo se recalcula cada segundo con currentTimeMs,
  // así el corte aplica en cuanto el JSON carga. Solo es true con
  // datos oficiales cargados (sin datos, nunca se afirma fin de
  // servicio).
  useEffect(() => {
    void loadLastDepartures();
    // Primeras salidas (2026-11-25): misma precarga que las últimas,
    // para que la franja "Horario de operación" del recorrido y las
    // líneas de ventana de Favoritos / Seguir una línea aparezcan sin
    // esperar.
    void loadFirstDepartures();
  }, []);

  const lastBusPassed = useMemo(() => {
    if (!currentRoute) return false;
    return hasLastBusPassed(currentRoute.code, currentTimeMs);
  }, [currentRoute, currentTimeMs]);

  // Alertas GTFS-RT: en la web el feed directo se bloquea por CORS; en
  // Vercel se usan los proxies mismo origen /api/tripupdates y /api/alerts
  // (en la app nativa Capacitor el fetch directo funciona y no se tocan).
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      setServiceAlertsFeedUrls({ tripUpdates: '/api/tripupdates', alerts: '/api/alerts' });
    }
  }, []);

  // Viajes cancelados de hoy para la ruta actual (solo Bogotá, feed oficial).
  // Solo los que aún no han salido: los pasados son ruido.
  useEffect(() => {
    if (selectedCityId !== 'bogota' || !currentRoute) {
      setCancelledTrips([]);
      return;
    }
    let alive = true;
    void getCancelledTripsForRoute(currentRoute.code).then((r) => {
      if (alive) setCancelledTrips(r.error ? [] : r.trips.filter((t) => t.isUpcoming));
    });
    return () => {
      alive = false;
    };
  }, [selectedCityId, currentRoute]);

  /* RECORRIDO DEL VIAJE 2026-11-23 — GPS: al abrir el recorrido se
     pide la posición (patrón ya establecido: Capacitor Geolocation
     en nativo, navigator.geolocation en web, igual que
     goModeService / StopDetailPanel). Una lectura inicial +
     watchPosition mientras el panel esté abierto; al cerrarlo se
     cancela el watch y se descarta la posición. Si el usuario niega
     el permiso o no hay GPS, journeyPosition queda en null y el
     panel muestra su aviso honesto; nunca se inventa posición ni se
     reutiliza una guardada. */
  useEffect(() => {
    if (openRutasPanel !== 'journey' || selectedCityId !== 'bogota' || !currentRoute) {
      setJourneyPosition(null);
      return;
    }
    let cancelled = false;
    let capacitorWatchId: string | null = null;
    let browserWatchId: number | null = null;
    const onJourneyPosition = (lat: number, lon: number): void => {
      if (cancelled) return;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      setJourneyPosition({ lat, lon, source: 'gps' });
    };
    const startJourneyGps = async (): Promise<void> => {
      // Nativo (teléfono real): plugin de Capacitor.
      if (Capacitor.isNativePlatform()) {
        try {
          const first = await Geolocation.getCurrentPosition({
            enableHighAccuracy: true,
            timeout: 15000,
          });
          onJourneyPosition(first.coords.latitude, first.coords.longitude);
          if (cancelled) return;
          capacitorWatchId = await Geolocation.watchPosition(
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
            (position, err) => {
              // Error o sin lectura: la posición queda en null y el
              // panel sigue mostrando su aviso honesto.
              if (err || !position) return;
              onJourneyPosition(position.coords.latitude, position.coords.longitude);
            },
          );
          return;
        } catch {
          // Cae al fallback web (mismo patrón que goModeService).
        }
      }
      // Web (navegador / VM): navigator.geolocation.
      if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        try {
          navigator.geolocation.getCurrentPosition(
            (pos) => onJourneyPosition(pos.coords.latitude, pos.coords.longitude),
            () => {
              // Permiso denegado o sin GPS: la posición queda en null.
            },
            { enableHighAccuracy: true, timeout: 15000 },
          );
          browserWatchId = navigator.geolocation.watchPosition(
            (pos) => onJourneyPosition(pos.coords.latitude, pos.coords.longitude),
            () => {
              // Permiso denegado o sin GPS: la posición queda en null.
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
          );
        } catch {
          // Sin geolocalización: la posición queda en null.
        }
      }
    };
    void startJourneyGps();
    return () => {
      cancelled = true;
      if (capacitorWatchId !== null) {
        const id = capacitorWatchId;
        capacitorWatchId = null;
        void Geolocation.clearWatch({ id }).catch(() => undefined);
      }
      if (browserWatchId !== null) {
        try {
          navigator.geolocation.clearWatch(browserWatchId);
        } catch {
          // ignore
        }
        browserWatchId = null;
      }
    };
  }, [openRutasPanel, selectedCityId, currentRoute]);

  /* RECORRIDO DEL VIAJE 2026-11-23 — ORIGEN REAL: la parada curada
     de origen (p. ej. 759A00_TM, Estación Calle 100) casi nunca está
     en el recorrido real de la ruta, así que se resuelve a la parada
     del recorrido más cercana por haversine a las coordenadas
     OFICIALES de esa parada (bogota-stops.json vía
     loadOfficialStops; si no hay coincidencia por nombre, las
     coordenadas curadas de GTFS_STOPS). Solo se pasa su stop_id si
     está a menos de 400 m; si no hay ninguna cerca, no se pasa
     origen y el panel no marca "Estás aquí". Verificado: H27 /
     Calle 100 resuelve a B034 (stop_id 61173, "Calle 100 A - 2 ó
     5") a ~255 m de la 759A00_TM oficial. */
  useEffect(() => {
    if (openRutasPanel !== 'journey' || selectedCityId !== 'bogota' || !currentRoute) {
      setJourneyOriginStopId(undefined);
      return;
    }
    let alive = true;
    void (async (): Promise<void> => {
      try {
        const official = await loadOfficialStops();
        const byName = official.find((s) => s.name === originStop);
        const curated = GTFS_STOPS.bogota.find((s) => s.stop_name === originStop);
        const anchor =
          byName !== undefined
            ? { lat: byName.lat, lon: byName.lon }
            : curated !== undefined
              ? { lat: curated.stop_lat, lon: curated.stop_lon }
              : null;
        if (!anchor) {
          if (alive) setJourneyOriginStopId(undefined);
          return;
        }
        const journey = await getJourney(currentRoute.code);
        if (!journey) {
          if (alive) setJourneyOriginStopId(undefined);
          return;
        }
        let bestStopId: string | undefined;
        let bestDistanceM = Number.POSITIVE_INFINITY;
        for (const stop of journey.direction.stops) {
          const d = haversineDistanceMeters(anchor.lat, anchor.lon, stop.lat, stop.lon);
          if (d < bestDistanceM) {
            bestDistanceM = d;
            bestStopId = stop.stop_id;
          }
        }
        if (alive) {
          setJourneyOriginStopId(
            bestStopId !== undefined && bestDistanceM < 400 ? bestStopId : undefined,
          );
        }
      } catch {
        if (alive) setJourneyOriginStopId(undefined);
      }
    })();
    return () => {
      alive = false;
    };
  }, [openRutasPanel, selectedCityId, currentRoute, originStop]);

  const handleCalculate = async () => {
    setIsConsulting(true);
    setHasCalculated(true);
    await new Promise((resolve) => setTimeout(resolve, 350));
    setIsConsulting(false);
  };

  /* «Ya me subí» (Jose, 2026-12-02, patrón Moovit «¡Vamos!»): abre el
     recorrido desplegado y estima la llegada al destino con el
     planeador local (opción más rápida, solo los tramos desde que te
     subiste: sin la espera ni la caminata inicial). Sin cálculo, el
     recorrido se abre igual y la hora no aparece: nunca se inventa. */
  const handleBoarded = async () => {
    setShowMore(true);
    setOpenRutasPanel('journey');
    window.setTimeout(() => {
      document.querySelector('section[aria-label="Recorrido del viaje"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 200);
    setBoardedEtaMs(null);
    try {
      const { planTrips } = await import('./services/multimodalService');
      const stops = GTFS_STOPS[selectedCityId] || GTFS_STOPS.bogota || [];
      const findStop = (name: string) =>
        stops.find((s) => s.stop_name.toLowerCase() === name.toLowerCase()) ??
        stops.find((s) => s.stop_name.toLowerCase().includes(name.toLowerCase()));
      const origin = findStop(originStop);
      const dest = findStop(destinationStop);
      if (!origin || !dest) return;
      const planned = await planTrips(
        { label: origin.stop_name, lat: origin.stop_lat, lon: origin.stop_lon, stopId: origin.stop_id },
        { label: dest.stop_name, lat: dest.stop_lat, lon: dest.stop_lon, stopId: dest.stop_id },
        selectedCityId,
      );
      const best = planned.ranked.all[0];
      if (!best) return;
      let mins = 0;
      let started = false;
      for (const leg of best.legs) {
        if (leg.kind === 'transit') started = true;
        if (started) mins += leg.minutes;
      }
      if (mins > 0) setBoardedEtaMs(Date.now() + mins * 60 * 1000);
    } catch {
      // Sin estimación: el recorrido se muestra sin hora de llegada.
    }
  };

  const activeTuLlaveCard = useMemo(() => {
    return (
      tullaveCards.find((c) => c.id === activeCardId) ||
      tullaveCards.find((c) => c.isDefault) ||
      tullaveCards.find((c) => c.cityId === selectedCityId) ||
      tullaveCards[0]
    );
  }, [tullaveCards, selectedCityId, activeCardId]);
  const handleSelectCard = (cardId: string) => {
    setActiveCardId(cardId);
    try { localStorage.setItem('duna_active_card_id', cardId); } catch { /* solo en este teléfono */ }
    handleUpdateCards(tullaveCards.map((c) => ({ ...c, isDefault: c.id === cardId })));
  };
  const handleMapPickPoint = async (lat: number, lon: number) => {
    const nearest = await findNearestOfficialStop(lat, lon).catch(() => null);
    if (!nearest) { setMapPickNote('No encontré una parada oficial cerca de ese punto.'); return; }
    if (mapPickMode === 'origin') setOriginStop(nearest.name); else setDestinationStop(nearest.name);
    setMapPickNote(`${mapPickMode === 'origin' ? 'Origen' : 'Destino'}: ${nearest.name} (parada oficial más cercana, a ${Math.round(nearest.distanceM)} m aprox.).`);
    handleCalculate();
  };

  const handleUpdateCards = (updated: TuLlaveCard[]) => {
    setTullaveCards(updated);
    saveStoredCards(updated);
  };

  // Alias local (Jose, 2026-12-19): el NFC lee saldo/número/movimientos,
  // no el nombre de la personalizada. El nombre que escriba queda solo
  // en este teléfono y se muestra como titular/alias de esa tarjeta.
  const handleRenameCard = (cardId: string, alias: string) => {
    const cleanAlias = alias.trim().slice(0, 40);
    handleUpdateCards(
      tullaveCards.map((card) =>
        card.id === cardId
          ? { ...card, alias: cleanAlias || 'Mi TuLlave', cardholderName: cleanAlias }
          : card,
      ),
    );
  };

  // Lectura NFC real: actualiza la tarjeta coincidente o crea Mi TuLlave.
  // Así el saldo leído se ve en Mi Tarjeta y en el chip de Rutas.
  const handleNfcReadComplete = (read: NfcCardRead) => {
    const saveNfcMovements = (cardId: string) => {
      const existingIds = new Set(tullaveTransactions.map((t) => t.id));
      const fresh: TuLlaveTransaction[] = read.lastTrips
        .filter((t) => t.at)
        .map((t) => ({
          id: `nfc-${cardId}-${t.at}-${t.amount}-${t.balanceAfter}`,
          cardId,
          dateMs: parseBogotaWallTimeMs(t.at), // hora de pared Bogotá, no zona del teléfono
          type: (t.kind === 'topup'
            ? 'recharge_pse'
            : t.kind === 'trip' && t.amount === 0
              ? 'trip_transfer'
              : t.kind === 'trip'
                ? 'trip_transmilenio'
                : 'web_activation') as TuLlaveTransaction['type'],
          amount:
            t.kind === 'topup' ? Math.abs(t.amount) : t.kind === 'trip' ? -Math.abs(t.amount) : 0,
          title:
            t.kind === 'topup'
              ? 'Recarga (leída por NFC)'
              : t.kind === 'trip' && t.amount === 0
                ? 'Transbordo $0 (leído por NFC)'
                : t.kind === 'trip'
                  ? 'Viaje (leído por NFC)'
                  : t.kind === 'topupCancelled'
                    ? 'Recarga cancelada (leída por NFC)'
                    : 'Movimiento (leído por NFC)',
          stationOrChannel: 'TuLlave - NFC',
          status: 'completed' as const,
        }))
        .filter((t) => Number.isFinite(t.dateMs) && !existingIds.has(t.id));
      if (fresh.length) {
        const merged = [...fresh, ...tullaveTransactions].sort((a, b) => b.dateMs - a.dateMs);
        setTullaveTransactions(merged);
        saveStoredTransactions(merged);
      }
    };
    const serial = read.cardNumber.toUpperCase();
    const normalize = (value: string) => value.replace(/[^0-9a-z]/gi, '').toUpperCase();
    const existing = tullaveCards.find(
      (card) => serial && normalize(card.serialNumber) === normalize(serial),
    );
    if (existing) {
      saveNfcMovements(existing.id);
      setActiveCardId(existing.id);
      handleUpdateCards(
        tullaveCards.map((card) =>
          card.id === existing.id
            ? { ...card, balance: read.balance, lastCheckedAt: read.readAt, isDefault: true }
            : { ...card, isDefault: false },
        ),
      );
      return;
    }
    const newCard: TuLlaveCard = {
      id: `card-${read.readAt}`,
      serialNumber: serial,
      alias: 'Mi TuLlave',
      cardholderName: '',
      documentNumber: '',
      type: 'basica',
      cityId: 'bogota',
      systemBrand: 'TuLlave',
      balance: read.balance,
      pendingWebRecharge: 0,
      lastCheckedAt: read.readAt,
      creditTripsRemaining: 0,
      isDefault: true,
    };
    saveNfcMovements(newCard.id);
    setActiveCardId(newCard.id);
    handleUpdateCards([
      newCard,
      ...tullaveCards.map((card) => ({ ...card, isDefault: false })),
    ]);
  };

  const handleToggleChecklistItem = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  const handleResetChecklist = () => {
    setChecklist((prev) => prev.map((item) => ({ ...item, checked: false })));
  };

  const handleAddChecklistItem = (label: string) => {
    const newItem: ExitChecklistItem = {
      id: `custom-${Date.now()}`,
      label,
      sublabel: 'Añadido por ti',
      checked: false,
      iconName: 'Check',
    };
    setChecklist((prev) => [...prev, newItem]);
  };

  const checkedCount = useMemo(() => checklist.filter((i) => i.checked).length, [checklist]);
  const isAlertTab = activeTab === 'noticias' || activeTab === 'alertas';
  const addCurrentAsFavorite = () => {
    setFavorites((prev) => {
      if (prev.some((f) => f.routeId === selectedRouteId && f.destinationStop === destinationStop)) {
        return prev;
      }
      return [
        ...prev,
        {
          id: `fav-${Date.now()}`,
          routeId: selectedRouteId,
          customTitle: destinationStop,
          stopName: originStop,
          walkingMinutes,
          bufferMinutes,
          originStop,
          destinationStop,
          label: destinationStop,
        },
      ];
    });
  };

  return (
    <div
      data-theme={themeMode}
      className={`duna-shell ${themeMode} min-h-screen flex flex-col transition-colors duration-300`}
    >
      <Header
        onOpenChecklist={() => setIsChecklistOpen(true)}
        checklistCount={{ checked: checkedCount, total: checklist.length }}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Pantalla inicial de carga (se desvanece a la home) */}
      {splashState !== 'done' && (
        <SplashScreen isDark leaving={splashState === 'leaving'} />
      )}

      <main className="max-w-xl mx-auto w-full px-4 pt-0 flex-1 pb-[128px]" onTouchStart={(e)=>{const t=e.touches[0];dunaSwipeRef.current={x:t.clientX,y:t.clientY}}} onTouchEnd={(e)=>{const a=dunaSwipeRef.current;if(!a)return;const t=e.changedTouches[0];const el=e.target as HTMLElement;if(!el.closest("input,textarea,select,[data-no-swipe],.maplibregl-map"))swipeTab(t.clientX-a.x,t.clientY-a.y);dunaSwipeRef.current=null}}><div key={activeTab} className="duna-tab-panel">
        {/* Pestaña 1: Rutas — la pantalla principal minimalista */}
        {activeTab === 'planear' && (
          <div>
            {routes.length === 0 && (
              <p className="text-sm text-[#0A1E4A] dark:text-white">
                Aún no hay rutas de ejemplo para {currentCitySystem.name}. Elige otra ciudad mientras se añaden sus rutas.
              </p>
            )}

            {/* ¿Adónde vas? ARRIBA (Jose, 2026-12-01: el orden sí):
                el buscador abre Rutas; debajo, el resumen de la
                selección (código del bus, rutas, parada y estación)
                y luego el cronómetro. El logo y los iconos de las
                pestañas NO cambian: son los de la app real. */}
            {/* PRÓXIMO BUS PRIMERO (Jose, 2026-12-19): abrir la app
                y ver tu bus en cero toques. El tablero/cronómetro
                abre Rutas; debajo, el chip de saldo/recarga y el
                planner colapsado en «¿Adónde vas?». */}
            {assistantMode && hasCalculated && departureCalculation && (
              <AssistantModeCard
                calculation={departureCalculation}
                destinationStop={destinationStop}
                live={liveSource === 'en_vivo'}
                cardBalance={activeTuLlaveCard?.balance}
                fare={currentCitySystem.fare}
                onBoarded={handleBoarded}
                onPlanTrip={() => {
                  setShowMore(true);
                  setOpenRutasPanel('planner');
                  scrollToRutasPanel('planner', 350);
                }}
                onReport={() => document.querySelector('#resultadoCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                onTurnOff={() => handleChangeAssistantMode(false)}
              />
            )}
            {/* Lógica sencilla (Jose, 2026-12-20): el cerro arriba y
                «¿Adónde vas?» / Reportar BAJO el cerro, antes del
                tablero; el tablero responde con tu bus y debajo el
                recorrido. ¿Adónde vas? azul oscuro, Reportar limpio. */}
            {selectedCityId === 'bogota' && horizonteHoy && <HorizonteCiudad id={horizonteHoy} />}
            <div className="sample-actions">
              <QuickDestinationHub
                citySystem={currentCitySystem}
                currentDestination={destinationStop}
                currentOrigin={originStop}
                onSelectDestination={(dest, orig) => {
                  setDestinationStop(dest);
                  if (orig) setOriginStop(orig);
                  handleCalculate();
                }}
                onPlanTrip={(dest, orig) => {
                  setDestinationStop(dest);
                  if (orig) setOriginStop(orig);
                  handleCalculate();
                  setShowMore(true);
                  setOpenRutasPanel('planner');
                }}
              />
              <button type="button" className="sample-report-btn"
                onClick={() => window.dispatchEvent(new CustomEvent('duna:report-toggle'))}>
                Reportar
              </button>
            </div>
            {hasCalculated && departureCalculation && (
              <DepartureResultCard
                calculation={departureCalculation}
                isConsulting={isConsulting}
                destinationStop={destinationStop}
                liveSource={liveSource}
              />
            )}
            {/* Recorrido CERCA del tablero (Jose, 2026-12-20): justo
                debajo, visible sin bajar. Tocar abre el completo. */}
            {selectedCityId === 'bogota' && currentRoute && hasCalculated && (
              <RecorridoCerca
                routeCode={currentRoute.code}
                originStop={originStop}
                destinationStop={destinationStop}
                onOpenJourney={() => {
                  setShowMore(true);
                  setOpenRutasPanel('journey');
                  window.setTimeout(() => {
                    document.querySelector('section[aria-label="Recorrido del viaje"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 200);
                }}
              />
            )}

            <button
              type="button"
              className="sample-tullave-line"
              onClick={() => setActiveTab('tarjetas')}
              aria-label={activeTuLlaveCard
                ? `Saldo TuLlave $${activeTuLlaveCard.balance.toLocaleString('es-CO')}. Abrir Mi Tarjeta.`
                : 'TuLlave: abrir Mi Tarjeta'}
            >
              <span><strong>TuLlave</strong>{activeTuLlaveCard ? ` · $${activeTuLlaveCard.balance.toLocaleString('es-CO')}` : ' · Añade tu tarjeta'}</span>
              <span>{activeTuLlaveCard ? `${Math.floor(activeTuLlaveCard.balance / currentCitySystem.fare)} viajes · ` : ''}<strong>Mi Tarjeta ›</strong></span>
            </button>
            <button type="button" onClick={handleBoarded} className="sample-ya-btn">
              Ya me subí
            </button>
            {currentRoute && <PassengerNetwork routeCode={currentRoute.code} />}
            {selectedCityId === 'bogota' && currentRoute && (
              <>
                <ServiceAlertsForRoute routeCode={currentRoute.code} className="mt-3" />
              </>
            )}
            <div className="mt-3 flex flex-wrap items-start gap-2">
              <Emergency123Button />
              {currentRoute && (
                <ShareBusImageButton
                  routeCode={currentRoute.code}
                  originStop={originStop}
                  destinationStop={destinationStop}
                  etaMinutes={liveSource === 'en_vivo' ? liveEtaMinutes : undefined}
                />
              )}
            </div>
            {sharedTrip && (
              <p role="status" className="mt-2 rounded-2xl border border-[#0A1E4A]/10 bg-white px-3 py-2 text-xs font-bold text-[#0A1E4A] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white">
                {sharedTrip.expMs > Date.now()
                  ? `Viaje compartido: ruta ${sharedTrip.routeCode} hacia ${sharedTrip.destinationStop}, llegada aprox. ${new Date(sharedTrip.arrivalMs).toLocaleTimeString('es-CO',{hour:'numeric',minute:'2-digit'})}. Enlace temporal, no es ubicación en vivo.`
                  : 'Este enlace de viaje ya venció.'}
              </p>
            )}

            {/* Opciones de viaje JUSTO bajo el planner (Jose,
                2026-12-12): al tocar «Ver cómo llegar» aparecen
                aquí, en orden lógico, sin bajar de golpe hasta
                «Más opciones». */}
                  {openRutasPanel === 'planner' && (
                    <div id="panel-planificador" className="mt-3">
                      <MultimodalPlanner
                        cityId={selectedCityId}
                        cityName={currentCitySystem.name}
                        defaultOriginStopId={
                          (GTFS_STOPS[selectedCityId] || GTFS_STOPS.bogota || []).find(
                            (s) => s.stop_name.toLowerCase() === originStop.toLowerCase(),
                          )?.stop_id ?? 'BOG-01'
                        }
                        defaultDestinationStopId={
                          (GTFS_STOPS[selectedCityId] || GTFS_STOPS.bogota || []).find(
                            (s) => s.stop_name.toLowerCase() === destinationStop.toLowerCase(),
                          )?.stop_id ?? 'BOG-05'
                        }
                        userLat={journeyPosition?.lat}
                        userLon={journeyPosition?.lon}
                      />
                      {/* Comparar rutas (simplificación 2026-11-24): antes
                          era fila del hub «Tu viaje»; ahora vive aquí, en
                          Rutas, junto al planificador que la alimenta. */}
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setShowCompare((v) => !v)}
                          aria-expanded={showCompare}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold text-[#0A1E4A] dark:text-[#FFC400]"
                        >
                          <ArrowLeftRight className="w-4 h-4" />
                          {showCompare ? 'Ocultar comparación' : 'Comparar rutas'}
                        </button>
                      </div>
                      {showCompare && (
                        <div className="mt-3">
                          <RouteCompare
                            routes={routes}
                            currentRouteId={selectedRouteId}
                            originStop={originStop}
                            destinationStop={destinationStop}
                            walkingMinutes={walkingMinutes}
                            bufferMinutes={bufferMinutes}
                            currentTimeMs={currentTimeMs}
                            onSelectRoute={(routeId) => {
                              setSelectedRouteId(routeId);
                              handleCalculate();
                              window.setTimeout(() => {
                                document.querySelector('#resultadoCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }, 120);
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}
            {currentRoute && (
              <SelectionSummary
                originStop={originStop}
                destinationStop={destinationStop}
                routeCode={currentRoute.code}
                routeName={currentRoute.name}
                routeType={currentRoute.type}
                onPlanTrip={() => {
                  setShowMore(true);
                  setOpenRutasPanel('planner');
                }}
              />
            )}

            {/* Tarjeta de apoyo mensual (Jose, 2026-12-08): una vez
                al mes, cálida y sin bloquear nada. */}
            <MonthlySupportCard onSupport={() => setIsSubscriptionOpen(true)} />

            {/* Cambiar origen o ruta (Jose, 2026-12-02): vive AQUÍ,
                justo después de «¿Adónde vas?» y del resumen, como en
                TransMi App / Moovit: primero el destino, luego el
                origen y la ruta en la misma pantalla. Antes estaba
                abajo, después del mapa, y se sentía repetitivo. */}
            <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => toggleRutasPanel('routeEditor')}
                aria-expanded={openRutasPanel === 'routeEditor'}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-[#0A1E4A] shadow-[0_6px_18px_rgba(10,30,74,0.08)] transition-transform active:scale-[0.98] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white dark:shadow-[0_8px_20px_rgba(0,0,0,0.35)]"
              >
                {openRutasPanel === 'routeEditor' ? 'Ocultar opciones de ruta' : 'Cambiar origen o ruta'}
                {openRutasPanel === 'routeEditor' ? (
                  <ChevronDown className="h-4 w-4 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
                )}
              </button>
              {openRutasPanel === 'routeEditor' && (
                <div id="panel-ruta" className="mt-4">
                  <RouteSelector
                    routes={routes}
                    selectedRouteId={selectedRouteId}
                    onSelectRouteId={setSelectedRouteId}
                    onPickCatalogRoute={handlePickCatalogRoute}
                    originStop={originStop}
                    onChangeOriginStop={setOriginStop}
                    destinationStop={destinationStop}
                    onChangeDestinationStop={setDestinationStop}
                    intermediateStops={intermediateStops}
                    onAddIntermediateStop={() => setIntermediateStops((prev) => [...prev, ''])}
                    onRemoveIntermediateStop={(idx) =>
                      setIntermediateStops((prev) => prev.filter((_, i) => i !== idx))
                    }
                    onChangeIntermediateStop={(idx, val) =>
                      setIntermediateStops((prev) => prev.map((s, i) => (i === idx ? val : s)))
                    }
                    onOpenMap={() => setIsRadarOpen(true)}
                    availableStations={currentCitySystem.stations}
                    walkingMinutes={walkingMinutes}
                    onChangeWalkingMinutes={setWalkingMinutes}
                    bufferMinutes={bufferMinutes}
                    onChangeBufferMinutes={setBufferMinutes}
                    onCalculate={handleCalculate}
                    isConsulting={isConsulting}
                    currentTimeMs={currentTimeMs}
                    cityId={currentCitySystem.id}
                  />
                </div>
              )}
            </div>

            {/* Más opciones (2026-12-03, Jose: planificar no puede
                estar abajo): vive AQUÍ, justo bajo el tablero, como
                en TransMi App / Moovit: destino → opciones → tablero.
                Las filas siempre visibles; los paneles se abren
                debajo de las filas. */}
            <div>
              <h3 className="section-label" style={{ marginBottom: 0 }}>
                Más opciones
              </h3>
              <>
                  <div className="more-card mt-3">
                    <button type="button" onClick={() => toggleRutasPanel('followed')} aria-expanded={openRutasPanel === 'followed'} className="more-row">
                      <span className="more-ico"><Bell className="w-5 h-5" /></span>
                      <span>
                        <span className="more-name block">Seguir una línea</span>
                        <span className="more-sub block">Avisos solo de tus líneas: retrasos, cancelaciones y desvíos</span>
                      </span>
                      {openRutasPanel === 'followed' ? <ChevronDown className="w-4 h-4 duna-muted" /> : <ChevronRight className="w-4 h-4 duna-muted" />}
                    </button>
                    <button type="button" onClick={() => { toggleRutasPanel('stopDetail'); setStopDetailAutoNearest(false); }} aria-expanded={openRutasPanel === 'stopDetail'} className="more-row">
                      <span className="more-ico"><MapPin className="w-5 h-5" /></span>
                      <span>
                        <span className="more-name block">Detalle de paradero</span>
                        <span className="more-sub block">Todas las rutas de una parada y su llegada</span>
                      </span>
                      {openRutasPanel === 'stopDetail' ? <ChevronDown className="w-4 h-4 duna-muted" /> : <ChevronRight className="w-4 h-4 duna-muted" />}
                    </button>
                  </div>
                  {/* Fase 1: clima + alertas + origen de los tiempos (discreto). */}
                  <div className="mt-3">
                    <LiveRoutePanel
                      cityId={selectedCityId}
                      cityName={currentCitySystem.name}
                      liveSource={liveSource}
                      liveEtaMinutes={liveEtaMinutes}
                      liveVehicleDistanceKm={liveVehicleDistanceKm}
                    />
                  </div>
                  {/* Fase 5: seguir un bus por su código (solo Bogotá, feed en vivo). */}
                  {selectedCityId === 'bogota' && (
                    <div className="mt-3">
                      <BusTracker
                        cityId={selectedCityId}
                        initialCode={trackedBusCode ?? undefined}
                        followRequestId={trackedBusNonce}
                      />
                    </div>
                  )}
                  {openRutasPanel === 'followed' && (
                    <div id="panel-seguir" className="mt-3">
                      <FollowedLinesPanel
                        cityId={selectedCityId}
                        onFollowBus={handleFollowBus}
                        onSelectRoute={(routeCode) => {
                          const route = routes.find((r) => r.code === routeCode);
                          if (route) {
                            setSelectedRouteId(route.id);
                            handleCalculate();
                            window.setTimeout(() => {
                              document.querySelector('#resultadoCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }, 120);
                            return;
                          }
                          // Línea del catálogo completo (p. ej. A426):
                          // no está en las curadas; se registra y se
                          // selecciona desde el GTFS oficial.
                          void getRouteByCode(routeCode).then((entry) => {
                            if (!entry) return;
                            handlePickCatalogRoute(toAppRoute(entry));
                            handleCalculate();
                          });
                        }}
                      />
                    </div>
                  )}
                  {/* DETALLE DE PARADERO 2026-11-23: todas las rutas de
                      una parada, con llegada en vivo o estimada. */}
                  {openRutasPanel === 'stopDetail' && selectedCityId === 'bogota' && (
                    <div id="panel-paradero" className="mt-3">
                      <StopDetailPanel
                        autoNearest={stopDetailAutoNearest}
                        onSelectRoute={(routeCode) => {
                          const route = routes.find((r) => r.code === routeCode);
                          if (route) {
                            setSelectedRouteId(route.id);
                            handleCalculate();
                            window.setTimeout(() => {
                              document.querySelector('#resultadoCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }, 120);
                            return;
                          }
                          void getRouteByCode(routeCode).then((entry) => {
                            if (!entry) return;
                            handlePickCatalogRoute(toAppRoute(entry));
                            handleCalculate();
                          });
                        }}
                      />
                    </div>
                  )}
                  {/* RECORRIDO DEL VIAJE 2026-11-23: recorrido REAL del
                      GTFS (no el demo del tablero). Sin routeName: el
                      panel usa el long_name oficial (para H27: "Portal
                      Tunal"). Sin posición, la lista se muestra completa
                      sin progreso; el origen/destino que no esté en el
                      recorrido se ignora. */}
                  {openRutasPanel === 'journey' && selectedCityId === 'bogota' && currentRoute && (
                    <div id="panel-recorrido" className="mt-3">
                      <RouteJourneyPanel
                        routeCode={currentRoute.code}
                        originStopId={journeyOriginStopId}
                        destinationStopId={journeyDestinationStopId}
                        position={journeyPosition}
                        etaMs={boardedEtaMs}
                        onClose={() => {
                          setOpenRutasPanel(null);
                          setBoardedEtaMs(null);
                        }}
                      />
                    </div>
                  )}
              </>
            </div>

            {/* Clima bajo el cronómetro (Jose, 2026-12-01): vuelve
                debajo del tablero, visible y expandido. Si falla,
                no aparece. */}
            <div className="mt-3 flex justify-center">
              <WeatherChip cityId={selectedCityId} cityName={currentCitySystem.name} />
            </div>

            {/* HONESTIDAD — último bus (2026-11-23): si ya pasó el
                último bus oficial de la ruta, calculateDeparture
                devuelve null y el tablero muestra este texto en su
                lugar, en vez de contar hacia una salida fantasma.
                Mismo texto que el banner (LastBusBadge): una sola
                fuente de verdad (lastDepartureService). El banner de
                abajo sigue exigiendo departureCalculation, así el
                texto no se duplica. */}
            {hasCalculated && !departureCalculation && currentRoute && lastBusPassed && (
              <section
                id="resultadoCard"
                aria-label="Cuenta atrás de salida"
                className="text-center"
              >
                <p className="section-label next">
                  Próxima salida
                </p>
                <p className="mt-6 text-xl font-bold text-slate-500 dark:text-slate-400">
                  Ya salió el último bus de hoy
                </p>
              </section>
            )}

            {/* Último bus bajo el tablero; silencioso si no
                hay aviso (no deja espacio vacío). */}
            {showLastBusBanner && hasCalculated && departureCalculation && currentRoute && (
              <div className="mt-3">
                <LastBusBanner
                  routeCode={currentRoute.code}
                  nextDepartureMs={departureCalculation.targetBusArrivalMs}
                  headwayMinutes={currentRoute.headwayMinutes}
                  nowMs={currentTimeMs}
                />
              </div>
            )}

            {/* RECORRIDO DEL VIAJE 2026-11-23: botón discreto bajo el
                tablero, junto al banner de último bus. Abre el
                recorrido REAL del GTFS (para H27: hacia Portal Tunal,
                igual que el tablero y las favoritas desde el cambio
                2026-11-23). */}
            {selectedCityId === 'bogota' && currentRoute && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowMore(true);
                    toggleRutasPanel('journey');
                    window.setTimeout(() => {
                      document.querySelector('section[aria-label="Recorrido del viaje"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 200);
                  }}
                  aria-expanded={openRutasPanel === 'journey'}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A1E4A] dark:text-[#FFC400] hover:underline"
                >
                  <RouteIcon className="w-4 h-4" />
                  {openRutasPanel === 'journey' ? 'Ocultar recorrido del viaje' : 'Ver recorrido del viaje'}
                </button>
                <p className="mt-1 text-xs duna-muted">Tus paradas en orden, con la llegada estimada y el vagón y las puertas.</p>
              </div>
            )}

            {/* Avisos oficiales y viajes cancelados de la ruta actual
                (solo Bogotá, feed GTFS-RT). Ambos componentes son
                silenciosos: sin alertas vigentes ni cancelados por venir,
                no renderizan nada. */}
            <CancelledTripList trips={cancelledTrips} className="mt-3" />

            {/* Favoritas: lista simple, sin tarjetas. currentTimeMs SIEMPRE se pasa (bug NaN).
                boardCalculation = el cálculo del tablero, para que la favorita que describe
                la misma salida muestre los mismos minutos (Jose, 17:28 -05). */}
            <div className="mt-3">
            <FavoritesList
              favorites={favorites}
              routes={routes}
              currentTimeMs={currentTimeMs}
              boardCalculation={departureCalculation}
              onSelectFavorite={(fav) => {
                setSelectedRouteId(fav.routeId);
                setOriginStop(fav.stopName);
                setDestinationStop(fav.destinationStop ?? fav.customTitle);
                handleCalculate();
              }}
              onRemoveFavorite={(id) =>
                setFavorites((prev) => prev.filter((f) => f.id !== id))
              }
              onAddCurrentAsFavorite={addCurrentAsFavorite}
              liveSource={liveSource}
              selectedRouteId={selectedRouteId}
              selectedDestinationStop={destinationStop}
            />
            </div>

            {/* Mapa en vivo en la home (muestra): 360px, visible sin abrir modal. Más alto que antes (230px) para que la ruta completa, los dos pines y sus letreros se lean a simple vista (rediseño mapa 2026-11-23). */}
            <section aria-label="Mapa en vivo" className="mt-2">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="section-label" style={{ marginBottom: 0 }}>Mapa en vivo</h3>
                {/* «Ver mapa» (simplificación 2026-11-24): antes era fila
                    del grupo «Compartir y ver» del hub; ahora vive aquí,
                    siempre visible aunque el mapa falle. */}
                <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Tocar el mapa para elegir">
                  {(['origin', 'destination'] as const).map((mode) => (
                    <button key={mode} type="button" aria-pressed={mapPickMode === mode}
                      onClick={() => setMapPickMode(mode)}
                      className={`rounded-full px-2.5 py-1.5 text-[11px] font-black ${mapPickMode === mode ? 'bg-[#FFC400] text-[#071733]' : 'border border-[var(--border-subtle)] text-[#0A1E4A] dark:text-white'}`}>
                      {mode === 'origin' ? 'Origen' : 'Destino'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setIsRadarOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400]"
                >
                  <MapIcon className="w-4 h-4" />
                  Ver mapa
                </button>
              </div>
              {!mapError ? (
                <>
                <div ref={mapWrapRef} className="overflow-hidden rounded-[20px] border border-[var(--border-subtle)] bg-white dark:bg-[#050F2A] shadow-[var(--card-shadow)]">
                  {mapInView ? (
                    <Suspense fallback={<div className="flex h-[360px] items-center justify-center text-sm duna-muted">Cargando mapa…</div>}>
                      <TransitMapLibreContainer
                        key={selectedCityId}
                        cityId={selectedCityId}
                        cityName={currentCitySystem.name}
                        height="360px"
                        selectedRouteId={selectedRouteId}
                        selectedRouteCode={currentRoute?.code}
                        originStop={originStop}
                        destinationStop={destinationStop}
                        navyRouteLines
                        onError={() => setMapError(true)}
                        onFollowBus={handleFollowBus}
                        nextBusEtaMinutes={liveSource === 'en_vivo' ? liveEtaMinutes : undefined}
                        onPickPoint={(lat, lon) => void handleMapPickPoint(lat, lon)}
                      />
                    </Suspense>
                  ) : (
                    <div className="flex h-[360px] items-center justify-center text-sm duna-muted">Cargando mapa…</div>
                  )}
                </div>
                <p className="mt-2 px-1 text-[11px] font-semibold duna-muted">
                  Mantén presionado el mapa para poner tu {mapPickMode === 'origin' ? 'origen' : 'destino'} en la parada oficial más cercana.
                  {mapPickNote ? ` ${mapPickNote}` : ''}
                </p>
                {/* Tarjeta del viaje bajo el mapa (pines elegantes, Jose
                    2026-11-23): los nombres ya no van sobre el mapa. */}
                <div className="mt-2 flex items-center gap-1.5 px-1 text-[13px] font-semibold text-[#0A1E4A] dark:text-white">
                  <span className="text-[#0A1E4A]/55 dark:text-white/55">De:</span>
                  <span>{originStop.replace(/^Estación\s+/i, '')}</span>
                  <span aria-hidden="true" className="text-[#0A1E4A]/55 dark:text-white/55">→</span>
                  <span className="text-[#0A1E4A]/55 dark:text-white/55">A:</span>
                  <span>{destinationStop.replace(/^Estación\s+/i, '')}</span>
                </div>
                </>
              ) : (
                <div className="rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--card-shadow)] px-4 py-5 text-center">
                  <p className="text-xs duna-muted">
                    El mapa no cargó ahora mismo. Puedes abrirlo desde “Ver mapa”.
                  </p>
                </div>
              )}
            </section>

            {/* Ciudad, pasaje y eslogan: después del mapa. El
                buscador «¿Adónde vas?» y el clima ya viven arriba
                (Jose, 2026-12-01): el buscador abre Rutas y el clima
                va bajo el cronómetro. */}
            <div className="mt-7">
              <p className="text-sm text-center duna-muted">
                {currentCitySystem.name} · Pasaje ${currentCitySystem.fare.toLocaleString('es-CO')}
              </p>
            </div>

            {/* Alarma, detalle y reporte: después del mapa (como la muestra),
                para que Favoritas quede a la vista en la primera pantalla. */}
            {hasCalculated && departureCalculation && (
              <div className="mt-7">
              <DepartureActions
                calculation={departureCalculation}
                isAlarmActive={isAlarmActive && travelState === 'monitoring'}
                onToggleAlarm={toggleDepartureAlarm}
                onShare={() =>
                  shareTripViaWhatsApp({
                    routeCode: currentRoute?.code ?? '',
                    destinationStop,
                    estimatedArrivalDate: departureCalculation.targetBusArrivalMs,
                    cityName: currentCitySystem.name,
                  })
                }
                onOpenFocus={() => setIsFocusModeOpen(true)}
              />
              </div>
            )}

            <SupportEntry onSupport={() => setIsSubscriptionOpen(true)} />
            <AppFooter />
          </div>
        )}

        {/* Pestaña: Mi Tarjeta — solo saldo, viajes y Recargar */}
        {activeTab === 'tarjetas' && (
          <>
            {activeTuLlaveCard ? (
              <MiTarjetaSimple
                card={activeTuLlaveCard}
                fare={currentCitySystem.fare}
                citySystemName={activeTuLlaveCard.systemBrand || 'TuLlave'}
                transactions={tullaveTransactions}
                onOpenManager={() => {
                  setTuLlaveInitialTab('saldo');
                  setIsTuLlaveModalOpen(true);
                }}
              />
            ) : (
              <section aria-label="Mi tarjeta" className="pt-6 pb-2 text-left">
                <h2 className="section-label">Mi Tarjeta</h2>
                <div className="mt-3 rounded-2xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#071733] p-4">
                  <p className="font-bold text-slate-900 dark:text-white">Aún no tienes tarjetas</p>
                  <p className="text-sm duna-muted mt-1">Añade tu tarjeta para ver tu saldo y tus viajes. Solo queda guardada en tu teléfono.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setTuLlaveInitialTab('saldo');
                      setTuLlaveStartAdding(true);
                      setIsTuLlaveModalOpen(true);
                    }}
                    className="mt-3 px-4 py-2 rounded-full bg-[#FFC400] text-[#1A1400] font-bold text-sm"
                  >
                    Añade tu tarjeta
                  </button>
                </div>
              </section>
            )}
            {activeTuLlaveCard && activeTuLlaveCard.balance < currentCitySystem.fare * 2 && (
              <p role="alert" className="mt-3 rounded-2xl bg-[#FFF3C4] px-3 py-2 text-xs font-black text-[#7A5B00] dark:bg-[#FFC400]/15 dark:text-[#FFC400]">
                Saldo bajo: te alcanza para {Math.floor(activeTuLlaveCard.balance / currentCitySystem.fare)} viaje(s). Recarga antes de salir.
              </p>
            )}
            {/* Saldo TuLlave por NFC: solo lectura IsoDep en Android;
                al leer, actualiza Mi Tarjeta y el chip de Rutas. */}
            <TuLlaveNfcPanel fare={currentCitySystem.fare} onReadComplete={handleNfcReadComplete} />
            <div className="mt-3 flex flex-col gap-3">
              <MultipleCardsSelector
                cards={tullaveCards}
                activeCardId={activeTuLlaveCard?.id}
                onSelect={handleSelectCard}
                onAddAnother={() => { setTuLlaveInitialTab('saldo'); setTuLlaveStartAdding(true); setIsTuLlaveModalOpen(true); }}
                onRename={handleRenameCard}
              />
              <WeeklySpendCard transactions={tullaveTransactions} card={activeTuLlaveCard} />
              {selectedCityId === 'bogota' && <RechargeExternalButtons />}
            </div>
            <div className="mt-3">
              <TransferWindowWidget
                citySystem={currentCitySystem}
                onOpenCardManager={() => { setTuLlaveInitialTab('saldo'); setIsTuLlaveModalOpen(true); }}
              />
            </div>
            {/* Dónde recargar TuLlave en Bogotá 2026-11-23: puntos
                oficiales con fuente (solo Bogotá). */}
            {selectedCityId === 'bogota' && (
              <div className="mt-3">
                <TullaveRechargePanel />
              </div>
            )}
            {/* TransMiPass (simplificación 2026-11-24): antes fila del
                hub «Ayuda y servicios»; ahora sección informativa en
                Mi Tarjeta, después de los puntos de recarga. Solo
                Bogotá: el abono es del Sistema TransMilenio. */}
            {selectedCityId === 'bogota' && (
              <div className="mt-3">
                <TransMiPassPanel />
              </div>
            )}
            <SupportEntry onSupport={() => setIsSubscriptionOpen(true)} />
            <AppFooter />
          </>
        )}

        {/* Pestaña: Más servicios — antes Transbordo (2026-11-23):
            la barra sigue con 5 pestañas (Rutas / Ciudades / Más
            servicios / Mi Tarjeta / Alertas). El cronómetro de la
            ventana de transbordo se mudó a Rutas, bajo el tablero; el
            ejemplo de transbordo vive como texto en el tutorial, paso 5. */}
        {activeTab === 'servicios' && (
          <div className="pt-6">
            <h2 className="section-label">Más servicios</h2>
          {/* HUB "MÁS SERVICIOS" 2026-11-23: contenido de la
              pestaña «Más servicios», en 2 grupos que empiezan
              cerrados (simplificación 2026-11-24: «Tu viaje» 4 filas
              y «Ayuda y servicios» 4 filas; sin «Compartir y ver»).
              Icono, nombre, subtítulo y handler verbatim de la lista
              original; los paneles se montan debajo del hub, en esta
              misma pestaña. */}
            <MoreServicesHub
              forceOpenGroup={hubOpenGroup}
              groups={[
                {
                  id: 'tu-viaje',
                  title: 'Tu viaje',
                  sub: 'Rutas frecuentes, mini tablero, aviso al bajar y último bus',
                  items: [
                    {
                      id: 'horarios',
                      name: 'Rutas frecuentes programadas',
                      sub: 'Salidas programadas en tu teléfono',
                      icon: <CalendarClock className="w-5 h-5" />,
                      kind: 'toggle',
                      open: openServicePanel === 'schedule',
                      onClick: () => toggleServicePanel('schedule'),
                    },
                    {
                      id: 'mini-tablero',
                      name: 'Mini tablero en tu teléfono',
                      sub: 'Avisos de salida programados en tu teléfono',
                      icon: <Smartphone className="w-5 h-5" />,
                      kind: 'toggle',
                      open: openServicePanel === 'miniBoard',
                      onClick: () => toggleServicePanel('miniBoard'),
                    },
                    {
                      id: 'go-mode',
                      name: 'Modo GO · Avísame al bajar',
                      sub: 'Te avisa antes de bajar en tu parada',
                      icon: <BellRing className="w-5 h-5" />,
                      kind: 'toggle',
                      open: openServicePanel === 'goMode',
                      onClick: () => toggleServicePanel('goMode'),
                    },
                    {
                      id: 'ultimo-bus',
                      name: 'Último bus y conexión ajustada',
                      sub: 'Último bus del día',
                      icon: <Clock className="w-5 h-5" />,
                      kind: 'action',
                      onClick: () => {
                        // #resultadoCard vive en Rutas: cambia
                        // primero de pestaña y luego muestra el
                        // aviso y hace el scroll (150 ms, mismo
                        // patrón que Ajustes → Funciones).
                        setActiveTab('planear');
                        setShowLastBusBanner(true);
                        window.setTimeout(() => {
                          document.querySelector('#resultadoCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 150);
                      },
                    },
                  ],
                },
                {
                  id: 'ayuda-servicios',
                  title: 'Ayuda y servicios',
                  sub: 'Servicios cercanos, festivos, Emergencia 123 y reportes',
                  items: [
                    {
                      id: 'servicios-cercanos',
                      name: 'Servicios cercanos',
                      sub: 'Aeropuerto, bibliotecas, bicis, baños y salud',
                      icon: <MapPin className="w-5 h-5" />,
                      kind: 'toggle',
                      open: openServicePanel === 'nearbyServices',
                      onClick: () => toggleServicePanel('nearbyServices'),
                    },
                    {
                      id: 'festivos',
                      name: 'Calendario de festivos',
                      sub: 'Festivos y horario de domingo',
                      icon: <CalendarClock className="w-5 h-5" />,
                      kind: 'toggle',
                      open: openServicePanel === 'holidays',
                      onClick: () => toggleServicePanel('holidays'),
                    },
                    {
                      id: 'emergencia-123',
                      name: 'Emergencia 123',
                      sub: 'Línea única de emergencias, gratis 24 h',
                      icon: <Phone className="w-5 h-5" />,
                      kind: 'link',
                      href: 'tel:123',
                    },
                    {
                      id: 'mapa-esquematico',
                      name: 'Mapa esquemático troncal',
                      sub: 'Estaciones por corredor, sin conexión',
                      icon: <MapPin className="w-5 h-5" />,
                      kind: 'toggle',
                      open: openServicePanel === 'schematic',
                      onClick: () => toggleServicePanel('schematic'),
                    },
                    {
                      id: 'respaldo-idioma',
                      name: 'Respaldo e idioma / Backup & language',
                      sub: 'Favoritas sin cuenta · English',
                      icon: <Smartphone className="w-5 h-5" />,
                      kind: 'toggle',
                      open: openServicePanel === 'backupLang',
                      onClick: () => toggleServicePanel('backupLang'),
                    },
                    {
                      id: 'reportes',
                      name: 'Reportes de la comunidad',
                      sub: 'Avisos de otros pasajeros: bus lleno, tarde o desvío',
                      icon: <Users className="w-5 h-5" />,
                      kind: 'toggle',
                      open: openServicePanel === 'communityReports',
                      onClick: () => toggleServicePanel('communityReports'),
                    },
                  ],
                },
                /* El grupo «Compartir y ver» desapareció en la
                   simplificación 2026-11-24: compartir y pantalla
                   grande viven junto al tablero (DepartureActions,
                   solo con viaje calculado), «Ver mapa» en la tarjeta
                   del mapa de Rutas y la lista de salida sigue en el
                   icono «Antes de salir» del encabezado. */
              ]}
            />
          {openServicePanel === 'schedule' && (
            <div className="mt-3">
              <WeeklyRouteSchedule
                routes={routes}
                currentRouteId={selectedRouteId}
                originStop={originStop}
                destinationStop={destinationStop}
                onSelectRoute={(routeId, origin, dest) => {
                  setSelectedRouteId(routeId);
                  setOriginStop(origin);
                  setDestinationStop(dest);
                  handleCalculate();
                }}
              />
            </div>
          )}
          {/* BRECHAS vs TransMi App 2026-11-23: servicios cercanos
              y calendario de festivos (solo Bogotá). Desde la
              pestaña «Más servicios»: ya no siempre visibles.
              «Cerca» ya no tiene panel propio: vive en Detalle de
              paradero, en Rutas (simplificación 2026-11-24). */}
          {selectedCityId === 'bogota' && openServicePanel === 'nearbyServices' && (
            <div className="mt-3">
              <NearbyServicesPanel />
            </div>
          )}
          {selectedCityId === 'bogota' && openServicePanel === 'holidays' && (
            <div className="mt-3">
              <HolidayCalendarPanel />
            </div>
          )}
          {/* Mini tablero (Jose, 2026-12-01: "no funciona al
              seleccionarse"): antes solo se montaba si YA había un
              cálculo de salida; al tocar la opción sin calcular, no
              pasaba nada. Ahora se abre siempre que haya ruta y el
              panel muestra su texto honesto sin cálculo. */}
          {openServicePanel === 'miniBoard' && currentRoute && (
            <div className="mt-3">
              <MiniBoardPanel
                routeCode={currentRoute.code}
                routeName={currentRoute.name}
                routeType={currentRoute.type}
                currentRoute={currentRoute}
                originStop={originStop}
                destinationStop={destinationStop}
                totalSecondsRemaining={departureCalculation?.totalSecondsRemaining ?? null}
                departAtMs={departureCalculation?.targetBusArrivalMs}
                walkingMinutes={departureCalculation?.walkingMinutes}
                bufferMinutes={departureCalculation?.bufferMinutes}
                liveSource={liveSource}
                cityName={currentCitySystem.name}
              />
            </div>
          )}
          {/* Modo GO (2026-11-23). Planear viaje y seguir una
              línea se quedaron en Rutas. */}
          {openServicePanel === 'goMode' && (
            <div className="mt-3">
              <GoModePanel
                cityId={selectedCityId}
                cityName={currentCitySystem.name}
                favorites={favorites}
                defaultRouteCode={currentRoute?.code ?? ''}
                defaultDestinationName={destinationStop}
                onClose={() => setOpenServicePanel(null)}
              />
              {/* RECORRIDO DEL VIAJE 2026-11-23: dentro de la
                  sección de Modo GO, abre el mismo panel con el
                  recorrido real de la ruta actual. */}
              {selectedCityId === 'bogota' && currentRoute && (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => {
                      // El recorrido vive en Rutas: cambia de
                      // pestaña para que se vea al abrirlo.
                      setActiveTab('planear');
                      setShowMore(true);
                      setOpenRutasPanel('journey');
                      window.setTimeout(() => {
                        document.querySelector('section[aria-label="Recorrido del viaje"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 350);
                    }}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A1E4A] dark:text-[#FFC400] hover:underline"
                  >
                    <RouteIcon className="w-4 h-4" />
                    Ver recorrido del viaje
                  </button>
                </div>
              )}
            </div>
          )}
          {openServicePanel === 'schematic' && (<div className="mt-3"><SchematicMapPanel /></div>)}
          {openServicePanel === 'backupLang' && (<div className="mt-3 space-y-3"><BackupPanel /><LanguagePanel /></div>)}
          {openServicePanel === 'communityReports' && currentRoute && (
            <div className="mt-3">
              <CommunityReportsPanel
                routeCode={currentRoute.code}
                routeId={currentRoute.id}
              />
            </div>
          )}
          {/* El ejemplo de transbordo ya no se renderiza: su contenido
              vive como texto en el tutorial, paso 5 (simplificación
              2026-11-24). TransMiPass vive en Mi Tarjeta y PQR en
              Ajustes → Contacto. */}
            <SupportEntry onSupport={() => setIsSubscriptionOpen(true)} />
            <AppFooter />
          </div>
        )}

        {/* Pestaña: Ciudades */}
        {activeTab === 'ciudades' && (
          <>
            <CitiesExplorerTab
              selectedCityId={selectedCityId}
              onSelectCity={(cId) => {
                setSelectedCityId(cId);
                setActiveTab('planear');
              }}
              onOpenCardManager={() => setActiveTab('tarjetas')}
              onOpenFullScreenMap={() => setIsRadarOpen(true)}
            />
            <SupportEntry onSupport={() => setIsSubscriptionOpen(true)} />
            <AppFooter />
          </>
        )}

        {/* Pestaña: Alertas / Noticias */}
        {isAlertTab && (
          <>
            <BogotaNewsSection citySystem={currentCitySystem} />
            <SeismicAlertsPanel cityId={selectedCityId} />
            <SupportEntry onSupport={() => setIsSubscriptionOpen(true)} />
            <AppFooter />
          </>
        )}
      </div></main>

      <BottomNavDock
        activeTab={activeTab as any}
        onSelectTab={(tab) => {
          setActiveTab(tab);
        }}
        cardBalance={activeTuLlaveCard?.balance}
      />

      <RadarTacticoModal
        isOpen={isRadarOpen}
        onClose={() => setIsRadarOpen(false)}
        cityName={currentCitySystem.name}
        cityId={currentCitySystem.id}
        originStop={originStop}
        destinationStop={destinationStop}
        selectedRouteCode={currentRoute?.code}
        onFollowBus={handleFollowBus}
        routeType={currentRoute?.type}
        nextBusEtaMinutes={liveSource === 'en_vivo' ? liveEtaMinutes : undefined}
        board={
          departureCalculation && currentRoute
            ? {
                totalSecondsRemaining: departureCalculation.totalSecondsRemaining,
                routeCode: currentRoute.code,
                destination: destinationStop,
                originStop: departureCalculation.stopName,
                live: liveSource === 'en_vivo',
              }
            : null
        }
        onBoarded={handleBoarded}
      />

      <ChecklistDrawer
        isOpen={isChecklistOpen}
        onClose={() => setIsChecklistOpen(false)}
        items={checklist}
        onToggleItem={handleToggleChecklistItem}
        onResetItems={handleResetChecklist}
        onAddItem={handleAddChecklistItem}
      />

      <AppSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
        walkingMinutes={walkingMinutes}
        onChangeWalkingMinutes={setWalkingMinutes}
        bufferMinutes={bufferMinutes}
        onChangeBufferMinutes={setBufferMinutes}
        onOpenTutorial={() => {
          setTutorialInitialStep(0);
          setIsTutorialOpen(true);
        }}
        onOpenSubscriptionModal={() => setIsSubscriptionOpen(true)}
        onOpenCitiesTab={() => setActiveTab('ciudades')}
        onOpenChecklist={() => setIsChecklistOpen(true)}
        onOpenLegal={handleOpenLegal}
        onOpenFunction={handleOpenFunction}
        a11ySettings={a11ySettings}
        onChangeA11ySettings={handleChangeA11ySettings}
        assistantMode={assistantMode}
        onChangeAssistantMode={handleChangeAssistantMode}
        horizonte={horizonte}
        onChangeHorizonte={handleChangeHorizonte}
        cityName={currentCitySystem.name}
        pushPermission={pushPermission}
        onRequestPushPermission={() => void handleRequestPushPermission()}
      />

      <LegalReaderModal
        isOpen={isLegalOpen}
        onClose={() => setIsLegalOpen(false)}
        doc={getLegalDoc(legalDocId)}
      />

      {/* Apoyo voluntario a D' UNA (Jose, 19:15 -05): se abre desde
          Ajustes → "Apoyar a D' UNA". Antes no se montaba nunca. */}
      <SubscriptionModal
        isOpen={isSubscriptionOpen}
        onClose={() => setIsSubscriptionOpen(false)}
        isSubscribed={isSubscribed}
        onActivateSubscription={handleActivateSubscription}
        activeCard={activeTuLlaveCard}
      />

      <AppTutorialModal
        isOpen={isTutorialOpen}
        onClose={() => setIsTutorialOpen(false)}
        cityName={currentCitySystem.name}
        initialStep={tutorialInitialStep}
      />

      {departureCalculation && isFocusModeOpen && (
        <FocusDepartureMode
          isOpen={isFocusModeOpen}
          onClose={() => setIsFocusModeOpen(false)}
          calculation={departureCalculation}
          currentTimeMs={currentTimeMs}
          destinationStop={destinationStop}
          isAlarmActive={isAlarmActive && travelState === 'monitoring'}
          onToggleAlarm={toggleDepartureAlarm}
          onTestChime={() => playDepartureChime('test')}
        />
      )}

      <TuLlaveManagerModal
        isOpen={isTuLlaveModalOpen}
        onClose={() => {
          setIsTuLlaveModalOpen(false);
          setTuLlaveStartAdding(false);
        }}
        cards={tullaveCards}
        onUpdateCards={handleUpdateCards}
        transactions={tullaveTransactions}
        onUpdateTransactions={setTullaveTransactions}
        initialTab={tuLlaveInitialTab}
        activeCityId={selectedCityId}
        initialAddCard={tuLlaveStartAdding}
      />
    </div>
  );
}
