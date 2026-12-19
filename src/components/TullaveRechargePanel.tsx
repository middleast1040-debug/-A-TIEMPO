/**
 * D' UNA — "Dónde recargar TuLlave" (panel, 2026-11-23).
 *
 * Lista curada de puntos de recarga de la tarjeta TuLlave en Bogotá,
 * con buscador (nombre, dirección, estación o localidad) y filtros
 * por tipo y por localidad. Cada punto muestra su dirección y su
 * localidad. Los puntos con coordenadas confirmadas (derivadas de
 * una parada oficial del GTFS) se dibujan en un mapa Leaflet propio
 * del panel — no se toca ningún componente de mapa compartido.
 *
 * Por zona (Jose, 2026-12-01): la lista ya no muestra todos los
 * puntos de una vez; se agrupa por localidad y cada grupo se abre
 * al tocar, o se ordena por distancia con "Cerca de mí" (GPS).
 *
 * Honestidad: solo aparecen puntos de fuentes oficiales
 * (ver src/data/tullaveRechargePoints.ts). La red externa de
 * comercios (cientos de papelerías y tiendas que cambian con
 * frecuencia) NO se lista punto por punto: el panel enlaza el mapa
 * oficial vivo de TuLlave Plus. La recarga web también se explica
 * como alternativa digital.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ChevronDown, ChevronRight, CreditCard, MapPin, Navigation, Search } from 'lucide-react';
import {
  TULLAVE_OFFICIAL_MAP_URL,
  TULLAVE_RECHARGE_POINTS,
  TULLAVE_RECHARGE_TYPES,
  TULLAVE_RECHARGE_ZONES,
  TULLAVE_WEB_RECHARGE_URL,
  type TullaveRechargePoint,
  type TullaveRechargeType,
} from '../data/tullaveRechargePoints';

export interface TullaveRechargePanelProps {
  /** Aviso opcional al padre cuando el usuario elige un punto. */
  onSelectPoint?: (point: TullaveRechargePoint) => void;
}

const BOGOTA_CENTER: [number, number] = [4.65, -74.09];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Distancia en línea recta entre dos puntos (km), fórmula del haversine. */
function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * r * Math.asin(Math.sqrt(a));
}

function formatDistance(km: number): string {
  if (km < 1) return `a ${Math.round(km * 1000)} m`;
  return `a ${km.toFixed(1).replace('.', ',')} km`;
}

function typeBadgeClass(type: TullaveRechargeType): string {
  switch (type) {
    case 'Taquilla en portal':
      return 'bg-[#0A1E4A] text-white';
    case 'Punto de personalización y recarga':
      return 'bg-[#0B4FFF] text-white';
    case 'Máquina de reciclaje con recarga':
      return 'bg-[#FFC400] text-[#0A1E4A]';
    case 'Activación de recarga digital':
      return 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200';
    default:
      return 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200';
  }
}

