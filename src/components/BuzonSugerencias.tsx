import React, { useState } from 'react';
import { Lightbulb, Send } from 'lucide-react';

type TipoMensaje = 'sugerencia' | 'fallo';

/**
 * Buzón de sugerencias y fallos (Ajustes → Contacto).
 * Sin servidor de por medio: al enviar se abre el correo del propio
 * teléfono con el mensaje ya escrito, dirigido al correo de D' UNA.
 * La persona lo revisa y lo envía desde su correo.
 */
export const BuzonSugerencias: React.FC = () => {
  const [tipo, setTipo] = useState<TipoMensaje>('sugerencia');
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);

  const enviar = () => {
    const limpio = texto.trim();
    if (limpio.length < 3) return;
    const asunto =
      tipo === 'sugerencia' ? "Sugerencia para D' UNA" : "Fallo en D' UNA";
    const href = `mailto:d.una.muevete@gmail.com?subject=${encodeURIComponent(
      asunto,
    )}&body=${encodeURIComponent(limpio)}`;
    window.location.href = href;
    setAbierto(true);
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
            Cuéntanos una idea o un fallo. Se envía desde tu correo, sin
            cuenta en D&rsquo; UNA.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de mensaje">
        {(
          [
            ['sugerencia', 'Sugerencia'],
            ['fallo', 'Reportar un fallo'],
          ] as Array<[TipoMensaje, string]>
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
          setAbierto(false);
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
        disabled={texto.trim().length < 3}
        className="w-full px-3 py-2.5 rounded-xl bg-[#0A1E4A] text-white text-xs font-bold cursor-pointer transition disabled:opacity-50 flex items-center justify-center gap-2"
      >
        <Send className="w-3.5 h-3.5" />
        Enviar por correo
      </button>

      {abierto && (
        <p className="text-[11px] font-semibold text-slate-600 dark:text-[#A9BBE4]" role="status">
          Se abrió tu correo con el mensaje listo. Revísalo y toca enviar
          ahí para que nos llegue. ¡Gracias!
        </p>
      )}
    </div>
  );
};
