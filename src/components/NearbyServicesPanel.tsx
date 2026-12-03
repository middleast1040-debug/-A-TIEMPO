import React, { useMemo, useState } from 'react';
import {
  Bike,
  BookOpen,
  Building2,
  CreditCard,
  HeartPulse,
  Info,
  MapPin,
  Plane,
  Search,
  ShowerHead,
} from 'lucide-react';
import {
  NEARBY_SERVICES,
  NEARBY_SERVICES_MISSING,
  NEARBY_SERVICE_CATEGORIES,
  type NearbyServiceCategory,
} from '../data/nearbyServices';

const CATEGORY_ICONS: Record<NearbyServiceCategory, React.ReactNode> = {
  aeropuerto: <Plane className="h-4 w-4" />,
  biblioteca: <BookOpen className="h-4 w-4" />,
  bici: <Bike className="h-4 w-4" />,
  bano: <ShowerHead className="h-4 w-4" />,
  salud: <HeartPulse className="h-4 w-4" />,
  cajero: <CreditCard className="h-4 w-4" />,
};

/**
 * D' UNA — Servicios cercanos (Bogotá).
 *
 * Sección SOLO informativa. Cada punto trae su fuente; nada inventado.
 * Los puntos de recarga / personalización de TuLlave NO están aquí:
 * los construye otro equipo y viven en "Mi Tarjeta".
 */
export const NearbyServicesPanel: React.FC = () => {
  const [category, setCategory] = useState<NearbyServiceCategory | 'todos'>('todos');
  const [query, setQuery] = useState('');
  const [showMissing, setShowMissing] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NEARBY_SERVICES.filter((s) => {
      if (category !== 'todos' && s.category !== category) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.place.toLowerCase().includes(q) ||
        (s.address ?? '').toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const counts = useMemo(() => {
    const map = new Map<NearbyServiceCategory, number>();
    for (const s of NEARBY_SERVICES) map.set(s.category, (map.get(s.category) ?? 0) + 1);
    return map;
  }, []);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E3570] dark:bg-[#050F2A] sm:p-5">
      <div className="mb-3 flex items-start gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]">
          <MapPin className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Servicios cercanos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Aeropuerto, bibliotecas, bicis, baños y salud alrededor del Sistema. Cada
            punto cita su fuente; lo que no se verificó no aparece.
          </p>
        </div>
      </div>

      {/* Buscador */}
      <label className="mb-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-[#1E3570] dark:bg-[#071733]">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Busca por estación o portal: Banderas, Suba, Tunal…"
          className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
          aria-label="Buscar servicio cercano por estación o portal"
        />
      </label>

      {/* Filtros por categoría */}
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo de servicio">
        <button
          type="button"
          onClick={() => setCategory('todos')}
          className={`rounded-full px-3 py-1.5 text-xs font-bold ${
            category === 'todos'
              ? 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]'
              : 'bg-slate-100 text-slate-700 dark:bg-[#071733] dark:text-slate-300'
          }`}
        >
          Todos · {NEARBY_SERVICES.length}
        </button>
        {NEARBY_SERVICE_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategory(c.id)}
            title={c.hint}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
              category === c.id
                ? 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]'
                : 'bg-slate-100 text-slate-700 dark:bg-[#071733] dark:text-slate-300'
            }`}
          >
            {CATEGORY_ICONS[c.id]}
            {c.label} · {counts.get(c.id) ?? 0}
          </button>
        ))}
      </div>

      {/* Nota de cajeros: sin lista verificada */}
      {(category === 'todos' || category === 'cajero') && (
        <div className="mb-3 flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-[#071733] dark:text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>Cajeros: sin lista verificada.</strong> No existe una lista oficial
            de cajeros automáticos por estación o portal, y cambian con frecuencia.
            Por eso D&apos; UNA no inventa ubicaciones: consulta el cajero más cercano
            en la app de tu banco. Si conoces un punto oficial, repórtalo por PQR.
          </p>
        </div>
      )}

      {/* Nota de conteo TransMiBici */}
      {(category === 'todos' || category === 'bici') && (
        <p className="mb-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          TransMiBici: D&apos; UNA lista 28 puntos verificados. Las fuentes oficiales
          hablan de aprox. 27 puntos y 8.089 cupos (Secretaría de Movilidad, 2026) y
          una página distrital de 2023 de 26 puntos y 7.051 cupos; el conteo cambia
          con las obras, por eso aquí se listan los puntos, no los cupos por punto.
        </p>
      )}

      {/* Lista */}
      {filtered.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500 dark:bg-[#071733] dark:text-slate-400">
          Sin resultados para esa búsqueda. Prueba con el nombre de otra estación o portal.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((s) => (
            <li
              key={s.id}
              className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-[#1E3570] dark:bg-[#071733]"
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]">
                  {CATEGORY_ICONS[s.category]}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {s.name}
                  </p>
                  <p className="text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400]">
                    {s.place}
                  </p>
                  {s.address && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{s.address}</p>
                  )}
                  {s.hours && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{s.hours}</p>
                  )}
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {s.detail}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Horarios Bibloestaciones unificados. */}
      <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Horarios de Bibloestaciones unificados (lun. a vie. 1:00–8:00 p. m.; sáb.
        8:00 a. m.–2:00 p. m.; dom. y festivos sin servicio). Los baños y puestos
        de salud vienen de la página oficial, sin fecha de actualización visible:
        verifica en el portal antes de contar con el servicio.
      </p>

      {/* Remisión a Mi Tarjeta (sin construir recarga) */}
      <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-600 dark:border-[#1E3570] dark:text-slate-300">
        <Building2 className="h-4 w-4 shrink-0" />
        <p>
          <strong>Puntos de recarga TuLlave: ver Mi Tarjeta.</strong> La recarga y la
          personalización viven en esa pestaña; aquí no se duplican.
        </p>
      </div>

      {/* Lo que falta por verificar */}
      <button
        type="button"
        onClick={() => setShowMissing((v) => !v)}
        className="mt-3 text-xs font-bold text-[#0A1E4A] underline dark:text-[#FFC400]"
        aria-expanded={showMissing}
      >
        {showMissing ? 'Ocultar' : 'Ver'} lo que aún no pudimos verificar ({NEARBY_SERVICES_MISSING.length})
      </button>
      {showMissing && (
        <ul className="mt-2 space-y-2">
          {NEARBY_SERVICES_MISSING.map((m) => (
            <li
              key={m.item}
              className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:bg-[#071733] dark:text-slate-300"
            >
              <strong className="text-slate-900 dark:text-white">{m.item}.</strong>{' '}
              {m.reason}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
