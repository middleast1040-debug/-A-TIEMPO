/**
 * D' UNA — Lotes gratis aprobados por Jose (2026-12-19):
 * 123 visible, gasto de la semana desde movimientos NFC guardados
 * solo en el teléfono, varias TuLlave locales, compartir el bus como
 * imagen, vagón exacto donde para tu bus y envío honesto a recargar
 * en Maas / TransMi App (D' UNA no recarga: no tiene convenio).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ImageDown, Pencil, PhoneCall, Wallet } from 'lucide-react';
import type { TuLlaveCard, TuLlaveTransaction } from '../types/tullave';
import { formatCopCurrency } from '../utils/tullaveStorage';
import { getStopsForRoute } from '../services/gtfsCatalogService';

export const MAAS_RECHARGE_URL =
  'intent://#Intent;package=com.vettica.maas.app;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dcom.vettica.maas.app;end';
export const TRANSMI_RECHARGE_URL =
  'intent://#Intent;package=com.nexura.transmilenio;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dcom.nexura.transmilenio;end';

/** Botón 123 visible junto al SOS / tablero: llamada directa, gratis 24 h. */
export const Emergency123Button: React.FC<{ className?: string }> = ({ className }) => (
  <a
    href="tel:123"
    aria-label="Llamar a la línea de emergencias 123"
    className={`inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#B3261E] px-3 py-2.5 text-sm font-black text-white ${className ?? ''}`}
  >
    <PhoneCall className="h-4 w-4" aria-hidden="true" /> Emergencia 123
  </a>
);

/** Recargar fuera de D' UNA: Maas o TransMi App, sin prometer recarga propia. */
export const RechargeExternalButtons: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-[#1E3570] dark:bg-[#071733]">
    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
      <strong>Recargar TuLlave:</strong> D&rsquo; UNA lee tu saldo por NFC, pero no recarga
      (eso requiere convenio con Recaudo Bogotá). Recarga y activa el saldo en Maas o en
      TransMi App; si no las tienes, el enlace te lleva a descargarlas.
    </p>
    <div className={`mt-2 grid ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'} gap-2`}>
      <a href={MAAS_RECHARGE_URL} className="rounded-xl bg-[#0B4FFF] px-4 py-3 text-center text-sm font-bold text-white">
        Recargar en Maas
      </a>
      <a href={TRANSMI_RECHARGE_URL} className="rounded-xl bg-[#0A1E4A] px-4 py-3 text-center text-sm font-bold text-white dark:bg-[#FFC400] dark:text-[#071733]">
        Recargar en TransMi App
      </a>
    </div>
  </div>
);

/** Gasto de la semana (lunes a hoy) desde movimientos guardados en el teléfono. */
export function weeklySpend(
  transactions: TuLlaveTransaction[],
  cardId: string | undefined,
  nowMs = Date.now(),
): { trips: number; spent: number; recharged: number } {
  const now = new Date(nowMs);
  const monday = new Date(now);
  const dow = (now.getDay() + 6) % 7; // lunes = 0
  monday.setDate(now.getDate() - dow);
  monday.setHours(0, 0, 0, 0);
  let trips = 0;
  let spent = 0;
  let recharged = 0;
  for (const t of transactions) {
    if (cardId && t.cardId !== cardId) continue;
    if (t.dateMs < monday.getTime() || t.dateMs > nowMs) continue;
    if (t.amount < 0 && t.type.startsWith('trip')) {
      trips += 1;
      spent += -t.amount;
    } else if (t.amount > 0 && t.type.startsWith('recharge')) {
      recharged += t.amount;
    }
  }
  return { trips, spent, recharged };
}

export const WeeklySpendCard: React.FC<{
  transactions: TuLlaveTransaction[];
  card?: TuLlaveCard;
}> = ({ transactions, card }) => {
  const { trips, spent, recharged } = useMemo(
    () => weeklySpend(transactions, card?.id),
    [transactions, card?.id],
  );
  return (
    <section aria-label="Tu gasto de la semana" className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3570] dark:bg-[#071733]">
      <p className="flex items-center gap-1.5 text-sm font-black text-[#0A1E4A] dark:text-white">
        <Wallet className="h-4 w-4" aria-hidden="true" /> Tu gasto de la semana
      </p>
      {trips === 0 && recharged === 0 ? (
        <p className="mt-1 text-xs leading-relaxed duna-muted">
          Aún no hay movimientos de esta semana guardados en tu teléfono. Lee tu TuLlave por
          NFC y aquí verás cuántos viajes llevas y cuánto has gastado. Nada sale del teléfono.
        </p>
      ) : (
        <p className="mt-1 text-sm font-semibold text-[#0A1E4A] dark:text-white">
          {trips} {trips === 1 ? 'viaje' : 'viajes'} · {formatCopCurrency(spent)} gastados
          {recharged > 0 ? ` · ${formatCopCurrency(recharged)} recargados` : ''}
        </p>
      )}
      <p className="mt-1 text-[11px] duna-muted">Desde los movimientos leídos por NFC, solo en este teléfono.</p>
    </section>
  );
};

