import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Ban,
  BusFront,
  CarFront,
  CheckCircle2,
  ChevronRight,
  CircleSlash,
  Clock3,
  Flag,
  LayoutDashboard,
  MessageCircle,
  MousePointerClick,
  OctagonX,
  Route as RouteIcon,
  Send,
  ShieldCheck,
  Sparkles,
  TrafficCone,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  aliasForPassenger,
  blockPassenger,
  getChatMessages,
  getP2PIdentity,
  joinRouteSwarm,
  leaveRouteSwarm,
  onP2PReport,
  onP2PPeers,
  reportChatMessage,
  shareChatViaP2P,
  P2P_CHAT_MAX_CHARS,
  type P2PReport,
  type P2PUnavailableReason,
} from '../services/p2pReports';
import {
  getP2PCommunityReports,
  saveReportAndQueue,
  type CommunityReport,
} from '../services/communityReportsService';
import {
  OCCUPANCY_LABELS,
  PREDEFINED_MESSAGE_TYPES,
  REPORT_TYPE_LABELS,
  type OccupancyLevel,
  type ReportType,
} from '../services/routeReportsService';
import {
  confirmarReporteSupabase,
  enviarMensajeRutaSupabase,
  leerConfirmacionesSupabase,
  leerMensajesRutaSupabase,
  leerReportesSupabase,
  supabaseConfigurado,
  type MensajeRuta,
  type ReporteCompartido,
} from '../services/supabaseReportsService';
import { validateChatAlias, validateChatText } from '../utils/chatFilter';

const CONFIRMED_KEY = 'duna_reportes_confirmados_v1';
const ALIAS_KEY = 'duna_chat_alias_v1';
const TIPO_LABEL: Record<string,string> = {
  lleno:'Bus lleno', demora:'Hay demora', no_ha_pasado:'No ha pasado',
  bus_paso:'Ya pasó / viene', desvio:'Desvío', otro:'Aviso de la ruta',
};
function loadConfirmed(): string[] { try { return JSON.parse(localStorage.getItem(CONFIRMED_KEY) || '[]') as string[]; } catch { return []; } }


/**
 * Red de pasajeros de la ruta abierta en el tablero.
 *
 * Al abrir el tablero, el teléfono entra a la red de esa ruta para hoy;
 * al cerrarlo o cambiar de ruta, sale. La píldora siempre dice la
 * verdad: conectados solo con pares reales, buscando con la red activa
 * y sin pares, o no disponible cuando este teléfono no puede entrar.
 * Al tocarla se abre el panel indicativo: qué es, cómo reportar en
 * 2 toques, qué reportaron los demás y cómo se cuida la privacidad.
 * En la interfaz nunca se nombra la tecnología que hay por dentro.
 */
type NetworkState =
  | { kind: 'sin_conectar' }
  | { kind: 'conectando' }
  | { kind: 'activa'; peers: number }
  | { kind: 'no_disponible'; reason?: P2PUnavailableReason };

const GUIDE_SEEN_KEY = 'duna_red_pasajeros_guia_v1';
const REPORT_TYPES: ReportType[] = ['lleno', 'tarde', 'no_paso'];

const REPORT_ICONS: Record<ReportType, React.ReactNode> = {
  lleno: <Users className="h-5 w-5" aria-hidden="true" />,
  tarde: <Clock3 className="h-5 w-5" aria-hidden="true" />,
  no_paso: <CircleSlash className="h-5 w-5" aria-hidden="true" />,
  ya_viene: <BusFront className="h-5 w-5" aria-hidden="true" />,
  viene_vacio: <Sparkles className="h-5 w-5" aria-hidden="true" />,
  trancon: <CarFront className="h-5 w-5" aria-hidden="true" />,
  estacion_cerrada: <OctagonX className="h-5 w-5" aria-hidden="true" />,
  desvio: <RouteIcon className="h-5 w-5" aria-hidden="true" />,
  accidente: <AlertTriangle className="h-5 w-5" aria-hidden="true" />,
};

const HOW_IT_WORKS = [
  {
    icon: <LayoutDashboard className="h-5 w-5" aria-hidden="true" />,
    title: 'Conecta con tu ruta',
    text: 'Toca la píldora y entras a la red de pasajeros de esa ruta.',
  },
  {
    icon: <MousePointerClick className="h-5 w-5" aria-hidden="true" />,
    title: 'Reporta lo que ves',
    text: 'Bus lleno, ya viene, hay trancón… en 2 toques. Y un chat corto con tu ruta.',
  },
  {
    icon: <Users className="h-5 w-5" aria-hidden="true" />,
    title: 'Los demás lo reciben',
    text: 'Los pasajeros de tu ruta lo reciben al instante y lo confirman.',
  },
];

function formatReportTime(timestampMs: number): string {
  return new Intl.DateTimeFormat('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'America/Bogota',
  }).format(new Date(timestampMs));
}

