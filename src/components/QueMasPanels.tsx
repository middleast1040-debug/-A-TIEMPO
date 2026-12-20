import React, { useRef, useState } from 'react';
import { getLang, setLang, type DunaLang } from '../utils/language';

/* Mapa esquemático troncal offline: datos en el código, sin internet.
   Estaciones principales por corredor (nombres oficiales); tocar una
   la resalta. No es el plano completo ni geometría oficial. */
const LINES: { name: string; color: string; stations: string[] }[] = [
  { name: 'Autonorte – Caracas – Usme', color: '#D62828', stations: ['Portal Norte','Toberín','Calle 127','Calle 100','Virrey','Calle 85','Héroes','Calle 72','Calle 45','Av. Jiménez','Tercer Milenio','Molinos','Portal Usme'] },
  { name: 'Ramal Portal Tunal', color: '#7C3AED', stations: ['Calle 40 Sur','Santa Lucía','Portal Tunal'] },
  { name: 'Calle 80', color: '#1FA85C', stations: ['Portal 80','Quirigua','Boyacá','Carrera 77','Minuto de Dios','Granja – Carrera 77','Avenida 68','Ferias','Carrera 47','Escuela Militar','Polo','Héroes'] },
  { name: 'Calle 26 – Eldorado', color: '#F97316', stations: ['Portal Eldorado','Modelia','Normandía','Av. Rojas','El Tiempo – Maloka','Salitre – El Greco','CAN','Gobernación','Concejo de Bogotá','Centro Memoria','Universidades'] },
  { name: 'NQS – Sur', color: '#0B4FFF', stations: ['Castellana','Campín – UAN','Movistar Arena','Ricaurte','General Santander','Alquería','Venecia','Sevillana','Portal Sur'] },
  { name: 'Américas', color: '#0A7C86', stations: ['Portal Américas','Patio Bonito','Biblioteca Tintal','Mundo Aventura','Marsella','Pradera','Distrito Grafiti','Ricaurte','De La Sabana','San Façon – Carrera 22','Av. Jiménez'] },
  { name: 'Av. 68 (nueva)', color: '#E3B505', stations: ['Col. Nicolás Esguerra','Calle 13 – Heli Salud IPS','Bomberos Eurofarma-Genfar','Av. La Esperanza – Plaza Claro','CAN','Gobernación','Concejo de Bogotá'] },
  { name: 'Carrera 10 – 20 de Julio', color: '#B03A8C', stations: ['Portal 20 de Julio','Country Sur','Av. Primero de Mayo','Ciudad Jardín','Policarpa','San Victorino','Las Nieves','Museo Nacional'] },
  { name: 'Suba', color: '#3E7CB1', stations: ['Portal Suba','Campiña','Suba – Av. Boyacá','Niza – Calle 127','Humedal Córdoba','Shaio','Av. Suba – Calle 116','Puente Largo','Suba – Calle 100','San Martín','Rionegro','Castellana'] },
  { name: 'TransMiCable', color: '#5B8C5A', stations: ['Portal Tunal','Parque Illimaní','Manitas','Mirador del Paraíso'] },
];

