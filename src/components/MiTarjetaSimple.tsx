import React from 'react';
import { ChevronRight, Nfc } from 'lucide-react';
import type { TuLlaveCard, TuLlaveTransaction } from '../types/tullave';
import { calculateTrips, formatCopCurrency } from '../utils/tullaveStorage';
import { formatBogotaDateTime, startOfBogotaWeekMs } from '../utils/bogotaTime';

interface CardProps {
  card: TuLlaveCard;
  fare?: number;
  citySystemName?: string;
  transactions?: TuLlaveTransaction[];
}

/**
 * La tarjeta física aprobada por Jose (muestra saldo grande, 2026-12-20):
 * saldo blanco en solapas ocupando todo el ancho, chip dorado, tres datos
 * dentro de la tarjeta y solo el nombre abajo. Sin «personalizada», sin
 * color escrito y sin «Alias». El color completo lo elige la persona en
 * Gestionar; aquí solo se pinta.
 */
export const PhysicalTuLlaveCard: React.FC<CardProps> = ({
  card,
  fare = 3550,
  citySystemName = 'TuLlave',
  transactions = [],
}) => {
  const currentFare = fare > 0 ? fare : 3550;
  const trips = calculateTrips(card.balance, currentFare);
  const last4 = String(card.serialNumber || '').replace(/\D/g, '').slice(-4) || '····';
  const balanceText = formatCopCurrency(card.balance).replace(/\s/g, ''); // $14.500
  const balanceChars = balanceText.split('');
  const weekStart = startOfBogotaWeekMs();
  const weeklyTrips = transactions.filter(
    (tx) => tx.cardId === card.id && tx.amount < 0 && tx.dateMs >= weekStart,
  ).length;
  const isPersonalizada = card.type !== 'basica' && card.type !== 'eventual';
  const readLabel = card.lastCheckedAt
    ? `Leído ${formatBogotaDateTime(card.lastCheckedAt)} · NFC`
    : 'Aún sin leer por NFC';

  return (
    <div
      className={`physical-card physical-card--${card.color === 'verde' ? 'verde' : card.color === 'roja' ? 'roja' : 'otro'}`}
      role="img"
      aria-label={`${citySystemName}, saldo ${balanceText}, ${trips} viajes te alcanzan, termina en ${last4}`}
    >
      <div className="physical-card-top">
        <span className="physical-card-brand">{citySystemName.toUpperCase()}</span>
        <span className="physical-card-nfc" aria-hidden="true"><Nfc /></span>
      </div>
      <span className="physical-card-chip" aria-hidden="true" />
      <div className="physical-card-saldo-row">
        <span className="physical-card-label">Saldo</span>
        <span className="physical-card-read">{readLabel}</span>
      </div>
      <div className="physical-card-flaps" aria-hidden="true">
        {balanceChars.map((ch, i) =>
          ch === '.' ? (
            <span key={i} className="physical-flap physical-flap--dot"><i /></span>
          ) : (
            <span key={i} className={`physical-flap${ch === '$' ? ' physical-flap--peso' : ''}`}>{ch}</span>
          ),
        )}
      </div>
      <div className="physical-card-stats">
        <div>
          <b>{trips} {trips === 1 ? 'viaje' : 'viajes'}</b>
          <small>te alcanzan</small>
        </div>
        <div>
          <b>Transbordo</b>
          <small>{isPersonalizada ? '$0' : '$200'} · 125 min</small>
        </div>
        <div>
          <b>{weeklyTrips} {weeklyTrips === 1 ? 'viaje' : 'viajes'}</b>
          <small>esta semana</small>
        </div>
      </div>
      <div className="physical-card-bottom">
        <span className="truncate">{(card.alias || card.cardholderName || 'Mi TuLlave').toUpperCase()}</span>
        <span className="physical-card-last4">···· {last4}</span>
      </div>
    </div>
  );
};

interface Props extends CardProps {
  onOpenManager: () => void;
}

export const MiTarjetaSimple: React.FC<Props> = ({ card, fare, citySystemName, transactions = [], onOpenManager }) => {
  const lastTrip = [...transactions]
    .filter((tx) => tx.cardId === card.id && tx.amount < 0)
    .sort((a, b) => b.dateMs - a.dateMs)[0];

  const leerConNfc = () => {
    const panel = document.querySelector('section[aria-label="Leer mi tarjeta con NFC"]');
    panel?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const btn = panel?.querySelector<HTMLButtonElement>('button');
    window.setTimeout(() => btn?.click(), 350);
  };

  return (
    <section aria-label="Mi tarjeta" className="mi-tarjeta">
      <h2 className="mi-tarjeta-title">Mi Tarjeta</h2>
      <p className="mi-tarjeta-sub">Todo lo de tu TuLlave, en tu tarjeta.</p>

      <PhysicalTuLlaveCard card={card} fare={fare} citySystemName={citySystemName} transactions={transactions} />

      <div className="mi-tarjeta-actions">
        <button type="button" onClick={leerConNfc} className="mi-tarjeta-btn mi-tarjeta-btn--primary">
          Leer con NFC
        </button>
        <button type="button" onClick={onOpenManager} className="mi-tarjeta-btn mi-tarjeta-btn--ghost">
          Gestionar tarjeta
        </button>
      </div>

      <div className="mi-tarjeta-list">
        <button type="button" className="mi-tarjeta-row" onClick={onOpenManager}>
          <span className="mi-tarjeta-dot" aria-hidden="true" />
          <span className="mi-tarjeta-row-text">
            <b>Recargar tu TuLlave</b>
            <small>En Maas o TransMi App</small>
          </span>
          <ChevronRight aria-hidden="true" />
        </button>
        {lastTrip && (
          <div className="mi-tarjeta-row">
            <span className="mi-tarjeta-dot" aria-hidden="true" />
            <span className="mi-tarjeta-row-text">
              <b>Último viaje{lastTrip.stationOrChannel ? ` · ${lastTrip.stationOrChannel}` : ''}</b>
              <small>{formatBogotaDateTime(lastTrip.dateMs)}</small>
            </span>
            <span className="mi-tarjeta-amt">−{formatCopCurrency(Math.abs(lastTrip.amount)).replace(/\s/g, '')}</span>
          </div>
        )}
        <button type="button" className="mi-tarjeta-row" onClick={onOpenManager}>
          <span className="mi-tarjeta-dot" aria-hidden="true" />
          <span className="mi-tarjeta-row-text">
            <b>Movimientos y puntos de recarga</b>
            <small>Los últimos 10 de tu tarjeta</small>
          </span>
          <ChevronRight aria-hidden="true" />
        </button>
      </div>

      <p className="mi-tarjeta-note">D' UNA lee tu tarjeta. Recargar: Maas o TransMi App.</p>
    </section>
  );
};
