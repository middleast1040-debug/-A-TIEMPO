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
          pequeños de 34×34 a la derecha: ajustes, cambiar
          diurno-nocturno (cambia el tema de verdad) y tareas
          pendientes con contador lima. Sin ayuda (?) ni corazón. */}
      <div className="max-w-xl mx-auto px-4 pt-2">
        <div className="app-head">
          <a href="/" className="hlogo flex items-center focus:outline-none group" aria-label="D' UNA">
            <DunaLogo className="transition-transform duration-200 group-hover:scale-[1.02]" />
          </a>
          <div className="head-icons">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Abrir ajustes"
                title="Ajustes"
                className="duna-icon-btn"
              >
                <SlidersHorizontal className="w-[17px] h-[17px]" strokeWidth={1.9} />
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
                {isDark ? <Sun className="w-[17px] h-[17px]" /> : <Moon className="w-[17px] h-[17px]" />}
              </button>
            )}

            {onOpenChecklist && (
              <button
                type="button"
                onClick={onOpenChecklist}
                aria-label="Antes de salir"
                title="Antes de salir"
                className="duna-icon-btn btn-checklist relative"
              >
                <ListChecks className="w-[17px] h-[17px]" />
                {checklistCount && checklistCount.total > 0 && pending > 0 && (
                  <span className="head-badge">{pending}</span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
