import React, { useState } from 'react';
import { Nfc, CheckCircle2, AlertCircle, RefreshCw, Wallet, History, Loader2 } from 'lucide-react';
import {
  checkNfcSupport,
  readTuLlaveCard,
  startTagDiscovery,
  stopTagDiscovery,
  openNfcSettings,
  NFC_ERROR_MESSAGES,
  NfcReadError,
  type NfcCardRead,
  type NfcSupport,
  type DiscoveredTag,
} from '../services/tullaveNfcService';
import { formatCopCurrency, calculateTrips } from '../utils/tullaveStorage';

type PanelState =
  | 'idle'
  | 'checking'
  | 'no-nfc'
  | 'disabled'
  | 'preparing'
  | 'discovering'
  | 'discovered'
  | 'reading'
  | 'success'
  | 'error';

const TRIP_KIND_LABEL: Record<string, string> = {
  trip: 'Viaje',
  topup: 'Recarga',
  topupCancelled: 'Recarga cancelada',
  other: 'Movimiento',
};

function formatCardTime(at: string | null): string {
  if (!at) return 'Fecha no registrada en la tarjeta';
  const d = new Date(`${at}Z`);
  if (Number.isNaN(d.getTime())) return 'Fecha no registrada en la tarjeta';
  return d.toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  });
}

interface TuLlaveNfcPanelProps {
  /** Tarifa vigente para calcular los viajes restantes (por defecto $3.550, Bogotá 2026). */
  fare?: number;
  /** Se llama cuando una lectura NFC real termina bien. */
  onReadComplete?: (read: NfcCardRead) => void;
}

/**
 * Lectura de saldo TuLlave por NFC (solo lectura).
 *
 * Honestidad ante todo: mientras no haya una lectura real verificada en
 * un teléfono con NFC, el panel dice claro que la lectura está en
 * preparación. Mi Tarjeta ya no muestra saldos de ejemplo (2026-11-25).
 * Nada de lo que se lee sale del teléfono.
 */
