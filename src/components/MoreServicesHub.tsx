import React, { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

/**
 * Hub "Más servicios" (2026-11-23): contenido de la pestaña
 * «Más servicios», que sustituye a Transbordo. Componente
 * puramente presentacional: no conoce ningún estado de App, solo
 * recibe los grupos con sus filas (icono, nombre, subtítulo y
 * handler verbatim de la fila original). Reutiliza las clases
 * .more-card / .more-row / .more-ico / .more-name / .more-sub que
 * ya existen; sin colores nuevos.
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

  return (
    <div className="mt-3 space-y-3">
      {groups.map((group) => {
        const isOpen = openGroupId === group.id;
        return (
          <div key={group.id} className="more-card">
            <button
              type="button"
              onClick={() => toggleGroup(group.id)}
              aria-expanded={isOpen}
              className="more-row"
            >
              {/* .more-row es grid 38px 1fr auto: sin icono, el título caía
                  en la columna de 38 px y se partía en 2-3 líneas. col-start-2
                  lo pone en la columna ancha y el chevron en la de auto. */}
              <span className="col-start-2">
                <span className="more-name block">{group.title}</span>
                {group.sub && <span className="more-sub block">{group.sub}</span>}
              </span>
              {isOpen ? (
                <ChevronDown className="w-4 h-4 duna-muted" />
              ) : (
                <ChevronRight className="w-4 h-4 duna-muted" />
              )}
            </button>
            {isOpen && (
              <>
                {group.items.map((item) => {
                  const rowInner = (
                    <>
                      <span className="more-ico">{item.icon}</span>
                      <span>
                        <span className="more-name block">{item.name}</span>
                        {item.sub && <span className="more-sub block">{item.sub}</span>}
                      </span>
                      {item.kind === 'toggle' && item.open ? (
                        <ChevronDown className="w-4 h-4 duna-muted" />
                      ) : (
                        <ChevronRight className="w-4 h-4 duna-muted" />
                      )}
                    </>
                  );
                  if (item.kind === 'link') {
                    return (
                      <a key={item.id} href={item.href} className="more-row">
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
                      className="more-row"
                    >
                      {rowInner}
                    </button>
                  );
                })}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
