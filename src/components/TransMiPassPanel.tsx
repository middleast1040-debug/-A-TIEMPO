import React, { useState } from 'react';
import { BadgeCheck, CalendarClock, ChevronDown, ChevronRight, CreditCard, ExternalLink, Info, Ticket, Wallet } from 'lucide-react';

/**
 * D' UNA — TransMiPass. Sección SOLO informativa.
 *
 * D' UNA NO vende TransMiPass: no hay compra, pago ni registro dentro de
 * la app. Todo el trámite es en la app Maas (aparte) y la tarjeta física
 * se recoge en un portal. Los datos son los publicados por TransMilenio
 * y la Alcaldía de Bogotá al lanzar el producto (junio de 2025) y la
 * confirmación de enero de 2026 de que el abono se mantuvo en $160.000.
 * Los valores pueden cambiar: la UI dice "verifica el valor vigente".
 *
 * Desplegable (Jose, 2026-12-01): solo el encabezado y el aviso se ven
 * de una vez; los datos y el trámite se despliegan al tocar.
 */

const OFFICIAL_URL =
  'https://www.transmilenio.gov.co/comunicaciones/noticias-de-transmilenio/comunicados-oficiales/transmilenio-pone-en-marcha-transmipass';
const OFFICIAL_ABC_URL =
  'https://bogota.gov.co/mi-ciudad/movilidad/abc-tarjeta-transmipass-de-transmilenio-como-se-recarga-y-otros-datos';

const FACTS: { icon: React.ReactNode; title: string; text: string }[] = [
  {
    icon: <Ticket className="h-4 w-4" />,
    title: '65 pasos por $160.000',
    text: 'Cada ingreso es un "paso": 65 pasos en 30 días, ~$2.462 cada uno. Frente a $3.550 por viaje, ahorras ~$70.750 al mes.',
  },
  {
    icon: <CalendarClock className="h-4 w-4" />,
    title: 'Vigencia de 30 días, desde el primer paso',
    text: 'Los 30 días no empiezan al pagar: empiezan con el primer ingreso al Sistema. Los pasos no usados no se acumulan ni se devuelven. Una sola recarga al mes.',
  },
  {
    icon: <BadgeCheck className="h-4 w-4" />,
    title: 'Máximo 6 pasos al día, sin transbordo a $0',
    text: 'A diferencia de la TuLlave, TransMiPass no tiene transbordo gratuito: cada ingreso cuenta como un paso. Pensada para quien viaja entre 4 y 6 veces al día.',
  },
  {
    icon: <CreditCard className="h-4 w-4" />,
    title: 'Sirve en todo el Sistema',
    text: 'Troncal, TransMiZonal (SITP) y TransMiCable. Es una tarjeta distinta, con tecnología híbrida: no es tu TuLlave actual.',
  },
  {
    icon: <Wallet className="h-4 w-4" />,
    title: 'Primer pago reportado: $168.210',
    text: 'Primer pago: $160.000 + $8.000 (tarjeta) + $210 (pasarela) = $168.210 (valores 2025; verifica el vigente).',
  },
];

const STEPS: { title: string; text: string }[] = [
  {
    title: '1 · Ten cédula y cero comparendos por evasión',
    text: 'Solo aplica para ciudadanos colombianos con cédula de ciudadanía, sin comparendos por evasión. No aplica para extranjeros.',
  },
  {
    title: '2 · Descarga la app Maas (aparte)',
    text: 'Maas está en App Store y Google Play. Ahí te registras y validan tu identidad con bases oficiales. D\' UNA no hace este registro.',
  },
  {
    title: '3 · Paga el abono solo en Maas',
    text: 'El pago es 100 % digital en la app Maas (PSE o Nequi). No se aceptan pagos en taquillas ni en puntos físicos.',
  },
  {
    title: '4 · Recoge la tarjeta en un portal',
    text: 'Una vez completo el proceso en Maas, recoge tu TransMiPass en una taquilla de acceso peatonal de uno de los nueve portales de TransMilenio.',
  },
];

export const TransMiPassPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
  <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E3570] dark:bg-[#050F2A] sm:p-5">
    <div className="mb-3 flex items-start gap-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]">
        <Ticket className="h-5 w-5" />
      </span>
      <div>
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          TransMiPass
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Abono mensual para viajeros frecuentes. Información oficial, sin venta
          dentro de D&apos; UNA.
        </p>
      </div>
    </div>

    <div className="mb-3 rounded-xl bg-[#FFC400] p-3 text-[#071733]">
      <p className="text-sm font-extrabold">
        D&apos; UNA no vende TransMiPass.
      </p>
      <p className="text-xs leading-relaxed">
        El registro y el pago son solo en la app Maas; la tarjeta se recoge en un
        portal.
      </p>
    </div>

    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      aria-expanded={open}
      className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-extrabold text-slate-900 dark:border-[#1E3570] dark:text-white"
    >
      <span>Datos y cómo se obtiene</span>
      {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
    </button>

    {open && (
    <>
    <ul className="mt-3 space-y-2.5">
      {FACTS.map((f) => (
        <li
          key={f.title}
          className="flex gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-[#1E3570] dark:bg-[#071733]"
        >
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]">
            {f.icon}
          </span>
          <div>
            <p className="text-sm font-extrabold text-slate-900 dark:text-white">{f.title}</p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{f.text}</p>
          </div>
        </li>
      ))}
    </ul>

    <p className="mb-2 mt-4 text-xs font-extrabold text-slate-900 dark:text-white">
      Cómo se obtiene (trámite externo, en Maas)
    </p>
    <ol className="space-y-2">
      {STEPS.map((s) => (
        <li
          key={s.title}
          className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-[#1E3570] dark:bg-[#071733]"
        >
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">{s.title}</p>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{s.text}</p>
        </li>
      ))}
    </ol>

    <p className="mt-3 flex gap-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>
        Dudas con TransMiPass: línea fija (601) 482 4304, de 5:00 a. m. a 11:00 p. m.,
        todos los días. Si el abono vence, la renovación en Maas puede tardar 24 horas
        en activarse.
      </span>
    </p>

    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
      <a
        href={OFFICIAL_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0A1E4A] px-4 py-2.5 text-sm font-extrabold text-white dark:bg-[#FFC400] dark:text-[#071733]"
      >
        Ver comunicado oficial de TransMilenio <ExternalLink className="h-4 w-4" />
      </a>
      <a
        href={OFFICIAL_ABC_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#0A1E4A] px-4 py-2.5 text-sm font-extrabold text-[#0A1E4A] dark:border-[#FFC400] dark:text-[#FFC400]"
      >
        ABC de TransMiPass (bogota.gov.co) <ExternalLink className="h-4 w-4" />
      </a>
    </div>
    </>
    )}
  </section>
  );
};
