import React from 'react';
import {
  X,
  Settings,
  BookOpen,
  Sun,
  Moon,
  Bell,
  BellRing,
  Wifi,
  RefreshCw,
  HeartHandshake,
  MapPin,
  CheckCircle2,
  ShieldCheck,
  Footprints,
  Clock,
  Scale,
  FileText,
  Type,
  Contrast,
  Pause,
  Vibrate,
  Volume2,
  Flag,
  Route,
  Nfc,
  AlertTriangle,
  LocateFixed,
  Smartphone,
  CalendarClock,
  Ticket,
  MessageSquareWarning,
  Phone,
  Mail,
  Instagram,
  Facebook,
  Music2,
  ChevronDown,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { borrarTodosLosDatosLocales } from '../utils/borrarDatosLocales';
import { AppFooter } from './AppFooter';
import { HorizonteCiudad } from './HorizonteCiudad';
import { HORIZONTES_BOGOTA, type HorizonteChoice } from '../utils/horizonte';
import { PqrPanel } from './PqrPanel';
import { BuzonSugerencias } from './BuzonSugerencias';
import {
  A11ySettings,
  DEFAULT_A11Y_SETTINGS,
  TextSize,
  isVibrationSupported,
  TEST_VIBRATION_PATTERN,
} from '../utils/a11ySettings';
import { speakDepartureAnnouncement, isSpeechSupported } from '../utils/textToSpeech';
import {
  checkGtfsDataUpdate,
  formatGtfsDate,
  getGtfsDataInfo,
  type GtfsDataInfo,
} from '../services/gtfsDataService';

/** Clave de cada función nueva (2026-11-23) que Ajustes puede abrir.
    Las 5 últimas (2026-11-23) son funciones que ya existen en el hub
    «Más servicios», en «Más opciones» de Rutas, en Mi Tarjeta
    (TransMiPass) o en este mismo modal (PQR, en Contacto) y no tenían
    entrada en Funciones: servicios cercanos, festivos, TransMiPass,
    PQR y Emergencia 123. «Detalle de paradero» salió de la lista el
    2026-11-25: ya vive a 1 toque en Rutas → «Más opciones» y
    «¿Qué sale cerca de mí?» lo abre por GPS; como atajo no aportaba
    nada distinto. */
export type DunaFunctionKey =
  | 'go'
  | 'planner'
  | 'reports'
  | 'followed'
  | 'nfc'
  | 'cancelled'
  | 'cerca'
  | 'ultimo'
  | 'minitab'
  | 'recorrido'
  | 'servicios-cercanos'
  | 'festivos'
  | 'transmipass'
  | 'pqr'
  | 'emergencia';

interface FunctionRowDef {
  key: DunaFunctionKey;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  sub?: string;
}

/** Funciones — Uso diario (2026-11-25): solo los 8 atajos de todos
    los días, en el orden en que se usan en un viaje: dónde estoy,
    a dónde voy, que me avisen, mis líneas, reportar, el último bus,
    el saldo y los avisos en el teléfono. El resto vive bajo
    «Otras funciones», colapsado pero a 1 toque. Nada se pierde. */
const DAILY_FUNCTION_ROWS: readonly FunctionRowDef[] = [
  {
    key: 'cerca',
    icon: LocateFixed,
    title: '¿Qué sale cerca de mí?',
    sub: 'Tu parada más cercana y sus rutas, dentro de Detalle de paradero',
  },
  {
    key: 'planner',
    icon: Route,
    title: 'Planear viaje',
    sub: 'Origen → destino · 4 criterios. Hoy con datos locales.',
  },
  {
    key: 'go',
    icon: BellRing,
    title: 'Modo GO · Avísame al bajar',
  },
  {
    key: 'followed',
    icon: Bell,
    title: 'Seguir una línea',
    sub: 'Avisos solo de tus líneas.',
  },
  {
    key: 'reports',
    icon: Flag,
    title: 'Reportes de la comunidad',
    sub: 'Reporta si el bus va lleno o tarde.',
  },
  {
    key: 'ultimo',
    icon: Clock,
    title: 'Último bus y conexión ajustada',
    sub: 'Aviso del último bus del día con horario oficial y alerta cuando el transbordo es de menos de 5 minutos.',
  },
  {
    key: 'nfc',
    icon: Nfc,
    title: 'Saldo TuLlave por NFC',
    sub: 'Lee el saldo acercando la tarjeta, en Mi Tarjeta.',
  },
  {
    key: 'minitab',
    icon: Smartphone,
    title: 'Mini tablero en tu teléfono',
    sub: 'Avisos de salida programados en tu teléfono.',
  },
];

/** Funciones — Otras (2026-11-25): se usan de vez en cuando, no a
    diario: cancelados (solo cuando los hay), recorrido (solo con un
    viaje calculado), servicios cercanos y festivos (consultas
    ocasionales), TransMiPass (info en Mi Tarjeta), PQR (contacto
    ocasional) y Emergencia 123 (también en Más servicios y en el
    marcador del teléfono). */
const OTHER_FUNCTION_ROWS: readonly FunctionRowDef[] = [
  {
    key: 'cancelled',
    icon: AlertTriangle,
    title: 'Viajes cancelados y desvíos',
    sub: 'Si el feed oficial cancela tu viaje o desvía la ruta, lo verás bajo el tablero.',
  },
  {
    key: 'recorrido',
    icon: Footprints,
    title: 'Recorrido del viaje',
    sub: 'Las paradas de tu ruta en orden: las que ya pasaste y las que faltan, con nombre y dirección.',
  },
  {
    key: 'servicios-cercanos',
    icon: MapPin,
    title: 'Servicios cercanos',
    sub: 'Aeropuerto, bibliotecas, bicis, baños y salud.',
  },
  {
    key: 'festivos',
    icon: CalendarClock,
    title: 'Calendario de festivos',
  },
  {
    key: 'transmipass',
    icon: Ticket,
    title: 'TransMiPass',
    sub: 'Abono mensual, solo informativo, en Mi Tarjeta: sin venta dentro de D\' UNA.',
  },
  {
    key: 'pqr',
    icon: MessageSquareWarning,
    title: 'PQR',
    sub: 'Canales oficiales para peticiones, quejas y reclamos, en Ajustes → Contacto.',
  },
  {
    key: 'emergencia',
    icon: Phone,
    title: 'Emergencia 123',
    sub: 'Línea única de emergencias, gratis 24 h.',
  },
];

interface AppSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  themeMode: 'dark' | 'light';
  onToggleTheme: () => void;
  walkingMinutes?: number;
  onChangeWalkingMinutes?: (mins: number) => void;
  bufferMinutes?: number;
  onChangeBufferMinutes?: (mins: number) => void;
  onOpenTutorial?: () => void;
  onOpenCitiesTab?: () => void;
  onSyncCache?: () => void;
  cacheRoutesCount?: number;
  lastSyncFormatted?: string;
  isSyncingCache?: boolean;
  pushPermission?: string;
  onRequestPushPermission?: () => void;

  cityName?: string;
  isSubscribed?: boolean;
  onOpenSubscriptionModal?: () => void;
  onOpenChecklist?: () => void;
  onOpenLegal?: (docId: 'terminos' | 'privacidad') => void;
  /** Abre el panel de una función nueva, en su lugar actual
      («Más servicios», Rutas o Mi Tarjeta). */
  onOpenFunction?: (key: DunaFunctionKey) => void;
  /** Accesibilidad real: interruptores que funcionan (clases en <html>). */
  a11ySettings?: A11ySettings;
  onChangeA11ySettings?: (next: A11ySettings) => void;
  /** Modo Asistente opcional (Jose, 2026-12-20): apagado por defecto. */
  assistantMode?: boolean;
  onChangeAssistantMode?: (enabled: boolean) => void;
  horizonte?: HorizonteChoice;
  onChangeHorizonte?: (next: HorizonteChoice) => void;
  isDataSaverActive?: boolean;
  onToggleDataSaver?: () => void;
  originStop?: string;
  destinationStop?: string;
  routeCode?: string;
}

