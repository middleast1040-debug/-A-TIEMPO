import React from 'react';
import { DunaLogo } from './Logo';
import { Moon, Sun, SlidersHorizontal, ListChecks } from 'lucide-react';

interface HeaderProps {
  /** Modo actual ('dark' por defecto en D' UNA). */
  themeMode?: 'dark' | 'light';
  onToggleTheme?: () => void;
  onOpenChecklist?: () => void;
  checklistCount?: { checked: number; total: number };
  onOpenSettings?: () => void;
  /** Compatibilidad con la API antigua del header. */
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  themeMode,
  onToggleTheme,
  onOpenChecklist,
  checklistCount,
  onOpenSettings,
  darkMode,
  onToggleDarkMode,
}) => {
  const isDark = themeMode ? themeMode === 'dark' : darkMode !== false;
  const toggleTheme = onToggleTheme ?? onToggleDarkMode;
  // El contador muestra SOLO el número de pendientes, no "x/y".
  const pending = checklistCount ? Math.max(0, checklistCount.total - checklistCount.checked) : 0;

  return (
    <header className="w-full">
      {/* UNA sola fila, como la muestra azul-2: logo a la izquierda (76 px
          de alto, mismo tamaño de día y de noche) y SOLO tres iconos
          a la derecha, en este orden (Jose, 2026-12-10): LISTA
          (antes de salir, con contador), AJUSTES y CAMBIAR MODOS
          diurno-nocturno. Sin campana, sin ayuda (?) ni corazón. */}
      <div className="max-w-xl mx-auto px-4 pt-2">
        <div className="app-head">
          <div className="head-brand">
            <a href="/" className="hlogo flex items-center focus:outline-none group" aria-label="D' UNA">
              <DunaLogo className="transition-transform duration-200 group-hover:scale-[1.02]" />
            </a>
            {/* Eslogan pegado al logo (Jose, 2026-12-10), como la
                muestra opción 3: justo debajo, casi sin aire. */}
            <p className="head-slogan">Muévete, sin complicaciones</p>
          </div>
          <div className="head-icons">
            {onOpenChecklist && (
              <button
                type="button"
                onClick={onOpenChecklist}
                aria-label="Antes de salir"
                title="Antes de salir"
                className="duna-icon-btn btn-checklist relative"
              >
                <ListChecks className="w-[22px] h-[22px]" strokeWidth={1.5} />
                {checklistCount && checklistCount.total > 0 && pending > 0 && (
                  <span className="head-badge">{pending}</span>
                )}
              </button>
            )}

            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Abrir ajustes"
                title="Ajustes"
                className="duna-icon-btn"
              >
                <SlidersHorizontal className="w-[22px] h-[22px]" strokeWidth={1.5} />
              </button>
            )}

            {toggleTheme && (
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Cambiar tema"
                title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo nocturno'}
                className="duna-icon-btn btn-theme"
              >
                {isDark ? <Sun className="w-[22px] h-[22px]" strokeWidth={1.5} /> : <Moon className="w-[22px] h-[22px]" strokeWidth={1.5} />}
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
