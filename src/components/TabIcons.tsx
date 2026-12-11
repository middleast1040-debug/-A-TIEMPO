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
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

/** Rutas: ruta sinuosa que nace en un punto y termina en un pin de ubicación. */
export const IconRutas: React.FC<TabIconProps> = ({ className }) => (
  <svg {...baseProps} className={className}>
    <path d="M17.5 3.4a3.6 3.6 0 0 1 3.6 3.6c0 2.6-3.6 5.5-3.6 5.5S13.9 9.6 13.9 7a3.6 3.6 0 0 1 3.6-3.6z" />
    <circle cx="17.5" cy="7" r="1.15" fill="currentColor" stroke="none" />
    <path d="M6.4 19.4C7.3 14.9 10.6 15.3 12.5 13.7 14.3 12.2 15.7 13.2 17.5 12.5" />
    <circle cx="4.9" cy="19.6" r="1.55" fill="currentColor" stroke="none" />
  </svg>
);

/** Ciudades: skyline de tres edificios con ventanas, sobre una línea de suelo. */
export const IconCiudades: React.FC<TabIconProps> = ({ className }) => (
  <svg {...baseProps} className={className}>
    <path d="M2.8 20.2h18.4" />
    <path d="M4 20.2v-7a.8.8 0 0 1 .8-.8h2.9a.8.8 0 0 1 .8.8v7" />
    <path d="M9.7 20.2V7.2a.8.8 0 0 1 .8-.8h3a.8.8 0 0 1 .8.8v13" />
    <path d="M15.5 20.2v-9a.8.8 0 0 1 .8-.8h2.9a.8.8 0 0 1 .8.8v9" />
    <g fill="currentColor" stroke="none">
      <circle cx="6.25" cy="15.2" r="0.75" />
      <circle cx="6.25" cy="17.8" r="0.75" />
      <circle cx="10.9" cy="9.5" r="0.75" />
      <circle cx="13.1" cy="9.5" r="0.75" />
      <circle cx="10.9" cy="12.3" r="0.75" />
      <circle cx="13.1" cy="12.3" r="0.75" />
      <circle cx="10.9" cy="15.1" r="0.75" />
      <circle cx="13.1" cy="15.1" r="0.75" />
      <circle cx="17.75" cy="13.6" r="0.75" />
      <circle cx="17.75" cy="16.2" r="0.75" />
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

/** Mi Tarjeta: tarjeta con chip y línea de número. */
export const IconTarjeta: React.FC<TabIconProps> = ({ className }) => (
  <svg {...baseProps} className={className}>
    <rect x="2.6" y="6.2" width="18.8" height="12.6" rx="2.6" />
    <rect x="5.3" y="9.5" width="4" height="3" rx="0.8" />
    <path d="M7.3 9.5v3" />
    <path d="M5.4 15.9h7.2" />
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
