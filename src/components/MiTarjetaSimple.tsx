import React from 'react';
import { TuLlaveCard } from '../types/tullave';
import { formatCopCurrency, formatCardNumber, calculateTrips } from '../utils/tullaveStorage';

interface MiTarjetaSimpleProps {
  card: TuLlaveCard;
  fare?: number;
  citySystemName?: string;
  onOpenManager: () => void;
}

/**
 * Mi Tarjeta, enriquecida como la muestra (Jose, 19:15 -05):
 * tarjeta visual (marca D' UNA, chip, número enmascarado, saldo
 * y barra) + filas (viajes restantes, tarifa). Sin datos semilla
 * desde 2026-11-25: la tarjeta que se muestra es la que el usuario
 * añadió; no hay último viaje inventado (no hay de dónde sacarlo:
 * el componente no recibe movimientos). Todo lo de la tarjeta vive
 * en esta pestaña: NFC, recarga externa, gasto, varias tarjetas,
 * transbordo y puntos. Aquí solo va el resumen y gestionar.
 */
export const MiTarjetaSimple: React.FC<MiTarjetaSimpleProps> = ({
  card,
  fare = 3550,
  citySystemName = 'TuLlave',
  onOpenManager,
}) => {
  const currentFare = fare > 0 ? fare : 3550;
  const trips = calculateTrips(card.balance, currentFare);
  const cardBrand = card.systemBrand || 'TuLlave';
  const last4 = String(card.serialNumber || '').slice(-4) || '0001';
  // Barra de saldo: proporción sobre un tope de $30.000.
  const barPct = Math.max(4, Math.min(100, Math.round((card.balance / 30000) * 100)));

  return (
    <section aria-label="Mi tarjeta" className="pt-6 pb-2 text-left">
      <p className="section-label tab-title">Mi Tarjeta</p>

      {/* Tarjeta visual vinotinto (muestra) */}
      <div className="card-visual" style={card.color === 'verde' ? { backgroundColor: '#0B5D3B' } : card.color === 'roja' ? { backgroundColor: '#A61E1E' } : undefined}>
        <div className="card-visual-top">
          <span className="card-visual-brand">D' UNA</span>
          <span className="card-visual-chip" aria-hidden="true" />
        </div>
        <p className="card-visual-num">•••• •••• •••• {last4}</p>
        <p className="mt-1 truncate text-sm font-bold text-white/90">{card.alias || 'Mi TuLlave'}{card.color ? ` · ${card.color === 'otro' ? 'Otro diseño' : card.color}` : ''}</p>
        <p className="card-visual-bal-label">Saldo</p>
        <p className="card-visual-bal">{formatCopCurrency(card.balance)}</p>
        <div className="card-visual-bar" aria-hidden="true">
          <i style={{ width: `${barPct}%` }} />
        </div>
      </div>

      {/* Filas (muestra) */}
      <div className="card-visual-rows">
        <div className="card-visual-row">
          <span>Viajes restantes</span>
          <b>≈ {trips} {trips === 1 ? 'viaje' : 'viajes'}</b>
        </div>
        <div className="card-visual-row">
          <span>Tarifa {citySystemName} 2026</span>
          <b>{formatCopCurrency(currentFare)}</b>
        </div>
      </div>

      <p className="mt-4 text-center text-xs duna-muted">
        {formatCardNumber(card.serialNumber, true)} · {citySystemName} · {cardBrand}      </p>

      <div className="mt-6 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={onOpenManager}
          className="w-full max-w-xs bg-[#0A1E4A] text-white font-semibold py-3 px-4 rounded-full transition"
        >
          Gestionar tarjeta
        </button>
        <p className="max-w-xs text-center text-xs duna-muted">
          NFC, recarga, gasto y puntos de recarga están aquí abajo, en Mi Tarjeta.
        </p>
      </div>
    </section>
  );
};
