import React from 'react';
import { LayoutGrid } from 'lucide-react';
import { IconRutas, IconCiudades, IconTarjeta, IconAlertas } from './TabIcons';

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
  const tabs = [
    {
      id: 'planear' as AppNavTab,
      label: 'Rutas',
      icon: IconRutas,
    },
    {
      id: 'ciudades' as AppNavTab,
      label: 'Ciudades',
      icon: IconCiudades,
    },
    {
      /* Más servicios (2026-11-23): sustituye a Transbordo, la pestaña
         con menos contenido. El cronómetro de transbordo vive ahora en
         Rutas, bajo el tablero; la ruta de ejemplo, en este hub. */
      id: 'servicios' as AppNavTab,
      label: 'Más servicios',
      icon: LayoutGrid,
    },
    {
      id: 'tarjetas' as AppNavTab,
      label: 'Mi Tarjeta',
      icon: IconTarjeta,
      sublabel: typeof cardBalance === 'number' ? `$${(cardBalance / 1000).toFixed(0)}k` : undefined,
    },
    {
      id: 'noticias' as AppNavTab,
      label: 'Alertas',
      icon: IconAlertas,
    },
  ];

  return (
    <nav
      aria-label="Navegación principal de D' UNA"
      className="fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-card)] border-t border-[var(--border-subtle)] px-2 pt-1 pb-2 transition-colors shadow-[0_-14px_32px_rgba(0,0,0,0.12)]"
    >
      <div className="grid grid-cols-5 items-center max-w-md mx-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.label}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                onSelectTab(tab.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`dock-btn flex flex-col items-center justify-center gap-[3px] min-h-[52px] px-0.5 pt-[6px] pb-[2px] transition-all rounded-xl relative cursor-pointer active:scale-95 ${
                isActive
                  ? 'on text-[#0A1E4A] dark:text-white font-extrabold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Icon
                  className={`w-[23px] h-[23px] transition-transform duration-200 ${
                    isActive ? 'scale-110 text-[#0A1E4A] dark:text-white' : 'text-[var(--text-secondary)]'
                  }`}
                />
              </div>
              {/* Etiqueta: sin salto de línea. "Más servicios" (13 caracteres)
                  se partía a mitad de palabra en la columna de ~74 px: la
                  clase truncate no impedía el salto, así que nowrap
                  explícito + 10 px para que quepa en una línea. */}
              <span className={`text-[10px] leading-none tracking-tight whitespace-nowrap font-bold ${isActive ? 'font-extrabold text-[#0A1E4A] dark:text-white' : ''}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