export const AppSettingsModal: React.FC<AppSettingsModalProps> = ({
  isOpen,
  onClose,
  themeMode,
  onToggleTheme,
  walkingMinutes,
  onChangeWalkingMinutes,
  bufferMinutes,
  onChangeBufferMinutes,
  onOpenTutorial,
  onOpenCitiesTab,
  onSyncCache,
  cacheRoutesCount = 42,
  lastSyncFormatted = 'Hoy',
  isSyncingCache = false,
  pushPermission = 'default',
  onRequestPushPermission,

  cityName = 'Bogotá D.C.',
  onOpenChecklist,
  onOpenSubscriptionModal,
  onOpenLegal,
  onOpenFunction,
  a11ySettings = DEFAULT_A11Y_SETTINGS,
  onChangeA11ySettings,
  assistantMode = false,
  onChangeAssistantMode,
  horizonte,
  onChangeHorizonte,
  isDataSaverActive = false,
  onToggleDataSaver,
  originStop = 'Origen',
  destinationStop = 'Destino',
  routeCode = 'TM',
}) => {
  // Fecha de las rutas en uso (actualización automática GTFS).
  const [gtfsInfo, setGtfsInfo] = React.useState<GtfsDataInfo | null>(null);
  const [gtfsChecking, setGtfsChecking] = React.useState(false);
  const [gtfsMessage, setGtfsMessage] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (isOpen) getGtfsDataInfo().then(setGtfsInfo).catch(() => {});
  }, [isOpen]);


  // «Otras funciones» empieza colapsado (2026-11-25): solo se ven
  // los 8 atajos de uso diario.
  const [showOtherFunctions, setShowOtherFunctions] = React.useState(false);
  // Horizonte colapsado (Jose, 2026-12-20): no saturar Ajustes con
  // las 20 opciones; se despliega solo al tocarlo.
  const [showHorizonte, setShowHorizonte] = React.useState(false);
  // «Borrar todo en este teléfono»: confirmación en dos pasos.
  const [borrarPaso, setBorrarPaso] = React.useState<0 | 1 | 2>(0);
  const [borrando, setBorrando] = React.useState(false);
  // Una fila de Funciones: «Abrir» cierra Ajustes y abre el panel en
  // su lugar actual. PQR no cierra: baja a Contacto dentro del modal.
  const renderFunctionRow = (row: FunctionRowDef, idx: number) => {
    const IconComp = row.icon;
    return (
      <div
        key={row.key}
        className={`flex items-center justify-between gap-3 ${
          idx > 0 ? 'pt-2.5 border-t border-slate-200 dark:border-[#1E3570]' : ''
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <IconComp className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-900 dark:text-white block">
              {row.title}
            </span>
            {row.sub && (
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                {row.sub}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            /* PQR (simplificación 2026-11-24): vive en
               Ajustes → Contacto, dentro de este mismo
               modal: se baja hasta ahí sin cerrar el modal
               ni llamar a onOpenFunction. */
            if (row.key === 'pqr') {
              document
                .getElementById('ajustes-contacto')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              return;
            }
            onClose();
            onOpenFunction?.(row.key);
          }}
          className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold whitespace-nowrap text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs shrink-0"
        >
          Abrir
        </button>
      </div>
    );
  };
  // Accesibilidad: cada interruptor persiste en localStorage (claves
  // duna_a11y_*) y se aplica al instante como clase en <html> (lo hace
  // App.tsx). "Probar" vibra una vez si el dispositivo lo soporta.
  const [vibrateTestMsg, setVibrateTestMsg] = React.useState<string | null>(null);
  const handleToggleA11y = (key: keyof A11ySettings) => {
    if (!onChangeA11ySettings) return;
    onChangeA11ySettings({ ...a11ySettings, [key]: !a11ySettings[key] });
  };
  // Tamaño de texto (Jose, 2026-12-01): tres tamaños de verdad —
  // Mediana, Grande y Más grande — en lugar del interruptor único.
  const handleTextSize = (size: TextSize) => {
    if (!onChangeA11ySettings) return;
    onChangeA11ySettings({ ...a11ySettings, textSize: size });
  };
  const handleTestVibration = () => {
    if (!isVibrationSupported()) {
      setVibrateTestMsg('Este dispositivo no vibra.');
      return;
    }
    try {
      navigator.vibrate(TEST_VIBRATION_PATTERN);
      setVibrateTestMsg('Vibrando… si no lo sentiste, revisa el modo silencio.');
    } catch {
      setVibrateTestMsg('Este dispositivo no vibra.');
    }
  };
  // Lectura en voz alta (rescatada del modal viejo, 2026-11-22):
  // "Probar" habla un anuncio de salida de ejemplo con la voz del
  // teléfono (Web Speech API, español de Colombia).
  const [voiceSpeaking, setVoiceSpeaking] = React.useState(false);
  const [voiceTestMsg, setVoiceTestMsg] = React.useState<string | null>(null);
  const handleTestVoice = async () => {
    if (!isSpeechSupported()) {
      setVoiceTestMsg('Este dispositivo no tiene voz disponible.');
      return;
    }
    setVoiceSpeaking(true);
    setVoiceTestMsg(null);
    await speakDepartureAnnouncement(
      'Atención. Tu bus hacia Portal Tunal sale en 4 minutos. Camina con calma hacia la estación.',
    );
    setVoiceSpeaking(false);
    setVoiceTestMsg('Anuncio de ejemplo hablado.');
  };

  if (!isOpen) return null;
  return (
    <div className="ajustes-modal fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl px-5 pt-5 pb-10 sm:px-6 sm:pt-6 sm:pb-10 shadow-2xl space-y-4 text-left max-h-[92dvh] overflow-y-auto overscroll-contain transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#1E3570] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400]">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                Ajustes
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                Personaliza alertas, modos y preferencias de viaje
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#050F2A] transition cursor-pointer"
            aria-label="Cerrar ajustes"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. VISUALIZACIÓN & TEMA (Diurno / Nocturno) */}
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
            Visualización & Modo
          </span>

          <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                {themeMode === 'dark' ? (
                  <Moon className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                ) : (
                  <Sun className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                )}
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block whitespace-nowrap">
                    Tema: {themeMode === 'dark' ? 'Modo Nocturno' : 'Modo Diurno'}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {themeMode === 'dark' ? 'Descansa la vista y ahorra batería' : 'Máximo contraste bajo el sol'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleTheme}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs shrink-0"
              >
                Cambiar a {themeMode === 'dark' ? 'Modo Día' : 'Modo Noche'}
              </button>
            </div>

            {/* Modo Asistente (Jose, 2026-12-20): opción personalizada,
                apagada por defecto; solo quien quiera la activa. */}
            {onChangeAssistantMode && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <Sparkles className="w-4 h-4 mt-[1px] shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" />
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Modo Asistente
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      En Rutas te habla claro: tu bus, Plan B y a qué hora salir. Solo si tú quieres.
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-center gap-1">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={assistantMode}
                    aria-label="Modo Asistente"
                    onClick={() => onChangeAssistantMode(!assistantMode)}
                    className={`relative h-8 w-14 shrink-0 rounded-full border transition-colors cursor-pointer ${assistantMode ? 'border-[#C9A227] bg-[#C9A227]' : 'border-slate-400 bg-slate-300 dark:border-[#3D5596] dark:bg-[#2A3F73]'}`}
                  >
                    <div className={`absolute left-1 top-1 h-[22px] w-[22px] rounded-full bg-white shadow ring-1 ring-slate-400/60 transition-transform ${assistantMode ? 'translate-x-6' : 'translate-x-0'}`} />
                  </button>
                  <span className="text-[9px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-300">
                    {assistantMode ? 'Activado' : 'Apagado'}
                  </span>
                </div>
              </div>
            )}

            {/* Horizonte de tu ciudad (Jose, 2026-12-20): colapsado
                por defecto para no saturar Ajustes; se despliega al
                tocarlo. Automático rota cada día, fijo el elegido,
                o sin horizonte. La cuadrícula solo sale en Fijo. */}
            {horizonte && onChangeHorizonte && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#1E3570]">
                <button
                  type="button"
                  aria-expanded={showHorizonte}
                  onClick={() => setShowHorizonte((v) => !v)}
                  className="horizonte-toggle flex w-full items-center justify-between gap-3 py-1 text-left cursor-pointer"
                >
                  <span className="min-w-0">
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">Horizonte de tu ciudad</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      {horizonte.mode === 'ninguno'
                        ? 'Sin horizonte · pantalla limpia'
                        : horizonte.mode === 'fijo'
                          ? `Fijo · ${HORIZONTES_BOGOTA.find((h) => h.id === horizonte.id)?.name ?? 'Bogotá'}`
                          : 'Automático · cambia cada día'}
                    </span>
                  </span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 dark:text-slate-300 transition-transform ${showHorizonte ? 'rotate-180' : ''}`} />
                </button>
                {showHorizonte && (
                  <>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">El dibujo sobre el tablero en Rutas. Cada ciudad tendrá el suyo.</span>
                    <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-[#071733] p-1" role="group" aria-label="Horizonte de tu ciudad">
                      {([['automatico','Automático'],['fijo','Fijo'],['ninguno','Sin horizonte']] as const).map(([mode,label])=>(
                        <button key={mode} type="button" aria-pressed={horizonte.mode===mode}
                          onClick={()=>onChangeHorizonte({...horizonte,mode})}
                          className={`rounded-lg px-2 py-1.5 text-xs font-extrabold cursor-pointer ${horizonte.mode===mode?'bg-[#0A1E4A] text-white dark:bg-[#0A1E4A] dark:text-white dark:ring-1 dark:ring-[#3D5596]':'text-slate-700 dark:text-slate-200'}`}>{label}</button>
                      ))}
                    </div>
                    {horizonte.mode==='automatico' && (
                      <span className="mt-2 block text-[10px] text-slate-500 dark:text-slate-400">Cada día verás un lugar distinto de Bogotá. Toca «Fijo» si quieres elegir uno.</span>
                    )}
                    {horizonte.mode==='fijo' && (
                      <div className="mt-2 grid grid-cols-4 gap-1.5">
                        {HORIZONTES_BOGOTA.map(h=>(
                          <button key={h.id} type="button" aria-pressed={horizonte.id===h.id} title={h.name}
                            onClick={()=>onChangeHorizonte({mode:'fijo',id:h.id})}
                            className={`rounded-lg border p-1 cursor-pointer bg-white dark:bg-[#071733] ${horizonte.id===h.id?'border-[#C9A227] ring-1 ring-[#C9A227]':'border-slate-200 dark:border-[#1E3570]'}`}>
                            <HorizonteCiudad id={h.id} mini />
                            <span className="block text-[8px] font-bold leading-tight text-slate-700 dark:text-slate-200">{h.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Tiempos de caminata y margen (si se pasan desde App.tsx) */}
            {typeof walkingMinutes === 'number' && onChangeWalkingMinutes && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between">
                <div className="flex items-start gap-2.5">
                  <Footprints className="w-4 h-4 mt-[1px] shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" />
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Caminata a estación: {walkingMinutes} min
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Tiempo estimado desde tu puerta al andén
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeWalkingMinutes(Math.max(1, walkingMinutes - 1))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] text-xs font-bold text-slate-700 dark:text-white cursor-pointer"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeWalkingMinutes(Math.min(45, walkingMinutes + 1))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] text-xs font-bold text-slate-700 dark:text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            {typeof bufferMinutes === 'number' && onChangeBufferMinutes && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between">
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 mt-[1px] shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" />
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Colchón de seguridad: {bufferMinutes} min
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Minutos extra para validar tarjeta y torniquete
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeBufferMinutes(Math.max(0, bufferMinutes - 1))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] text-xs font-bold text-slate-700 dark:text-white cursor-pointer"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeBufferMinutes(Math.min(15, bufferMinutes + 1))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] text-xs font-bold text-slate-700 dark:text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            {/* Lista Antes de Salir */}
            {onOpenChecklist && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 mt-[1px] shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" />
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Lista Antes de Salir de Casa
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Revisa tarjeta con saldo, llaves, celular con batería y paraguas
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenChecklist();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold whitespace-nowrap shrink-0 text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs"
                >
                  Abrir Lista
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 2. ACCESIBILIDAD — interruptores que funcionan de verdad:
            cada uno persiste en localStorage (claves duna_a11y_*) y se
            aplica al instante (las visuales como clase en <html>, lo
            hace App.tsx; la voz como guarda al llegar a YA). La voz
            en alto se rescató del modal viejo "Modo Apoyo &
            Accesibilidad" (eliminado el 2026-11-22): esto son ajustes
            de la app que se ven y se sienten al tocarlos. */}
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
            Accesibilidad
          </span>

          <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
            {/* Tamaño de texto: Mediana / Grande / Más grande. */}
            <div>
              <div className="flex items-start gap-2.5 min-w-0">
                <Type className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Tamaño de texto
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Aumenta el tamaño de los textos y los números de salida.
                  </span>
                </div>
              </div>
              <div
                className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-[#071733] p-1"
                role="group"
                aria-label="Tamaño de texto"
              >
                {(
                  [
                    { id: 'mediana' as const, label: 'Mediana' },
                    { id: 'grande' as const, label: 'Grande' },
                    { id: 'mas-grande' as const, label: 'Más grande' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={a11ySettings.textSize === opt.id}
                    onClick={() => handleTextSize(opt.id)}
                    className={`rounded-lg px-2 py-1.5 text-xs font-extrabold cursor-pointer ${
                      a11ySettings.textSize === opt.id
                        ? 'bg-[#FFC400] text-[#0A1E4A]'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {([
              {
                key: 'highContrast' as const,
                icon: Contrast,
                title: 'Alto contraste',
                sub: 'Textos y bordes con más contraste, de día y de noche.',
              },
              {
                key: 'reduceMotion' as const,
                icon: Pause,
                title: 'Reducir animaciones',
                sub: 'Las solapas, transiciones y giros se apagan o se acortan.',
              },
            ]).map((row) => {
              const IconComp = row.icon;
              const active = a11ySettings[row.key];
              return (
                <div key={row.key} className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <IconComp className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        {row.title}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {row.sub}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={active}
                    aria-label={row.title}
                    onClick={() => handleToggleA11y(row.key)}
                    className={`w-11 h-6 rounded-full transition-colors relative p-0.5 cursor-pointer shrink-0 ${
                      active ? 'bg-[#0A1E4A] dark:bg-[#FFC400]' : 'bg-slate-400 ring-1 ring-inset ring-slate-500/50 dark:bg-[#2A3F73] dark:ring-[#3D5596]'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow ring-1 ring-slate-400/60 transition-transform ${
                        active ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}

            {/* Alertas con vibración: vibra cuando hay una alerta.
                La alerta SIEMPRE se ve en pantalla (el tablero pasa a
                YA), nunca depende solo del sonido ni de la vibración. */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Vibrate className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Alertas con vibración
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Cuando hay una alerta, el teléfono vibra. La alerta se ve igual en pantalla.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleTestVibration}
                  className="px-2.5 py-1 text-[11px] font-semibold text-[#0A1E4A] dark:text-[#FFC400] bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] rounded-lg transition cursor-pointer"
                >
                  Probar
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={a11ySettings.alertVibration}
                  aria-label="Alertas con vibración"
                  onClick={() => handleToggleA11y('alertVibration')}
                  className={`w-11 h-6 rounded-full transition-colors relative p-0.5 cursor-pointer shrink-0 ${
                    a11ySettings.alertVibration ? 'bg-[#0A1E4A] dark:bg-[#FFC400]' : 'bg-slate-400 ring-1 ring-inset ring-slate-500/50 dark:bg-[#2A3F73] dark:ring-[#3D5596]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow ring-1 ring-slate-400/60 transition-transform ${
                      a11ySettings.alertVibration ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
            {/* Lectura en voz alta (rescatada del modal viejo, 2026-11-22):
                cuando el tablero llega a YA, la app anuncia la salida
                en voz alta. Por defecto apagada: solo suena si se activa.
                "Probar" habla un anuncio de ejemplo. */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Volume2 className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Lectura en voz alta
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Cuando tu bus sale, la app lo anuncia en voz alta. Para no depender de la vista.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleTestVoice}
                  disabled={voiceSpeaking}
                  className="px-2.5 py-1 text-[11px] font-semibold text-[#0A1E4A] dark:text-[#FFC400] bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] rounded-lg transition cursor-pointer disabled:opacity-50"
                >
                  {voiceSpeaking ? 'Hablando…' : 'Probar'}
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={a11ySettings.voiceAnnouncements}
                  aria-label="Lectura en voz alta"
                  onClick={() => handleToggleA11y('voiceAnnouncements')}
                  className={`w-11 h-6 rounded-full transition-colors relative p-0.5 cursor-pointer shrink-0 ${
                    a11ySettings.voiceAnnouncements ? 'bg-[#0A1E4A] dark:bg-[#FFC400]' : 'bg-slate-400 ring-1 ring-inset ring-slate-500/50 dark:bg-[#2A3F73] dark:ring-[#3D5596]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow ring-1 ring-slate-400/60 transition-transform ${
                      a11ySettings.voiceAnnouncements ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
            {voiceTestMsg && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-right">
                {voiceTestMsg}
              </p>
            )}
            {vibrateTestMsg && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-right">
                {vibrateTestMsg}
              </p>
            )}

            <p className="pt-1 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
              Las alertas siempre se ven en pantalla: el tablero muestra SAL EN y luego YA
              aunque el sonido o la vibración estén apagados.
            </p>
          </div>
        </div>

        {/* 3. TUTORIAL PRINCIPAL */}
        {onOpenTutorial && (
          <div className="p-4 rounded-xl bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#1E3570] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#0A1E4A] text-white font-bold shrink-0 shadow-xs">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                  Tutorial y Asesoría D' UNA
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Guía completa de apoyos y salidas exactas.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTutorial();
              }}
              className="px-3.5 py-2 bg-[#0A1E4A] hover:bg-[#0A1E4A] text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer shrink-0 active:scale-95"
            >
              Ver Guía
            </button>
          </div>
        )}

        {/* 4. FUNCIONES — cada fila abre su panel en su lugar actual:
            «Más servicios», Rutas («Más opciones»), Mi Tarjeta o este
            mismo modal (PQR baja a Contacto sin cerrar). Con honestidad:
            qué hace hoy cada una y qué necesita para completarse.
            Reestructurado 2026-11-25: «Uso diario» con los 8 atajos de
            todos los días a la vista; el resto bajo «Otras funciones»,
            colapsado pero a 1 toque. Nada se pierde, solo se ordena. */}
        {onOpenFunction && (
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
              Funciones
            </span>

            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-1">
              Uso diario
            </span>
            <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
              {DAILY_FUNCTION_ROWS.map((row, idx) => renderFunctionRow(row, idx))}
            </div>

            <button
              type="button"
              onClick={() => setShowOtherFunctions((v) => !v)}
              aria-expanded={showOtherFunctions}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] text-xs font-bold text-slate-900 dark:text-white cursor-pointer transition"
            >
              <span>Otras funciones · {OTHER_FUNCTION_ROWS.length}</span>
              <ChevronDown
                className={`w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] transition-transform ${
                  showOtherFunctions ? 'rotate-180' : ''
                }`}
              />
            </button>
            {showOtherFunctions && (
              <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
                {OTHER_FUNCTION_ROWS.map((row, idx) => renderFunctionRow(row, idx))}
              </div>
            )}
          </div>
        )}

        {/* 4. ALERTAS & SEGUNDO PLANO */}
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
            Alertas & Notificaciones
          </span>

          <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-start gap-2.5">
                <Bell className="w-4 h-4 mt-[1px] shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" />
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Alertas al Momento de Salir
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {pushPermission === 'granted'
                      ? 'Permiso activado · Programa tus avisos en el mini tablero'
                      : 'Permite avisos locales para salir a tiempo'}
                  </span>
                </div>
              </div>

              {onRequestPushPermission && pushPermission !== 'granted' ? (
                <button
                  type="button"
                  onClick={onRequestPushPermission}
                  className="px-3 py-1.5 rounded-xl bg-[#0A1E4A] text-white text-xs font-bold cursor-pointer transition shadow-2xs"
                >
                  Activar
                </button>
              ) : (
                <span className="text-[11px] font-bold text-[#0A1E4A] dark:text-[#FFC400] flex items-center gap-1 font-mono">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Activas
                </span>
              )}
            </div>


          </div>
        </div>

        {/* 5. MODO SIN CONEXIÓN & MENSAJERÍA DIRECTA */}
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
            Ahorro de Datos & Mensajería Directa
          </span>

          <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
            {onToggleDataSaver && (
              <div className="flex items-center justify-between">
                <div className="flex items-start gap-2.5">
                  <Wifi className="w-4 h-4 mt-[1px] shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" />
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Ahorro Extremo de Datos
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Prioriza datos locales fuera de wifi
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleDataSaver}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs ${
                    isDataSaverActive
                      ? 'bg-[#0A1E4A] text-white border border-[#0A1E4A]'
                      : 'bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E3570]'
                  }`}
                >
                  {isDataSaverActive ? 'Activado' : 'Desactivado'}
                </button>
              </div>
            )}

            {onSyncCache && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Caché Local para Estaciones
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {cacheRoutesCount} rutas y horarios protegidos · {lastSyncFormatted}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onSyncCache}
                  disabled={isSyncingCache}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCache ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                  Aviso por Mensaje SMS a Familiares
                </span>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Envía tu trayecto a tus contactos sin gastar megas
                </p>
              </div>

              <a
                href={`sms:?body=${encodeURIComponent(
                  `D' UNA: Voy en camino en la ruta ${routeCode} desde ${originStop} hacia ${destinationStop}. Tiempo estimado.`
                )}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400] hover:bg-[#EEEEEE] dark:hover:bg-[#050F2A] text-xs font-bold transition cursor-pointer shadow-2xs shrink-0"
              >
                <span>Enviar SMS</span>
              </a>
            </div>
          </div>
        </div>

        {/* 6. PRIVACIDAD & SEGURIDAD DE DATOS */}
        <div className="p-3 bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
            <div>
              <span className="text-xs font-bold text-slate-900 dark:text-white block">
                Privacidad y Protección Local
              </span>
              <span className="text-[10px] text-slate-600 dark:text-slate-400">
                Tus tarjetas, saldos y rutas permanecen guardados únicamente en tu dispositivo
              </span>
            </div>
          </div>
          <span className="text-[10px] font-mono font-bold text-[#0A1E4A] dark:text-[#FFC400] bg-white dark:bg-[#050F2A] px-2 py-0.5 rounded-full border border-[#E5E5E5] dark:border-[#FFC400] shrink-0">
            Seguro
          </span>
        </div>

        {/* 7. CIUDAD ACTIVA */}
        {onOpenCitiesTab && (
          <div className="p-3 bg-white dark:bg-[#050F2A] rounded-xl border border-slate-200 dark:border-[#1E3570] flex items-center justify-between">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 mt-[1px] shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" />
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                  Ciudad Activa: {cityName}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Cambia entre Bogotá, Medellín, Cali, Barranquilla o Bucaramanga
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCitiesTab();
              }}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs"
            >
              Cambiar
            </button>
          </div>
        )}

        {/* 8. APOYAR A D' UNA (Jose, 19:15 -05): el aporte voluntario
            existía como componente pero nunca se abría desde ningún
            sitio. Monto y frecuencia los elige quien apoya, y puede
            cancelarlo cuando quiera. */}
        {onOpenSubscriptionModal && (
          <div className="p-4 rounded-xl bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#0A1E4A] text-white font-bold shrink-0 shadow-xs">
                <HeartHandshake className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                  Apoyar a D' UNA
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Con tu apoyo D' UNA seguirá siendo una aplicación de movilidad completamente gratuita, sin anuncios ni complicaciones. El aporte es voluntario: tú eliges el monto y la frecuencia, y puedes cancelarlo cuando quieras.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSubscriptionModal();
              }}
              className="px-3.5 py-2 bg-[#0A1E4A] hover:bg-[#0A1E4A] text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer shrink-0 active:scale-95"
            >
              Apoyar
            </button>
          </div>
        )}

        {/* 8b. RUTAS — fecha de los datos GTFS y revisión manual.
            La actualización automática corre sola 1 vez al día. */}
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
            Rutas
          </span>
          <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Route className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    {gtfsInfo
                      ? `Rutas actualizadas al ${formatGtfsDate(gtfsInfo.version)}`
                      : 'Rutas de Bogotá'}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {gtfsMessage ??
                      'Se revisan solas una vez al día, sin pasar por Play Store.'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={gtfsChecking}
                onClick={async () => {
                  setGtfsChecking(true);
                  setGtfsMessage('Revisando…');
                  const result = await checkGtfsDataUpdate(true);
                  setGtfsChecking(false);
                  if (result.state === 'updated') {
                    setGtfsMessage(
                      `Actualizadas al ${formatGtfsDate(result.version)}. Reinicia la app para verlas.`,
                    );
                    getGtfsDataInfo().then(setGtfsInfo).catch(() => {});
                  } else if (result.state === 'current') {
                    setGtfsMessage('Ya tienes las rutas más recientes.');
                  } else {
                    setGtfsMessage('Sin conexión para revisar. Tus rutas siguen funcionando.');
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs shrink-0 disabled:opacity-50"
              >
                Revisar
              </button>
            </div>
          </div>
        </div>

        {/* 9. LEGAL — Términos y Privacidad. El documento de
            Atribuciones se retiró (Jose, 2026-12-01). Cada fila abre
            el lector legal con ese documento. */}
        {onOpenLegal && (
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
              Legal
            </span>

            <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Scale className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Términos y Condiciones de Uso
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Las reglas para usar D&rsquo; UNA · 23 de Diciembre de 2026
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLegal('terminos');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs shrink-0"
                >
                  Leer
                </button>
              </div>

              <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Política de Privacidad y Datos Personales
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Qué datos usamos y tus derechos (Ley 1581) · 23 de Diciembre de 2026
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLegal('privacidad');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs shrink-0"
                >
                  Leer
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 9b. BORRAR TODO — datos locales de la app, con
            confirmación en dos pasos. No toca la tarjeta física
            TuLlave ni su saldo. */}
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
            Tus datos en este teléfono
          </span>
          <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Trash2 className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Borrar todo en este teléfono
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Favoritos, tarjetas guardadas, ajustes y reportes locales
                  </span>
                </div>
              </div>
              {borrarPaso === 0 && (
                <button
                  type="button"
                  onClick={() => setBorrarPaso(1)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs shrink-0"
                >
                  Borrar todo
                </button>
              )}
            </div>

            {borrarPaso === 1 && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E3570] space-y-2.5">
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  Se borran de este teléfono tus favoritos y lugares, las tarjetas
                  TuLlave guardadas aquí (número, alias, saldo y movimientos leídos),
                  tus ajustes, alarmas, reportes locales y tu alias del chat. Las
                  rutas descargadas también se borran y se vuelven a descargar con
                  internet. La app queda como recién instalada.
                </p>
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  Tu tarjeta física TuLlave y su saldo real <strong>no se tocan</strong>:
                  eso vive en tu tarjeta, no en D&rsquo; UNA. Los reportes y mensajes
                  que ya enviaste vencen solos a los 45 minutos.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBorrarPaso(0)}
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#1E3570] cursor-pointer transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => setBorrarPaso(2)}
                    className="flex-1 px-3 py-2 rounded-xl bg-[#0A1E4A] text-white text-xs font-bold cursor-pointer transition active:scale-95"
                  >
                    Sí, quiero borrar
                  </button>
                </div>
              </div>
            )}

            {borrarPaso === 2 && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E3570] space-y-2.5">
                <p className="text-[11px] font-bold leading-relaxed text-slate-900 dark:text-white">
                  ¿Seguro? Esto no se puede deshacer.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={borrando}
                    onClick={() => setBorrarPaso(0)}
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#1E3570] cursor-pointer transition disabled:opacity-50"
                  >
                    Mejor no
                  </button>
                  <button
                    type="button"
                    disabled={borrando}
                    onClick={async () => {
                      setBorrando(true);
                      await borrarTodosLosDatosLocales();
                      window.location.reload();
                    }}
                    className="flex-1 px-3 py-2 rounded-xl bg-[#B3261E] text-white text-xs font-bold cursor-pointer transition active:scale-95 disabled:opacity-50"
                  >
                    {borrando ? 'Borrando…' : 'Borrar todo ahora'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 9c. CONTACTO — Sugerencias y/o reclamos.
            Correo oficial de D' UNA; Facebook activo, Instagram y TikTok próximamente.
            PQR (simplificación 2026-11-24): los 7 canales oficiales viven
            aquí, reutilizando PqrPanel; Funciones → PQR baja hasta este id. */}
        <div id="ajustes-contacto" className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
            Contacto — Sugerencias y/o reclamos
          </span>

          <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Mail className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Correo
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 break-all">
                    d.una.muevete@gmail.com
                  </span>
                </div>
              </div>
              <a
                href="mailto:d.una.muevete@gmail.com?subject=Sugerencia%20o%20reclamo%20-%20D%27%20UNA"
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs shrink-0"
              >
                Escribir
              </a>
            </div>

            <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Instagram className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Instagram
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Próximamente
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Facebook className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Facebook
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    D' UNA
                  </span>
                </div>
              </div>
              <a
                href="https://www.facebook.com/share/18gxasEtTh/"
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#FFC400] cursor-pointer transition shadow-2xs shrink-0"
              >
                Abrir
              </a>
            </div>

            <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Music2 className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    TikTok
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Próximamente
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Buzón de sugerencias y fallos: se envía por el correo
              del propio teléfono, sin servidor de por medio. */}
          <BuzonSugerencias />

          {/* PQR: los 7 canales oficiales de TransMilenio y la Alcaldía
              (Línea 195, (601) 482 4304, Bogotá Te Escucha, correo,
              presencial, Recaudo Bogotá y 123). Antes fila del hub. */}
          <PqrPanel />
        </div>

        {/* Footer */}
        <AppFooter className="pt-3 pb-1 text-center text-[11px] font-semibold text-slate-500 dark:text-[#A9BBE4] border-t border-slate-100 dark:border-[#1E3570]" />
      </div>
    </div>
  );
};
