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
      'mt-8 mb-1 text-center text-[12px] font-semibold leading-relaxed text-slate-500 dark:text-[#A9BBE4]'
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
    className="mt-8 mb-1 flex w-full items-center justify-center gap-2.5 rounded-full border border-[#0A1E4A] bg-[#0A1E4A] px-4 py-3.5 text-[14px] font-bold text-white shadow-[0_12px_28px_rgba(10,30,74,0.22)] transition-transform active:scale-[0.98] dark:border-[#1E3570] dark:bg-[#0A1E4A] dark:text-white dark:shadow-[0_12px_28px_rgba(0,0,0,0.40)]"
  >
    <HeartHandshake className="h-5 w-5 text-[#FFC400]" strokeWidth={2} aria-hidden="true" />
    Apoyar a D' UNA
  </button>
);
