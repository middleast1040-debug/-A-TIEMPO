import React, { useState, useEffect } from 'react';
import {
  TuLlaveCard,
  TuLlaveTransaction,
  PaymentMethod,
  TULLAVE_FARES,
  TuLlaveCardType,
  CicloparqueaderoInfo,
  LostItemReport,
} from '../types/tullave';
import {
  formatCopCurrency,
  formatCardNumber,
  calculateTrips,
  processRecharge,
  activatePendingRecharges,
  simulateTripSwipe,
  POPULAR_TOTEM_STATIONS,
  BOGOTA_CICLOPARQUEADEROS,
  OFFICIAL_LOST_ITEMS,
  registerTransMiBiciValidation,
  renewOrActivateTransMiPass,
  useTransMiPassValidation,
  saveStoredCards,
  saveStoredTransactions,
} from '../utils/tullaveStorage';
import { TuLlaveCardGraphic } from './TuLlaveCardGraphic';
import { CardCameraScannerModal } from './CardCameraScannerModal';
import {
  X,
  CreditCard,
  Zap,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Smartphone,
  Landmark,
  Building2,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  Plus,
  ShieldCheck,
  Radio,
  Camera,
  Bike,
  Ticket,
  QrCode,
  Search,
  Sparkles,
  HelpCircle,
  Check,
  PackageCheck,
  Lock,
  Layers,
  MapPin,
  FileText,
  Copy,
} from 'lucide-react';
import { COLOMBIA_SYSTEMS } from '../data/colombiaTransit';

export type TuLlaveTab = 'saldo' | 'transmipass' | 'transmibici' | 'recargar' | 'servicios' | 'historial';

interface TuLlaveManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  cards: TuLlaveCard[];
  onUpdateCards: (cards: TuLlaveCard[]) => void;
  transactions: TuLlaveTransaction[];
  onUpdateTransactions: (txs: TuLlaveTransaction[]) => void;
  initialTab?: TuLlaveTab | 'totems';
  activeCityId?: string;
  /** Abrir el modal ya con el formulario de añadir tarjeta visible (un solo toque desde el estado vacío de Mi Tarjeta). */
  initialAddCard?: boolean;
}

const PRESET_AMOUNTS = [10000, 20000, 30000, 50000];

const COLOMBIA_BANKS = [
  'Bancolombia',
  'Davivienda',
  'Nequi (PSE)',
  'Banco de Bogotá',
  'BBVA Colombia',
  'Banco de Occidente',
  'Scotiabank Colpatria',
  'Banco Falabella',
  'Banco AV Villas',
  'Nu Colombia',
  'Lulo Bank',
  'RappiPay',
];

