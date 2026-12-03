import React, { useState, useEffect, useMemo } from 'react';
import { Search, Home, Briefcase, GraduationCap, Plane, MapPin } from 'lucide-react';
import { TransitCitySystem } from '../data/colombiaTransit';
import { searchPlaces, createDebouncedSearch, PlaceResult, CITY_VIEWBOXES } from '../services/geocodingService';
import { searchOfficialStops, OfficialStop } from '../services/officialStopsService';

interface QuickDestinationHubProps {
  citySystem: TransitCitySystem;
  onSelectDestination: (destName: string, originName?: string) => void;
  currentDestination: string;
}

interface DestinationPreset {
  id: string;
  label: string;
  icon: 'home' | 'work' | 'study' | 'airport';
  destByCity: Record<string, string>;
  originByCity?: Record<string, string>;
}

const DEFAULT_PRESETS: DestinationPreset[] = [
  {
    id: 'work',
    label: 'Trabajo',
    icon: 'work',
    destByCity: {
      bogota: 'Estación Calle 100',
      medellin: 'Estación Poblado',
      cali: 'Terminal Menga',
      barranquilla: 'Estación Joe Arroyo',
      cartagena: 'Estación Centro',
      pereira: 'Estación Victoria',
      bucaramanga: 'Estación Provenza',
    },
    originByCity: {
      bogota: 'Portal Usme',
      medellin: 'Estación Niquía',
      cali: 'Estación Andrés Sanín',
      barranquilla: 'Portal de Soledad',
      cartagena: 'Patio Portal',
      pereira: 'Intercambiador Cuba',
      bucaramanga: 'Estación Quebradaseca',
    },
  },
  {
    id: 'home',
    label: 'Casa',
    icon: 'home',
    destByCity: {
      bogota: 'Portal Usme',
      medellin: 'Estación Niquía',
      cali: 'Estación Andrés Sanín',
      barranquilla: 'Portal de Soledad',
      cartagena: 'Patio Portal',
      pereira: 'Intercambiador Cuba',
      bucaramanga: 'Estación Quebradaseca',
    },
  },
  {
    id: 'study',
    label: 'Estudio',
    icon: 'study',
    destByCity: {
      bogota: 'Ciudad Universitaria',
      medellin: 'Estación Universidad',
      cali: 'Estación Universidades',
      barranquilla: 'Estación Romelio Martínez',
      cartagena: 'Estación La Bodeguita',
      pereira: 'Estación UTP',
      bucaramanga: 'Estación UIS',
    },
  },
  {
    id: 'airport',
    label: 'Terminal / Vuelo',
    icon: 'airport',
    destByCity: {
      bogota: 'Aeropuerto Eldorado',
      medellin: 'Estación Caribe',
      cali: 'Terminal Menga',
      barranquilla: 'Terminal Metropolitano',
      cartagena: 'Patio Portal',
      pereira: 'Terminal de Transportes',
      bucaramanga: 'Terminal Bucaramanga',
    },
  },
];

