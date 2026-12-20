import React from 'react';

/** Cerros Orientales + Monserrate (Jose, 2026-12-20): firma Solapa
 *  Viva de la muestra aprobada. Capas sobrias en nuestros azules,
 *  iglesia en el pico, filo dorado mate, sin texto. */
export const CerrosMonserrate: React.FC = () => (
  <div className="cerros-monserrate" aria-hidden="true">
    <svg viewBox="0 0 390 56" preserveAspectRatio="xMidYMax meet" focusable="false">
      <circle className="cerros-astro" cx="336" cy="11" r="8" />
      <path className="cerros-capa cerros-c3" d="M0 56 L46 32 L92 44 L140 20 L188 38 L236 16 L286 36 L332 24 L390 42 L390 56 Z" />
      <path className="cerros-capa cerros-c2" d="M0 56 L58 36 L112 47 L168 27 L224 44 L282 30 L390 50 L390 56 Z" />
      <path className="cerros-capa cerros-c1" d="M0 56 L76 40 L140 50 L196 29 L262 47 L390 56 Z" />
      <path className="cerros-filo" d="M162 42 L196 29" />
      <g className="cerros-iglesia">
        <path d="M189 29 L189 16 L196 10 L203 16 L203 29 Z" />
        <rect x="194.6" y="3" width="2.8" height="8" rx="1" />
        <circle cx="196" cy="22" r="2.1" className="cerros-luz" />
      </g>
    </svg>
  </div>
);
export default CerrosMonserrate;
