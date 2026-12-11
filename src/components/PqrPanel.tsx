import React, { useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Mail,
  MessageSquareWarning,
  Phone,
  Siren,
} from 'lucide-react';

/**
 * D' UNA — PQR (peticiones, quejas, reclamos y sugerencias).
 *
 * Honestidad primero: ni D' UNA ni TransMi App tienen PQR DENTRO de la
 * app. Las PQR formales van por los canales oficiales de TransMilenio y
 * de la Alcaldía. Esta sección solo enlaza y explica esos canales; no
 * recibe ni guarda ninguna queja.
 *
 * Fuentes: bogota.gov.co (guía de PQR en TransMilenio) y transmilenio.gov.co
 * (canales de atención al ciudadano). Verificado 23 de noviembre de 2026.
 */

interface PqrChannel {
  icon: React.ReactNode;
  title: string;
  value: string;
  detail: string;
  href?: string;
  hrefLabel?: string;
}

const CHANNELS: PqrChannel[] = [
  {
    icon: <Phone className="h-4 w-4" />,
    title: 'Línea 195 — Línea Distrital',
    value: 'Marca 195',
    detail:
      'Canal telefónico oficial de Bogotá para peticiones ciudadanas. Atención las 24 horas, de lunes a domingo.',
    href: 'tel:195',
    hrefLabel: 'Llamar al 195',
  },
  {
    icon: <Phone className="h-4 w-4" />,
    title: 'Línea de atención TransMilenio',
    value: '(601) 482 4304',
    detail:
      'Línea fija de TransMilenio para quejas y reclamos del Sistema. Horario: 5:00 a. m. a 11:00 p. m., todos los días. También atiende dudas de TransMiPass.',
    href: 'tel:+576014824304',
    hrefLabel: 'Llamar al (601) 482 4304',
  },
  {
    icon: <FileText className="h-4 w-4" />,
    title: 'Bogotá Te Escucha (SDQS)',
    value: 'bogota.gov.co/sdqs',
    detail:
      'Sistema Distrital para la Gestión de Peticiones Ciudadanas: radica tu petición en línea y consulta su estado con el número de radicado.',
    href: 'https://bogota.gov.co/sdqs/',
    hrefLabel: 'Abrir Bogotá Te Escucha',
  },
  {
    icon: <Mail className="h-4 w-4" />,
    title: 'Correo de radicación',
    value: 'radicacion@transmilenio.gov.co',
    detail:
      'Correo oficial de radicación de TransMilenio S.A. Guarda el número de radicado que te asignen: con él haces seguimiento.',
    href: 'mailto:radicacion@transmilenio.gov.co',
    hrefLabel: 'Escribir correo',
  },
  {
    icon: <Building2 className="h-4 w-4" />,
    title: 'Atención presencial',
    value: 'Av. El Dorado # 69 - 76, Edificio Elemento, Torre 1, piso 2',
    detail:
      'Sede administrativa de TransMilenio. Horario: lunes a viernes, 7:00 a. m. a 4:30 p. m. Los puntos de personalización también reciben PQRS.',
  },
  {
    icon: <FileText className="h-4 w-4" />,
    title: 'Recaudo Bogotá (temas TuLlave)',
    value: 'tullaveplus.gov.co/registra-tu-pqrs',
    detail:
      'Si tu queja es sobre la tarjeta TuLlave, recargas o saldos, radícala en el sistema de PQRS de Recaudo Bogotá.',
    href: 'https://www.tullaveplus.gov.co/registra-tu-pqrs',
    hrefLabel: 'Abrir PQRS Recaudo Bogotá',
  },
  {
    icon: <Siren className="h-4 w-4" />,
    title: 'Emergencias y seguridad',
    value: 'Línea 123',
    detail:
      'Solo para emergencias, accidentes con heridos o delitos en curso dentro del Sistema. No es un canal de PQR: es para peligro inmediato.',
    href: 'tel:123',
    hrefLabel: 'Llamar al 123',
  },
];

export const PqrPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
  <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E3570] dark:bg-[#050F2A] sm:p-5">
    <div className="mb-3 flex items-start gap-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]">
        <MessageSquareWarning className="h-5 w-5" />
      </span>
      <div>
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          Peticiones, quejas y reclamos (PQR)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Canales oficiales de TransMilenio y la Alcaldía. Tu queja queda radicada
          ante la entidad, con número de seguimiento.
        </p>
      </div>
    </div>

    <div className="mb-3 rounded-xl bg-[#0A1E4A] p-3 text-white dark:bg-[#FFC400] dark:text-[#071733]">
      <p className="text-sm font-extrabold">Aquí no se radica nada.</p>
      <p className="text-xs leading-relaxed">
        Usa los canales oficiales de abajo; ahí queda registrada tu petición (Ley
        1755 de 2015).
      </p>
    </div>

    {/* Desplegable (Jose, 2026-12-01): los canales no aparecen todos
        de una vez; se despliegan al tocar. */}
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      aria-expanded={open}
      className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-extrabold text-slate-900 dark:border-[#1E3570] dark:text-white"
    >
      <span>Ver canales oficiales</span>
      {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
    </button>

    {open && (
    <>
    <ul className="mt-3 space-y-2.5">
      {CHANNELS.map((c) => (
        <li
          key={c.title}
          className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-[#1E3570] dark:bg-[#071733]"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]">
              {c.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">{c.title}</p>
              <p className="text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400]">{c.value}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {c.detail}
              </p>
              {c.href && (
                <a
                  href={c.href}
                  target={c.href.startsWith('http') ? '_blank' : undefined}
                  rel={c.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-extrabold text-[#0A1E4A] underline dark:text-[#FFC400]"
                >
                  {c.hrefLabel} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>

    <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-3 dark:border-[#1E3570]">
      <p className="mb-1 text-xs font-extrabold text-slate-900 dark:text-white">
        Antes de radicar, ten a mano estos datos
      </p>
      <ul className="list-disc space-y-0.5 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
        <li>Tus datos: nombre completo, documento y un correo o dirección para la respuesta.</li>
        <li>Fecha y hora de lo ocurrido, y estación, portal o paradero.</li>
        <li>Si es sobre un bus: código de la ruta y, si lo viste, código del bus y placa.</li>
        <li>Qué pides: que te respondan, que corrijan algo, o que investiguen lo ocurrido.</li>
      </ul>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Los reportes rápidos dentro de D&apos; UNA (2 toques) son avisos entre
        usuarios: no reemplazan una PQR formal.
      </p>
    </div>
    </>
    )}
  </section>
  );
};
