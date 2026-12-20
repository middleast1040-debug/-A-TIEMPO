import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, Home, Briefcase, GraduationCap, Plane, MapPin, ArrowUpDown, LocateFixed, Pencil, Plus, X, Trash2, Clock, Route, ChevronDown, ChevronUp, Mic } from 'lucide-react';
import { TransitCitySystem } from '../data/colombiaTransit';
import { searchPlaces, createDebouncedSearch, PlaceResult, CITY_VIEWBOXES } from '../services/geocodingService';
import { searchOfficialStops, findNearestOfficialStop, OfficialStop } from '../services/officialStopsService';

interface Props {
  citySystem: TransitCitySystem;
  onSelectDestination: (destName: string, originName?: string) => void;
  onPlanTrip?: (destName: string, originName: string) => void;
  currentDestination: string;
  currentOrigin?: string;
}

type IconKind = 'home' | 'work' | 'study' | 'airport' | 'place';
interface SavedPlace { id: string; label: string; icon: IconKind; placeName?: string; custom?: boolean }
const PRESETS: SavedPlace[] = [
  { id: 'work', label: 'Trabajo', icon: 'work' },
  { id: 'home', label: 'Casa', icon: 'home' },
  { id: 'study', label: 'Estudio', icon: 'study' },
  { id: 'airport', label: 'Terminal / Vuelo', icon: 'airport' },
];
const KEY = 'duna_lugares_v1';
const RECENT_KEY = 'duna_recientes_v1';
function loadPlaces(): SavedPlace[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]') as SavedPlace[];
    const merged = PRESETS.map((p) => raw.find((r) => r.id === p.id) ?? p);
    return [...merged, ...raw.filter((r) => r.custom)];
  } catch { return PRESETS; }
}
function loadRecents(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
}
const iconFor = (k: IconKind) => k === 'home' ? <Home className="w-4 h-4" /> : k === 'work' ? <Briefcase className="w-4 h-4" /> : k === 'study' ? <GraduationCap className="w-4 h-4" /> : k === 'airport' ? <Plane className="w-4 h-4" /> : <MapPin className="w-4 h-4" />;

