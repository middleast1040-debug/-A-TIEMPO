import React, { useState } from 'react';
import { TuLlaveCard, TULLAVE_FARES } from '../types/tullave';
import { formatCopCurrency, formatCardNumber, calculateTrips } from '../utils/tullaveStorage';
import { COLOMBIA_SYSTEMS } from '../data/colombiaTransit';
import { Eye, EyeOff, Radio, CheckCircle2, Clock, RefreshCw, Bike, Ticket } from 'lucide-react';

interface TuLlaveCardGraphicProps {
  card: TuLlaveCard;
  fare?: number;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export interface CardTypeDisplayInfo {
  label: string;
  desc: string;
  badgeClass?: string;
}

export function getCardTypeDisplay(card: TuLlaveCard, cityId?: string): CardTypeDisplayInfo {
  const city = cityId || card.cityId || 'bogota';

  // Medellín (Metro / Cívica)
  if (city === 'medellin') {
    switch (card.type) {
      case 'personalizada':
        return { label: 'Cívica Personalizada', desc: 'Integración Metro • Tarifa Cívica' };
      case 'basica':
        return { label: 'Cívica Al Portador', desc: 'Sin personalizar • Tarifa Plena' };
      case 'sisben':
        return { label: 'Cívica Tarifa Social', desc: 'Tarifa Social Metro Medellín' };
      case 'adulto_mayor':
        return { label: 'Cívica Adulto Mayor', desc: 'Beneficio Preferencial +62' };
      case 'estudiantil':
        return { label: 'Cívica Estudiantil', desc: 'Convenio Metro Estudiantil' };
      default:
        return { label: 'Cívica Metro', desc: 'Metro de Medellín • Metroplús' };
    }
  }

  // Cali (MÍO)
  if (city === 'cali') {
    switch (card.type) {
      case 'personalizada':
        return { label: 'MÍO Personalizada', desc: 'Integración MÍO • Viaje a Crédito' };
      case 'basica':
        return { label: 'MÍO Al Portador', desc: 'Al Portador • Tarifa Regular' };
      case 'sisben':
        return { label: 'MÍO Tarifa Social', desc: 'Tarifa Social Alcaldía de Cali' };
      case 'adulto_mayor':
        return { label: 'MÍO Adulto Mayor', desc: 'Tarifa Preferencial +62' };
      case 'estudiantil':
        return { label: 'MÍO Estudiantil', desc: 'Convenio Estudiantil MÍO' };
      default:
        return { label: 'Tarjeta MÍO', desc: 'Masivo Integrado de Occidente' };
    }
  }

  // Barranquilla (Transmetro)
  if (city === 'barranquilla') {
    switch (card.type) {
      case 'personalizada':
        return { label: 'Transmetro Personalizada', desc: 'Rutas Troncales & Alimentadoras' };
      case 'basica':
        return { label: 'Transmetro Al Portador', desc: 'Tarjeta Recargable Estándar' };
      case 'sisben':
        return { label: 'Transmetro Sisbén', desc: 'Tarifa Social Distrital' };
      case 'adulto_mayor':
        return { label: 'Transmetro Adulto Mayor', desc: 'Tarifa Preferencial' };
      default:
        return { label: 'Tarjeta Transmetro', desc: 'Sistema Masivo Barranquilla' };
    }
  }

  // Bogotá (TuLlave / SITP)
  if (card.transMiPassPlan?.isActive) {
    return { label: 'TransMiPass', desc: 'Abono 65 ingresos / 30 días' };
  }

  switch (card.type) {
    case 'personalizada':
      return { label: 'TuLlave Personalizada', desc: 'Transbordo $0 • 2 Viajes a Crédito' };
    case 'basica':
      return { label: 'TuLlave Básica', desc: 'Al Portador • Tarifa Estándar' };
    case 'sisben':
      return { label: 'TuLlave Sisbén', desc: 'Pasajes gratis mensuales según perfil' };
    case 'adulto_mayor':
      return { label: 'TuLlave Adulto Mayor', desc: 'Beneficio Preferencial +62' };
    case 'estudiantil':
      return { label: 'TuLlave personalizada · Estudiante', desc: 'Subsidio escolar sobre tarjeta personalizada' };
    case 'hibrida':
      return { label: 'Híbrida bancaria', desc: 'Plástico bancario aliado' };
    case 'discapacidad':
      return { label: 'TuLlave Discapacidad', desc: 'Pasajes gratis mensuales según perfil' };
    case 'transmipass':
      return { label: 'TransMiPass', desc: 'Abono 65 ingresos / 30 días' };
    case 'eventual':
      return { label: 'TuLlave Univiaje', desc: 'Viaje Único / Turista' };
    default:
      return { label: 'Tarjeta TuLlave', desc: 'SITP • TransMilenio' };
  }
}

export const TuLlaveCardGraphic: React.FC<TuLlaveCardGraphicProps> = ({
  card,
  fare,
  onRefresh,
  isRefreshing = false,
}) => {
  const [showFullNumber, setShowFullNumber] = useState(false);

  // Match system configuration
  const cityKey = card.cityId || 'bogota';
  const systemConfig = COLOMBIA_SYSTEMS[cityKey] || COLOMBIA_SYSTEMS.bogota;
  const currentFare = fare || systemConfig.fare || TULLAVE_FARES.TRANSMILENIO;

  const trips = calculateTrips(card.balance, currentFare);
  const isPersonalizada = card.type === 'personalizada';
  const hasPending = card.pendingWebRecharge > 0;
  const typeConfig = getCardTypeDisplay(card, cityKey);


  // Authentically colored Physical Cards of Colombia
  const getCardStyle = () => {
    if (cityKey === 'medellin') {
      return {
        name: 'Cívica',
        subtitle: 'Metro de Medellín • Metroplús',
        gradient: 'from-[#0A1E4A] via-[#0B4FFF] to-[#0A1E4A]',
        border: 'border-[#FFC400]',
        accent: 'text-[#FFC400]',
        glow: 'bg-[#FFC400]',
      };
    }

    if (cityKey === 'cali') {
      return {
        name: 'MÍO',
        subtitle: 'Masivo Integrado de Occidente',
        gradient: 'from-[#0A1E4A] via-[#0B4FFF] to-[#0A1E4A]',
        border: 'border-blue-400/30',
        accent: 'text-[#FFC400]',
        glow: 'bg-blue-500/20',
      };
    }

    if (cityKey === 'barranquilla') {
      return {
        name: 'Transmetro',
        subtitle: 'Barranquilla • Soledad',
        gradient: 'from-[#0A1E4A] via-[#0B4FFF] to-[#0A1E4A]',
        border: 'border-[#FFC400]',
        accent: 'text-[#FFC400]',
        glow: 'bg-[#0B4FFF]/20',
      };
    }

    // Bogotá: el color físico lo elige el usuario (verde anterior,
    // roja nueva, otro); el tipo va en la insignia, no en el color.
    if (card.color === 'verde') return { name: 'TuLlave', subtitle: 'Tarjeta verde · SITP / TransMilenio', gradient: 'from-[#0B5D3B] via-[#12805C] to-[#073B26]', border: 'border-emerald-300/60', accent: 'text-emerald-200', glow: 'bg-emerald-400/20' };
    if (card.color === 'roja') return { name: 'TuLlave', subtitle: 'Tarjeta roja · SITP / TransMilenio', gradient: 'from-[#7F1D1D] via-[#C62828] to-[#5F1212]', border: 'border-red-300/60', accent: 'text-red-200', glow: 'bg-red-400/20' };
    return { name: 'TuLlave', subtitle: 'SITP / TransMilenio', gradient: 'from-[#0A1E4A] via-[#0B4FFF] to-[#0A1E4A]', border: 'border-[#FFC400]', accent: 'text-[#FFC400]', glow: 'bg-[#0B4FFF]/20' };
  };

  const cardTheme = getCardStyle();
  const brandName = cardTheme.name;

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl bg-gradient-to-br ${cardTheme.gradient} border ${cardTheme.border} p-5 sm:p-6 shadow-xl transition-all`}>
      {/* Subtle geometric overlay */}
      <div className="absolute inset-0 pointer-events-none opacity-10">
        <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="card-grid-pattern" width="36" height="36" patternUnits="userSpaceOnUse">
              <path d="M 36 0 L 0 36 M 0 0 L 36 36" fill="none" stroke="currentColor" strokeWidth="0.8" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#card-grid-pattern)" className={cardTheme.accent} />
        </svg>
      </div>

      {/* Dynamic Glow */}
      <div className={`absolute -top-12 -right-12 w-44 h-44 ${cardTheme.glow} rounded-full blur-2xl pointer-events-none`} />

      {/* Card Header Row: Brand + Type Badge */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-black/40 backdrop-blur-sm border border-white/20">
            <span className="text-xs font-black tracking-wider uppercase text-white">
              {brandName}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-white/80 uppercase tracking-widest hidden sm:inline">
            {cardTheme.subtitle}
          </span>
        </div>

        {/* Contactless waves & Card Type */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-white/90">
            {typeConfig.label}
          </span>
          <div className="text-white/80 p-0.5" title="Tarjeta inteligente sin contacto">
            <Radio className="w-4 h-4 rotate-90" />
          </div>
        </div>
      </div>

      {/* Chip and Masked Number */}
      <div className="relative z-10 my-4 flex items-center justify-between">
        {/* Authentic EMV Chip Graphic */}
        <div className="w-10 h-8 rounded-md bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400 border border-slate-300/80 shadow-sm flex items-center justify-center p-1">
          <div className="w-full h-full border border-slate-500/40 rounded-xs flex flex-col justify-between py-0.5">
            <div className="w-full h-px bg-slate-500/40" />
            <div className="w-full h-px bg-slate-500/40" />
          </div>
        </div>

        {/* Card Number with toggle */}
        <div className="flex items-center gap-2 text-white/90 font-mono text-xs sm:text-sm tracking-wider">
          <span>{formatCardNumber(card.serialNumber, !showFullNumber)}</span>
          <button
            type="button"
            onClick={() => setShowFullNumber(!showFullNumber)}
            className="text-white/70 hover:text-white p-1 transition cursor-pointer"
            aria-label={showFullNumber ? 'Ocultar número de tarjeta' : 'Ver número completo de tarjeta'}
            title={showFullNumber ? 'Ocultar número' : 'Ver número completo'}
          >
            {showFullNumber ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Primary Balance Section */}
      <div className="relative z-10 pt-1 pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
          <span className="text-xs uppercase tracking-wider text-white/70 font-bold">
            Saldo Disponible
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="text-xs text-white flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 px-2.5 py-1 rounded-xl bg-black/40 hover:bg-black/60 border border-white/20 shadow-xs whitespace-nowrap shrink-0 active:scale-95 font-bold"
              title="Actualizar saldo"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} strokeWidth={2} />
              <span className="whitespace-nowrap">{isRefreshing ? 'Consultando...' : 'Consultar Saldo'}</span>
            </button>
          )}
        </div>

        <div className="flex items-baseline gap-2 mt-1">
          <span className="text-3xl sm:text-4xl font-black tracking-tight text-white font-mono tabular-nums">
            {formatCopCurrency(card.balance)}
          </span>
          <span className="text-xs font-bold text-white/80">COP</span>
        </div>

        {/* Available Trips Breakdown */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-white font-bold bg-black/40 border border-white/20 px-2.5 py-0.5 rounded-lg flex items-center gap-1.5 shadow-2xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-white" strokeWidth={2} />
            <span>{trips} {trips === 1 ? 'viaje disponible' : 'viajes disponibles'}</span>
          </span>
          <span className="text-white/70 font-medium">
            (${currentFare.toLocaleString('es-CO')} c/u)
          </span>

          {card.transMiPassPlan?.isActive && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-200 bg-cyan-950/80 border border-cyan-500/40 px-2.5 py-0.5 rounded-lg">
              <Ticket className="w-3 h-3 text-cyan-300" />
              <span>TransMiPass: {card.transMiPassPlan.totalPasses - card.transMiPassPlan.usedPasses} viajes</span>
            </span>
          )}

          {card.transMiBici?.isRegistered && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FFC400] bg-black/60 border border-[#FFC400] px-2.5 py-0.5 rounded-lg">
              <Bike className="w-3 h-3 text-[#FFC400]" />
              <span>TransMiBici: {card.transMiBici.tripsTowardsFreePass}/30 para $0</span>
            </span>
          )}

          {isPersonalizada && card.creditTripsRemaining > 0 && (
            <span className="text-white/80 font-medium hidden sm:inline">
              · {card.creditTripsRemaining} viajes a crédito
            </span>
          )}
        </div>
      </div>

      {/* Pending Web Recharge Notice if any */}
      {hasPending && (
        <div className="relative z-10 mb-3 bg-black/50 border border-[#FFC400] rounded-xl p-3 text-xs text-[#FFC400] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-[#FFC400] shrink-0" strokeWidth={2} />
            <span className="truncate">
              Recarga web pendiente por activar:{' '}
              <strong className="text-white font-mono">{formatCopCurrency(card.pendingWebRecharge)}</strong>
            </span>
          </div>
          <span className="text-[10px] uppercase font-bold text-[#FFC400] bg-black/60 px-2 py-0.5 rounded-md border border-[#FFC400] shrink-0">
            Activar en Tótem
          </span>
        </div>
      )}

      {/* Card Footer: Cardholder Name & Benefits */}
      <div className="relative z-10 border-t border-white/20 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <span className="block text-[10px] uppercase tracking-wider text-white/60 font-bold">
            Titular
          </span>
          <span className="font-bold text-white tracking-wide truncate block">
            {card.cardholderName || 'AL PORTADOR'}
          </span>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <span className="text-[11px] font-semibold text-white/90 bg-black/40 px-2.5 py-1 rounded-lg border border-white/20 inline-block shadow-2xs">
            {typeConfig.desc}
          </span>
        </div>
      </div>
    </div>
  );
};