export const TuLlaveNfcPanel: React.FC<TuLlaveNfcPanelProps> = ({ fare = 3550, onReadComplete }) => {
  const [state, setState] = useState<PanelState>('idle');
  const [support, setSupport] = useState<NfcSupport | null>(null);
  const [read, setRead] = useState<NfcCardRead | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [detectedTag, setDetectedTag] = useState<DiscoveredTag | null>(null);

  const handleRead = async () => {
    setErrorMessage(null);
    setDetectedTag(null);
    setState('checking');
    try {
      const s = await checkNfcSupport();
      setSupport(s);
      if (!s.supported) {
        setState('no-nfc');
        return;
      }
      if (!s.enabled) {
        setState('disabled');
        return;
      }
      setState('reading');
      const result = await readTuLlaveCard();
      setRead(result);
      setState('success');
      onReadComplete?.(result);
    } catch (err) {
      if (err instanceof NfcReadError && err.code === 'bridge-pending') {
        setState('preparing');
        return;
      }
      setErrorMessage(err instanceof NfcReadError ? NFC_ERROR_MESSAGES[err.code] : NFC_ERROR_MESSAGES.failed);
      setState('error');
    }
  };

  const handleDiscover = async () => {
    setErrorMessage(null);
    setDetectedTag(null);
    setState('discovering');
    try {
      await startTagDiscovery((tag) => {
        setDetectedTag(tag);
        setState('discovered');
        void stopTagDiscovery();
      });
    } catch {
      setErrorMessage(NFC_ERROR_MESSAGES.failed);
      setState('error');
    }
  };

  const handleCancelDiscovery = async () => {
    await stopTagDiscovery();
    setState('preparing');
  };

  const handleOpenSettings = async () => {
    try {
      await openNfcSettings();
    } catch {
      setErrorMessage('No se pudieron abrir los ajustes de NFC. Enciende el NFC manualmente e inténtalo de nuevo.');
      setState('error');
    }
  };

  const trips = read ? calculateTrips(read.balance, fare) : 0;

  return (
    <section aria-label="Leer mi tarjeta con NFC" className="text-left">
      <div className="bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-[#0B4FFF]/10 dark:bg-[#FFC400] border border-[#0B4FFF]/20 dark:border-[#FFC400] text-[#0B4FFF] dark:text-[#071733] shrink-0">
            <Nfc className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Leer mi tarjeta con NFC</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Acerca tu TuLlave a la parte trasera del teléfono y consulta el saldo real y tus últimos viajes. Solo
              lectura: nada se envía a ningún servidor.
            </p>
          </div>
        </div>

        {/* Aviso honesto permanente hasta que haya una lectura real verificada. */}
        {state !== 'success' && (
          <p className="text-xs leading-relaxed rounded-xl px-3 py-2.5 bg-white dark:bg-[#050F2A] border border-[#E2E8F0] dark:border-[#1E3570] text-[#0A1E4A] dark:text-[#F4F6FF]">
            La lectura NFC está en preparación. Añade tu tarjeta en Mi Tarjeta;
            su saldo real se lee por NFC o se consulta en un tótem o en el portal
            oficial de TuLlave.
          </p>
        )}

        {state === 'idle' && (
          <button
            type="button"
            onClick={handleRead}
            className="w-full bg-[#0A1E4A] hover:bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:hover:bg-[#FFC400] dark:text-[#0A1E4A] font-bold py-3 px-4 rounded-full transition active:scale-[0.99]"
          >
            Leer mi tarjeta con NFC
          </button>
        )}

        {(state === 'checking' || state === 'reading') && (
          <p className="flex items-center justify-center gap-2 text-sm font-semibold text-[#0B4FFF] dark:text-[#FFC400] py-3">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            {state === 'checking' ? 'Comprobando el NFC del teléfono…' : 'Leyendo tu tarjeta… mantenla quieta.'}
          </p>
        )}

        {state === 'no-nfc' && (
          <div className="space-y-3">
            <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
              Este teléfono no tiene NFC, así que no puede leer la tarjeta. Puedes seguir consultando el saldo en un
              validador, un tótem o el portal oficial de TuLlave.
            </p>
            <button
              type="button"
              onClick={() => setState('idle')}
              className="text-sm font-semibold text-[#0B4FFF] dark:text-[#FFC400] hover:underline"
            >
              Volver
            </button>
          </div>
        )}

        {state === 'disabled' && (
          <div className="space-y-3">
            <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
              Tu teléfono tiene NFC, pero está apagado. Enciéndelo para leer la tarjeta.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleOpenSettings}
                className="w-full bg-[#0A1E4A] hover:bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:hover:bg-[#FFC400] dark:text-[#0A1E4A] font-bold py-3 px-4 rounded-full transition active:scale-[0.99]"
              >
                Abrir ajustes de NFC
              </button>
              <button
                type="button"
                onClick={handleRead}
                className="text-sm font-semibold text-[#0B4FFF] dark:text-[#FFC400] hover:underline"
              >
                Ya lo encendí, intentar de nuevo
              </button>
            </div>
          </div>
        )}

        {state === 'preparing' && (
          <div className="space-y-3">
            <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
Tu teléfono tiene NFC{ support?.enabled ? ' y está encendido' : ''}, pero la lectura del saldo aún no está lista.
            </p>
            <button
              type="button"
              onClick={handleDiscover}
              className="w-full border border-[#0B4FFF] dark:border-[#FFC400] text-[#0B4FFF] dark:text-[#FFC400] dark:hover:text-[#0A1E4A] font-semibold py-3 px-4 rounded-full transition hover:bg-[#0B4FFF]/5 dark:hover:bg-[#FFC400]"
            >
              Comprobar si mi teléfono detecta la tarjeta
            </button>
          </div>
        )}

        {state === 'discovering' && (
          <div className="space-y-3">
            <p className="flex items-center justify-center gap-2 text-sm font-semibold text-[#0B4FFF] dark:text-[#FFC400] py-2">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Acerca tu TuLlave a la parte trasera del teléfono…
            </p>
            <button
              type="button"
              onClick={handleCancelDiscovery}
              className="w-full text-sm font-semibold text-slate-500 dark:text-slate-400 hover:underline"
            >
              Cancelar
            </button>
          </div>
        )}

        {state === 'discovered' && detectedTag && (
          <div className="space-y-3">
            <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" aria-hidden="true" />
              Tarjeta detectada. Tu teléfono sí la ve.
            </p>
            <div className="text-xs rounded-xl bg-slate-50 dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] p-3 space-y-1">
              {detectedTag.idHex && (
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Identificador: </span>
                  <span className="font-mono text-slate-900 dark:text-white">{detectedTag.idHex}</span>
                </p>
              )}
              {detectedTag.type && (
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Tipo: </span>
                  <span className="text-slate-900 dark:text-white">{detectedTag.type}</span>
                </p>
              )}
              {detectedTag.techTypes.length > 0 && (
                <p>
                  <span className="text-slate-500 dark:text-slate-400">Tecnologías: </span>
                  <span className="font-mono text-slate-900 dark:text-white">{detectedTag.techTypes.join(', ')}</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setState('idle')}
              className="text-sm font-semibold text-[#0B4FFF] dark:text-[#FFC400] hover:underline"
            >
              Volver
            </button>
          </div>
        )}

        {state === 'error' && (
          <div className="space-y-3">
            <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#0A1E4A] dark:text-[#FFC400]" aria-hidden="true" />
              {errorMessage ?? NFC_ERROR_MESSAGES.failed}
            </p>
            <button
              type="button"
              onClick={handleRead}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B4FFF] dark:text-[#FFC400] hover:underline"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Intentar de nuevo
            </button>
          </div>
        )}

        {state === 'success' && read && (
          <div className="space-y-4">
            <p className="flex items-start gap-2 text-sm font-semibold text-[#0B4FFF] dark:text-[#FFC400]">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              Saldo leído de tu tarjeta por NFC.
            </p>
            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-[#050F2A] rounded-xl border border-slate-200 dark:border-[#1E3570]">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Wallet className="w-3 h-3" aria-hidden="true" /> Saldo real
                </span>
                <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  {formatCopCurrency(read.balance)}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                  Viajes restantes
                </span>
                <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  ≈ {trips} {trips === 1 ? 'viaje' : 'viajes'}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              Tarjeta •••• {read.cardNumber.slice(-4).toUpperCase() || '····'} · leída{' '}
              {new Date(read.readAt).toLocaleString('es-CO', {
                hour: 'numeric',
                minute: '2-digit',
                timeZone: 'America/Bogota',
              })}
            </p>

            {read.lastTrips.length > 0 && (
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-2">
                  <History className="w-3 h-3" aria-hidden="true" /> Últimos viajes
                </p>
                <ul className="divide-y divide-slate-200 dark:divide-[#1E3570]">
                  {read.lastTrips.map((trip, i) => (
                    <li key={`${trip.at ?? 'sin-fecha'}-${i}`} className="py-2 flex items-center justify-between gap-3">
                      <span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white block">
                          {TRIP_KIND_LABEL[trip.kind] ?? 'Movimiento'}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block">
                          {formatCardTime(trip.at)}
                        </span>
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCopCurrency(trip.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={handleRead}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B4FFF] dark:text-[#FFC400] hover:underline"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Leer de nuevo
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
