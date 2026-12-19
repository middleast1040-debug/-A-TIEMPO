import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, Clock3, Info, Search } from 'lucide-react';
import {
  COLOMBIA_HOLIDAYS_2026,
  COLOMBIA_HOLIDAYS_2027,
  GENERAL_OPERATION,
  GTFS_SUNDAY_SUMMARY,
  daysUntil,
  nextHoliday,
} from '../data/colombiaHolidays';
import { loadGtfsJson } from '../services/gtfsDataService';

interface LastDepartureEntry {
  min: number;
  label: string;
}
type DayKind = 'weekday' | 'saturday' | 'sunday';
type LastDeparturesData = Record<string, Partial<Record<DayKind, LastDepartureEntry>>>;

const DAY_LABELS: Record<DayKind, string> = {
  weekday: 'Día hábil',
  saturday: 'Sábado',
  sunday: 'Domingo',
};

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateEs(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * D' UNA — Calendario de festivos y operación en domingos y festivos.
 *
 * Honestidad de datos, en la propia UI:
 *  - Festivos: lista oficial (Ley 51 de 1983 + Ley 2578 de 2026).
 *  - Última salida POR RUTA en domingo: dato GTFS verificado.
 *  - Operación en FESTIVO por ruta: NO verificada. El GTFS entregado no
 *    trae calendar.txt; se opera el festivo como domingo a nivel
 *    GENERAL, y así se etiqueta. Nunca se inventa operación por ruta.
 */
export const HolidayCalendarPanel: React.FC = () => {
  const [year, setYear] = useState<2026 | 2027>(2026);
  const [routeCode, setRouteCode] = useState('');
  const [routeResult, setRouteResult] = useState<
    | { state: 'idle' }
    | { state: 'loading' }
    | { state: 'error' }
    | { state: 'not-found'; code: string }
    | { state: 'found'; code: string; data: Partial<Record<DayKind, LastDepartureEntry>> }
  >({ state: 'idle' });

  const holidays = year === 2026 ? COLOMBIA_HOLIDAYS_2026 : COLOMBIA_HOLIDAYS_2027;
  const upcoming = useMemo(() => nextHoliday(todayIso()), []);
  const upcomingDays = upcoming ? daysUntil(upcoming.date) : null;

  const lookupRoute = async () => {
    const code = routeCode.trim().toUpperCase();
    if (!code) return;
    setRouteResult({ state: 'loading' });
    try {
      const data = await loadGtfsJson<LastDeparturesData>('gtfs-last-departures.json');
      if (!data) throw new Error('fetch failed');
      const entry = data[code];
      if (!entry) {
        setRouteResult({ state: 'not-found', code });
      } else {
        setRouteResult({ state: 'found', code, data: entry });
      }
    } catch {
      setRouteResult({ state: 'error' });
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E3570] dark:bg-[#050F2A] sm:p-5">
      <div className="mb-3 flex items-start gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]">
          <CalendarDays className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Festivos y domingos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Qué días no hay operación normal y hasta qué hora sale el último bus de tu
            ruta. La operación en festivo se muestra como horario general, no por ruta
            verificada.
          </p>
        </div>
      </div>

      {/* Próximo festivo */}
      {upcoming && (
        <div className="mb-3 rounded-xl bg-[#0A1E4A] p-3 text-white dark:bg-[#FFC400] dark:text-[#071733]">
          <p className="text-[11px] font-bold uppercase tracking-wide opacity-80">
            Próximo festivo
          </p>
          <p className="text-base font-extrabold">
            {upcoming.name} · {formatDateEs(upcoming.date)} ({upcoming.weekday})
          </p>
          <p className="text-xs opacity-90">
            {upcomingDays === 0
              ? 'Es hoy: el Sistema opera con horario de domingo.'
              : upcomingDays === 1
                ? 'Falta 1 día: ese día el Sistema opera con horario de domingo.'
                : `Faltan ${upcomingDays} días: ese día el Sistema opera con horario de domingo.`}
          </p>
        </div>
      )}

      {/* Horario general */}
      <div className="mb-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-[#1E3570] dark:bg-[#071733]">
        <p className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
          <Clock3 className="h-4 w-4" /> Horario general del Sistema (troncal)
        </p>
        <ul className="space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
          <li>{GENERAL_OPERATION.weekday}</li>
          <li>{GENERAL_OPERATION.saturday}</li>
          <li>{GENERAL_OPERATION.sundayHoliday}</li>
        </ul>
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          {GENERAL_OPERATION.note}
        </p>
      </div>

      {/* Buscador de última salida por ruta */}
      <div className="mb-3">
        <p className="mb-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
          Última salida de tu ruta (dato GTFS)
        </p>
        <div className="flex gap-2">
          <label className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-[#1E3570] dark:bg-[#071733]">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={routeCode}
              onChange={(e) => setRouteCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') lookupRoute();
              }}
              placeholder="Código de ruta: H27, B18, K10, 16-14…"
              className="w-full bg-transparent text-sm font-bold uppercase text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 dark:text-white"
              aria-label="Código de ruta para consultar su última salida"
            />
          </label>
          <button
            type="button"
            onClick={lookupRoute}
            className="shrink-0 rounded-xl bg-[#0A1E4A] px-4 py-2 text-sm font-extrabold text-white dark:bg-[#FFC400] dark:text-[#071733]"
          >
            Consultar
          </button>
        </div>

        {routeResult.state === 'loading' && (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Consultando el GTFS…</p>
        )}
        {routeResult.state === 'error' && (
          <p className="mt-2 text-xs font-bold text-red-600 dark:text-red-400">
            No se pudo cargar el archivo GTFS. Inténtalo de nuevo con conexión.
          </p>
        )}
        {routeResult.state === 'not-found' && (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            La ruta <strong>{routeResult.code}</strong> no aparece en el GTFS entregado.
            Revisa el código o consulta el horario en TransMiApp o transmilenio.gov.co.
          </p>
        )}
        {routeResult.state === 'found' && (
          <div className="mt-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-[#1E3570] dark:bg-[#071733]">
            <p className="text-sm font-extrabold text-slate-900 dark:text-white">
              Ruta {routeResult.code} · última salida
            </p>
            <ul className="mt-1 space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
              {(['weekday', 'saturday', 'sunday'] as DayKind[]).map((day) => (
                <li key={day}>
                  {DAY_LABELS[day]}:{' '}
                  {routeResult.data[day] ? (
                    <strong className="text-slate-900 dark:text-white">
                      {routeResult.data[day].label}
                    </strong>
                  ) : (
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      sin servicio registrado en este feed
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {!routeResult.data.sunday && (
              <p className="mt-2 flex gap-1.5 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Esta ruta no trae servicio de domingo en el GTFS entregado. En festivo,
                no asumas que opera: confirma en TransMiApp o en la estación antes de
                salir.
              </p>
            )}
            {routeResult.data.sunday && (
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
El GTFS no distingue festivo de domingo: en festivo se espera horario de domingo, sin confirmación por ruta. Confirma antes de salir.
              </p>
            )}
          </div>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          En el GTFS entregado, {GTFS_SUNDAY_SUMMARY.withSunday} de{' '}
          {GTFS_SUNDAY_SUMMARY.totalRoutes} rutas traen servicio de domingo;{' '}
          {GTFS_SUNDAY_SUMMARY.withoutSunday} no lo traen (por ejemplo, H27 y B70 solo
          registran día hábil). El archivo no trae calendario de festivos.
        </p>
      </div>

      {/* Lista de festivos */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-extrabold text-slate-900 dark:text-white">
          Festivos nacionales de Colombia
        </p>
        <div className="flex gap-1" role="group" aria-label="Elegir año">
          {[2026, 2027].map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setYear(y as 2026 | 2027)}
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                year === y
                  ? 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]'
                  : 'bg-slate-100 text-slate-700 dark:bg-[#071733] dark:text-slate-300'
              }`}
            >
              {y}
            </button>
          ))}
        </div>
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-[#1E3570]">
        {holidays.map((h) => {
          const days = daysUntil(h.date);
          const isPast = days < 0;
          const isToday = days === 0;
          return (
            <li key={h.date} className="flex items-center justify-between gap-2 py-2">
              <div>
                <p
                  className={`text-sm font-bold ${
                    isPast
                      ? 'text-slate-400 line-through dark:text-slate-500'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {h.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatDateEs(h.date)} · {h.weekday}
                  {h.movedToMonday ? ' · trasladado al lunes (Ley Emiliani)' : ''}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                  isToday
                    ? 'bg-[#FFC400] text-[#071733]'
                    : isPast
                      ? 'bg-slate-100 text-slate-400 dark:bg-[#071733] dark:text-slate-500'
                      : 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]'
                }`}
              >
                {isToday ? 'HOY' : isPast ? 'Pasado' : days === 1 ? 'Mañana' : `en ${days} días`}
              </span>
            </li>
          );
        })}
      </ul>

      <p className="mt-3 flex gap-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Festivos según la Ley 51 de 1983 (Ley Emiliani) y la Ley 2578 de 2026, que
          sumó el festivo de la Virgen de Chiquinquirá (9 de Julio). Fuentes:{' '}
          <a
            href="https://festivos-colombia.com.co/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold underline"
          >
            festivos-colombia.com.co
          </a>{' '}
          y{' '}
          <a
            href="https://arkangel.ai/es/calculadora-dias-habiles?modo=sumar&desde=2026-11-03&dias=15"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold underline"
          >
            arkangel.ai
          </a>
          . En festivo, las Bibloestaciones no prestan servicio. La ciclovía de
          domingos y festivos opera de 7:00 a. m. a 2:00 p. m. (guías de movilidad
          de Bogotá, 2026).
        </span>
      </p>
    </section>
  );
};
