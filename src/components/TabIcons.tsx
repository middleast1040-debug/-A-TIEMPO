import React from 'react';

/**
 * Iconos propios del dock inferior de D' UNA.
 * Familia consistente: viewBox 24x24, trazo 1.5 px fino estilo Muse (Jose 2026-12-11), puntas y uniones
 * redondeadas, solo trazo (los puntos son relleno currentColor).
 * El color lo da el padre con currentColor (activo: marino/blanco, resto: texto secundario).
 */

export interface TabIconProps {
  className?: string;
}

const baseProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

/** Rutas: ruta sinuosa que nace en un punto y termina en un pin de ubicación. */
export const IconRutas: React.FC<TabIconProps> = ({ className }) => (
  <svg {...baseProps} className={className}>
    <path d="M16.6 2.9a4.5 4.5 0 0 1 4.5 4.5c0 3.3-4.5 6.8-4.5 6.8s-4.5-3.5-4.5-6.8a4.5 4.5 0 0 1 4.5-4.5z" />
    <circle cx="16.6" cy="7.4" r="1.5" fill="currentColor" stroke="none" />
    <path d="M6.4 19.4c.8-5.2 4.8-4.8 7.2-6.6 1.2-.9 2-.7 3-1.1" />
    <circle cx="4.6" cy="19.5" r="1.7" fill="currentColor" stroke="none" />
  </svg>
);

/** Ciudades: tres edificios anchos sobre suelo, pocas ventanas.
 *  Caja óptica igual a los demás (Jose, 2026-12-20, limpieza Binance). */
export const IconCiudades: React.FC<TabIconProps> = ({ className }) => (
  <svg {...baseProps} className={className}>
    <path d="M3 20.6h18" />
    <path d="M4 20.6V10.8a.9.9 0 0 1 .9-.9h2.3a.9.9 0 0 1 .9.9v9.8" />
    <path d="M9.6 20.6V4.9a.9.9 0 0 1 .9-.9h3a.9.9 0 0 1 .9.9v15.7" />
    <path d="M15.9 20.6V8.6a.9.9 0 0 1 .9-.9h2.3a.9.9 0 0 1 .9.9v12" />
    <g fill="currentColor" stroke="none">
      <circle cx="6" cy="13.8" r="0.8" /><circle cx="6" cy="16.8" r="0.8" />
      <circle cx="12" cy="8.4" r="0.8" /><circle cx="12" cy="11.8" r="0.8" /><circle cx="12" cy="15.2" r="0.8" />
      <circle cx="18" cy="12.2" r="0.8" /><circle cx="18" cy="15.6" r="0.8" />
    </g>
  </svg>
);

/** Transbordo: dos flechas opuestas que se cruzan (intercambio de ruta). */
export const IconTransbordo: React.FC<TabIconProps> = ({ className }) => (
  <svg {...baseProps} className={className}>
    <path d="M3.8 8.2h13" />
    <path d="M14.2 5.6 17 8.2l-2.8 2.6" />
    <path d="M20.2 15.8h-13" />
    <path d="M9.8 13.2 7 15.8l2.8 2.6" />
  </svg>
);

/** Más servicios (opción 4 exacta de la muestra aprobada por Jose):
 *  círculo con +, dos arcos orbitales y dos puntos, uno dorado mate. */
export const IconServicios: React.FC<TabIconProps> = ({ className }) => (
  <svg {...baseProps} className={className}>
    <circle cx="12" cy="12" r="5.1" />
    <path d="M12 9.7v4.6M9.7 12h4.6" />
    <path d="M5.6 5.6a9 9 0 0 1 11.5-1.8M18.4 18.4a9 9 0 0 1-11.5 1.8" />
    <circle cx="19.6" cy="5.4" r="1.55" fill="#C9A227" stroke="none" />
    <circle cx="4.4" cy="18.6" r="1.55" fill="currentColor" stroke="none" />
  </svg>
);

/** Mi Tarjeta (opción 4): tarjeta limpia con chip y sello pin dorado. */
export const IconTarjeta: React.FC<TabIconProps> = ({ className }) => (
  <svg {...baseProps} className={className}>
    <rect x="2.9" y="5" width="16.4" height="14.2" rx="3" />
    <path d="M2.9 8.8h16.4" />
    <rect x="5.4" y="11.4" width="4.4" height="3.4" rx="1" />
    <path d="M5.5 17.2h6" />
    <path d="M19.2 13.4c-1.5 0-2.5 1-2.5 2.2 0 1.7 2.5 3.8 2.5 3.8s2.5-2.1 2.5-3.8c0-1.2-1-2.2-2.5-2.2z" fill="#C9A227" stroke="none" />
    <circle cx="19.2" cy="15.7" r="0.95" fill="#0A1E4A" stroke="none" />
  </svg>
);

/** Alertas: campana con badajo. */
export const IconAlertas: React.FC<TabIconProps> = ({ className }) => (
  <svg {...baseProps} className={className}>
    <path d="M12 3.6a5.9 5.9 0 0 0-5.9 5.9c0 3.3-1.2 4.8-2.1 5.8-.4.5-.1 1.1.5 1.1h15c.6 0 .9-.6.5-1.1-.9-1-2.1-2.5-2.1-5.8A5.9 5.9 0 0 0 12 3.6z" />
    <path d="M12 16.4v1.8" />
    <circle cx="12" cy="19.3" r="1.35" fill="currentColor" stroke="none" />
  </svg>
);
