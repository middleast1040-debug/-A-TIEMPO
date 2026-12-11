import React, { useEffect, useState } from 'react';
import { Heart, X } from 'lucide-react';

/**
 * Tarjeta de apoyo mensual (Jose, 2026-12-08).
 *
 * Sale en Rutas máximo una vez al mes por teléfono, sin bloquear
 * nada: D' UNA sigue gratis igual, aporte o no. Es confianza: la
 * app NO verifica el pago (con Bre-B directo no puede saber quién
 * aportó); si la persona toca «Ya apoyé este mes» se le agradece
 * y la tarjeta no vuelve hasta el mes siguiente. «Ahora no»
 * también la silencia por ese mes. Nunca sale en el splash ni
 * encima del tutorial, ni el primer día de uso.
 *
 * Los meses llevan inicial en mayúscula (Diciembre, Enero…),
 * como pidió Jose.
 */

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const KEY_MOSTRADO = 'duna_apoyo_mes_mostrado';
const KEY_APOYADO = 'duna_apoyo_mes_apoyado';
const KEY_PRIMER_USO = 'duna_apoyo_primer_uso';

function mesActual(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function hoyISO(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Vista = 'oculta' | 'tarjeta' | 'gracias';

export const MonthlySupportCard: React.FC<{ onSupport: () => void }> = ({ onSupport }) => {
  const [vista, setVista] = useState<Vista>('oculta');
  const nombreMes = MESES[new Date().getMonth()];

  useEffect(() => {
    try {
      // Nunca encima del tutorial: si aún no lo ha visto, espera.
      if (!localStorage.getItem('atiempo_tutorial_seen_v1')) return;

      const primerUso = localStorage.getItem(KEY_PRIMER_USO);
      if (!primerUso) {
        // Primer día de uso: se anota y la tarjeta espera a mañana.
        localStorage.setItem(KEY_PRIMER_USO, hoyISO());
        return;
      }
      if (primerUso >= hoyISO()) return;

      const mes = mesActual();
      if (localStorage.getItem(KEY_APOYADO) === mes) return;
      if (localStorage.getItem(KEY_MOSTRADO) === mes) return;

      localStorage.setItem(KEY_MOSTRADO, mes);
      setVista('tarjeta');
    } catch {
      // Sin localStorage no se muestra; el apoyo sigue en la píldora.
    }
  }, []);

  if (vista === 'oculta') return null;

  if (vista === 'gracias') {
    return (
      <section
        aria-label="Agradecimiento por tu apoyo"
        className="mt-4 rounded-[22px] bg-white dark:bg-[#0A1E4A] shadow-[0_10px_28px_rgba(10,30,74,0.10)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.45)] p-5 relative"
      >
        <button
          type="button"
          onClick={() => setVista('oculta')}
          aria-label="Cerrar agradecimiento"
          className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center text-[#7A89A8] dark:text-[#8FA5D6] hover:bg-[#F4F7FC] dark:hover:bg-white/10"
        >
          <X size={17} strokeWidth={2.2} />
        </button>
        <div className="flex items-center gap-3 pr-8">
          <svg viewBox="0 0 24 35" width="20" height="29" aria-hidden="true" className="flex-none">
            <path d="M12 1c6 0 10 4.2 10 9.6C22 18 12 34 12 34S2 18 2 10.6C2 5.2 6 1 12 1z" fill="#FFC400" />
            <circle cx="12" cy="10.6" r="3.6" fill="#071733" />
          </svg>
          <h2 className="text-[17px] font-bold leading-snug text-[#0A1E4A] dark:text-white">
            Gracias por tu apoyo de {nombreMes}
          </h2>
        </div>
        <p className="mt-2 text-[13.5px] font-semibold leading-relaxed text-[#5B6B8C] dark:text-[#C7D5F5]">
          Tu cariño mantiene a D' UNA gratis y sin anuncios para todos.
        </p>
      </section>
    );
  }

  const yaApoye = () => {
    try {
      localStorage.setItem(KEY_APOYADO, mesActual());
    } catch {
      // Sin localStorage igual se agradece en esta sesión.
    }
    setVista('gracias');
  };

  return (
    <section
      aria-label="Apoya a D' UNA"
      className="mt-4 rounded-[26px] p-5 text-white relative overflow-hidden shadow-[0_20px_42px_rgba(7,23,51,0.35)]"
      style={{ background: 'linear-gradient(140deg,#0A1E4A,#071733)' }}
    >
      <div
        aria-hidden="true"
        className="absolute -top-[70px] -right-[50px] w-[200px] h-[200px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(closest-side, rgba(255,196,0,0.35), transparent 70%)' }}
      />
      <div className="relative flex gap-3.5 items-start">
        <div className="w-[52px] h-[52px] rounded-[17px] bg-[rgba(255,196,0,0.16)] flex items-center justify-center flex-none">
          <Heart size={26} fill="#FFC400" color="#FFC400" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-[19px] font-bold leading-snug">D' UNA es un regalo para ti</h2>
          <p className="mt-2 text-[13.5px] font-semibold leading-relaxed text-[#C7D5F5]">
            La hicimos con cariño para que te muevas sin anuncios, sin cuenta y sin
            complicaciones. Si D' UNA te ayuda cada día, tu apoyo voluntario, del monto
            que quieras, nos ayuda a mantenerla viva y actualizada para todos.
          </p>
        </div>
      </div>
      <div className="relative mt-[18px] flex gap-2.5">
        <button
          type="button"
          onClick={onSupport}
          className="flex-[1.3] bg-[#FFC400] text-[#0A1E4A] rounded-[15px] py-3.5 px-3 text-center text-[15.5px] font-bold active:scale-[0.98] transition-transform"
        >
          Apoyar con cariño
        </button>
        <button
          type="button"
          onClick={yaApoye}
          className="flex-1 bg-white/[0.13] text-white rounded-[15px] py-3.5 px-3 text-center text-[14.5px] font-bold leading-tight active:scale-[0.98] transition-transform"
        >
          Ya apoyé este mes
        </button>
      </div>
      <button
        type="button"
        onClick={() => setVista('oculta')}
        className="relative mt-3 w-full text-center text-[12.5px] font-semibold text-[#8FA5D6] hover:underline"
      >
        Ahora no · D' UNA sigue siendo gratis para ti
      </button>
    </section>
  );
};