export const PassengerNetwork: React.FC<{ routeCode: string }> = ({ routeCode }) => {
  const [state, setState] = useState<NetworkState>({ kind: 'sin_conectar' });
  const [panelOpen, setPanelOpen] = useState(false);
  const [received, setReceived] = useState<CommunityReport[]>([]);
  const [lastReport, setLastReport] = useState<ReportType | null>(null);
  const [wagon, setWagon] = useState<string>('A');
  const [occupancySent, setOccupancySent] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<P2PReport[]>([]);
  const [myPub, setMyPub] = useState<string>('');
  const [draft, setDraft] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const chatListRef = useRef<HTMLDivElement>(null);
  const [sending, setSending] = useState(false);
  const [, setNowTick] = useState(0);
  const [sharedReports, setSharedReports] = useState<ReporteCompartido[]>([]);
  const [confirmCounts, setConfirmCounts] = useState<Record<string, number>>({});
  const [confirmedIds, setConfirmedIds] = useState<string[]>(loadConfirmed);
  const [sharedMessages, setSharedMessages] = useState<MensajeRuta[]>([]);
  const [alias, setAlias] = useState<string>(() => { try { return localStorage.getItem(ALIAS_KEY) || ''; } catch { return ''; } });
  // UNA sola lista de chat (Jose 2026-12-22: «salen dos chats»): el mismo
  // mensaje viaja teléfono a teléfono y por internet, pero se muestra una
  // sola vez, ordenado por hora. El duplicado local se oculta cuando ya
  // está en internet (mismo texto y hora cercana); si internet falla, el
  // local sigue visible. Los de otros también salen una sola vez.
  const unifiedChat = useMemo(() => {
    const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ');
    type Item = { key: string; text: string; ts: number; mine: boolean; label: string; p2p?: P2PReport };
    // Al mostrar también se filtra: un mensaje de internet que no pase
    // el filtro (groserías, teléfonos, enlaces) no se muestra, y un
    // alias que no lo pase se muestra como «Pasajero».
    const items: Item[] = sharedMessages
      .filter((msg) => validateChatText(msg.texto, 280).ok)
      .map((msg) => {
        const ts = new Date(msg.creado_en).getTime();
        const aliasOk = msg.alias && validateChatAlias(msg.alias).ok ? msg.alias : null;
        const mine = Boolean(alias.trim()) && (aliasOk || '').trim().toLowerCase() === alias.trim().toLowerCase();
        return { key: `net-${msg.id}`, text: msg.texto, ts, mine, label: mine ? `Tú · ${aliasOk}` : (aliasOk || 'Pasajero') };
      });
    for (const msg of chatMessages) {
      const text = msg.text || '';
      const mine = msg.pub === myPub;
      const dup = items.some((it) => norm(it.text) === norm(text) && Math.abs(it.ts - msg.ts) <= 5 * 60 * 1000 && (mine ? it.mine || !alias.trim() : true));
      if (dup) continue;
      items.push({ key: `p2p-${msg.id}`, text, ts: msg.ts, mine, label: mine ? `Tú · ${aliasForPassenger(msg.pub, routeCode)}` : aliasForPassenger(msg.pub, routeCode), p2p: msg });
    }
    return items.sort((a, b) => a.ts - b.ts);
  }, [sharedMessages, chatMessages, myPub, alias, routeCode]);
  // UNA sola sección de reportes (Jose 2026-12-22): internet y teléfono
  // a teléfono se fusionan; el estado vacío solo sale si no hay ninguno
  // por ningún canal, nunca debajo de reportes ya visibles.
  const unifiedReports = useMemo(() => {
    const sharedType: Record<string, ReportType | null> = {
      lleno: 'lleno', demora: 'tarde', no_ha_pasado: 'no_paso',
      bus_paso: 'ya_viene', desvio: 'desvio', otro: null,
    };
    type Item = {
      key: string; title: string; ts: number; count: number;
      type: ReportType | null; sharedId?: string; p2pCount?: boolean;
    };
    const items: Item[] = sharedReports.map((report) => ({
      key: `net-${report.id}`,
      title: report.texto_corto || TIPO_LABEL[report.tipo] || 'Aviso de la ruta',
      ts: new Date(report.creado_en).getTime(),
      count: confirmCounts[report.id] ?? 0,
      type: sharedType[report.tipo] ?? null,
      sharedId: report.id,
    }));
    for (const report of received) {
      const dup = items.some((it) => it.type === report.type && Math.abs(it.ts - report.timestampMs) <= 5 * 60 * 1000);
      if (dup) continue;
      items.push({
        key: `p2p-${report.id}`,
        title: report.wagon
          ? `Vagón ${report.wagon} · ${report.occupancy ? OCCUPANCY_LABELS[report.occupancy] : REPORT_TYPE_LABELS[report.type]}`
          : REPORT_TYPE_LABELS[report.type],
        ts: report.timestampMs,
        count: report.count ?? 1,
        type: report.type,
        p2pCount: true,
      });
    }
    return items.sort((a, b) => b.ts - a.ts);
  }, [sharedReports, received, confirmCounts]);
  const [guideSeen, setGuideSeen] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(GUIDE_SEEN_KEY));
    } catch {
      return true;
    }
  });
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const refreshReceived = useCallback(() => {
    setReceived(
      getP2PCommunityReports(routeCode).sort((a, b) => b.timestampMs - a.timestampMs),
    );
    setChatMessages(getChatMessages(routeCode));
  }, [routeCode]);

  useEffect(() => {
    void getP2PIdentity().then((idn) => setMyPub(idn.pub)).catch(() => {});
    const tick = window.setInterval(() => setNowTick((n) => n + 1), 30000);
    return () => window.clearInterval(tick);
  }, []);

  // BLINDAJE 2026-12-08: la red NO arranca sola al abrir la app ni el
  // tablero. El motor nativo solo se toca cuando el pasajero toca la
  // píldora para conectar; así un fallo del motor nunca cierra D' UNA
  // al abrirla (Jose, Android 11: "se abre y se cierra").
  const cleanupsRef = useRef<Array<() => Promise<void>>>([]);
  const connectingRef = useRef(false);
  const joinedRef = useRef(false);

  const disconnect = useCallback(() => {
    for (const off of cleanupsRef.current) void off();
    cleanupsRef.current = [];
    connectingRef.current = false;
    joinedRef.current = false;
    void leaveRouteSwarm();
  }, []);

  const connect = useCallback(async () => {
    if (connectingRef.current || joinedRef.current) return;
    connectingRef.current = true;
    setState({ kind: 'conectando' });
    refreshReceived();
    try {
      for (const off of cleanupsRef.current) void off();
      cleanupsRef.current = [];
      cleanupsRef.current.push(
        await onP2PReport(() => refreshReceived()),
      );
      cleanupsRef.current.push(
        await onP2PPeers((peers) => setState({ kind: 'activa', peers })),
      );
      const result = await joinRouteSwarm(routeCode);
      if (result.ok) {
        joinedRef.current = true;
        setState((prev) => (prev.kind === 'activa' ? prev : { kind: 'activa', peers: 0 }));
      } else {
        setState({ kind: 'no_disponible', reason: result.reason });
      }
    } catch {
      setState({ kind: 'no_disponible', reason: 'no_disponible' });
    } finally {
      // Sin esto, un primer intento fallido bloqueaba todo reintento
      // hasta cambiar de ruta: el chat parecía muerto.
      connectingRef.current = false;
    }
    refreshReceived();
  }, [routeCode, refreshReceived]);

  // Al cambiar de ruta o cerrar el tablero: salir y volver a
  // "sin conectar" (nunca reconectar solo).
  useEffect(() => {
    setState({ kind: 'sin_conectar' });
    setLastReport(null);
    refreshReceived();
    return () => disconnect();
  }, [routeCode, refreshReceived, disconnect]);

  useEffect(() => {
    const el = chatListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [unifiedChat.length, panelOpen]);

  useEffect(() => {
    if (!panelOpen) return;
    refreshReceived();
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPanelOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [panelOpen, refreshReceived]);

  const refreshShared = useCallback(async () => {
    if (!supabaseConfigurado()) return;
    const [reports, messages] = await Promise.all([
      leerReportesSupabase(routeCode),
      leerMensajesRutaSupabase(routeCode),
    ]);
    setSharedReports(reports);
    setSharedMessages(messages);
    setConfirmCounts(await leerConfirmacionesSupabase(reports.map((r) => r.id)));
  }, [routeCode]);

  useEffect(() => {
    if (!panelOpen) return;
    void refreshShared();
    const timer = window.setInterval(() => void refreshShared(), 15000);
    return () => window.clearInterval(timer);
  }, [panelOpen, refreshShared]);

  const handleConfirm = async (reporteId: string) => {
    if (confirmedIds.includes(reporteId)) return;
    const next = [...confirmedIds, reporteId].slice(-200);
    setConfirmedIds(next);
    try { localStorage.setItem(CONFIRMED_KEY, JSON.stringify(next)); } catch { /* sin almacenamiento */ }
    setConfirmCounts((prev) => ({ ...prev, [reporteId]: (prev[reporteId] ?? 0) + 1 }));
    await confirmarReporteSupabase(reporteId);
    void refreshShared();
  };

  const connected = state.kind === 'activa' && state.peers > 0;
  const unavailable = state.kind === 'no_disponible';
  const label =
    state.kind === 'sin_conectar'
      ? 'Red de pasajeros · toca para conectar'
      : state.kind === 'conectando'
      ? 'Conectando con pasajeros de tu ruta…'
      : unavailable
        ? 'Red de pasajeros no disponible en este teléfono'
        : connected
          ? `Pasajeros conectados ahora: ${state.peers}`
          : 'Buscando pasajeros de tu ruta…';

  const statusTitle =
    state.kind === 'sin_conectar'
      ? 'Toca para conectar con tu ruta'
      : unavailable
    ? 'No disponible en este teléfono'
    : connected
      ? `Pasajeros conectados ahora: ${state.peers}`
      : state.kind === 'conectando'
        ? 'Conectando con pasajeros de tu ruta…'
        : 'Buscando pasajeros de tu ruta…';

  const statusText =
    state.kind === 'sin_conectar'
      ? 'Al conectar entras a la red de pasajeros de tu ruta para hoy. Sin cuenta y sin mostrar quién eres.'
      : unavailable
    ? 'En este teléfono la red no puede abrirse. Puedes reportar igual: tu aviso se guarda y se comparte cuando la red esté disponible.'
    : connected
      ? 'Ya estás dentro. Lo que reportes llega a los pasajeros de tu ruta que están conectados ahora.'
      : 'Estás dentro de la red. En cuanto entre otro pasajero de tu ruta, lo verás aquí.';

  const markGuideSeen = () => {
    try {
      localStorage.setItem(GUIDE_SEEN_KEY, 'true');
    } catch {
      // Sin almacenamiento local, la guía simplemente vuelve a salir.
    }
    setGuideSeen(true);
  };

  const handleReport = (type: ReportType) => {
    saveReportAndQueue(routeCode, type);
    setLastReport(type);
  };
  const handleOccupancy = (occupancy: OccupancyLevel) => {
    const type: ReportType = occupancy === 'lleno' ? 'lleno' : 'viene_vacio';
    saveReportAndQueue(routeCode, type, undefined, { wagon, occupancy });
    setOccupancySent(`Vagón ${wagon} · ${OCCUPANCY_LABELS[occupancy]}`);
  };

  const CHAT_ERRORS: Record<string, string> = {
    enlace: 'Sin enlaces, por seguridad. Quita el enlace y envía de nuevo.',
    telefono: 'Sin teléfonos ni datos personales, por seguridad.',
    dato_personal: 'Sin correos ni datos personales, por seguridad.',
    groseria: 'Ese mensaje tiene una palabra que no va aquí. Escríbelo de otra forma.',
    spam: 'Eso parece spam. Escribe un mensaje claro y corto.',
    largo: `Máximo ${P2P_CHAT_MAX_CHARS} caracteres.`,
    espera: 'Espera unos segundos entre mensajes.',
    limite: 'Llegaste al límite de mensajes por hora en esta ruta.',
    vacio: 'Escribe algo primero.',
  };

  const handleSendChat = async () => {
    if (sending || !draft.trim()) return;
    // Filtro ANTES de enviar por cualquier camino (teléfono a teléfono
    // o internet): si el texto o el alias no pasan, no sale nada.
    const valid = validateChatText(draft);
    if (!valid.ok) {
      setChatNotice(null);
      setChatError(CHAT_ERRORS[valid.reason] ?? 'Ese mensaje no se puede enviar así.');
      return;
    }
    const validAlias = validateChatAlias(alias);
    if (!validAlias.ok) {
      setChatNotice(null);
      setChatError('Tu alias no va así: sin groserías, teléfonos, correos ni enlaces. Cámbialo y envía de nuevo.');
      return;
    }
    setSending(true);
    setChatError(null);
    setChatNotice(null);
    const textoEnviado = valid.text;
    const result = await shareChatViaP2P(routeCode, textoEnviado);
    // Chat de ruta compartido: también viaja por internet para quien
    // abra la ruta sin estar conectado teléfono a teléfono.
    const sharedOk = await enviarMensajeRutaSupabase(routeCode, textoEnviado, validAlias.text || undefined);
    if (sharedOk) void refreshShared();
    setSending(false);
    if (result.message || sharedOk) {
      setDraft('');
      refreshReceived();
      setChatNotice(
        sharedOk
          ? 'Mensaje enviado a tu ruta por internet.'
          : connected
            ? 'Mensaje enviado a los pasajeros conectados de tu ruta.'
            : 'Mensaje guardado. Se compartirá en cuanto entre otro pasajero de tu ruta (caduca a los 45 minutos).',
      );
    } else {
      setChatError(CHAT_ERRORS[result.reason ?? ''] ?? 'No se pudo enviar. Intenta de nuevo.');
    }
  };

  const agoLabel = (ts: number): string => {
    const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (mins < 1) return 'ahora';
    return mins === 1 ? 'hace 1 min' : `hace ${mins} min`;
  };

  const openTutorial = () => {
    markGuideSeen();
    setPanelOpen(false);
    window.dispatchEvent(
      new CustomEvent('duna:open-tutorial', { detail: { step: 'red-pasajeros' } }),
    );
  };

  return (
    <>
      <button
        type="button"
        onClick={() => { setPanelOpen(true); void connect(); }}
        aria-haspopup="dialog"
        aria-label={`${label}. Toca para ver cómo funciona la red de pasajeros.`}
        data-passenger-network={connected ? 'conectada' : state.kind}
        className={`mt-3 mx-auto flex w-fit max-w-full items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold shadow-[0_6px_18px_rgba(10,30,74,0.10)] transition active:scale-[0.98] ${
          connected
            ? 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]'
            : unavailable
              ? 'bg-white/70 text-[#44557A] dark:bg-[#0E2150] dark:text-[#9FB6E8]'
              : 'bg-white/80 text-[#0A1E4A] dark:bg-[#0E2150] dark:text-[#C7D5F5]'
        }`}
      >
        {unavailable ? (
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <>
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full motion-safe:animate-pulse ${
                connected ? 'bg-[#7DE8A8]' : 'bg-[#FFC400]'
              }`}
            />
            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </>
        )}
        <span aria-live="polite">{label}</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
      </button>

      {panelOpen &&
        createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-end justify-center bg-[#050F2A]/70 p-0 backdrop-blur-md motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 sm:items-center sm:p-4"
          role="presentation"
          onClick={() => setPanelOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="red-pasajeros-titulo"
            className="h-[94dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-[#F4F7FC] text-left shadow-2xl dark:bg-[#050F2A] sm:h-auto sm:max-h-[94dvh] sm:rounded-[2rem]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative overflow-hidden bg-gradient-to-br from-[#0A1E4A] via-[#071733] to-[#050F2A] px-5 pb-6 pt-5 text-white">
              <div
                aria-hidden="true"
                className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-[#FFC400]/25 blur-3xl"
              />
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFC400] text-[#071733] shadow-[0_10px_24px_rgba(255,196,0,0.35)]">
                    <Users className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[#FFC400]">
                      Tu ruta {routeCode}
                    </p>
                    <h3 id="red-pasajeros-titulo" className="text-2xl font-black leading-tight">
                      Red de pasajeros
                    </h3>
                  </div>
                </div>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  aria-label="Cerrar red de pasajeros"
                  className="rounded-2xl bg-white/10 p-2.5 text-white transition hover:bg-white/20 active:scale-95"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <p className="relative mt-4 text-sm font-semibold leading-relaxed text-[#DCE7FF]">
                Son los pasajeros de tu misma ruta conectados ahora, ayudándose entre sí. Sin
                cuenta, sin mostrar quién eres ni tu ubicación exacta.
              </p>
              <div className="relative mt-4 rounded-3xl border border-white/15 bg-white/10 p-4">
                <p className="flex items-center gap-2 text-sm font-black">
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rounded-full ${
                      connected
                        ? 'bg-[#7DE8A8]'
                        : unavailable
                          ? 'bg-[#FF8A8A]'
                          : 'bg-[#FFC400] motion-safe:animate-pulse'
                    }`}
                  />
                  {statusTitle}
                </p>
                <p className="mt-1.5 text-xs font-semibold leading-relaxed text-[#C7D5F5]">
                  {statusText}
                </p>
              </div>
            </div>

            <div className="space-y-6 px-5 py-5">
              <section aria-labelledby="red-reportar">
                <div className="flex items-center gap-2">
                  <BusFront className="h-5 w-5 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
                  <h4 id="red-reportar" className="text-base font-black text-[#0A1E4A] dark:text-white">
                    Reporta en 2 toques
                  </h4>
                </div>
                <p className="mt-1 text-xs font-semibold text-[#44557A] dark:text-[#9FB6E8]">
                  ¿Cómo va tu {routeCode} ahora? Toca una opción y listo.
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={`Reportar cómo va el ${routeCode}`}>
                  {REPORT_TYPES.map((type) => {
                    const selected = lastReport === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => handleReport(type)}
                        aria-pressed={selected}
                        className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-3xl border px-2 py-3 text-center text-xs font-black transition active:scale-[0.97] ${
                          selected
                            ? 'border-[#FFC400] bg-[#FFC400] text-[#071733] shadow-[0_10px_24px_rgba(255,196,0,0.35)]'
                            : 'border-[#0A1E4A]/10 bg-white text-[#0A1E4A] shadow-[0_8px_20px_rgba(10,30,74,0.07)] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white'
                        }`}
                      >
                        {REPORT_ICONS[type]}
                        {REPORT_TYPE_LABELS[type]}
                      </button>
                    );
                  })}
                </div>
                {lastReport && (
                  <p role="status" className="mt-3 flex items-center gap-1.5 text-xs font-black text-[#137547] dark:text-[#7DE8A8]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Gracias. Tu aviso «{REPORT_TYPE_LABELS[lastReport]}» quedó compartido con tu ruta.
                  </p>
                )}
              </section>

              <section aria-labelledby="red-vagon">
                <h4 id="red-vagon" className="text-base font-black text-[#0A1E4A] dark:text-white">¿Cómo va tu vagón?</h4>
                <p className="mt-1 text-xs font-semibold text-[#44557A] dark:text-[#9FB6E8]">Elige vagón y ocupación. Lo reportan pasajeros, caduca a los 45 minutos.</p>
                <div className="mt-3 flex gap-2" role="group" aria-label="Elegir vagón">
                  {['A','B','C','D'].map((w) => (
                    <button key={w} type="button" aria-pressed={wagon===w} onClick={() => setWagon(w)}
                      className={`flex-1 rounded-2xl border px-2 py-2.5 text-sm font-black ${wagon===w ? 'border-[#FFC400] bg-[#FFC400] text-[#071733]' : 'border-[#0A1E4A]/10 bg-white text-[#0A1E4A] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white'}`}>Vagón {w}</button>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Ocupación del vagón">
                  {(Object.keys(OCCUPANCY_LABELS) as OccupancyLevel[]).map((o) => (
                    <button key={o} type="button" onClick={() => handleOccupancy(o)}
                      className="rounded-2xl border border-[#0A1E4A]/10 bg-white px-2 py-3 text-xs font-black text-[#0A1E4A] active:scale-[0.97] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white">{OCCUPANCY_LABELS[o]}</button>
                  ))}
                </div>
                {occupancySent && <p role="status" className="mt-2 text-xs font-black text-[#137547] dark:text-[#7DE8A8]">Gracias. Reportaste {occupancySent}.</p>}
              </section>

              <section aria-labelledby="red-predefinidos">
                <div className="flex items-center gap-2">
                  <TrafficCone className="h-5 w-5 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
                  <h4 id="red-predefinidos" className="text-base font-black text-[#0A1E4A] dark:text-white">
                    Mensajes rápidos
                  </h4>
                </div>
                <p className="mt-1 text-xs font-semibold text-[#44557A] dark:text-[#9FB6E8]">
                  Un toque y tu ruta lo sabe. Caducan a los 45 minutos.
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Mensajes rápidos para tu ruta">
                  {PREDEFINED_MESSAGE_TYPES.map((type) => {
                    const selected = lastReport === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => handleReport(type)}
                        aria-pressed={selected}
                        className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-3xl border px-2 py-3 text-center text-xs font-black transition active:scale-[0.97] ${
                          selected
                            ? 'border-[#FFC400] bg-[#FFC400] text-[#071733] shadow-[0_10px_24px_rgba(255,196,0,0.35)]'
                            : 'border-[#0A1E4A]/10 bg-white text-[#0A1E4A] shadow-[0_8px_20px_rgba(10,30,74,0.07)] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white'
                        }`}
                      >
                        {REPORT_ICONS[type]}
                        {REPORT_TYPE_LABELS[type]}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section aria-labelledby="red-chat">
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-5 w-5 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
                  <h4 id="red-chat" className="text-base font-black text-[#0A1E4A] dark:text-white">
                    Chat de tu ruta
                  </h4>
                </div>
                <p className="mt-1 rounded-2xl bg-[#FFF3C4] px-3 py-2 text-xs font-black text-[#7A5B00] dark:bg-[#FFC400]/15 dark:text-[#FFC400]">
                  Chat anónimo de tu ruta. No compartas datos personales.
                </p>
                <div
                  ref={chatListRef}
                  data-chat-list="true"
                  className="mt-3 max-h-72 space-y-2 overflow-y-auto rounded-3xl border border-[#0A1E4A]/10 bg-white/70 p-3 dark:border-[#1E3570] dark:bg-[#0E2150]/70"
                  aria-live="polite"
                >
                  {unifiedChat.length === 0 ? (
                    <p className="px-1 py-3 text-center text-xs font-semibold leading-relaxed text-[#44557A] dark:text-[#9FB6E8]">
                      {connected
                        ? 'Todavía no hay mensajes. Saluda a tu ruta: «¿Ya pasó el bus?»'
                        : 'Aquí verás los mensajes de los pasajeros de tu ruta, con su hora. Caducan a los 45 minutos.'}
                    </p>
                  ) : (
                    unifiedChat.map((msg) => (
                      <div key={msg.key} className={`flex ${msg.mine ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[85%] rounded-3xl px-3.5 py-2.5 shadow-[0_6px_16px_rgba(10,30,74,0.08)] ${msg.mine ? 'rounded-br-md bg-[#FFC400] text-[#071733]' : 'rounded-bl-md bg-white text-[#0A1E4A] dark:bg-[#132A5E] dark:text-white'}`}>
                          <p className={`text-[11px] font-black ${msg.mine ? 'text-[#071733]/70' : 'text-[#44557A] dark:text-[#9FB6E8]'}`}>
                            {msg.label} · {formatReportTime(msg.ts)} · {agoLabel(msg.ts)}
                          </p>
                          <p className="mt-0.5 break-words text-sm font-semibold leading-snug">{msg.text}</p>
                          {!msg.mine && msg.p2p && (
                            <div className="mt-1.5 flex gap-3">
                              <button type="button" onClick={() => { reportChatMessage(msg.p2p!); refreshReceived(); }} className="flex items-center gap-1 text-[11px] font-black text-[#44557A] dark:text-[#9FB6E8]">
                                <Flag className="h-3 w-3" aria-hidden="true" /> Reportar
                              </button>
                              <button type="button" onClick={() => { blockPassenger(msg.p2p!.pub); refreshReceived(); }} className="flex items-center gap-1 text-[11px] font-black text-[#44557A] dark:text-[#9FB6E8]">
                                <Ban className="h-3 w-3" aria-hidden="true" /> Bloquear
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <label className="mt-3 block text-[11px] font-black text-[#44557A] dark:text-[#9FB6E8]">
                  Alias opcional (se ve junto a tu mensaje; no pongas tu nombre ni datos personales)
                  <input value={alias} maxLength={24} placeholder="Ej.: Pasajera del norte"
                    onChange={(e) => { setAlias(e.target.value); try { localStorage.setItem(ALIAS_KEY, e.target.value); } catch { /* sin almacenamiento */ } }}
                    className="mt-1 w-full rounded-2xl border border-[#0A1E4A]/15 bg-white px-3 py-2 text-sm font-semibold text-[#0A1E4A] outline-none focus:border-[#FFC400] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white" />
                </label>
                {/* El chat SIEMPRE se puede escribir (Jose 2026-12-20:
                    «no funciona»): antes el campo solo salía con otro
                    pasajero conectado y solo nunca se podía ni escribir.
                    Sin pares el mensaje queda guardado y se comparte al
                    entrar alguien (store-and-forward, caduca 45 min). */}
                <div>
                    <div className="mt-3 flex items-end gap-2">
                      <label className="sr-only" htmlFor="red-chat-input">Escribe un mensaje corto para tu ruta</label>
                      <textarea
                        id="red-chat-input"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value.slice(0, P2P_CHAT_MAX_CHARS))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void handleSendChat();
                          }
                        }}
                        rows={2}
                        maxLength={P2P_CHAT_MAX_CHARS}
                        placeholder={`Escribe a tu ${routeCode}… (máx. ${P2P_CHAT_MAX_CHARS})`}
                        className="min-h-12 flex-1 resize-none rounded-3xl border border-[#0A1E4A]/15 bg-white px-4 py-3 text-sm font-semibold text-[#0A1E4A] outline-none placeholder:text-[#7A89A8] focus:border-[#FFC400] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSendChat()}
                        disabled={sending || !draft.trim()}
                        aria-label="Enviar mensaje al chat de tu ruta"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFC400] text-[#071733] shadow-[0_10px_24px_rgba(255,196,0,0.35)] transition active:scale-95 disabled:opacity-40"
                      >
                        <Send className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-1.5 text-right text-[11px] font-bold text-[#7A89A8]">
                      {draft.length}/{P2P_CHAT_MAX_CHARS} · sin groserías, enlaces ni datos personales
                    </p>
                  <p className="mt-2 rounded-2xl border border-dashed border-[#0A1E4A]/20 bg-white/70 px-3 py-2.5 text-xs font-semibold leading-relaxed text-[#44557A] dark:border-[#1E3570] dark:bg-[#0E2150]/70 dark:text-[#9FB6E8]">
                    {connected
                      ? 'Hay pasajeros conectados: tu mensaje les llega ahora.'
                      : sharedMessages.length > 0
                        ? 'Ya hay mensajes de tu ruta por internet. Teléfono a teléfono aún no hay otro pasajero conectado, pero tu mensaje viaja por internet igual.'
                        : unavailable
                          ? 'En este teléfono la red teléfono a teléfono no puede abrirse ahora. Tu mensaje viaja por internet y queda guardado para tu ruta.'
                          : 'Todavía no hay otro pasajero conectado teléfono a teléfono. Escribe igual: tu mensaje viaja por internet y se comparte con tu ruta.'}
                  </p>
                  {chatNotice && (
                    <p role="status" className="mt-2 flex items-center gap-1.5 text-xs font-black text-[#137547] dark:text-[#7DE8A8]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {chatNotice}
                    </p>
                  )}
                </div>
                {chatError && (
                  <p role="alert" className="mt-2 text-xs font-black text-[#B3261E] dark:text-[#FF8A8A]">
                    {chatError}
                  </p>
                )}
              </section>

              <section aria-labelledby="red-reportes">
                <h4 id="red-reportes" className="text-base font-black text-[#0A1E4A] dark:text-white">
                  Reportes de tu ruta ahora
                </h4>
                {unifiedReports.length === 0 ? (
                  <div className="mt-3 rounded-3xl border border-dashed border-[#0A1E4A]/20 bg-white/70 p-4 dark:border-[#1E3570] dark:bg-[#0E2150]/70">
                    <p className="text-sm font-black text-[#0A1E4A] dark:text-white">
                      Todavía no hay reportes recibidos
                    </p>
                    <p className="mt-1 text-xs font-semibold leading-relaxed text-[#44557A] dark:text-[#9FB6E8]">
                      Cuando un pasajero de tu {routeCode} reporte algo, aparecerá aquí con su
                      hora y cuántos lo confirmaron. Sin inventar nada.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {unifiedReports.map((report) => {
                      const mine = report.sharedId ? confirmedIds.includes(report.sharedId) : false;
                      return (
                        <li key={report.key} className="flex items-start gap-3 rounded-3xl bg-white p-3.5 shadow-[0_8px_20px_rgba(10,30,74,0.07)] dark:bg-[#0E2150]">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF3C4] text-[#0A1E4A] dark:bg-[#FFC400]">
                            {report.type ? REPORT_ICONS[report.type] : <Sparkles className="h-5 w-5" aria-hidden="true" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="flex-1 text-sm font-black text-[#0A1E4A] dark:text-white">{report.title}</p>
                              {report.count >= 3 && (
                                <span className="rounded-full bg-[#137547] px-2 py-0.5 text-[11px] font-black text-white">Confirmado</span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs font-semibold text-[#44557A] dark:text-[#9FB6E8]">
                              {formatReportTime(report.ts)} · {agoLabel(report.ts)} · {report.p2pCount
                                ? (report.count === 1 ? '1 pasajero lo confirmó' : `${report.count} pasajeros lo confirmaron`)
                                : (report.count === 1 ? '1 confirmación' : `${report.count} confirmaciones`)}
                            </p>
                            {report.sharedId && (
                              <button type="button" disabled={mine} onClick={() => void handleConfirm(report.sharedId!)}
                                aria-pressed={mine}
                                className={`mt-2 rounded-full px-3 py-1.5 text-xs font-black transition active:scale-95 ${mine ? 'bg-[#E4F5EC] text-[#137547] dark:bg-[#137547]/25 dark:text-[#7DE8A8]' : 'bg-[#FFC400] text-[#071733]'}`}>
                                {mine ? 'Ya lo confirmaste' : 'Yo también lo vi'}
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section aria-labelledby="red-como-funciona">
                <h4 id="red-como-funciona" className="text-base font-black text-[#0A1E4A] dark:text-white">
                  Cómo funciona
                </h4>
                <ol className="mt-3 space-y-2">
                  {HOW_IT_WORKS.map((step, index) => (
                    <li
                      key={step.title}
                      className="flex gap-3 rounded-3xl bg-white p-3.5 shadow-[0_8px_20px_rgba(10,30,74,0.07)] dark:bg-[#0E2150]"
                    >
                      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0A1E4A] text-[#FFC400]">
                        {step.icon}
                        <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#FFC400] text-[11px] font-black text-[#071733]">
                          {index + 1}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-black text-[#0A1E4A] dark:text-white">{step.title}</p>
                        <p className="mt-0.5 text-xs font-semibold leading-relaxed text-[#44557A] dark:text-[#9FB6E8]">
                          {step.text}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              <section
                aria-labelledby="red-privacidad"
                className="rounded-3xl border border-[#0A1E4A]/10 bg-white p-4 dark:border-[#1E3570] dark:bg-[#0E2150]"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#137547] dark:text-[#7DE8A8]" aria-hidden="true" />
                  <h4 id="red-privacidad" className="text-base font-black text-[#0A1E4A] dark:text-white">
                    Tu privacidad, cuidada
                  </h4>
                </div>
                <ul className="mt-2.5 space-y-1.5 text-xs font-semibold leading-relaxed text-[#44557A] dark:text-[#C7D5F5]">
                  <li>Sin cuenta y sin tu nombre: nadie sabe quién reportó.</li>
                  <li>Cada aviso va firmado de forma anónima, para que no se pueda falsificar.</li>
                  <li>Los reportes caducan a los 45 minutos.</li>
                  <li>Sales de la red al cerrar el tablero de tu ruta.</li>
                </ul>
              </section>

              <div className="flex gap-2 pb-1">
                <button
                  type="button"
                  onClick={openTutorial}
                  className="flex-1 rounded-2xl bg-[#0A1E4A] px-4 py-3.5 text-sm font-black text-white shadow-[0_12px_26px_rgba(10,30,74,0.25)] transition active:scale-[0.98] dark:bg-[#FFC400] dark:text-[#071733]"
                >
                  Ver cómo funciona
                </button>
                <button
                  type="button"
                  onClick={() => {
                    markGuideSeen();
                    setPanelOpen(false);
                  }}
                  className="rounded-2xl border border-[#0A1E4A]/15 bg-white px-5 py-3.5 text-sm font-black text-[#0A1E4A] transition active:scale-[0.98] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
        )}
    </>
  );
};