/** Campo de búsqueda reutilizable: paradas oficiales + lugares (aprox.). */
function SearchField({ cityId, isBogota, label, value, placeholder, accent, onPick, rightButton, inputId, nextInputId }: {
  cityId: string; isBogota: boolean; label: string; value: string; placeholder: string;
  accent: 'origin' | 'dest'; onPick: (name: string) => void; rightButton?: React.ReactNode;
  inputId?: string; nextInputId?: string;
}) {
  const [query, setQuery] = useState<string | null>(null);
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [stops, setStops] = useState<OfficialStop[]>([]);
  const [focused, setFocused] = useState(false);
  const [listening, setListening] = useState(false);
  const voiceSearch = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR(); rec.lang='es-CO'; rec.interimResults=false;
    rec.onresult=(e:any)=>{const text=e.results?.[0]?.[0]?.transcript?.replace(/^(llévame|llevarme|ir|voy)\s+(a|al|hacia)?\s*/i,'').trim(); if(text){setFocused(true);setQuery(text);}};
    rec.onend=()=>setListening(false); rec.onerror=()=>setListening(false);
    setListening(true); try{rec.start()}catch{setListening(false)}
  };
  const debounced = useMemo(() => createDebouncedSearch((q: string) => searchPlaces(q, 3, CITY_VIEWBOXES[cityId]), 400), [cityId]);
  useEffect(() => {
    if (!query || query.trim().length < 3) { setPlaces([]); setStops([]); return; }
    let cancelled = false;
    debounced(query).then((r) => { if (!cancelled) setPlaces(r); }).catch(() => {});
    if (isBogota) {
      const t = window.setTimeout(() => searchOfficialStops(query, 6).then((r) => { if (!cancelled) setStops(r); }).catch(() => {}), 200);
      return () => { cancelled = true; window.clearTimeout(t); };
    }
    return () => { cancelled = true; };
  }, [query, debounced, isBogota]);
  // Orden lógico (Jose, 2026-12-12): al elegir Desde se pasa a
  // Hasta; al elegir Hasta se cierra el teclado y queda a la
  // vista «Ver cómo llegar». Sin saltos de scroll.
  const pick = (name: string) => {
    onPick(name); setQuery(null); setPlaces([]); setStops([]); setFocused(false);
    window.setTimeout(() => {
      if (nextInputId) document.getElementById(nextInputId)?.focus({ preventScroll: true });
      else (document.activeElement as HTMLElement | null)?.blur();
    }, 60);
  };
  return (
    <div className="relative">
      <div className="flex items-center gap-2.5 bg-white dark:bg-[#101C34]/95 rounded-[17px] px-4 py-3 shadow-[0_10px_24px_rgba(10,30,74,0.12)] dark:shadow-[0_10px_24px_rgba(0,0,0,0.45)] focus-within:ring-2 focus-within:ring-[#FFC400]">
        <span aria-hidden className={`shrink-0 w-2.5 h-2.5 ${accent === 'origin' ? 'rounded-full bg-[#0A1E4A] dark:bg-white ring-4 ring-[#0A1E4A]/10 dark:ring-white/15' : 'rounded-[3px] bg-[#FFC400] ring-4 ring-[#FFC400]/25'}`} />
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#7A89A8] dark:text-[#8FA5D6] w-11 shrink-0">{label}</span>
        <input id={inputId} type="text" aria-label={label} value={query ?? value} placeholder={placeholder}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={(e) => { setFocused(true); setQuery(''); }}
          onBlur={() => window.setTimeout(() => { setFocused(false); setQuery(null); }, 180)}
          className="w-full min-w-0 bg-transparent text-[15px] font-bold text-[#0A1E4A] dark:text-white placeholder:font-semibold placeholder:text-[#5B6B8C] dark:placeholder:text-[#A9BBE4] focus:outline-none" />
        {((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) && (
          <button type="button" aria-label={`Buscar ${label} hablando`} onMouseDown={(e)=>e.preventDefault()} onClick={voiceSearch}
            className={`shrink-0 rounded-full p-2 ${listening?'bg-[#FFC400] text-[#0A1E4A] animate-pulse':'text-[#0B4FFF] dark:text-[#FFC400]'}`}><Mic className="w-4 h-4"/></button>)}
        {rightButton}
      </div>
      {focused && (stops.length > 0 || places.length > 0) && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl shadow-xl z-40 overflow-hidden">
          {stops.map((s) => (
            <button key={`${s.id}-${s.code}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s.name)}
              className="w-full px-4 py-2.5 text-left text-[13px] font-semibold text-[#0A1E4A] dark:text-white hover:bg-[#F4F7FC] dark:hover:bg-[#0E2150] flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
              <span className="truncate">{s.name}</span><span className="text-[10px] text-slate-400 font-mono">{s.code}</span>
            </button>
          ))}
          {places.map((p) => (
            <button key={`${p.lat},${p.lon}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p.name)}
              className="w-full px-4 py-2.5 text-left text-[13px] font-semibold text-[#0A1E4A] dark:text-white hover:bg-[#F4F7FC] dark:hover:bg-[#0E2150] flex items-center gap-2">
              <Search className="w-3.5 h-3.5 shrink-0 text-[#0B4FFF] dark:text-[#FFC400]" />
              <span className="truncate">{p.name}</span><span className="text-[10px] text-slate-400 shrink-0">lugar aprox.</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const QuickDestinationHub: React.FC<Props> = ({ citySystem, onSelectDestination, onPlanTrip, currentDestination, currentOrigin = '' }) => {
  const isBogota = citySystem.id === 'bogota';
  const [saved, setSaved] = useState<SavedPlace[]>(loadPlaces);
  const [recents, setRecents] = useState<string[]>(loadRecents);
  const [editing, setEditing] = useState<SavedPlace | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editPlace, setEditPlace] = useState('');
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const longTimer = useRef<number | null>(null);
  const longFired = useRef(false);

  const persist = (list: SavedPlace[]) => { setSaved(list); try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };
  const addRecent = (name: string) => {
    const next = [name, ...recents.filter((r) => r.toLowerCase() !== name.toLowerCase())].slice(0, 4);
    setRecents(next); try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
  };
  const goTo = (dest: string) => { addRecent(dest); if (onPlanTrip) onPlanTrip(dest, currentOrigin); else onSelectDestination(dest, currentOrigin); };
  const openEditor = (p: SavedPlace) => { setEditing(p); setEditLabel(p.label); setEditPlace(p.placeName ?? ''); };
  const saveEditor = () => {
    if (!editing || !editPlace.trim()) return;
    const updated = { ...editing, label: editLabel.trim() || editing.label, placeName: editPlace.trim() };
    persist(saved.some((s) => s.id === editing.id) ? saved.map((s) => s.id === editing.id ? updated : s) : [...saved, updated]);
    setEditing(null);
  };
  const deleteEditor = () => {
    if (!editing) return;
    persist(editing.custom ? saved.filter((s) => s.id !== editing.id) : saved.map((s) => s.id === editing.id ? { ...s, placeName: undefined } : s));
    setEditing(null);
  };
  const useGps = () => {
    if (!('geolocation' in navigator)) { setGpsNote('Tu teléfono no permite leer la ubicación.'); return; }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const near = isBogota ? await findNearestOfficialStop(pos.coords.latitude, pos.coords.longitude) : null;
        if (near) { onSelectDestination(currentDestination, near.name); setGpsNote(`Mi ubicación · parada más cercana: ${near.name} (aprox.)`); }
        else setGpsNote('No encontramos una parada oficial cerca de ti.');
      } catch { setGpsNote('No se pudo buscar tu parada cercana.'); }
      setGpsBusy(false);
    }, () => { setGpsBusy(false); setGpsNote('Sin permiso de ubicación: escribe tu parada de salida.'); }, { timeout: 10000 });
  };

  /* Próximo bus primero (Jose, 2026-12-19): el planner vive
     colapsado en una línea «¿Adónde vas?» bajo el tablero y se
     abre al tocar. Al abrir, el flujo Desde→Hasta y las opciones
     justo debajo quedan como se aprobaron el 2026-12-12. */
  if (!expanded) {
    return (
      <button type="button" onClick={() => setExpanded(true)} aria-expanded={false}
        aria-label={`¿Adónde vas? De ${currentOrigin || 'mi ubicación'} a ${currentDestination || 'tu destino'}`}
        className="planner-collapsed">
        ¿Adónde vas?
      </button>
    );
  }

  return (
    <div className="text-left space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-[19px] font-bold text-[#0A1E4A] dark:text-white">¿Adónde vas?</label>
        <button type="button" onClick={() => setExpanded(false)} aria-expanded={true}
          aria-label="Ocultar el planificador"
          className="planner-collapse-btn">
          <ChevronUp className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="relative space-y-2">
        <SearchField inputId="duna-desde" nextInputId="duna-hasta" cityId={citySystem.id} isBogota={isBogota} label="Desde" accent="origin"
          value={currentOrigin} placeholder="Mi ubicación o tu parada…"
          onPick={(name) => onSelectDestination(currentDestination, name)}
          rightButton={<button type="button" onClick={useGps} disabled={gpsBusy} aria-label="Usar mi ubicación" title="Mi ubicación"
            className="shrink-0 w-9 h-9 rounded-xl bg-[#EAF0FB] dark:bg-[#0E2150] text-[#0B4FFF] dark:text-[#FFC400] flex items-center justify-center disabled:opacity-50">
            <LocateFixed className={`w-4.5 h-4.5 ${gpsBusy ? 'animate-pulse' : ''}`} /></button>} />
        <button type="button" aria-label="Intercambiar origen y destino" title="Intercambiar"
          onClick={() => onSelectDestination(currentOrigin, currentDestination)}
          className="absolute right-16 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-[#0A1E4A] dark:bg-[#0A1E4A] text-white dark:text-white border border-[#1E3570] shadow-lg flex items-center justify-center active:scale-95 transition">
          <ArrowUpDown className="w-4 h-4" />
        </button>
        <SearchField inputId="duna-hasta" cityId={citySystem.id} isBogota={isBogota} label="Hasta" accent="dest"
          value={currentDestination} placeholder="Estación, dirección o lugar…"
          onPick={(name) => { addRecent(name); onSelectDestination(name, currentOrigin); }} />
      </div>
      {gpsNote && <p className="text-[11.5px] font-semibold text-[#44557A] dark:text-[#A9BBE4]">{gpsNote}</p>}

      <button type="button" onClick={() => goTo(currentDestination)}
        className="w-full rounded-[17px] bg-[#0A1E4A] text-white py-3.5 border border-[#1E3570] text-[15.5px] font-bold shadow-[0_12px_26px_rgba(255,196,0,0.38)] active:scale-[0.99] transition flex items-center justify-center gap-2">
        <Route className="w-5 h-5" /> Ver cómo llegar
      </button>
      <p className="text-[11px] font-semibold text-[#7A89A8] dark:text-[#8FA5D6] text-center">Bus, transbordo y caminata · pasaje $3.550 · transbordo $0 en la ventana</p>

      {/* Lugares guardados definibles */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {saved.map((p) => (
          <div key={p.id} className={`inline-flex shrink-0 items-center rounded-full border ${p.placeName ? 'bg-white dark:bg-[#0E2150] border-slate-200 dark:border-[#2A3F73]' : 'bg-transparent border-dashed border-[#B9C4DC] dark:border-[#2A3F73]'}`}>
            <button type="button"
              onPointerDown={() => { longFired.current = false; longTimer.current = window.setTimeout(() => { longFired.current = true; openEditor(p); }, 600); }}
              onPointerUp={() => { if (longTimer.current) window.clearTimeout(longTimer.current); }}
              onPointerLeave={() => { if (longTimer.current) window.clearTimeout(longTimer.current); }}
              onClick={() => { if (longFired.current) return; if (p.placeName) goTo(p.placeName); else openEditor(p); }}
              className="inline-flex items-center gap-1.5 pl-3.5 pr-1.5 py-2 text-xs font-bold text-[#0A1E4A] dark:text-white whitespace-nowrap">
              <span className="text-[#0B4FFF] dark:text-[#FFC400]">{iconFor(p.icon)}</span>
              {p.placeName ? <span>{p.label} <span className="font-semibold text-[#7A89A8] dark:text-[#8FA5D6]">· {p.placeName.length > 18 ? p.placeName.slice(0, 18) + '…' : p.placeName}</span></span>
                : <span>Define tu {p.label.toLowerCase()}</span>}
            </button>
            <button type="button" aria-label={`Editar ${p.label}`} onClick={() => openEditor(p)}
              className="pr-2.5 pl-0.5 py-2 text-[#7A89A8] dark:text-[#8FA5D6]"><Pencil className="w-3.5 h-3.5" /></button>
          </div>
        ))}
        <button type="button" onClick={() => openEditor({ id: `custom-${Date.now()}`, label: '', icon: 'place', custom: true })}
          className="inline-flex shrink-0 items-center gap-1 px-3.5 py-2 rounded-full border border-dashed border-[#B9C4DC] dark:border-[#2A3F73] text-xs font-bold text-[#44557A] dark:text-[#C7D3F2] whitespace-nowrap">
          <Plus className="w-3.5 h-3.5" /> Lugar
        </button>
      </div>

      {recents.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7A89A8] dark:text-[#8FA5D6] shrink-0"><Clock className="w-3.5 h-3.5" /> Recientes</span>
          {recents.map((r) => (
            <button key={r} type="button" onClick={() => goTo(r)}
              className="shrink-0 px-3 py-1.5 rounded-full bg-[#EAF0FB] dark:bg-[#0E2150] text-[11.5px] font-bold text-[#0A1E4A] dark:text-white whitespace-nowrap">{r}</button>
          ))}
        </div>
      )}

      {/* Editor de lugar */}
      {editing && createPortal(
        <div className="fixed inset-0 z-[90] bg-[#071733]/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Editar lugar guardado">
          <div className="w-full max-w-md bg-white dark:bg-[#0A1E4A] rounded-[26px] p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-bold text-[#0A1E4A] dark:text-white">{editing.placeName ? `Editar ${editing.label}` : `Define tu ${editing.label ? editing.label.toLowerCase() : 'lugar'}`}</h3>
              <button type="button" aria-label="Cerrar" onClick={() => setEditing(null)} className="w-9 h-9 rounded-xl bg-[#F4F7FC] dark:bg-[#0E2150] flex items-center justify-center text-[#0A1E4A] dark:text-white"><X className="w-4.5 h-4.5" /></button>
            </div>
            <input type="text" value={editLabel} onChange={(e) => setEditLabel(e.target.value)} placeholder="Nombre (ej. Casa, Iglesia, Mamá)"
              aria-label="Nombre del lugar"
              className="w-full rounded-[15px] border border-slate-200 dark:border-[#2A3F73] bg-[#F4F7FC] dark:bg-[#101C34] px-4 py-3 text-[15px] font-bold text-[#0A1E4A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FFC400]" />
            <SearchField cityId={citySystem.id} isBogota={isBogota} label="Lugar" accent="dest"
              value={editPlace} placeholder="Busca estación, dirección o lugar…"
              onPick={(name) => setEditPlace(name)} />
            {editPlace && <p className="text-[12px] font-bold text-[#0A1E4A] dark:text-[#FFC400] flex items-center gap-1.5"><MapPin className="w-4 h-4" /> {editPlace}</p>}
            <button type="button" onClick={saveEditor} disabled={!editPlace.trim()}
              className="w-full rounded-[15px] bg-[#0A1E4A] text-white py-3.5 border border-[#1E3570] text-[15px] font-bold disabled:opacity-40">Guardar lugar</button>
            {editing.placeName && (
              <button type="button" onClick={deleteEditor}
                className="w-full rounded-[15px] py-2.5 text-[13px] font-bold text-red-600 dark:text-red-300 flex items-center justify-center gap-1.5">
                <Trash2 className="w-4 h-4" /> {editing.custom ? 'Borrar este lugar' : 'Quitar la dirección guardada'}
              </button>
            )}
          </div>
        </div>, document.body)}
    </div>
  );
};
