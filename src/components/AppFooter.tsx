import React from 'react';
import { HeartHandshake } from 'lucide-react';

/**
 * Pie común al final de todas las páginas de D' UNA
 * (las 5 pestañas y Ajustes): una línea pequeña y centrada.
 * `className` permite heredar el estilo del pie de Ajustes.
 */
export const AppFooter: React.FC<{ className?: string }> = ({ className }) => (
  <p
    className={
      className ??
      'mt-10 mb-1 text-center text-[11px] leading-relaxed text-slate-400 dark:text-slate-500'
    }
  >
    Gracias por usar y compartir D' UNA.
  </p>
);

/**
 * Entrada discreta de apoyo al final de cada pestaña (Jose,
 * 2026-11-22: casi nadie entra a Ajustes, así que la opción de
 * apoyar debe verse al final de cada página). Una píldora sutil
 * con corazón que abre EL MISMO flujo de apoyo que el botón
 * "Apoyar" de Ajustes (SubscriptionModal) — no es publicidad ni
 * empuje: todo sigue siendo gratuito y el aporte es voluntario.
 * En Ajustes NO se usa: ahí la sección Apoyar se queda como está.
 */
export const SupportEntry: React.FC<{ onSupport: () => void }> = ({
  onSupport,
}) => (
  <button
    type="button"
    onClick={onSupport}
    aria-label="Apoyar a D' UNA (aporte voluntario)"
    className="mt-8 mb-1 flex w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[#FFC400] bg-transparent px-4 py-2.5 text-[13px] font-bold text-[#0A1E4A] transition-transform active:scale-[0.98] dark:border-[#FFC400] dark:bg-transparent dark:text-[#FFC400]"
  >
    <HeartHandshake className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
    Apoyar a D' UNA
  </button>
);