export const QuickDestinationHub: React.FC<QuickDestinationHubProps> = ({
  citySystem,
  onSelectDestination,
  currentDestination,
}) => {
  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  // Icono del campo (Jose, 2026-12-01): cuando el destino actual es un
  // paradero oficial, el campo muestra el pin del paradero (amarillo)
  // en vez de la lupa genérica. Al escribir, vuelve la lupa.
  const [destKind, setDestKind] = useState<'stop' | 'place' | null>(null);
  // Lugares de Nominatim (OpenStreetMap, gratis y sin clave): se buscan
  // con debounce y respetando 1 req/s; si la API falla, solo se muestran
  // las paradas oficiales de siempre.
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  // Paradas OFICIALES de Bogotá (8.171 del GTFS de TransMilenio, datos
  // locales, sin red): reemplazan el filtro muerto de citySystem.stations,
  // que nunca se llenaba en ningún sistema de COLOMBIA_SYSTEMS. Solo
  // Bogotá tiene este catálogo; en las demás ciudades solo hay lugares.
  const [officialStops, setOfficialStops] = useState<OfficialStop[]>([]);
  const isBogota = citySystem.id === 'bogota';
  const debouncedSearch = useMemo(
    () =>
      createDebouncedSearch(
        (q: string) => searchPlaces(q, 3, CITY_VIEWBOXES[citySystem.id]),
        400,
      ),
    [citySystem.id],
  );

  useEffect(() => {
    if (query.trim().length < 3) {
      setPlaces([]);
      return;
    }
    let cancelled = false;
    debouncedSearch(query)
      .then((res) => {
        if (!cancelled) setPlaces(res);
      })
      .catch(() => {
        // Búsqueda cancelada por debounce o sin red: sin resultados externos.
      });
    return () => {
      cancelled = true;
    };
  }, [query, debouncedSearch]);

  // Búsqueda local de paradas oficiales (sin red, con debounce corto).
  useEffect(() => {
    if (!isBogota || query.trim().length < 3) {
      setOfficialStops([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchOfficialStops(query, 8)
        .then((res) => {
          if (!cancelled) setOfficialStops(res);
        })
        .catch(() => {
          if (!cancelled) setOfficialStops([]);
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, isBogota]);

  // El destino también cambia desde fuera (favoritas, «Cambiar origen
  // o ruta»): se resuelve su tipo en los paraderos oficiales para que
  // el icono del campo sea el correcto al cargar.
  useEffect(() => {
    if (!isBogota || !currentDestination) {
      setDestKind(null);
      return;
    }
    let cancelled = false;
    searchOfficialStops(currentDestination, 3)
      .then((res) => {
        if (cancelled) return;
        const match = res.find(
          (s) => s.name.toLowerCase() === currentDestination.toLowerCase(),
        );
        setDestKind(match ? 'stop' : null);
      })
      .catch(() => {
        if (!cancelled) setDestKind(null);
      });
    return () => {
      cancelled = true;
    };
  }, [currentDestination, isBogota]);

  const handleSelect = (dest: string, orig?: string, kind?: 'stop' | 'place') => {
    if (kind) setDestKind(kind);
    onSelectDestination(dest, orig);
    setQuery('');
    setPlaces([]);
    setOfficialStops([]);
    setIsFocused(false);
  };

  const getIcon = (iconType: string) => {
    switch (iconType) {
      case 'home':
        return <Home className="w-3.5 h-3.5" />;
      case 'work':
        return <Briefcase className="w-3.5 h-3.5" />;
      case 'study':
        return <GraduationCap className="w-3.5 h-3.5" />;
      case 'airport':
        return <Plane className="w-3.5 h-3.5" />;
      default:
        return <MapPin className="w-3.5 h-3.5" />;
    }
  };

  return (
    <div className="text-center space-y-2">
      <label htmlFor="duna-destino" className="block text-lg font-bold">
        ¿A dónde vas?
      </label>
      <p className="text-xs duna-muted -mt-1">
        Escribe a dónde vas y te decimos qué buses pasan por ahí.
      </p>

      {/* Search Field */}
      <div className="relative">
        <div className="flex items-center gap-2 bg-transparent border border-slate-300 dark:border-slate-700 rounded-full px-4 py-2 focus-within:border-[#0A1E4A] transition-all">
          {destKind === 'stop' && query.trim() === '' ? (
            <MapPin className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
          ) : (
            <Search className="w-4 h-4 duna-muted shrink-0" />
          )}
          <input
            id="duna-destino"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setIsFocused(true)}
            placeholder="Buscar estación o destino..."
            className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white px-1 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {isFocused && (officialStops.length > 0 || places.length > 0) && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-xl shadow-xl z-30 overflow-hidden divide-y divide-slate-100 dark:divide-[#1E3570]">
            {officialStops.length > 0 && (
              <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Paradas
              </div>
            )}
            {officialStops.map((stop) => (
              <button
                key={`${stop.id}-${stop.code}`}
                type="button"
                onClick={() => handleSelect(stop.name, undefined, 'stop')}
                className="w-full px-3 py-2 text-left text-xs text-slate-800 dark:text-slate-200 hover:bg-[#F5F5F5] dark:hover:bg-[#050F2A] hover:text-[#0A1E4A] dark:hover:text-[#FFC400] flex items-center justify-between transition cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-3 h-3 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                  <span className="font-semibold truncate">{stop.name}</span>
                  <span className="text-[10px] text-slate-400 font-mono shrink-0">{stop.code}</span>
                </div>
                <span className="text-[10px] text-slate-400 font-mono shrink-0">Elegir</span>
              </button>
            ))}
            {places.length > 0 && (
              <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Lugares
              </div>
            )}
            {places.map((place) => (
              <button
                key={`${place.lat},${place.lon}`}
                type="button"
                onClick={() => handleSelect(place.name, undefined, 'place')}
                className="w-full px-3 py-2 text-left text-xs text-slate-800 dark:text-slate-200 hover:bg-[#F5F5F5] dark:hover:bg-[#050F2A] hover:text-[#0A1E4A] dark:hover:text-[#FFC400] flex items-center justify-between transition cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-3 h-3 text-[#0B4FFF] dark:text-[#FFC400] shrink-0" />
                  <span className="font-semibold truncate">{place.name}</span>
                </div>
                <span className="text-[10px] text-slate-400 font-mono shrink-0">Lugar</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Preset Chips */}
      <div className="flex items-center justify-center gap-2 flex-wrap">
        {DEFAULT_PRESETS.map((preset) => {
          const destName = preset.destByCity[citySystem.id] || preset.destByCity.bogota;
          const origName = preset.originByCity?.[citySystem.id];
          const isSelected = currentDestination.toLowerCase() === destName.toLowerCase();

          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelect(destName, origName, 'stop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer border max-w-full ${
                isSelected
                  ? 'bg-[#0A1E4A] text-white border-[#0A1E4A]'
                  : 'border-slate-300 dark:border-slate-700 duna-muted hover:text-inherit'
              }`}
            >
              {getIcon(preset.icon)}
              <span className="truncate">{preset.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