export const SchematicMapPanel: React.FC = () => {
  const [selected, setSelected] = useState<string | null>(null);
  const en = getLang() === 'en';
  return (
    <section aria-label={en ? 'Trunk schematic map' : 'Mapa esquemático troncal'} className="rounded-3xl bg-white dark:bg-[#0E2150] border border-slate-200 dark:border-[#1E3570] p-4 space-y-4">
      <div>
        <h3 className="font-black text-[#0A1E4A] dark:text-white">{en ? 'Trunk schematic map (offline)' : 'Mapa esquemático troncal (sin conexión)'}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">{en ? 'Main stations by corridor. Tap a station. Works without internet.' : 'Estaciones principales por corredor. Toca una estación. Funciona sin internet.'}</p>
        {selected && <p role="status" className="mt-2 text-sm font-bold text-[#0A1E4A] dark:text-[#FFC400]">📍 {selected}</p>}
      </div>
      {LINES.map((line) => (
        <div key={line.name}>
          <p className="text-xs font-black uppercase tracking-wide" style={{ color: line.color }}>{line.name}</p>
          <div className="mt-1 flex gap-1.5 overflow-x-auto pb-2" role="list">
            {line.stations.map((s, i) => (
              <React.Fragment key={s + i}>
                {i > 0 && <span aria-hidden="true" className="self-center h-1 w-4 shrink-0 rounded" style={{ background: line.color }} />}
                <button type="button" onClick={() => setSelected(s)} aria-pressed={selected === s}
                  className={`shrink-0 rounded-full border px-2.5 py-1.5 text-[11px] font-bold ${selected === s ? 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]' : 'bg-slate-50 dark:bg-[#071733] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-[#1E3570]'}`}>
                  {s}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
};

/* Respaldo sin cuenta: exporta/importa un archivo JSON con favoritos,
   lugares, recientes, líneas seguidas y ajustes. Sin tarjeta, sin
   identidad de red, sin tokens. */
const BACKUP_KEYS = ['duna_favoritas_v1','duna_lugares_v1','duna_recientes_v1','duna_lineas_seguidas_v1','duna_miniboard_alerts_v1','duna_theme','duna_idioma_v1','duna_map_high_vis','duna_modo_asistente_v1','duna_asistente_compromiso_v1',
  'duna_a11y_text_size','duna_a11y_high_contrast','duna_a11y_reduce_motion','duna_a11y_alert_vibration','duna_a11y_voice_announcements'];

export const BackupPanel: React.FC = () => {
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const en = getLang() === 'en';
  const exportBackup = async () => {
    const data: Record<string, string> = {};
    for (const k of BACKUP_KEYS) { const v = localStorage.getItem(k); if (v != null) data[k] = v; }
    const payload = JSON.stringify({ app: "D' UNA", version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
    const file = new File([payload], 'duna-respaldo.json', { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: "D' UNA" }); }
      else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
        URL.revokeObjectURL(url);
      }
      setMsg(en ? 'Backup ready. Keep the file safe.' : 'Respaldo listo. Guarda el archivo.');
    } catch { setMsg(en ? 'Export cancelled.' : 'Exportación cancelada.'); }
  };
  const importBackup = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text());
      if (parsed?.app !== "D' UNA" || typeof parsed.data !== 'object') throw new Error('bad');
      let n = 0;
      for (const k of BACKUP_KEYS) {
        if (typeof parsed.data[k] === 'string') { localStorage.setItem(k, parsed.data[k]); n++; }
      }
      setMsg(en ? `Restored ${n} items. Reopening…` : `Restaurados ${n} datos. Reabriendo…`);
      window.setTimeout(() => window.location.reload(), 900);
    } catch { setMsg(en ? 'That file is not a D\' UNA backup.' : 'Ese archivo no es un respaldo de D\' UNA.'); }
  };
  return (
    <section aria-label={en ? 'Backup without account' : 'Respaldo sin cuenta'} className="rounded-3xl bg-white dark:bg-[#0E2150] border border-slate-200 dark:border-[#1E3570] p-4 space-y-3">
      <h3 className="font-black text-[#0A1E4A] dark:text-white">{en ? 'Backup without account' : 'Respaldo sin cuenta'}</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400">{en ? 'Favorites, places and settings in one file. No card or account data.' : 'Favoritas, lugares y ajustes en un archivo. Sin datos de tarjeta ni cuenta.'}</p>
      <div className="flex gap-2">
        <button type="button" onClick={exportBackup} className="flex-1 rounded-xl bg-[#0A1E4A] dark:bg-[#FFC400] dark:text-[#071733] text-white py-2.5 text-sm font-black">{en ? 'Export' : 'Exportar'}</button>
        <button type="button" onClick={() => fileRef.current?.click()} className="flex-1 rounded-xl border border-slate-300 dark:border-[#1E3570] py-2.5 text-sm font-black text-[#0A1E4A] dark:text-white">{en ? 'Import' : 'Importar'}</button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label={en ? 'Choose backup file' : 'Elegir archivo de respaldo'}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f); e.target.value = ''; }} />
      </div>
      {msg && <p role="status" className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{msg}</p>}
    </section>
  );
};

export const LanguagePanel: React.FC = () => {
  const [lang, setLangState] = useState<DunaLang>(getLang());
  const choose = (l: DunaLang) => { setLang(l); setLangState(l); };
  return (
    <section aria-label="Idioma / Language" className="rounded-3xl bg-white dark:bg-[#0E2150] border border-slate-200 dark:border-[#1E3570] p-4 space-y-3">
      <h3 className="font-black text-[#0A1E4A] dark:text-white">{lang === 'en' ? 'Language (basic English)' : 'Idioma (inglés básico)'}</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'en' ? 'Main tabs and key screens in English; route and station names stay official.' : 'Pestañas y pantallas clave en inglés; rutas y estaciones quedan oficiales.'}</p>
      <div className="flex gap-2" role="group" aria-label="Idioma / Language">
        {(['es','en'] as DunaLang[]).map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} onClick={() => choose(l)}
            className={`flex-1 rounded-xl py-2.5 text-sm font-black ${lang === l ? 'bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#071733]' : 'border border-slate-300 dark:border-[#1E3570] text-[#0A1E4A] dark:text-white'}`}>
            {l === 'es' ? 'Español' : 'English'}
          </button>
        ))}
      </div>
    </section>
  );
};
