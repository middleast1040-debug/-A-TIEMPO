import React, { useMemo, useState } from 'react';
import { CalendarClock, Flag, MapPin, Route as RouteIcon, Sparkles, X } from 'lucide-react';
import type { DepartureCalculation } from '../types/transit';
import {
  loadAssistantCommitment,
  saveAssistantCommitment,
  type AssistantCommitment,
} from '../utils/assistantMode';

interface AssistantModeCardProps {
  calculation: DepartureCalculation;
  destinationStop: string;
  live: boolean;
  cardBalance?: number;
  fare: number;
  onBoarded: () => void;
  onPlanTrip: () => void;
  onReport: () => void;
  onTurnOff: () => void;
}

const fmtTime = (ms: number) =>
  new Date(ms).toLocaleTimeString('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  });

function greeting(nowMs: number): string {
  const hour = Number(
    new Intl.DateTimeFormat('es-CO', { hour: 'numeric', hour12: false, timeZone: 'America/Bogota' }).format(nowMs),
  );
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

/**
 * Versión 10 «Asistente» (Jose, 2026-12-20) como opción
 * personalizada: solo aparece si la persona la activó en Ajustes.
 * Habla claro con datos reales de la app —próximo bus, saldo,
 * Plan B con el siguiente bus y compromiso con hora de salir— y
 * etiqueta lo estimado. No inventa vagón ni ocupación.
 */
export const AssistantModeCard: React.FC<AssistantModeCardProps> = ({
  calculation,
  destinationStop,
  live,
  cardBalance,
  fare,
  onBoarded,
  onPlanTrip,
  onReport,
  onTurnOff,
}) => {
  const rideMinutes = calculation.route.transitMinutes;
  const [showPlanB, setShowPlanB] = useState(false);
  const [commitment, setCommitment] = useState<AssistantCommitment | null>(() => loadAssistantCommitment());
  const [editingCommitment, setEditingCommitment] = useState(false);
  const [draftLabel, setDraftLabel] = useState(commitment?.label ?? '');
  const [draftTime, setDraftTime] = useState(commitment?.time ?? '');
  const [draftDuration, setDraftDuration] = useState(String(commitment?.durationMinutes ?? rideMinutes ?? 45));

  const nowMs = Date.now();
  const minutesToBus = Math.max(0, Math.round((calculation.targetBusArrivalMs - nowMs) / 60000));
  const arrivalMs = rideMinutes ? calculation.targetBusArrivalMs + rideMinutes * 60000 : null;
  const planBArrivalMs = rideMinutes ? calculation.nextBusArrivalMs + rideMinutes * 60000 : null;
  const tripsLeft = typeof cardBalance === 'number' && fare > 0 ? Math.floor(cardBalance / fare) : null;

  const leaveBy = useMemo(() => {
    const duration = commitment?.durationMinutes ?? rideMinutes;
    if (!commitment || !duration) return null;
    const [h, m] = commitment.time.split(':').map(Number);
    const bogotaNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' }));
    const target = new Date(bogotaNow);
    target.setHours(h, m, 0, 0);
    if (target.getTime() <= bogotaNow.getTime()) target.setDate(target.getDate() + 1);
    const totalMinutes = calculation.walkingMinutes + calculation.bufferMinutes + duration;
    const leave = new Date(target.getTime() - totalMinutes * 60000);
    return leave.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  }, [commitment, rideMinutes, calculation.walkingMinutes, calculation.bufferMinutes]);

  const saveCommitment = () => {
    if (!draftTime) return;
    const next = { label: draftLabel.trim() || 'Tu compromiso', time: draftTime, durationMinutes: Math.max(5, Math.min(240, Number(draftDuration) || 45)) };
    setCommitment(next);
    saveAssistantCommitment(next);
    setEditingCommitment(false);
  };

  return (
    <section aria-label="Modo Asistente" className="mb-3">
      <div className="relative rounded-[30px] rounded-bl-[8px] bg-white p-5 shadow-[0_18px_40px_rgba(215,225,245,0.9)] dark:bg-[#0E2150] dark:shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
        <button
          type="button"
          onClick={onTurnOff}
          aria-label="Apagar el modo Asistente"
          className="absolute right-3 top-3 rounded-full p-1.5 text-[#5B6B8C] hover:text-[#0A1E4A] dark:text-[#A9BBE4] dark:hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#5B6B8F] dark:text-[#A9BBE4]">
          <Sparkles className="h-3.5 w-3.5 text-[#B98A00] dark:text-[#FFC400]" aria-hidden="true" />
          Tu asistente
        </p>
        <p className="mt-2 pr-6 text-[19px] font-medium leading-snug text-[#0A1E4A] dark:text-white">
          {greeting(nowMs)}. Tu <strong>{calculation.route.code}</strong> pasa en{' '}
          <strong>{minutesToBus} {minutesToBus === 1 ? 'minuto' : 'minutos'}</strong> por {calculation.stopName}.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#5B6B8C] dark:text-[#C4D2F2]">
          {live ? 'Dato en vivo.' : 'Horario estimado.'} Sal a las {fmtTime(calculation.mustLeaveAtMs)}
          {arrivalMs ? <> y llegas aprox. {fmtTime(arrivalMs)} a {destinationStop}.</> : <> hacia {destinationStop}.</>}
          {tripsLeft !== null && <> Tu TuLlave alcanza para {tripsLeft} {tripsLeft === 1 ? 'viaje' : 'viajes'}.</>}
        </p>
        {showPlanB && (
          <p role="status" className="mt-3 rounded-2xl bg-[#F2F6FF] px-3 py-2 text-sm font-semibold text-[#0A1E4A] dark:bg-[#071733] dark:text-white">
            Plan B: el siguiente {calculation.route.code} pasa {fmtTime(calculation.nextBusArrivalMs)}
            {planBArrivalMs ? <>, llegas aprox. {fmtTime(planBArrivalMs)}.</> : '.'}
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onBoarded} className="rounded-full bg-[#0A1E4A] px-4 py-2.5 text-sm font-bold text-white active:scale-[0.98] dark:bg-[#FFC400] dark:text-[#0A1E4A]">
          Ya me subí
        </button>
        <button type="button" onClick={() => setShowPlanB((v) => !v)} aria-expanded={showPlanB} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-[#0A1E4A] shadow-sm active:scale-[0.98] dark:bg-[#0E2150] dark:text-white">
          <RouteIcon className="h-4 w-4" aria-hidden="true" /> Plan B
        </button>
        <button type="button" onClick={onPlanTrip} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-[#0A1E4A] shadow-sm active:scale-[0.98] dark:bg-[#0E2150] dark:text-white">
          <MapPin className="h-4 w-4" aria-hidden="true" /> ¿Adónde vas?
        </button>
        <button type="button" onClick={onReport} className="inline-flex items-center gap-1.5 rounded-full bg-[#FFC400] px-4 py-2.5 text-sm font-bold text-[#0A1E4A] active:scale-[0.98]">
          <Flag className="h-4 w-4" aria-hidden="true" /> Reportar
        </button>
      </div>

      <div className="mt-3 rounded-[28px] bg-[#0A1E4A] p-4 text-white dark:bg-[#071733]">
        {commitment && !editingCommitment ? (
          <button type="button" onClick={() => setEditingCommitment(true)} className="flex w-full items-center justify-between gap-3 text-left" style={{ background: 'transparent', boxShadow: 'none' }}>
            <span>
              <span className="flex items-center gap-1.5 font-bold">
                <CalendarClock className="h-4 w-4 text-[#FFC400]" aria-hidden="true" />
                {commitment.label} · {commitment.time}
              </span>
              <span className="mt-0.5 block text-sm text-[#B9C4DE]">
                {leaveBy ? `Sal ${leaveBy} para llegar bien` : 'Toca para ajustar tu viaje'}
              </span>
            </span>
            <span aria-hidden="true" className="text-2xl">→</span>
          </button>
        ) : (
          <div>
            <p className="flex items-center gap-1.5 font-bold">
              <CalendarClock className="h-4 w-4 text-[#FFC400]" aria-hidden="true" />
              ¿A qué hora debes llegar?
            </p>
            <p className="mt-1 text-sm text-[#B9C4DE]">Te digo a qué hora salir. Queda solo en tu teléfono.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                placeholder="Trabajo, clase…"
                aria-label="Nombre del compromiso"
                className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2.5 text-sm font-semibold text-white placeholder:text-[#8FA3CC] outline-none focus:ring-2 focus:ring-[#FFC400]"
              />
              <input
                type="time"
                value={draftTime}
                onChange={(e) => setDraftTime(e.target.value)}
                aria-label="Hora de llegada"
                className="rounded-full bg-white/10 px-4 py-2.5 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-[#FFC400]"
              />
              <label className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2.5 text-sm font-bold text-white">
                <input type="number" min={5} max={240} value={draftDuration} onChange={(e) => setDraftDuration(e.target.value)} aria-label="Duración aproximada del viaje en minutos" className="w-12 bg-transparent text-center outline-none" /> min de viaje
              </label>
              <button type="button" onClick={saveCommitment} disabled={!draftTime} className="rounded-full bg-[#FFC400] px-4 py-2.5 text-sm font-black text-[#0A1E4A] disabled:opacity-50">
                Guardar
              </button>
              {commitment && (
                <button
                  type="button"
                  onClick={() => { setCommitment(null); saveAssistantCommitment(null); setEditingCommitment(false); }}
                  className="rounded-full bg-white/10 px-4 py-2.5 text-sm font-bold text-white"
                >
                  Quitar
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
