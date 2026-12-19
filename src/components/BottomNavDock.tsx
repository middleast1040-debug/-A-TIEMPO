import React, { useEffect, useRef, useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import { IconRutas, IconCiudades, IconTarjeta, IconAlertas } from './TabIcons';
import { getLang, TAB_LABELS } from '../utils/language';

export type AppNavTab = 'planear' | 'ciudades' | 'servicios' | 'tarjetas' | 'noticias';

interface BottomNavDockProps {
  activeTab: AppNavTab;
  onSelectTab: (tab: AppNavTab) => void;
  cardBalance?: number;
}

export const BottomNavDock: React.FC<BottomNavDockProps> = ({
  activeTab,
  onSelectTab,
  cardBalance,
}) => {
  /* Etiquetas mínimas (Jose, 2026-12-19): texto pequeñito bajo los
     iconos solo la primera semana de uso; después, iconos limpios
     como se aprobó, y el nombre aparece al mantener presionado. */
  const [showLabels] = useState(() => {
    try {
      const KEY = 'duna_primera_vez_v1';
      const raw = localStorage.getItem(KEY);
      const first = raw ? Number(raw) : Date.now();
      if (!raw) localStorage.setItem(KEY, String(first));
      return Date.now() - first < 7 * 24 * 60 * 60 * 1000;
    } catch { return true; }
  });
  const [hintTab, setHintTab] = useState<AppNavTab | null>(null);
  const [lang, setLangState] = useState(getLang());
  useEffect(() => {
    const onLang = () => setLangState(getLang());
    window.addEventListener('duna-lang', onLang);
    return () => window.removeEventListener('duna-lang', onLang);
  }, []);
  const longTimer = useRef<number | null>(null);
  const longFired = useRef(false);
  useEffect(() => () => { if (longTimer.current) window.clearTimeout(longTimer.current); }, []);

  const tabs = [
    {
      id: 'planear' as AppNavTab,
      label: TAB_LABELS[lang]['planear'],
      icon: IconRutas,
    },
    {
      id: 'ciudades' as AppNavTab,
      label: TAB_LABELS[lang]['ciudades'],
      icon: IconCiudades,
    },
    {
      /* Más servicios (2026-11-23): sustituye a Transbordo, la pestaña
         con menos contenido. El cronómetro de transbordo vive ahora en
         Rutas, bajo el tablero; la ruta de ejemplo, en este hub. */
      id: 'servicios' as AppNavTab,
      label: TAB_LABELS[lang]['servicios'],
      icon: LayoutGrid,
    },
    {
      id: 'tarjetas' as AppNavTab,
      label: TAB_LABELS[lang]['tarjetas'],
      icon: IconTarjeta,
      sublabel: typeof cardBalance === 'number' ? `$${(cardBalance / 1000).toFixed(0)}k` : undefined,
    },
    {
      id: 'noticias' as AppNavTab,
      label: TAB_LABELS[lang]['noticias'],
      icon: IconAlertas,
    },
  ];

  return (
    <nav
      aria-label="Navegación principal de D' UNA"
      className="fixed bottom-3 left-3 right-3 z-40 transition-colors"
    >
      {/* Píldora flotante premium (muestra 06): tarjeta redondeada con
          sombra; la pestaña activa lleva píldora amarilla tras el icono
          (.dock-btn.on::before en index.css). Iconos reales sin tocar. */}
      <div className={`grid grid-cols-5 items-center max-w-md mx-auto rounded-[26px] bg-white dark:bg-[#0A1E4A]/95 px-2 py-2 shadow-[0_18px_40px_rgba(10,30,74,0.18)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.5)] ${showLabels ? 'dock-with-labels' : ''}`}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.label}
              aria-current={isActive ? 'page' : undefined}
              onPointerDown={() => {
                longFired.current = false;
                longTimer.current = window.setTimeout(() => {
                  longFired.current = true;
                  setHintTab(tab.id);
                  window.setTimeout(() => setHintTab(null), 1600);
                }, 500);
              }}
              onPointerUp={() => { if (longTimer.current) window.clearTimeout(longTimer.current); }}
              onPointerLeave={() => { if (longTimer.current) window.clearTimeout(longTimer.current); }}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                if (longFired.current) return;
                onSelectTab(tab.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`dock-btn flex flex-col items-center justify-center gap-[3px] min-h-[48px] px-0.5 py-[7px] transition-all rounded-xl relative cursor-pointer active:scale-95 ${
                isActive
                  ? 'on text-[#0A1E4A] dark:text-white font-extrabold'
                  : 'text-[#7A89A8] dark:text-[#8FA5D6] hover:text-[#0A1E4A] dark:hover:text-white'
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Icon
                  className={`w-[23px] h-[23px] transition-transform duration-200 ${
                    isActive ? 'text-[#0A1E4A]' : 'text-[#7A89A8] dark:text-[#8FA5D6]'
                  }`}
                />
              </div>
              {showLabels && <span className="dock-label">{tab.label}</span>}
              {hintTab === tab.id && !showLabels && (
                <span className="dock-hint" role="status">{tab.label}</span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
