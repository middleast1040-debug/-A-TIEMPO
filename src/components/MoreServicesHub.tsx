import React, { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Compass, LifeBuoy } from 'lucide-react';

/**
 * Hub "Más servicios" (2026-11-23): contenido de la pestaña
 * «Más servicios», que sustituye a Transbordo. Componente
 * puramente presentacional: no conoce ningún estado de App, solo
 * recibe los grupos con sus filas (icono, nombre, subtítulo y
 * handler verbatim de la fila original). Tarjetas premium a todo
 * el ancho (2026-12-08): NO usa .more-card/.more-row, cuyas reglas
 * de «Más opciones» de Rutas lo partían a media anchura y lo
 * pintaban amarillo pleno de noche.
 */

export type HubItemKind = 'toggle' | 'action' | 'link';

export interface HubItem {
  id: string;
  name: string;
  sub?: string;
  icon: ReactNode;
  kind: HubItemKind;
  /** Solo 'toggle': si su panel está abierto (chevron abajo). */
  open?: boolean;
  /** 'toggle' y 'action'. */
  onClick?: () => void;
  /** Solo 'link' (p. ej. tel:123). */
  href?: string;
}

export interface HubGroup {
  id: string;
  title: string;
  sub?: string;
  items: HubItem[];
}

interface MoreServicesHubProps {
  groups: HubGroup[];
  /** Abre un grupo desde fuera (p. ej. Ajustes → Funciones →
      Emergencia 123, que vive dentro de «Ayuda y servicios»).
      `at` es un sello para que repetir la misma apertura vuelva
      a disparar el efecto aunque el grupo ya estuviera abierto. */
  forceOpenGroup?: { id: string; at: number } | null;
}

export function MoreServicesHub({ groups, forceOpenGroup }: MoreServicesHubProps) {
  // Los 2 grupos empiezan cerrados (decisión aprobada de Jose).
  // Acordeón (Jose, 2026-12-01): un solo grupo abierto; al abrir
  // uno, el otro se cierra.
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);

  useEffect(() => {
    if (!forceOpenGroup) return;
    setOpenGroupId(forceOpenGroup.id);
  }, [forceOpenGroup]);

  const toggleGroup = (id: string) =>
    setOpenGroupId((prev) => (prev === id ? null : id));

  const groupIcon = (id: string) =>
    id === 'ayuda-servicios' ? (
      <LifeBuoy className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
    ) : (
      <Compass className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
    );

  return (
    <div className="mt-4 space-y-4">
      <div className="more-hero"><p className="more-hero-title">Todo para tu viaje, en un solo lugar</p><p className="more-hero-sub">Para viajar mejor y tu D' UNA, sin estorbar en Rutas.</p></div>
      {groups.map((group) => {
        const isOpen = openGroupId === group.id;
        return (
          <div
            key={group.id}
            className="overflow-hidden rounded-[22px] bg-white shadow-[0_10px_28px_rgba(10,30,74,0.09)] dark:border dark:border-[#1E3570] dark:bg-[#0E2150] dark:shadow-[0_12px_28px_rgba(0,0,0,0.38)]"
          >
            <button
              type="button"
              onClick={() => toggleGroup(group.id)}
              aria-expanded={isOpen}
              className="flex min-h-[96px] w-full items-center gap-4 p-5 text-left active:scale-[0.995] transition-transform"
            >
              <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-[#0A1E4A] text-white dark:bg-[#0C1F4D] dark:text-white border border-[#1E3570]">
                {groupIcon(group.id)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[18px] font-bold leading-tight text-[#0A1E4A] dark:text-white">
                  {group.title}
                </span>
                {group.sub && (
                  <span className="mt-1 block text-[13px] font-medium leading-snug text-[#5B6B8C] dark:text-[#A9BBE4]">
                    {group.sub}
                  </span>
                )}
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EEF2FB] text-[#0A1E4A] dark:bg-[#16295C] dark:text-white">
                {isOpen ? (
                  <ChevronDown className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                )}
              </span>
            </button>
            {isOpen &&
              group.items.map((item) => {
                const rowInner = (
                  <>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FB] text-[#0A1E4A] dark:bg-[#16295C] dark:text-white">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold leading-snug text-[#0A1E4A] dark:text-white">
                        {item.name}
                      </span>
                      {item.sub && (
                        <span className="mt-0.5 block text-[12.5px] font-medium leading-snug text-[#5B6B8C] dark:text-[#A9BBE4]">
                          {item.sub}
                        </span>
                      )}
                    </span>
                    {item.kind === 'toggle' && item.open ? (
                      <ChevronDown className="h-5 w-5 shrink-0 text-[#7A89A8] dark:text-[#8FA5D6]" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-5 w-5 shrink-0 text-[#7A89A8] dark:text-[#8FA5D6]" aria-hidden="true" />
                    )}
                  </>
                );
                const rowClass =
                  'flex w-full items-center gap-3.5 border-t border-slate-100 px-5 py-4 text-left dark:border-[#1E3570] active:bg-[#F5F8FF] dark:active:bg-[#12265A]';
                if (item.kind === 'link') {
                  return (
                    <a key={item.id} href={item.href} className={rowClass}>
                      {rowInner}
                    </a>
                  );
                }
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    aria-expanded={item.kind === 'toggle' ? !!item.open : undefined}
                    className={rowClass}
                  >
                    {rowInner}
                  </button>
                );
              })}
          </div>
        );
      })}
    </div>
  );
}
