import React, { useState } from 'react';
import { Lightbulb, Send } from 'lucide-react';
import {
  enviarSugerenciaSupabase,
  supabaseConfigurado,
  type TipoSugerencia,
} from '../services/supabaseReportsService';

/** Buzón anónimo de sugerencias y fallos (Ajustes → Contacto).
 *  Sin cuenta ni datos personales; el texto solo lo ve el equipo. */
export const BuzonSugerencias: React.FC = () => {
  const [tipo, setTipo] = useState<TipoSugerencia>('sugerencia');
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<'idle' | 'enviando' | 'ok' | 'error'>('idle');

  const enviar = async () => {
    const limpio = texto.trim();
    if (limpio.length < 3 || estado === 'enviando') return;
    if (/(https?:\/\/|www\.)/i.test(limpio) || /[0-9]{7,}/.test(limpio)) {
      setEstado('error');
      return;
    }
    setEstado('enviando');
    const ok = await enviarSugerenciaSupabase(tipo, limpio, 'Bogotá');
    if (ok) {
      setTexto('');
      setEstado('ok');
    } else {
      setEstado('error');
    }
  };

  return (
    <div className="bg-white dark:bg-[#050F2A] rounded-xl p-3 border border-slate-200 dark:border-[#1E3570] space-y-2.5">
      <div className="flex items-start gap-2.5">
        <Lightbulb className="w-4 h-4 mt-[1px] text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
        <div>
          <span className="text-xs font-bold text-slate-900 dark:text-white block">
            Buzón D&rsquo; UNA
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Cuéntanos una idea o un fallo. Sin cuenta, sin datos personales.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de mensaje">
        {(
          [
            ['sugerencia', 'Sugerencia'],
            ['fallo', 'Reportar un fallo'],
          ] as Array<[TipoSugerencia, string]>
        ).map(([valor, etiqueta]) => (
          <button
            key={valor}
            type="button"
            onClick={() => setTipo(valor)}
            aria-pressed={tipo === valor}
            className={
              tipo === valor
                ? 'px-3 py-2 rounded-xl bg-[#0A1E4A] text-white text-xs font-bold cursor-pointer transition'
                : 'px-3 py-2 rounded-xl bg-white dark:bg-[#050F2A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] border border-slate-200 dark:border-[#1E3570] cursor-pointer transition'
            }
          >
            {etiqueta}
          </button>
        ))}
      </div>

      <textarea
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value.slice(0, 1000));
          if (estado !== 'idle') setEstado('idle');
        }}
        rows={3}
        maxLength={1000}
        placeholder={
          tipo === 'sugerencia'
            ? '¿Qué te gustaría ver en D’ UNA?'
            : '¿Qué falló? Cuéntanos qué estabas haciendo.'
        }
        aria-label="Tu mensaje para el equipo de D' UNA"
        className="w-full rounded-xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#0A1E4A] dark:focus:border-[#FFC400] resize-none"
      />

      <button
        type="button"
        onClick={enviar}
        disabled={texto.trim().length < 3 || estado === 'enviando' || !supabaseConfigurado()}
        className="w-full px-3 py-2.5 rounded-xl bg-[#0A1E4A] text-white text-xs font-bold cursor-pointer transition disabled:opacity-50 flex items-center justify-center gap-2"
      >
        <Send className="w-3.5 h-3.5" />
        {estado === 'enviando' ? 'Enviando…' : 'Enviar'}
      </button>

      {estado === 'ok' && (
        <p className="text-[11px] font-semibold text-slate-600 dark:text-[#A9BBE4]" role="status">
          ¡Gracias! Tu mensaje llegó. Lo leemos y lo tenemos en cuenta.
        </p>
      )}
      {estado === 'error' && (
        <p className="text-[11px] font-semibold text-slate-600 dark:text-[#A9BBE4]" role="status">
          No se pudo enviar. Revisa tu conexión y que el texto no lleve enlaces ni números
          largos, e inténtalo otra vez.
        </p>
      )}
    </div>
  );
};
