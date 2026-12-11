import React, { useState } from 'react';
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
 * el componente no recibe movimientos). Recargar NO simula un pago
 * real: explica que es un ejemplo y que la recarga real se hace por
 * el portal oficial de TuLlave. La gestión completa sigue
 * disponible con el enlace discreto "Gestionar tarjeta".
 */
export const MiTarjetaSimple: React.FC<MiTarjetaSimpleProps> = ({
  card,
  fare = 3550,
  citySystemName = 'TuLlave',
  onOpenManager,
}) => {
  const [showRechargeInfo, setShowRechargeInfo] = useState(false);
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
      <div className="card-visual">
        <div className="card-visual-top">
          <span className="card-visual-brand">D' UNA</span>
          <span className="card-visual-chip" aria-hidden="true" />
        </div>
        <p className="card-visual-num">•••• •••• •••• {last4}</p>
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
        {formatCardNumber(card.serialNumber, true)} · {citySystemName} · {cardBrand} · ejemplo
      </p>

      <div className="mt-8 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={() => setShowRechargeInfo((v) => !v)}
          aria-expanded={showRechargeInfo}
          className="w-full max-w-xs bg-[#0A1E4A] hover:bg-[#0A1E4A] text-white font-semibold py-3 px-4 rounded-full transition"
        >
          Recargar
        </button>
        {showRechargeInfo && (
          <p className="max-w-xs text-sm duna-muted text-left border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            Esto es un ejemplo: D' UNA aún no cobra ni recarga de verdad.
            La recarga real de TuLlave se hace por el portal oficial de
            recargas y se activa en un validador o tótem. Cuando conectemos
            la pasarela, aquí aparecerá el pago real.
          </p>
        )}
        <button
          type="button"
          onClick={onOpenManager}
          className="text-sm font-semibold text-[#0A1E4A] dark:text-white hover:underline"
        >
          Gestionar tarjeta
        </button>
      </div>
    </section>
  );
};