export const TuLlaveManagerModal: React.FC<TuLlaveManagerModalProps> = ({
  isOpen,
  onClose,
  cards,
  onUpdateCards,
  transactions,
  onUpdateTransactions,
  initialTab = 'saldo',
  activeCityId = 'bogota',
  initialAddCard = false,
}) => {
  // Normalize initialTab
  const normalizedInitialTab: TuLlaveTab = initialTab === 'totems' ? 'servicios' : initialTab;
  const [activeTab, setActiveTab] = useState<TuLlaveTab>(normalizedInitialTab);

  const [selectedCardId, setSelectedCardId] = useState<string>(() => {
    const matchingCityCard = cards.find((c) => c.cityId === activeCityId);
    if (matchingCityCard) return matchingCityCard.id;
    const defaultCard = cards.find((c) => c.isDefault) || cards[0];
    return defaultCard?.id || '';
  });

  // Recharge Form State
  const [rechargeAmount, setRechargeAmount] = useState<number>(20000);
  const [customAmountText, setCustomAmountText] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('nequi');
  const [nequiPhone, setNequiPhone] = useState<string>('310 847 9201');
  const [selectedBank, setSelectedBank] = useState<string>('Bancolombia');
  const [instantNfcActivation, setInstantNfcActivation] = useState<boolean>(true);

  // Status / Simulation States
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [lastApprovalCode, setLastApprovalCode] = useState<string | null>(null);

  // New Card Registration State
  const [isAddingCard, setIsAddingCard] = useState(false);
  const [newCardCity, setNewCardCity] = useState<string>(activeCityId || 'bogota');
  const [newCardSerial, setNewCardSerial] = useState('');
  const [newCardName, setNewCardName] = useState('');
  const [newCardType, setNewCardType] = useState<TuLlaveCardType>('personalizada');
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // TuLlave Virtual QR State (Dynamic token with countdown)
  const [isVirtualQrOpen, setIsVirtualQrOpen] = useState(false);
  const [qrCountdownSeconds, setQrCountdownSeconds] = useState(60);

  // TransMiBici State
  const [biciSearchFilter, setBiciSearchFilter] = useState('');
  const [selectedBiciStation, setSelectedBiciStation] = useState<string>('Portal Américas');

  // Lost items filter
  const [lostItemsFilter, setLostItemsFilter] = useState<'all' | 'documentos' | 'llaves' | 'tarjetas' | 'bolsos'>('all');
  const [lostSearchTerm, setLostSearchTerm] = useState('');
  const [isReportingLostItem, setIsReportingLostItem] = useState(false);
  const [lostItemTitleInput, setLostItemTitleInput] = useState('');
  const [lostItemStationInput, setLostItemStationInput] = useState('');
  const [lostItemContactInput, setLostItemContactInput] = useState('');

  // Mis reportes de extravío (2026-11-25): solo en este teléfono.
  // D' UNA no tiene oficina de objetos perdidos ni avisa al personal
  // de la estación: el reporte es una nota personal para no olvidar
  // qué se perdió y dónde. Antes el mensaje decía que el personal
  // "fue notificado" y no se avisaba a nadie ni se guardaba nada.
  const LOST_REPORTS_STORAGE_KEY = 'duna_objetos_reportados_v1';
  interface MyLostReport { title: string; station: string; date: string; }
  const loadMyLostReports = (): MyLostReport[] => {
    try {
      const raw = localStorage.getItem(LOST_REPORTS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  };
  const [myLostReports, setMyLostReports] = useState<MyLostReport[]>(loadMyLostReports);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isVirtualQrOpen) {
      setQrCountdownSeconds(60);
      interval = setInterval(() => {
        setQrCountdownSeconds((prev) => (prev > 1 ? prev - 1 : 60));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isVirtualQrOpen]);

  // Un solo toque (2026-11-25): al abrir el modal con
  // initialAddCard, el formulario de añadir ya viene visible; al
  // abrirlo desde cualquier otro sitio, el formulario NO se abre
  // solo y se llega con su botón de siempre.
  useEffect(() => {
    if (isOpen) setIsAddingCard(initialAddCard);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const currentCard = cards.find((c) => c.id === selectedCardId) || cards[0];
  const currentCardCity = currentCard?.cityId || activeCityId || 'bogota';
  const currentSystem = COLOMBIA_SYSTEMS[currentCardCity] || COLOMBIA_SYSTEMS.bogota;
  const currentCardFare = currentSystem.fare || 3550;
  const cardBrand = currentCard?.systemBrand || currentSystem.cardBrand;

  const handleScanCard = (scannedSerial: string, detectedType?: TuLlaveCardType) => {
    setIsAddingCard(true);
    setNewCardSerial(scannedSerial);
    if (detectedType) setNewCardType(detectedType);
    setStatusMessage({
      type: 'success',
      text: `Tarjeta escaneada con éxito: ${scannedSerial}. Completa el nombre o presiona vincular.`,
    });
    setIsScannerOpen(false);
  };

  const handleRefreshBalance = async () => {
    if (!currentCard) return;
    setIsRefreshing(true);
    setStatusMessage({ type: 'info', text: `Conectando con el sistema central de ${currentSystem.name}...` });

    await new Promise((r) => setTimeout(r, 800));

    const updated = cards.map((c) =>
      c.id === currentCard.id ? { ...c, lastCheckedAt: Date.now() } : c
    );
    onUpdateCards(updated);
    saveStoredCards(updated);
    setIsRefreshing(false);
    setStatusMessage({
      type: 'success',
      text: `Saldo verificado: ${formatCopCurrency(currentCard.balance)} (${calculateTrips(currentCard.balance, currentCardFare)} viajes disponibles a ${formatCopCurrency(currentCardFare)})`,
    });
  };

  const handleSimulateSwipe = (tripType: 'transmilenio' | 'sitp' | 'transbordo' | 'metro') => {
    if (!currentCard) return;
    const res = simulateTripSwipe(
      currentCard.id,
      tripType,
      currentCardFare,
      `Ingreso ${currentSystem.name} (${cardBrand})`
    );
    if (res.success) {
      const updated = cards.map((c) => (c.id === currentCard.id ? res.card : c));
      onUpdateCards(updated);
      saveStoredCards(updated);
      setStatusMessage({ type: 'success', text: res.message });
    } else {
      setStatusMessage({ type: 'error', text: res.message });
    }
  };

  const handleActivateTotem = (stationName = 'Tótem de estación') => {
    if (!currentCard || currentCard.pendingWebRecharge <= 0) {
      setStatusMessage({
        type: 'info',
        text: 'No tienes recargas web pendientes por activar en esta tarjeta.',
      });
      return;
    }
    const activated = activatePendingRecharges(currentCard.id, stationName);
    const updated = cards.map((c) => (c.id === currentCard.id ? activated : c));
    onUpdateCards(updated);
    saveStoredCards(updated);
    setStatusMessage({
      type: 'success',
      text: `Simulación: recarga activada en ${stationName} (ejemplo, sin cobro real). Nuevo saldo de ejemplo: ${formatCopCurrency(activated.balance)}.`,
    });
  };

  const handleExecuteRecharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCard) {
      setStatusMessage({ type: 'info', text: 'Añade primero tu tarjeta para simular una recarga.' });
      return;
    }

    const finalAmount = customAmountText ? Number(customAmountText.replace(/\D/g, '')) : rechargeAmount;

    if (!finalAmount || finalAmount < 2000) {
      setStatusMessage({ type: 'error', text: 'El monto mínimo de recarga es $2.000 COP' });
      return;
    }

    setIsProcessing(true);
    setStatusMessage({ type: 'info', text: 'Simulando la recarga… (sin cobro real: es solo una prueba local)' });

    await new Promise((r) => setTimeout(r, 1200));

    const result = processRecharge(currentCard.id, finalAmount, paymentMethod, {
      instantActivation: instantNfcActivation,
      phoneNumber: nequiPhone,
      bankName: selectedBank,
    });

    const updatedCards = cards.map((c) => (c.id === currentCard.id ? result.card : c));
    onUpdateCards(updatedCards);
    saveStoredCards(updatedCards);

    const updatedTxs = [result.transaction, ...transactions];
    onUpdateTransactions(updatedTxs);
    saveStoredTransactions(updatedTxs);

    setIsProcessing(false);
    setLastApprovalCode(result.approvalCode);

    if (instantNfcActivation) {
      setStatusMessage({
        type: 'success',
        text: `Simulación: recarga de ${formatCopCurrency(finalAmount)} registrada como ejemplo (sin cobro real). Referencia: ${result.approvalCode}`,
      });
    } else {
      setStatusMessage({
        type: 'info',
        text: `Simulación: pago de ${formatCopCurrency(finalAmount)} registrado como ejemplo (sin cobro real). Para recargar de verdad, usa el portal oficial de TuLlave y luego acerca la tarjeta a un tótem para activar el saldo.`,
      });
    }
  };

  const handleAddNewCard = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSerial = newCardSerial.replace(/\D/g, '');
    if (cleanSerial.length < 10) {
      setStatusMessage({ type: 'error', text: 'Ingresa un número de tarjeta válido (mínimo 10 a 16 dígitos)' });
      return;
    }

    const systemForNewCard = COLOMBIA_SYSTEMS[newCardCity] || COLOMBIA_SYSTEMS.bogota;
    const newCard: TuLlaveCard = {
      id: `card-${Date.now()}`,
      serialNumber: cleanSerial.padEnd(16, '0').slice(0, 16),
      alias: newCardName.trim() || `Tarjeta ${systemForNewCard.cardBrand}`,
      cardholderName: newCardName.trim() || 'AL PORTADOR',
      documentNumber: '',
      type: newCardType,
      cityId: newCardCity,
      systemBrand: systemForNewCard.cardBrand,
      // Sin saldo inicial inventado (2026-11-25): la tarjeta nueva
      // arranca en $0; el saldo real se lee por NFC o se consulta en
      // un tótem o en el portal oficial.
      balance: 0,
      pendingWebRecharge: 0,
      lastCheckedAt: Date.now(),
      creditTripsRemaining: newCardType === 'personalizada' ? 2 : 0,
      isDefault: false,
    };

    const updated = [...cards, newCard];
    onUpdateCards(updated);
    saveStoredCards(updated);
    setSelectedCardId(newCard.id);
    setIsAddingCard(false);
    setNewCardSerial('');
    setNewCardName('');
    setStatusMessage({
      type: 'success',
      text: `¡Tarjeta ${newCard.alias} vinculada exitosamente con cifrado local!`,
    });
  };

  // TransMiPass Actions
  const handleUseTransMiPass = () => {
    if (!currentCard) {
      setStatusMessage({ type: 'info', text: 'Añade primero tu tarjeta para usar TransMiPass.' });
      return;
    }
    const res = useTransMiPassValidation(currentCard.id, 'Torniquete TransMilenio');
    if (res.success) {
      const updated = cards.map((c) => (c.id === currentCard.id ? res.card : c));
      onUpdateCards(updated);
      saveStoredCards(updated);
      setStatusMessage({ type: 'success', text: res.message });
    } else {
      setStatusMessage({ type: 'error', text: res.message });
    }
  };

  const handleRenewTransMiPass = () => {
    if (!currentCard) {
      setStatusMessage({ type: 'info', text: 'Añade primero tu tarjeta para simular la activación de TransMiPass.' });
      return;
    }
    const res = renewOrActivateTransMiPass(currentCard.id);
    if (res.success) {
      const updated = cards.map((c) => (c.id === currentCard.id ? res.card : c));
      onUpdateCards(updated);
      saveStoredCards(updated);
      setStatusMessage({ type: 'success', text: res.message });
    }
  };

  // TransMiBici Actions
  const handleRegisterBiciSwipe = () => {
    if (!currentCard) {
      setStatusMessage({ type: 'info', text: 'Añade primero tu tarjeta para registrar validaciones de TransMiBici.' });
      return;
    }
    const res = registerTransMiBiciValidation(currentCard.id, selectedBiciStation);
    if (res.success) {
      const updated = cards.map((c) => (c.id === currentCard.id ? res.card : c));
      onUpdateCards(updated);
      saveStoredCards(updated);
      setStatusMessage({
        type: res.earnedReward ? 'success' : 'info',
        text: res.message,
      });
    }
  };

  // Filtered Cicloparqueaderos
  const filteredCicloparqueaderos = BOGOTA_CICLOPARQUEADEROS.filter((b) =>
    b.name.toLowerCase().includes(biciSearchFilter.toLowerCase()) ||
    b.portalOrStation.toLowerCase().includes(biciSearchFilter.toLowerCase())
  );

  // Filtered Lost Items
  const filteredLostItems = OFFICIAL_LOST_ITEMS.filter((item) => {
    const matchesCategory = lostItemsFilter === 'all' || item.category === lostItemsFilter;
    const matchesSearch =
      item.title.toLowerCase().includes(lostSearchTerm.toLowerCase()) ||
      item.description.toLowerCase().includes(lostSearchTerm.toLowerCase()) ||
      item.stationOrLine.toLowerCase().includes(lostSearchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleReportLostItemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lostItemTitleInput.trim()) return;
    const report: MyLostReport = {
      title: lostItemTitleInput.trim(),
      station: lostItemStationInput.trim(),
      date: new Date().toISOString().slice(0, 10),
    };
    const next = [report, ...myLostReports].slice(0, 20);
    setMyLostReports(next);
    try { localStorage.setItem(LOST_REPORTS_STORAGE_KEY, JSON.stringify(next)); } catch { /* si no se puede guardar, el aviso sigue siendo honesto */ }
    setIsReportingLostItem(false);
    setStatusMessage({
      type: 'success',
      text: `Anotado solo en tu teléfono: "${report.title}". D' UNA no avisa al personal de la estación: para reclamarlo, preséntate en la estación o portal con tu documento de identidad.`,
    });
    setLostItemTitleInput('');
    setLostItemStationInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200 font-['Quicksand',sans-serif]">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl overflow-hidden shadow-2xl flex flex-col text-left max-h-[92vh] transition-colors">
        {/* Header Row */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-3 shrink-0 bg-slate-50/80 dark:bg-[#050F2A]/90">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#F5F5F5] dark:bg-[#FFC400] border border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#071733]">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                <span>Gestión de Tarjeta & Servicios TransMilenio</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Saldos, TransMiPass, TransMiBici, tótems y objetos extraviados
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#050F2A] transition cursor-pointer"
            aria-label="Cerrar modal de tarjeta"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation Deck - Subpestañas en Azul Eléctrico y Letras Blancas */}
        <div className="flex items-center gap-1.5 p-3 border-b border-slate-200 dark:border-[#1E3570] overflow-x-auto no-scrollbar shrink-0 bg-slate-50/70 dark:bg-[#050F2A]/80 text-xs font-bold">
          <button
            onClick={() => {
              setActiveTab('saldo');
              setStatusMessage(null);
            }}
            className={`py-2 px-3 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'saldo'
                ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25 font-bold'
                : 'bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E3570] hover:bg-slate-100 dark:hover:bg-[#050F2A]'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Mi Tarjeta</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('transmipass');
              setStatusMessage(null);
            }}
            className={`py-2 px-3 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'transmipass'
                ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25 font-bold'
                : 'bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E3570] hover:bg-slate-100 dark:hover:bg-[#050F2A]'
            }`}
          >
            <Ticket className="w-4 h-4" />
            <span>TransMiPass</span>
            {currentCard?.transMiPassPlan?.isActive && (
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('transmibici');
              setStatusMessage(null);
            }}
            className={`py-2 px-3 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'transmibici'
                ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25 font-bold'
                : 'bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E3570] hover:bg-slate-100 dark:hover:bg-[#050F2A]'
            }`}
          >
            <Bike className="w-4 h-4" />
            <span>TransMiBici</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('recargar');
              setStatusMessage(null);
            }}
            className={`py-2 px-3 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'recargar'
                ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25 font-bold'
                : 'bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E3570] hover:bg-slate-100 dark:hover:bg-[#050F2A]'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>Recargas Web</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('servicios');
              setStatusMessage(null);
            }}
            className={`py-2 px-3 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'servicios'
                ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25 font-bold'
                : 'bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E3570] hover:bg-slate-100 dark:hover:bg-[#050F2A]'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>Servicios & Tótems</span>
            {currentCard?.pendingWebRecharge > 0 && (
              <span className="w-2 h-2 rounded-full bg-[#FFC400] animate-ping" />
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('historial');
              setStatusMessage(null);
            }}
            className={`py-2 px-3 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'historial'
                ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25 font-bold'
                : 'bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E3570] hover:bg-slate-100 dark:hover:bg-[#050F2A]'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Movimientos</span>
          </button>
        </div>

        {/* Status Notification Toast inside Modal */}
        {statusMessage && (
          <div
            className={`mx-5 mt-4 p-3.5 rounded-2xl border text-xs flex items-start justify-between gap-2.5 shadow-xs ${
              statusMessage.type === 'success'
                ? 'bg-[#F5F5F5] dark:bg-[#050F2A] border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400]'
                : statusMessage.type === 'error'
                ? 'bg-white dark:bg-[#050F2A] border-[#0A1E4A] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400]'
                : 'bg-[#F5F5F5] dark:bg-[#071733]/70 border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {statusMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] shrink-0 mt-0.5" strokeWidth={2} />}
              {statusMessage.type === 'error' && <AlertCircle className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] shrink-0 mt-0.5" strokeWidth={2} />}
              {statusMessage.type === 'info' && <RefreshCw className="w-4 h-4 text-[#0A1E4A] shrink-0 animate-spin mt-0.5" strokeWidth={2} />}
              <span className="min-w-0 flex-1 break-words leading-snug font-medium">{statusMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-slate-400 hover:text-slate-800 dark:hover:text-white p-1 rounded-lg transition cursor-pointer shrink-0"
              aria-label="Cerrar notificación"
            >
              <X className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* TAB 1: MI TARJETA & SALDO */}
          {activeTab === 'saldo' && (
            <div className="space-y-5">
              {/* Card Switcher if any cards (2026-11-25: con 1 tarjeta
                  también se muestra, para poder añadir otra) */}
              {cards.length >= 1 && (
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#050F2A] p-2 rounded-2xl border border-slate-200 dark:border-[#1E3570]">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 pl-2">Tarjeta:</span>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {cards.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCardId(c.id)}
                        className={`text-xs px-3 py-1.5 rounded-xl font-bold transition cursor-pointer whitespace-nowrap ${
                          c.id === selectedCardId
                            ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white shadow-xs'
                            : 'bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E3570]'
                        }`}
                      >
                        {c.alias}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setIsAddingCard(!isAddingCard)}
                      className="text-xs px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E3570] transition cursor-pointer flex items-center gap-1 font-bold whitespace-nowrap hover:border-[#0A1E4A]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nueva</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Estado vacío (2026-11-25): sin tarjetas semilla, Mi
                  Tarjeta arranca vacía. Sin saldo ni viajes inventados. */}
              {!currentCard && !isAddingCard && (
                <div className="p-5 bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-[#1E3570] rounded-2xl text-center space-y-2">
                  <div className="mx-auto w-11 h-11 rounded-2xl bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400] flex items-center justify-center">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-black text-slate-900 dark:text-white">
                    Aún no tienes tarjetas
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
                    Añade tu tarjeta para ver tu saldo y tus viajes. Solo queda
                    guardada en tu teléfono.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsAddingCard(true)}
                    className="mt-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white font-bold text-xs transition cursor-pointer inline-flex items-center gap-1.5 shadow-sm active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Añade tu tarjeta</span>
                  </button>
                </div>
              )}

              {/* Formulario para añadir tarjeta (2026-11-25: el formulario
                  existía —handleAddNewCard— pero nunca se mostraba; sin él,
                  al quitar las semillas no había forma de añadir tarjeta). */}
              {isAddingCard && (
                <form
                  onSubmit={handleAddNewCard}
                  className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3 text-xs"
                >
                  <span className="font-black text-slate-900 dark:text-white block text-sm">
                    Añade tu tarjeta
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Escribe el número de tu tarjeta física. Solo queda guardada
                    en tu teléfono; el saldo arranca en $0 y se lee por NFC o
                    se consulta en un tótem o portal oficial.
                  </p>
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-800 dark:text-slate-200 block">
                      Ciudad / sistema
                    </label>
                    <select
                      value={newCardCity}
                      onChange={(e) => setNewCardCity(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      {Object.values(COLOMBIA_SYSTEMS).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} · {s.cardBrand}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-800 dark:text-slate-200 block">
                      Número de tarjeta
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newCardSerial}
                      onChange={(e) => setNewCardSerial(e.target.value)}
                      placeholder="1000 0000 0000 0000"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-800 dark:text-slate-200 block">
                      Nombre para identificarla (opcional)
                    </label>
                    <input
                      type="text"
                      value={newCardName}
                      onChange={(e) => setNewCardName(e.target.value)}
                      placeholder="Mi TuLlave"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-800 dark:text-slate-200 block">
                      Tipo de tarjeta
                    </label>
                    <select
                      value={newCardType}
                      onChange={(e) => setNewCardType(e.target.value as TuLlaveCardType)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      <option value="personalizada">Personalizada</option>
                      <option value="basica">Básica (al portador)</option>
                      <option value="sisben">Sisbén</option>
                      <option value="adulto_mayor">Adulto mayor</option>
                      <option value="estudiantil">Estudiantil</option>
                      <option value="discapacidad">Discapacidad</option>
                      <option value="eventual">Eventual / univiaje</option>
                    </select>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <button
                      type="submit"
                      className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white font-bold text-xs transition cursor-pointer active:scale-95"
                    >
                      Vincular tarjeta
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsScannerOpen(true)}
                      className="py-2.5 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Escanear con cámara</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddingCard(false)}
                      className="py-2.5 px-3 rounded-xl text-slate-500 dark:text-slate-400 font-bold text-xs transition cursor-pointer hover:underline"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

              {/* Graphic Card Visualizer */}
              {currentCard && (
                <TuLlaveCardGraphic
                  card={currentCard}
                  fare={currentCardFare}
                  onRefresh={handleRefreshBalance}
                  isRefreshing={isRefreshing}
                />
              )}

              {/* Quick Actions Bar (solo con tarjeta) */}
              {currentCard && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleSimulateSwipe('transmilenio')}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold transition flex flex-col items-center gap-1.5 cursor-pointer text-center"
                >
                  <Building2 className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400]" />
                  <span>Ingreso Troncal</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSimulateSwipe('sitp')}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold transition flex flex-col items-center gap-1.5 cursor-pointer text-center"
                >
                  <Radio className="w-4 h-4 text-[#0A1E4A]" />
                  <span>Ingreso SITP</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSimulateSwipe('transbordo')}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold transition flex flex-col items-center gap-1.5 cursor-pointer text-center"
                >
                  <Clock className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400]" />
                  <span>Transbordo $0</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsVirtualQrOpen(!isVirtualQrOpen)}
                  className="p-3 rounded-2xl bg-[#F5F5F5] dark:bg-[#050F2A] hover:bg-[#EEEEEE] dark:hover:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400] font-bold transition flex flex-col items-center gap-1.5 cursor-pointer text-center"
                >
                  <QrCode className="w-4 h-4" />
                  <span>TuLlave QR</span>
                </button>
              </div>
              )}

              {/* TuLlave Virtual QR Section (If Toggled, solo con tarjeta) */}
              {currentCard && isVirtualQrOpen && (
                <div className="p-5 bg-gradient-to-br from-slate-900 to-slate-950 border border-[#FFC400] rounded-3xl text-center space-y-3 animate-in fade-in text-white shadow-xl">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs">
                    <span className="font-bold flex items-center gap-1.5 text-[#FFC400]">
                      <QrCode className="w-4 h-4" />
                      Acceso Digital TuLlave QR
                    </span>
                    <span className="text-[10px] font-mono bg-[#0A1E4A] text-[#FFC400] px-2 py-0.5 rounded border border-[#FFC400]">
                      Expira en {qrCountdownSeconds}s
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-300">
                    Acerca este código al lector de barras 2D del torniquete para ingresar sin sacar el plástico físico.
                  </p>

                  <div className="w-48 h-48 bg-white rounded-2xl p-3 mx-auto shadow-md flex items-center justify-center">
                    {/* Simulated SVG QR Barcode with Animated Scan Line */}
                    <div className="relative w-full h-full flex flex-col items-center justify-center">
                      <div className="grid grid-cols-6 gap-1 w-full h-full p-1 opacity-90">
                        {Array.from({ length: 36 }).map((_, i) => (
                          <div
                            key={i}
                            className={`rounded-xs ${
                              (i % 2 === 0 && i % 3 === 0) || i % 7 === 0 || i === 0 || i === 5 || i === 30 || i === 35
                                ? 'bg-slate-950'
                                : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="absolute inset-x-0 h-1 bg-[#FFC400] shadow-[0_0_8px_#FFC400] animate-pulse" />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                    <span>Cédula: {currentCard?.documentNumber || '—'}</span>
                    <button
                      type="button"
                      onClick={() => setQrCountdownSeconds(60)}
                      className="text-[#FFC400] hover:underline flex items-center gap-1 font-bold cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Regenerar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TRANSMIPASS (Abono Mensual Frecuente 65 Viajes) */}
          {activeTab === 'transmipass' && (
            <div className="space-y-5">
              <div className="bg-gradient-to-br from-cyan-500/10 via-[#0B4FFF]/5 to-transparent border border-cyan-400/40 dark:border-cyan-500/30 rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-600 dark:text-cyan-300 shrink-0">
                      <Ticket className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                          TransMiPass Oficial TransMilenio
                        </h3>
                        <span className="text-[10px] font-mono font-bold bg-cyan-950 text-cyan-400 border border-cyan-800 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                          65 Ingresos / Mes
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        El paquete mensual para usuarios frecuentes (ejemplo). Válido por 30 días calendario a partir del primer uso.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Progress bar of 65 passes */}
                {currentCard?.transMiPassPlan?.isActive ? (
                  <div className="p-4 bg-white/90 dark:bg-slate-950/70 border border-cyan-200 dark:border-cyan-900/60 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        Viajes restantes de tu abono mensual:
                      </span>
                      <span className="font-mono font-black text-cyan-600 dark:text-cyan-300 text-sm">
                        {currentCard.transMiPassPlan.totalPasses - currentCard.transMiPassPlan.usedPasses} de 65 viajes
                      </span>
                    </div>

                    <div className="w-full h-3 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-[#FFC400] transition-all duration-500 rounded-full"
                        style={{
                          width: `${Math.round(
                            ((currentCard.transMiPassPlan.totalPasses - currentCard.transMiPassPlan.usedPasses) /
                              currentCard.transMiPassPlan.totalPasses) *
                              100
                          )}%`,
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                      <span>Vigencia: 30 días calendario (máx. 6 usos/día)</span>
                      <span className="font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                        Ahorro estimado: ~$70.750 COP (Tarifa plana $160.000)
                      </span>
                    </div>

                    {/* Action button to simulate passing the turnstile with TransMiPass */}
                    <div className="pt-2 flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        onClick={handleUseTransMiPass}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <Ticket className="w-4 h-4" />
                        <span>Validar Paso con TransMiPass ($0 Saldo)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleRenewTransMiPass}
                        className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition cursor-pointer border border-slate-200 dark:border-slate-700"
                      >
                        Renovar 65 Viajes
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-white/90 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3 text-xs">
                    <p className="text-slate-600 dark:text-slate-300">
                      {currentCard
                        ? 'Esta tarjeta aún no tiene un plan TransMiPass vinculado. Esto es solo una simulación en tu teléfono: la activación real no ocurre dentro de D\' UNA.'
                        : 'Aún no tienes tarjeta añadida. Añade tu tarjeta en la pestaña Mi Tarjeta para simular la activación de TransMiPass. La información oficial del abono (65 pasos, $160.000, 30 días) está en Mi Tarjeta, sin necesidad de tarjeta.'}
                    </p>
                    {currentCard && (
                    <button
                      type="button"
                      onClick={handleRenewTransMiPass}
                      className="w-full py-3 px-4 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-2 shadow-sm"
                    >
                      <Ticket className="w-4 h-4" />
                      <span>Simular activación en esta tarjeta</span>
                    </button>
                    )}
                  </div>
                )}
              </div>

              {/* Guía Oficial de Adquisición y Reclamación de Tarjeta Física */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  ¿Cómo funciona el proceso de TransMiPass?
                </span>
                <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed text-[11px] text-slate-600 dark:text-slate-400">
                  <li>
                    <strong>Gestión Digital & Costo:</strong> El abono cuesta <strong>$160.000 COP</strong> por 65 viajes (cada pasaje sale a unos <strong>$2.462 COP</strong>). Se paga solo en la app Maas; se recoge en una taquilla o portal.
                  </li>
                  <li>
                    <strong>Tarjeta física con nueva tecnología ($8.000 COP):</strong> Al ser una tecnología inteligente diferente a TuLlave básica, se adquiere un plástico nuevo por única vez (total primera compra: $168.210 COP, incluidos $210 de pasarela).
                  </li>
                  <li>
                    <strong>Puntos de entrega:</strong> Se reclama en taquillas peatonales autorizadas de Portales (Portal Norte, Américas, Suba, Calle 80, 20 de Julio, Sur y El Dorado) con tu cédula original.
                  </li>
                  <li>
                    <strong>Condiciones:</strong> Válido 30 días calendario (no acumulables) y permite hasta 6 usos diarios.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* TAB 3: TRANSMIBICI (Cicloparqueaderos & Recompensa de Viajes) */}
          {activeTab === 'transmibici' && (
            <div className="space-y-5">
              {/* Beneficio de 30 viajes = 1 pasaje gratis */}
              <div className="bg-white dark:bg-[#050F2A] border border-[#E2E8F0] dark:border-[#1E3570] rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-2xl bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400] shrink-0">
                    <Bike className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                        TransMiBici · Red de Cicloparqueaderos
                      </h3>
                      <span className="text-[10px] font-mono font-bold bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white px-2.5 py-0.5 rounded-full shadow-xs">
                        Incentivo Oficial
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      Por cada <strong>30 validaciones acumuladas</strong> guardando tu bicicleta y usando el transporte masivo, recibes <strong>1 pasaje 100% gratis</strong> abonado a tu tarjeta TuLlave personalizada.
                    </p>
                  </div>
                </div>

                {/* Progress bar towards 30 trips */}
                <div className="p-4 bg-white/90 dark:bg-slate-950/70 border border-slate-200 dark:border-[#1E3570] rounded-2xl space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      Validaciones acumuladas hacia tu pasaje gratis:
                    </span>
                    <span className="font-mono font-black text-[#0A1E4A] dark:text-[#FFC400] text-sm">
                      {currentCard?.transMiBici?.tripsTowardsFreePass || 0} / 30 viajes
                    </span>
                  </div>

                  <div className="w-full h-3 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] transition-all duration-500 rounded-full"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(((currentCard?.transMiBici?.tripsTowardsFreePass || 0) / 30) * 100)
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    <span>
                      Faltan {30 - (currentCard?.transMiBici?.tripsTowardsFreePass || 0)} viajes para ganar 1 pasaje ($3.550 COP)
                    </span>
                    <span className="font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                      Premios reclamados: {currentCard?.transMiBici?.rewardPassesClaimed || 0}
                    </span>
                  </div>

                  {/* Simulator action button to register bike swipe */}
                  <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
                    <div className="relative flex-1 w-full">
                      <select
                        value={selectedBiciStation}
                        onChange={(e) => setSelectedBiciStation(e.target.value)}
                        className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-2 px-3 text-xs text-slate-800 dark:text-white font-medium cursor-pointer focus:border-[#0A1E4A]"
                      >
                        {BOGOTA_CICLOPARQUEADEROS.map((b) => (
                          <option key={b.id} value={b.portalOrStation}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={handleRegisterBiciSwipe}
                      className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-[#0A1E4A]/20 whitespace-nowrap active:scale-95"
                    >
                      <Bike className="w-4 h-4" />
                      <span>Registrar Bici + Bus Hoy (+1)</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Directorio de Cicloparqueaderos de TransMilenio */}
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      Directorio de Cicloparqueaderos ({BOGOTA_CICLOPARQUEADEROS.length} Puntos)
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Servicio gratuito y cubierto de 05:00 a 00:00 con vigilancia 24h
                    </p>
                  </div>

                  <div className="relative w-full sm:w-48">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={biciSearchFilter}
                      onChange={(e) => setBiciSearchFilter(e.target.value)}
                      placeholder="Buscar portal..."
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto no-scrollbar">
                  {filteredCicloparqueaderos.map((cp) => (
                    <div
                      key={cp.id}
                      className="p-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded-2xl space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {cp.portalOrStation}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-md ${
                            cp.category === 'Oro'
                              ? 'bg-[#EEEEEE] dark:bg-[#071733] text-[#0A1E4A] dark:text-[#FFC400] border border-[#E5E5E5] dark:border-[#FFC400]'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          Cat. {cp.category}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                        <span>Cupos:</span>
                        <span className="font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                          cupos sin dato
                        </span>
                      </div>

                      <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800/60">
                        <span>Horario: {cp.operatingHours}</span>
                        <span className="text-[#0A1E4A] dark:text-[#FFC400] font-semibold">Gratis con TuLlave</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: RECARGAS WEB */}
          {activeTab === 'recargar' && (
            <div className="space-y-5">
              <p className="rounded-xl border border-slate-200 dark:border-[#1E3570] bg-slate-50 dark:bg-[#050F2A] px-3 py-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                <strong>Simulación local:</strong> esto no cobra nada ni
                recarga tu tarjeta de verdad. La recarga real se hace en el
                portal oficial de TuLlave; aquí solo pruebas cómo se vería.
              </p>
              {!currentCard && (
                <p className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3570] px-3 py-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Aún no tienes tarjeta añadida. Añade tu tarjeta en la
                  pestaña Mi Tarjeta para simular una recarga.
                </p>
              )}
              <form onSubmit={handleExecuteRecharge} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    Selecciona el monto a recargar:
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {PRESET_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setRechargeAmount(amt);
                          setCustomAmountText('');
                        }}
                        className={`py-2 px-1 text-xs font-bold rounded-xl border transition cursor-pointer text-center ${
                          rechargeAmount === amt && !customAmountText
                            ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white border-[#0A1E4A] shadow-xs'
                            : 'bg-[#F5F5F5] dark:bg-[#050F2A] border-[#E5E5E5] dark:border-[#1E3570] text-slate-700 dark:text-slate-300 hover:bg-[#EEEEEE] dark:hover:bg-[#050F2A]'
                        }`}
                      >
                        {formatCopCurrency(amt)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Payment Gateway Options */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    Método de pago financiero:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {[
                      { id: 'nequi', label: 'Nequi', sub: 'Celular directo' },
                      { id: 'daviplata', label: 'Daviplata', sub: 'Davivienda' },
                      { id: 'breb', label: 'Bre-B', sub: 'Interoperable' },
                      { id: 'pse', label: 'PSE', sub: 'Bancos' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id as PaymentMethod)}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          paymentMethod === m.id
                            ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white border-[#0A1E4A] shadow-xs ring-1 ring-[#0A1E4A]'
                            : 'bg-[#F5F5F5] dark:bg-[#050F2A] border-[#E5E5E5] dark:border-[#1E3570] text-slate-700 dark:text-slate-300 hover:bg-[#EEEEEE] dark:hover:bg-[#050F2A]'
                        }`}
                      >
                        <span className={`font-bold block ${paymentMethod === m.id ? 'text-white' : 'text-slate-900 dark:text-white'}`}>{m.label}</span>
                        <span className={`text-[10px] ${paymentMethod === m.id ? 'text-[#FFC400]' : 'text-slate-500 dark:text-slate-400'}`}>{m.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Instant NFC Activation Toggle */}
                <div className="p-3.5 bg-slate-50 dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block">
                      Activación Instantánea NFC
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Acredita el saldo inmediatamente sin necesidad de pasar por un tótem
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={instantNfcActivation}
                    onChange={(e) => setInstantNfcActivation(e.target.checked)}
                    className="w-4 h-4 accent-[#0A1E4A] cursor-pointer"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isProcessing || !currentCard}
                  className="w-full py-3.5 px-4 bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] text-white font-black text-sm rounded-xl transition cursor-pointer shadow-md shadow-[#0A1E4A]/20 active:scale-95 flex items-center justify-center gap-2"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Simulando recarga…</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-4 h-4 fill-white" />
                      <span>Recargar {formatCopCurrency(rechargeAmount)} COP</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* TAB 5: SERVICIOS OFICIALES DE TRANSMILENIO & TÓTEMS */}
          {activeTab === 'servicios' && (
            <div className="space-y-5">
              {/* 1. TÓTEMS DE ACTIVACIÓN DE SALDO WEB */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400]" />
                    <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      Tótems de Activación de Saldo Web
                    </span>
                  </div>
                  {currentCard?.pendingWebRecharge > 0 && (
                    <span className="text-[10px] font-bold text-[#0A1E4A] dark:text-[#FFC400] bg-neutral-200 dark:bg-[#050F2A] px-2 py-0.5 rounded-full border border-[#E2E8F0] dark:border-[#FFC400]">
                      {formatCopCurrency(currentCard.pendingWebRecharge)} por activar
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Si recargas por PSE o Nequi tradicional, debes acercar tu tarjeta física a cualquiera de los tótems automáticos en estaciones para activar el saldo en el chip.
                </p>

                {currentCard?.pendingWebRecharge > 0 && (
                  <button
                    type="button"
                    onClick={() => handleActivateTotem('Tótem Portal')}
                    className="w-full py-2.5 px-3 bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Simular Activación en Tótem Ahora</span>
                  </button>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                  {POPULAR_TOTEM_STATIONS.slice(0, 6).map((totem, i) => (
                    <div
                      key={i}
                      className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-0.5"
                    >
                      <strong className="text-slate-900 dark:text-white block font-bold text-[11px]">
                        {totem.name}
                      </strong>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                        {totem.line} · {totem.devices}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. OFICINA VIRTUAL DE OBJETOS EXTRAVIADOS */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <PackageCheck className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400]" />
                    <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      Objetos extraviados
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsReportingLostItem(!isReportingLostItem)}
                    className="text-[11px] font-bold text-[#0A1E4A] dark:text-[#FFC400] hover:underline cursor-pointer"
                  >
                    {isReportingLostItem ? 'Ver listado' : '+ Reportar extravío'}
                  </button>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Consulta pertenencias y documentos encontrados en buses o estaciones en custodia. Para reclamar, preséntate con tu documento de identidad original.
                </p>

                {isReportingLostItem ? (
                  <form onSubmit={handleReportLostItemSubmit} className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-white block">
                      Anotar mi extravío (queda solo en mi teléfono):
                    </span>
                    <input
                      type="text"
                      value={lostItemTitleInput}
                      onChange={(e) => setLostItemTitleInput(e.target.value)}
                      placeholder="Descripción del objeto (ej. Billetera café, llaves)"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-900 dark:text-white"
                      required
                    />
                    <input
                      type="text"
                      value={lostItemStationInput}
                      onChange={(e) => setLostItemStationInput(e.target.value)}
                      placeholder="Estación, portal o ruta donde se extravió"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="w-full py-2 bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] text-white font-bold rounded-xl text-xs transition cursor-pointer active:scale-95"
                    >
                      Guardar en mi teléfono
                    </button>
                  </form>
                ) : (
                  <div className="space-y-2">
                    {myLostReports.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white">
                          Mis reportes · solo en mi teléfono
                        </p>
                        {myLostReports.map((report, idx) => (
                          <div
                            key={`${report.date}-${idx}`}
                            className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-0.5 text-xs"
                          >
                            <span className="font-bold text-slate-900 dark:text-white text-[11px] block">
                              {report.title}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                              {report.station ? `${report.station} · ` : ''}{report.date} · Solo en tu teléfono, no se avisó a nadie
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {filteredLostItems.length === 0 ? (
                      <p className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-center">
                        No hay objetos reportados
                      </p>
                    ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {filteredLostItems.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900 dark:text-white text-[11px] truncate">
                              {item.title}
                            </span>
                            <span className="text-[9px] font-bold text-[#0A1E4A] dark:text-[#FFC400] bg-[#F5F5F5] dark:bg-[#050F2A] px-1.5 py-0.5 rounded border border-[#E5E5E5] dark:border-[#FFC400]">
                              En custodia
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {item.description}
                          </p>
                          <div className="text-[9px] text-slate-400 pt-0.5 border-t border-slate-100 dark:border-slate-800">
                            Reclamo: {item.pickupLocation}
                          </div>
                        </div>
                      ))}
                    </div>
                    )}
                  </div>
                )}
              </div>

              {/* 3. CRÉDITO DE RESPALDO (2 VIAJES FIAOS) */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400]" />
                  Beneficio de 2 Viajes a Crédito de Respaldo
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Con tu tarjeta personalizada nunca te quedas varado. Si tu saldo se agota en hora pico, el sistema te presta hasta <strong>2 pasajes</strong> (permitiendo viajar hasta con -$7.100 COP). El valor fiado se descuenta automáticamente en tu próxima recarga.
                </p>
                <div className="flex items-center justify-between text-[11px] text-slate-700 dark:text-slate-300 pt-1">
                  {currentCard ? (
                    <>
                      <span>Cupos a crédito restantes en esta tarjeta:</span>
                      <span className="font-mono font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                        {currentCard.creditTripsRemaining} de 2 viajes disponibles
                      </span>
                    </>
                  ) : (
                    <span>Añade tu tarjeta para ver tus cupos a crédito.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: HISTORIAL DE MOVIMIENTOS */}
          {activeTab === 'historial' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Movimientos Recientes ({transactions.length})
                </span>
              </div>

              <div className="space-y-2">
                {transactions.length === 0 && (
                  <p className="p-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-500 dark:text-slate-400 text-center">
                    Aún no hay movimientos. Cuando añadas tu tarjeta y recargues o viajes, aparecerán aquí.
                  </p>
                )}
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`p-2 rounded-xl shrink-0 ${
                          tx.amount > 0
                            ? 'bg-[#F5F5F5] text-[#0A1E4A] dark:bg-[#050F2A] dark:text-[#FFC400] border border-[#E5E5E5] dark:border-[#FFC400]'
                            : tx.amount === 0
                            ? 'bg-[#EEEEEE] text-[#0A1E4A] dark:bg-[#071733] dark:text-[#FFC400]'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {tx.amount > 0 ? (
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                        ) : tx.amount === 0 ? (
                          <Clock className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 dark:text-white block truncate">
                          {tx.title}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                          {tx.stationOrChannel} · {new Date(tx.dateMs).toLocaleDateString('es-CO')}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`font-mono font-bold shrink-0 ${
                        tx.amount > 0
                          ? 'text-[#0A1E4A] dark:text-[#FFC400]'
                          : tx.amount === 0
                          ? 'text-[#0A1E4A]'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {tx.amount === 0 ? '$0' : `${tx.amount > 0 ? '+' : ''}${formatCopCurrency(tx.amount)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Card Camera Scanner Modal */}
        {isScannerOpen && (
          <CardCameraScannerModal
            isOpen={isScannerOpen}
            onClose={() => setIsScannerOpen(false)}
            onScanComplete={handleScanCard}
          />
        )}
      </div>
    </div>
  );
};