export function TullaveRechargePanel({ onSelectPoint }: TullaveRechargePanelProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'todos' | TullaveRechargeType>('todos');
  const [zoneFilter, setZoneFilter] = useState('todas');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Por zona (Jose, 2026-12-01): la lista ya no muestra todos los
  // puntos de una vez; se agrupa por localidad y cada grupo se abre
  // al tocar. "Cerca de mí" ordena por distancia con el GPS.
  const [openZones, setOpenZones] = useState<Set<string>>(new Set());
  const [nearby, setNearby] = useState<{ lat: number; lon: number } | null>(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);

  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.CircleMarker[]>([]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return TULLAVE_RECHARGE_POINTS.filter((p) => {
      if (typeFilter !== 'todos' && p.type !== typeFilter) return false;
      if (zoneFilter !== 'todas' && p.zone !== zoneFilter) return false;
      if (q === '') return true;
      const haystack = normalize(
        `${p.name} ${p.address ?? ''} ${p.reference} ${p.zone} ${p.type}`,
      );
      return q.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [query, typeFilter, zoneFilter]);

  const withCoords = useMemo(
    () => filtered.filter((p) => typeof p.lat === 'number' && typeof p.lon === 'number'),
    [filtered],
  );

  // "Cerca de mí": puntos con ubicación confirmada, ordenados por distancia.
  const nearbySorted = useMemo(() => {
    if (!nearby) return null;
    return filtered
      .filter((p) => typeof p.lat === 'number' && typeof p.lon === 'number')
      .map((p) => ({
        point: p,
        km: distanceKm(nearby.lat, nearby.lon, p.lat as number, p.lon as number),
      }))
      .sort((a, b) => a.km - b.km);
  }, [filtered, nearby]);

  // Agrupación por localidad para la vista por defecto (sin búsqueda
  // ni localidad elegida): cada grupo se abre al tocar.
  const grouped = useMemo(() => {
    const map = new Map<string, TullaveRechargePoint[]>();
    filtered.forEach((p) => {
      const list = map.get(p.zone) ?? [];
      list.push(p);
      map.set(p.zone, list);
    });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es-CO'));
  }, [filtered]);

  const toggleZone = (zone: string) => {
    setOpenZones((prev) => {
      const next = new Set(prev);
      if (next.has(zone)) next.delete(zone);
      else next.add(zone);
      return next;
    });
  };

  const requestNearby = () => {
    if (!('geolocation' in navigator)) {
      setNearbyError('Tu teléfono no permite obtener la ubicación aquí.');
      return;
    }
    setNearbyLoading(true);
    setNearbyError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNearbyLoading(false);
        setNearby({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => {
        setNearbyLoading(false);
        setNearbyError('No se pudo obtener tu ubicación. Revisa el permiso de ubicación.');
      },
      { timeout: 8000 },
    );
  };

  const pointRow = (point: TullaveRechargePoint, distanceLabel?: string) => (
    <li key={point.id}>
      <button
        type="button"
        onClick={() => selectPoint(point)}
        aria-pressed={selectedId === point.id}
        className={`w-full rounded-2xl border p-3 text-left ${
          selectedId === point.id
            ? 'border-[#0B4FFF] bg-[#0B4FFF]/5 dark:bg-[#0B4FFF]/10'
            : 'border-slate-200 dark:border-white/10'
        }`}
      >
        <span className="flex items-start justify-between gap-2">
          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
            {point.name}
          </span>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${typeBadgeClass(point.type)}`}
          >
            {point.type}
          </span>
        </span>
        <span className="mt-1 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
          <span>
            {point.address ?? point.reference}
            {point.address ? ` · ${point.reference}` : ''}
            {` · ${point.zone}`}
            {distanceLabel ? ` · ${distanceLabel}` : ''}
          </span>
        </span>
        {point.note && (
          <span className="mt-1 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {point.note}
          </span>
        )}
      </button>
    </li>
  );

  // Mapa propio del panel (Leaflet, sin tocar los mapas compartidos).
  useEffect(() => {
    if (!mapElementRef.current || mapInstanceRef.current) return;
    const isDark =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark');
    const map = L.map(mapElementRef.current, {
      center: BOGOTA_CENTER,
      zoom: 11,
      zoomControl: false,
      attributionControl: false,
    });
    mapInstanceRef.current = map;
    L.tileLayer(
      isDark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
      { maxZoom: 19 },
    ).addTo(map);
    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersRef.current = [];
    };
  }, []);

  // Marcadores según el filtro activo.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = withCoords.map((p) => {
      const marker = L.circleMarker([p.lat as number, p.lon as number], {
        radius: 7,
        color: '#0A1E4A',
        weight: 2,
        fillColor: '#FFC400',
        fillOpacity: 1,
      }).addTo(map);
      marker.bindPopup(`<strong>${p.name}</strong><br>${p.type}`);
      marker.on('click', () => setSelectedId(p.id));
      return marker;
    });
    if (withCoords.length > 0) {
      const bounds = L.latLngBounds(
        withCoords.map((p) => [p.lat as number, p.lon as number] as [number, number]),
      );
      map.fitBounds(bounds.pad(0.15));
    } else {
      map.setView(BOGOTA_CENTER, 11);
    }
  }, [withCoords]);

  const selectPoint = (point: TullaveRechargePoint) => {
    setSelectedId(point.id);
    onSelectPoint?.(point);
    const map = mapInstanceRef.current;
    if (map && typeof point.lat === 'number' && typeof point.lon === 'number') {
      map.setView([point.lat, point.lon], 14);
    }
  };

  return (
    <section
      aria-label="Dónde recargar TuLlave"
      className="rounded-2xl border border-slate-200 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3 flex items-start gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]">
          <CreditCard className="h-5 w-5" />
        </span>
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            ¿Dónde recargar TuLlave?
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Taquillas en portales, puntos de personalización y máquinas en Bogotá
          </p>
        </div>
      </div>

      {/* Buscador */}
      <label className="relative mb-3 block">
        <span className="sr-only">Buscar punto de recarga</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-[#A9BBE4]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Busca por estación o localidad…"
          className="w-full rounded-full border border-slate-300 dark:border-white/20 bg-white dark:bg-white/5 py-2.5 pl-9 pr-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-[#A9BBE4] focus:border-[#0B4FFF] focus:outline-none"
        />
      </label>

      {/* Filtros por tipo */}
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo de punto">
        <button
          type="button"
          onClick={() => setTypeFilter('todos')}
          aria-pressed={typeFilter === 'todos'}
          className={`rounded-full px-3 py-1.5 text-xs font-bold ${
            typeFilter === 'todos'
              ? 'bg-[#FFC400] text-[#0A1E4A]'
              : 'border border-slate-300 dark:border-white/20 text-slate-700 dark:text-slate-200'
          }`}
        >
          Todos
        </button>
        {TULLAVE_RECHARGE_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setTypeFilter(type)}
            aria-pressed={typeFilter === type}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${
              typeFilter === type
                ? 'bg-[#FFC400] text-[#0A1E4A]'
                : 'border border-slate-300 dark:border-white/20 text-slate-700 dark:text-slate-200'
            }`}
          >
            {type}
          </button>
        ))}
      </div>

      {/* Filtro por localidad */}
      <label className="mb-3 block">
        <span className="sr-only">Filtrar por localidad</span>
        <select
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="w-full rounded-full border border-slate-300 dark:border-white/20 bg-white dark:bg-[#050F2A] px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white focus:border-[#0B4FFF] focus:outline-none"
        >
          <option value="todas">Todas las localidades</option>
          {TULLAVE_RECHARGE_ZONES.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      </label>

      {/* Cerca de mí (GPS): ordena los puntos por distancia. */}
      <div className="mb-3">
        {nearby ? (
          <button
            type="button"
            onClick={() => setNearby(null)}
            className="flex w-full items-center justify-between rounded-full bg-[#FFC400] px-3 py-2.5 text-sm font-extrabold text-[#0A1E4A]"
          >
            <span className="flex items-center gap-2">
              <Navigation className="h-4 w-4" /> Cerca de mí · ordenado por distancia
            </span>
            <span aria-label="Quitar filtro de cercanía">✕</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={requestNearby}
            disabled={nearbyLoading}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-slate-300 dark:border-white/20 px-3 py-2.5 text-sm font-extrabold text-slate-900 dark:text-white disabled:opacity-60"
          >
            <Navigation className="h-4 w-4" />
            {nearbyLoading ? 'Buscando tu ubicación…' : 'Cerca de mí'}
          </button>
        )}
        {nearbyError && (
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {nearbyError}
          </p>
        )}
      </div>

      {/* Mapa: solo puntos con coordenadas verificadas */}
      <div
        ref={mapElementRef}
        role="img"
        aria-label="Mapa con los puntos de recarga con ubicación verificada"
        className="relative isolate mb-3 h-56 w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-[#1E3570]"
      />
      <p className="mb-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        En el mapa solo aparecen los {withCoords.length} puntos con ubicación
        confirmada. Los demás están en la lista, con su dirección.
      </p>

      {/* Lista: por localidad (grupos cerrados) o cerca de ti, nunca
          todos los puntos de una vez. Con búsqueda o localidad elegida,
          la lista plana de siempre. */}
      {filtered.length === 0 ? (
        <p className="py-2 text-sm text-slate-700 dark:text-slate-200">
          No hay puntos con esa búsqueda. Prueba con otra estación,
          localidad o tipo de punto.
        </p>
      ) : nearby && nearbySorted ? (
        nearbySorted.length === 0 ? (
          <p className="py-2 text-sm text-slate-700 dark:text-slate-200">
            No hay puntos con ubicación confirmada para esa búsqueda.
          </p>
        ) : (
          <ul className="space-y-2">
            {nearbySorted.map(({ point, km }) => pointRow(point, formatDistance(km)))}
          </ul>
        )
      ) : query.trim() !== '' || zoneFilter !== 'todas' || typeFilter !== 'todos' ? (
        <ul className="space-y-2">{filtered.map((point) => pointRow(point))}</ul>
      ) : (
        <div className="space-y-2">
          {grouped.map(([zone, points]) => {
            const isOpen = openZones.has(zone);
            return (
              <div
                key={zone}
                className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10"
              >
                <button
                  type="button"
                  onClick={() => toggleZone(zone)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-left"
                >
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {zone}
                    <span className="ml-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                      {points.length} {points.length === 1 ? 'punto' : 'puntos'}
                    </span>
                  </span>
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  )}
                </button>
                {isOpen && (
                  <ul className="space-y-2 px-2 pb-2">
                    {points.map((point) => pointRow(point))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {filtered.length} de {TULLAVE_RECHARGE_POINTS.length} puntos (Bogotá).
      </p>

      {/* Recarga digital + mapa oficial */}
      <div className="mt-3 space-y-2 rounded-2xl bg-slate-50 dark:bg-white/5 p-3">
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
          <strong>Recargar y activar por NFC:</strong> D&rsquo; UNA lee tu
          saldo, pero no recarga: eso lo hace Maas, la app aliada de Recaudo
          Bogotá. Ahí recargas y activas el saldo acercando la TuLlave a tu
          teléfono.
        </p>
        <a
          href="intent://#Intent;package=com.vettica.maas.app;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dcom.vettica.maas.app;end"
          className="block rounded-xl bg-[#0B4FFF] px-4 py-3 text-center text-sm font-bold text-white"
        >
          Recargar en Maas
        </a>
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
          <strong>¿Prefieres recargar por internet?</strong> En{' '}
          <a
            href={TULLAVE_WEB_RECHARGE_URL}
            target="_blank"
            rel="noreferrer"
            className="font-bold text-[#0B4FFF] dark:text-[#FFC400] underline"
          >
            tullaveplus.gov.co
          </a>{' '}
          recargas tu tarjeta personalizada (mín. $10.000) y activas el saldo
          30 minutos después en los dispositivos de las estaciones, en los
          validadores de los buses o con NFC.
        </p>
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
          La red completa de comercios (papelerías, droguerías y tiendas) cambia
          con frecuencia: consúltala siempre en el{' '}
          <a
            href={TULLAVE_OFFICIAL_MAP_URL}
            target="_blank"
            rel="noreferrer"
            className="font-bold text-[#0B4FFF] dark:text-[#FFC400] underline"
          >
            mapa oficial de puntos de recarga
          </a>
          .
        </p>
      </div>

      <p className="mt-3 border-t border-slate-100 dark:border-white/10 pt-3 text-center text-xs text-slate-500 dark:text-slate-400">
        Gracias por usar y compartir D&rsquo; UNA.
      </p>
    </section>
  );
}