/** Varias TuLlave guardadas localmente, sin cuenta: elige la principal. */
export const MultipleCardsSelector: React.FC<{
  cards: TuLlaveCard[];
  activeCardId?: string;
  onSelect: (cardId: string) => void;
  onAddAnother: () => void;
  onRename?: (cardId: string, alias: string) => void;
}> = ({ cards, activeCardId, onSelect, onAddAnother, onRename }) => {
  const activeCard = cards.find((card) => card.id === activeCardId) || cards[0];
  const [aliasDraft, setAliasDraft] = useState('');
  const [aliasSaved, setAliasSaved] = useState(false);
  const aliasCardIdRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (aliasCardIdRef.current === activeCard?.id) return;
    aliasCardIdRef.current = activeCard?.id;
    setAliasDraft(activeCard?.alias === 'Mi TuLlave' ? '' : activeCard?.alias || '');
    setAliasSaved(false);
  }, [activeCard?.id, activeCard?.alias]);
  if (cards.length === 0) return null;
  return (
    <section aria-label="Tus tarjetas TuLlave" className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3570] dark:bg-[#071733]">
      <p className="text-sm font-black text-[#0A1E4A] dark:text-white">Tus TuLlave en este teléfono</p>
      <p className="mt-0.5 text-[11px] duna-muted">Sin cuenta: la principal es la que se ve en Rutas.</p>
      <div className="mt-2 flex flex-col gap-2">
        {cards.map((card) => {
          const active = card.id === activeCardId;
          const last4 = String(card.serialNumber || '').slice(-4) || '····';
          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(card.id)}
              className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left text-sm font-bold ${
                active
                  ? 'border-[#FFC400] bg-[#FFF3C4] text-[#0A1E4A] dark:bg-[#FFC400]/15 dark:text-white'
                  : 'border-slate-200 bg-white text-[#0A1E4A] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white'
              }`}
            >
              <span className="min-w-0 truncate">
                {card.alias || 'Mi TuLlave'} · •••• {last4}
                {active ? ' · principal' : ''}
              </span>
              <span className="shrink-0">{formatCopCurrency(card.balance)}</span>
            </button>
          );
        })}
      </div>
      {onRename && activeCard && (
        <form
          className="mt-3 border-t border-slate-200 pt-3 dark:border-[#1E3570]"
          onSubmit={(event) => {
            event.preventDefault();
            onRename(activeCard.id, aliasDraft.trim());
            setAliasSaved(true);
          }}
        >
          <label htmlFor="duna-card-alias" className="flex items-center gap-1.5 text-xs font-black text-[#0A1E4A] dark:text-white">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Nombre de esta tarjeta
          </label>
          <p className="mt-0.5 text-[11px] leading-relaxed duna-muted">
            El NFC no trae tu nombre, aunque la TuLlave esté personalizada. Escríbelo aquí como alias; solo queda en tu teléfono.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              id="duna-card-alias"
              type="text"
              value={aliasDraft}
              maxLength={40}
              onChange={(event) => { setAliasDraft(event.target.value); setAliasSaved(false); }}
              placeholder="Ej.: Jose"
              autoComplete="name"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-[#0A1E4A] outline-none focus:border-[#0B4FFF] dark:border-[#1E3570] dark:bg-[#0E2150] dark:text-white"
            />
            <button type="submit" className="shrink-0 rounded-xl bg-[#0A1E4A] px-3 py-2.5 text-sm font-black text-white dark:bg-[#FFC400] dark:text-[#071733]">
              Guardar
            </button>
          </div>
          {aliasSaved && (
            <p role="status" className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> Nombre guardado en este teléfono.
            </p>
          )}
        </form>
      )}
      <button type="button" onClick={onAddAnother} className="mt-2 text-sm font-black text-[#0B4FFF] dark:text-[#FFC400]">
        Añadir otra TuLlave
      </button>
    </section>
  );
};

/** «Calle 100 A - 2 ó 5» → vagón A, puertas 2 ó 5. Null si no trae vagón. */
export function parseWagon(stopName: string): { station: string; wagon: string; doors: string } | null {
  const m = /^(.+?)\s+([A-D])\s*-\s*([\d\sóo]+)$/i.exec(stopName.trim());
  if (!m) return null;
  return { station: m[1].trim(), wagon: m[2].toUpperCase(), doors: m[3].trim() };
}

/**
 * Vagón exacto donde para tu bus en tu estación, desde el nombre
 * oficial GTFS de la parada de esa ruta. Si el dato no trae vagón
 * (portal, paradero zonal), no se muestra nada: nunca se inventa.
 */
export const WagonExactChip: React.FC<{ routeCode?: string; originStop: string }> = ({
  routeCode,
  originStop,
}) => {
  const [info, setInfo] = useState<{ wagon: string; doors: string; station: string } | null>(null);
  useEffect(() => {
    let alive = true;
    setInfo(parseWagon(originStop));
    if (!routeCode) return () => { alive = false; };
    const base = originStop.replace(/^estación\s+/i, '').trim().toLowerCase();
    void (async () => {
      try {
        const [d0, d1] = await Promise.all([
          getStopsForRoute(routeCode, '0'),
          getStopsForRoute(routeCode, '1'),
        ]);
        if (!alive) return;
        const match = [...d0, ...d1]
          .map((s) => parseWagon(s.name))
          .find((p) => p && base.startsWith(p.station.toLowerCase()));
        if (match) setInfo(match);
      } catch {
        /* sin dato oficial, se queda solo el nombre ya mostrado */
      }
    })();
    return () => { alive = false; };
  }, [routeCode, originStop]);
  if (!info) return null;
  return (
    <p role="status" className="mt-2 rounded-2xl bg-[#0A1E4A] px-3 py-2 text-xs font-black text-white dark:bg-[#FFC400] dark:text-[#071733]">
      Tu bus para en el vagón {info.wagon} · puertas {info.doors} · {info.station}
      <span className="block text-[11px] font-semibold opacity-80">Dato oficial GTFS de la parada de tu ruta.</span>
    </p>
  );
};

/** Compartir tu bus como imagen (WhatsApp familiar), generada en el teléfono. */
export const ShareBusImageButton: React.FC<{
  routeCode: string;
  originStop: string;
  destinationStop: string;
  etaMinutes?: number;
  className?: string;
}> = ({ routeCode, originStop, destinationStop, etaMinutes, className }) => {
  const [note, setNote] = useState<string | null>(null);
  const share = async () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1080;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      ctx.fillStyle = '#0A1E4A';
      ctx.fillRect(0, 0, 1080, 1080);
      ctx.fillStyle = '#FFC400';
      ctx.fillRect(0, 900, 1080, 180);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 72px Sora, sans-serif';
      ctx.fillText("D' UNA", 80, 150);
      ctx.font = '900 220px Sora, sans-serif';
      ctx.fillText(routeCode || '—', 80, 420);
      ctx.font = '700 54px Sora, sans-serif';
      const eta = typeof etaMinutes === 'number' && Number.isFinite(etaMinutes)
        ? `Llega en ~${Math.max(0, Math.round(etaMinutes))} min (aprox.)`
        : 'Horario estimado en la app';
      ctx.fillText(eta, 80, 540);
      ctx.font = '600 46px Sora, sans-serif';
      ctx.fillText(`De: ${originStop}`.slice(0, 42), 80, 650);
      ctx.fillText(`A: ${destinationStop}`.slice(0, 42), 80, 730);
      ctx.fillStyle = '#071733';
      ctx.font = '800 44px Sora, sans-serif';
      ctx.fillText('Muévete, sin complicaciones', 80, 1000);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (!blob) throw new Error('blob');
      const file = new File([blob], `duna-${routeCode || 'bus'}.png`, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
        share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
      };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: `Mi bus ${routeCode} · D' UNA` });
        setNote(null);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(url);
        setNote('Imagen guardada: compártela donde quieras.');
      }
    } catch {
      setNote('No se pudo crear la imagen ahora.');
    }
  };
  return (
    <span className={className}>
      <button
        type="button"
        onClick={() => void share()}
        className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-white px-3 py-2.5 text-sm font-black text-[#0A1E4A] dark:bg-[#0E2150] dark:text-white"
      >
        <ImageDown className="h-4 w-4" aria-hidden="true" /> Compartir bus
      </button>
      {note && <span role="status" className="mt-1 block text-[11px] font-semibold duna-muted">{note}</span>}
    </span>
  );
};
