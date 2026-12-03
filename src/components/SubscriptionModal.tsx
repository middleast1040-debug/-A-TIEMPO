import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  X,
  Copy,
  CheckCircle2,
  ArrowRight,
  Building2,
  Smartphone,
  CreditCard,
  FileText,
} from 'lucide-react';
import { TuLlaveCard } from '../types/tullave';
import { DunaWordmark } from './Logo';
import {
  initiatePayment,
  verifyPaymentTransaction,
  OFFICIAL_PAYMENT_CHANNELS,
  generateReferenceCode,
  PaymentGatewayType,
  PaymentTransaction,
} from '../services/paymentGatewayService';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSubscribed: boolean;
  onActivateSubscription: () => void;
  activeCard?: TuLlaveCard;
  storedCards?: TuLlaveCard[];
}

type SupportFrequency = 'mensual' | 'semestral' | 'anual';

const SUGGESTED_AMOUNTS = [5000, 10000, 15000];
const FREQUENCY_LABELS: Record<SupportFrequency, string> = {
  mensual: 'Mensual',
  semestral: 'Semestral',
  anual: 'Anual',
};

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  isSubscribed,
  onActivateSubscription,
  activeCard,
  storedCards = [],
}) => {
  // Monto libre: el usuario elige cuánto aportar; las cifras son solo sugerencias.
  const [customAmount, setCustomAmount] = useState<string>('');
  const [frequency, setFrequency] = useState<SupportFrequency>('mensual');
  const [selectedMethod, setSelectedMethod] = useState<PaymentGatewayType>('breb');
  const [payerPhoneInput, setPayerPhoneInput] = useState<string>('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [userReferenceInput, setUserReferenceInput] = useState<string>('');
  const [expectedReference, setExpectedReference] = useState<string>(() => generateReferenceCode('nequi'));

  const [isProcessing, setIsProcessing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [completedTx, setCompletedTx] = useState<PaymentTransaction | null>(null);
  const [successCountdown, setSuccessCountdown] = useState(12);

  // Update expected reference when payment gateway changes
  useEffect(() => {
    setExpectedReference(generateReferenceCode(selectedMethod));
  }, [selectedMethod]);

  const handleDismissThankYou = () => {
    setPaymentSuccess(false);
    onClose();
  };

  // Auto-dismiss countdown when payment succeeds
  useEffect(() => {
    if (!isOpen || !paymentSuccess) return;
    if (successCountdown <= 0) {
      handleDismissThankYou();
      return;
    }
    const timer = setTimeout(() => {
      setSuccessCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [isOpen, paymentSuccess, successCountdown]);

  // Resolve current active numerical amount (monto libre, sin mínimo fijo)
  const resolvedAmount = parseInt(customAmount.replace(/\D/g, '') || '0', 10);
  const isAmountValid = resolvedAmount > 0;
  const formattedAmount = `$${resolvedAmount.toLocaleString('es-CO')}`;

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSimulatePayment = async () => {
    if (!isAmountValid) return;
    setIsProcessing(true);

    try {
      // 1. Create transaction record via Colombian payment service layer
      const tx = initiatePayment({
        gateway: selectedMethod,
        purpose: 'app_subscription',
        amountCop: resolvedAmount,
        payerPhoneNumber: payerPhoneInput,
        notes: `Aporte voluntario ${FREQUENCY_LABELS[frequency].toLowerCase()} (${selectedMethod.toUpperCase()})`,
      });

      // 2. Verificación de ejemplo: hoy siempre devuelve success:false
      // (no hay pasarela real). No se activa ninguna suscripción.
      const verification = await verifyPaymentTransaction(
        tx.id,
        userReferenceInput.trim() ? userReferenceInput : expectedReference
      );

      setCompletedTx(verification.transaction);
      setIsProcessing(false);
      if (!verification.success) {
        setPaymentError(verification.message);
        return;
      }
      setPaymentSuccess(true);
      setSuccessCountdown(12);
      onActivateSubscription();
    } catch {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl p-6 sm:p-7 shadow-2xl text-left overflow-hidden max-h-[92vh] overflow-y-auto no-scrollbar transition-colors">
        {/* Close Button */}
        <button
          type="button"
          onClick={paymentSuccess ? handleDismissThankYou : onClose}
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#050F2A] transition cursor-pointer"
          aria-label="Cerrar modal"
        >
          <X className="w-5 h-5" />
        </button>

        {paymentSuccess ? (
          <div className="py-6 text-center space-y-4 animate-in fade-in">
            <div className="w-16 h-16 rounded-2xl bg-[#F1F5F9] text-[#0A1E4A] border border-[#E2E8F0] mx-auto flex items-center justify-center shadow-lg">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0A1E4A] dark:text-[#FFC400] bg-[#F5F5F5] dark:bg-[#050F2A] px-3 py-1 rounded-full border border-[#E5E5E5] dark:border-[#FFC400] font-mono">
                Aporte de ejemplo registrado · {formattedAmount} COP
              </span>
              <h3 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                ¡Aporte de ejemplo registrado!
              </h3>
            </div>

            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 leading-relaxed max-w-md mx-auto">
              Gracias por ser parte de nuestra familia D' UNA. Con tu aporte estás ayudando a que más personas puedan movilizarse sin complicaciones.
            </p>

            {/* Official Digital Receipt Card */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] space-y-2.5 max-w-md mx-auto text-left text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-[#1E3570]">
                <span className="text-slate-500 dark:text-slate-400">Comprobante (ejemplo):</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {completedTx?.approvalReceiptNumber || 'REC-2026-894102'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Pasarela / Canal:</span>
                <span className="font-bold uppercase text-[#0A1E4A] dark:text-[#FFC400]">
                  {completedTx?.gateway || selectedMethod}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Referencia Bancaria:</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {completedTx?.referenceCode || expectedReference}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Acceso Sostenible:</span>
                <span className="font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                  Aporte voluntario · {FREQUENCY_LABELS[frequency]}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-[#1E3570] text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
                Con tu aporte seguiremos ofreciendo un servicio efectivo, actualizado y sin anuncios para tu viaje diario.
              </div>
            </div>

            <div className="space-y-2 pt-2 max-w-xs mx-auto">
              <button
                type="button"
                onClick={handleDismissThankYou}
                className="w-full py-3 px-5 rounded-xl bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] text-white font-bold text-xs sm:text-sm transition cursor-pointer shadow-md flex items-center justify-center gap-2 active:scale-95"
              >
                <span>Continuar a la Aplicación ({successCountdown}s)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Header */}
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white text-xs font-bold uppercase tracking-wider mb-2 shadow-xs">
                <Sparkles className="w-3.5 h-3.5 text-white" />
                Aporte para la Aplicación
              </div>
              {/* Marca real D' UNA (SVG, no texto con la clase del
                  wordmark): antes el h2 con .duna-wordmark quedaba
                  inline junto a la píldora y se solapaba con la X. */}
              <div className="mt-1 mb-1">
                <DunaWordmark className="text-[26px]" />
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-1 leading-relaxed">
                Gracias por ser parte de nuestra familia D' UNA. Con tu aporte estás ayudando a que más personas puedan movilizarse sin complicaciones.
              </p>
            </div>

            {/* MONTO LIBRE + FRECUENCIA (sin montos fijos ni mínimo) */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                Monto de tu aporte (tú eliges):
              </label>

              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono font-bold text-slate-400 text-sm">
                  $
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={customAmount}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '');
                    setCustomAmount(val);
                  }}
                  placeholder="Escribe el monto"
                  className="w-full bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-xl py-2.5 pl-8 pr-16 text-slate-900 dark:text-white font-mono font-bold text-sm focus:outline-none focus:border-[#0A1E4A]"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-medium">
                  COP
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Sugerencias:</span>
                {SUGGESTED_AMOUNTS.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => setCustomAmount(String(amount))}
                    className={`py-1.5 px-3 rounded-full font-bold transition cursor-pointer border ${
                      resolvedAmount === amount
                        ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white border-[#0A1E4A]'
                        : 'bg-white dark:bg-[#050F2A] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#1E3570]'
                    }`}
                  >
                    ${amount.toLocaleString('es-CO')}
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Sin monto fijo ni mínimo: aportas lo que quieras. Todo en la app es gratis, para
                todos, sin funciones bloqueadas.
              </p>

              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block pt-1">
                Frecuencia:
              </label>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {(['mensual', 'semestral', 'anual'] as SupportFrequency[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setFrequency(option)}
                    className={`py-2.5 px-2 rounded-xl font-bold transition-all cursor-pointer text-center border ${
                      frequency === option
                        ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] text-white border-[#0A1E4A] shadow-md shadow-[#0A1E4A]/25'
                        : 'bg-white dark:bg-[#050F2A] hover:bg-slate-100 dark:hover:bg-[#050F2A] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#1E3570]'
                    }`}
                  >
                    {FREQUENCY_LABELS[option]}
                  </button>
                ))}
              </div>
            </div>

            {/* Método de apoyo: Bre-B directo es el único que funciona
                por ahora (Jose, 2026-11-26). Wompi está en preparación
                (falta el RUT) y Nequi/Daviplata no tienen canal
                verificado: se muestran como "Próximamente". */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                Cómo quieres apoyar:
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {/* BRE-B DIRECTO — único canal real por ahora */}
                <button
                  type="button"
                  onClick={() => setSelectedMethod('breb')}
                  className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-1 cursor-pointer ${
                    selectedMethod === 'breb'
                      ? 'bg-[#FFC400]/15 dark:bg-[#FFC400]/10 border-[#FFC400] text-slate-900 dark:text-white ring-1 ring-[#FFC400]'
                      : 'bg-white dark:bg-[#050F2A] border-slate-200 dark:border-[#1E3570] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <div className="w-5 h-5 shrink-0 rounded-md bg-[#0A1E4A] text-white font-black text-[9px] flex items-center justify-center">
                      BB
                    </div>
                    <span className="font-bold text-xs text-slate-900 dark:text-white whitespace-nowrap">Bre-B</span>
                    <span className="ml-auto shrink-0 text-[9px] font-black uppercase tracking-wide text-[#0A1E4A] bg-[#FFC400] px-1.5 py-0.5 rounded-full">
                      Disponible
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">Llave directa · cuenta NU</span>
                </button>

                {/* NEQUI — próximamente (sin canal verificado) */}
                <button
                  type="button"
                  disabled
                  aria-label="Nequi, próximamente"
                  className="p-2.5 rounded-xl border text-left flex flex-col gap-1 bg-white dark:bg-[#050F2A] border-slate-200 dark:border-[#1E3570] text-slate-600 dark:text-slate-400 opacity-60 cursor-not-allowed"
                >
                  <div className="flex items-center gap-1.5">
                    <div className="w-5 h-5 shrink-0 rounded-md bg-purple-600 text-white font-black text-[9px] flex items-center justify-center">
                      NQ
                    </div>
                    <span className="font-bold text-xs text-slate-900 dark:text-white whitespace-nowrap">Nequi</span>
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">Celular directo</span>
                  <span className="self-start text-[9px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] px-1.5 py-0.5 rounded-full">
                    Próximamente
                  </span>
                </button>

                {/* DAVIPLATA — próximamente (sin canal verificado) */}
                <button
                  type="button"
                  disabled
                  aria-label="Daviplata, próximamente"
                  className="p-2.5 rounded-xl border text-left flex flex-col gap-1 bg-white dark:bg-[#050F2A] border-slate-200 dark:border-[#1E3570] text-slate-600 dark:text-slate-400 opacity-60 cursor-not-allowed"
                >
                  <div className="flex items-center gap-1.5">
                    <div className="w-5 h-5 shrink-0 rounded-md bg-[#0A1E4A] text-white font-black text-[9px] flex items-center justify-center">
                      DP
                    </div>
                    <span className="font-bold text-xs text-slate-900 dark:text-white whitespace-nowrap">Daviplata</span>
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">Davivienda</span>
                  <span className="self-start text-[9px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] px-1.5 py-0.5 rounded-full">
                    Próximamente
                  </span>
                </button>

                {/* WOMPI — próximamente (falta el RUT para la cuenta de comercio) */}
                <button
                  type="button"
                  disabled
                  aria-label="Wompi, próximamente"
                  className="p-2.5 rounded-xl border text-left flex flex-col gap-1 bg-white dark:bg-[#050F2A] border-slate-200 dark:border-[#1E3570] text-slate-600 dark:text-slate-400 opacity-60 cursor-not-allowed"
                >
                  <div className="flex items-center gap-1.5">
                    <div className="w-5 h-5 shrink-0 rounded-md bg-[#0B4FFF] text-white font-black text-[9px] flex items-center justify-center">
                      WO
                    </div>
                    <span className="font-bold text-xs text-slate-900 dark:text-white whitespace-nowrap">Wompi</span>
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">Tarjeta o Bre-B</span>
                  <span className="self-start text-[9px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] px-1.5 py-0.5 rounded-full">
                    Próximamente
                  </span>
                </button>
              </div>
            </div>

            {/* BRE-B DIRECTO — canal real por ahora (Jose, 2026-11-26).
                Llave Bre-B verificada. Es una
                transferencia manual desde el banco de quien apoya:
                la app NO la confirma sola. No se inventa referencia,
                comprobante ni seguimiento. */}
            {selectedMethod === 'breb' && (
              <div className="space-y-3">
                <div className="p-4 bg-white dark:bg-[#050F2A] border-2 border-[#FFC400] rounded-2xl space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Llave Bre-B:</span>
                    <span className="font-mono font-black text-xl text-slate-900 dark:text-white tracking-tight">
                      {OFFICIAL_PAYMENT_CHANNELS.brebKey}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(OFFICIAL_PAYMENT_CHANNELS.brebKey, 'breb')}
                    className="w-full py-3 px-4 rounded-xl bg-[#FFC400] text-[#0A1E4A] font-black text-sm transition cursor-pointer shadow-md flex items-center justify-center gap-2 active:scale-95"
                  >
                    {copiedKey === 'breb' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>¡Llave copiada!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copiar llave Bre-B</span>
                      </>
                    )}
                  </button>

                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isAmountValid
                      ? `Vas a enviar ${formattedAmount} COP (${FREQUENCY_LABELS[frequency].toLowerCase()}). `
                      : 'Escribe arriba el monto que quieres enviar. '}
                    Copia la llave, ábrela en tu banco y envía por Bre-B. Es una transferencia directa a la cuenta NU.
                  </p>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Es manual: D' UNA no recibe aviso automático de tu banco, así que no verás confirmación en la app.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-3 px-4 rounded-xl bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition cursor-pointer active:scale-95"
                >
                  Entendido, cerrar
                </button>
              </div>
            )}

            {/* Payment Channel Details — flujo de EJEMPLO (sin canal
                real). Hoy no se llega aquí: los demás métodos están
                deshabilitados como "Próximamente". Se conserva para
                cuando se conecte una pasarela real. */}
            {selectedMethod !== 'breb' && (
              <>
            <div className="p-3.5 bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {`Número ${selectedMethod.toUpperCase()}:`}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {OFFICIAL_PAYMENT_CHANNELS.nequiPhone || 'Sin canal real configurado'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        OFFICIAL_PAYMENT_CHANNELS.nequiPhone,
                        selectedMethod
                      )
                    }
                    className="text-[#0A1E4A] hover:opacity-80 cursor-pointer p-1"
                    title="Copiar dato"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">Referencia de pago asignada:</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                    {expectedReference}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(expectedReference, 'referencia')}
                    className="text-[#0A1E4A] hover:opacity-80 cursor-pointer p-0.5"
                    title="Copiar referencia"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>

            {copiedKey && (
              <div className="text-center text-[11px] text-[#0A1E4A] dark:text-[#FFC400] font-bold bg-[#F5F5F5] dark:bg-[#050F2A] py-1 px-3 rounded-xl border border-[#E5E5E5] dark:border-[#FFC400]">
                ¡Dato copiado al portapapeles!
              </div>
            )}

            {/* Optional Input of user's voucher/reference */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                Comprobante / Referencia de tu app (opcional):
              </label>
              <input
                type="text"
                value={userReferenceInput}
                onChange={(e) => setUserReferenceInput(e.target.value)}
                placeholder={`Ej. ${expectedReference}`}
                className="w-full bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-xl py-2 px-3 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-[#0A1E4A]"
              />
            </div>

            {paymentError && (
              <div className="p-3 rounded-xl bg-white dark:bg-[#050F2A] border border-[#0A1E4A] dark:border-[#FFC400] text-xs text-[#0A1E4A] dark:text-[#FFC400]">
                {paymentError}
              </div>
            )}

            {/* Primary Verification & Contribution Action */}
            <button
              type="button"
              disabled={isProcessing || !isAmountValid}
              onClick={handleSimulatePayment}
              className={`w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-md flex items-center justify-center gap-2 ${
                isAmountValid
                  ? 'bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] text-white shadow-[#0A1E4A]/25 active:scale-95'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              {isProcessing ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Verificando (simulación)...</span>
                </>
              ) : isAmountValid ? (
                <>
                  <span>Simular aporte ({formattedAmount} COP)</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <span>Escribe el monto de tu aporte</span>
              )}
            </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
