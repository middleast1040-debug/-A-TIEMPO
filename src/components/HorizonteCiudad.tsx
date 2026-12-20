import React from 'react';

/** Horizonte de tu ciudad (Jose, 2026-12-20): capas del cerro con el
 * lugar elegido en silueta sobria, sin texto. Plaza de Bolívar lleva
 * la silueta de Bolívar sobre su pedestal, como pidió Jose. */
const Landmark: React.FC<{ id: string }> = ({ id }) => {
  const c = 'cerros-iglesia';
  switch (id) {
    case 'plaza-bolivar': // Estatua de Tenerani (1846), proporcion real
      // 2,10 m x 0,80 m (6,5 cabezas): figura esbelta, no caricatura
      // (Jose, 2026-12-20). Cabeza inclinada a su derecha, capa
      // terciada sobre el hombro izquierdo cayendo tras la pierna,
      // brazo derecho extendido con la espada desenvainada hacia
      // abajo, izquierdo flexionado con el folio de la Constitucion,
      // pierna izquierda adelantada y flexionada, pedestal hexagonal.
      return (<g className={c}>
        {/* Torres de la Catedral Primada */}
        <path d="M144 52 L144 31 L146 31 L146 28 L152 19 L158 28 L158 31 L160 31 L160 52 Z M230 52 L230 31 L232 31 L232 28 L238 19 L244 28 L244 31 L246 31 L246 52 Z"/>
        <path d="M151.4 12.5 h1.2 v2 h1.8 v1.2 h-1.8 v2.6 h-1.2 v-2.6 h-1.8 v-1.2 h1.8 Z M237.4 12.5 h1.2 v2 h1.8 v1.2 h-1.8 v2.6 h-1.2 v-2.6 h-1.8 v-1.2 h1.8 Z"/>
        <rect x="149.8" y="34" width="4.4" height="8" rx="2.2" className="cerros-luz"/>
        <rect x="235.8" y="34" width="4.4" height="8" rx="2.2" className="cerros-luz"/>
        <rect x="142.5" y="50.5" width="19" height="1.8" rx=".9"/>
        <rect x="228.5" y="50.5" width="19" height="1.8" rx=".9"/>
        {/* capa terciada: drape diagonal, borde exterior curvo, punta al tobillo */}
        <path d="M199.7 9.3 Q203.2 10.4 204.6 14.6 Q206.0 21.0 205.4 29.0 Q204.9 37.0 202.4 43.6 Q201.6 38.8 201.0 32.5 Q200.2 24.5 199.7 17.5 Q199.4 13.2 199.7 9.3 Z"/>
        {/* cabeza: pelo corto ondulado, rostro estrecho, cuello firme */}
        <path d="M194.7 0.8 Q197.2 0.8 197.7 2.8 Q198.0 4.7 197.2 6.5 Q196.8 7.6 196.7 9.2 L193.5 9.2 Q193.4 7.7 193.0 6.6 Q192.2 4.8 192.5 2.8 Q192.9 1.0 194.7 0.8 Z"/>
        {/* casaca: charreteras planas, cintura, faldones */}
        <path d="M193.6 9.0 L196.6 9.0 L201.6 10.6 L201.9 12.2 L200.2 12.8 Q199.7 17.0 200.0 21.0 Q200.2 24.2 201.0 27.8 L201.7 30.4 L198.9 29.5 L198.6 31.2 L191.6 31.2 L191.3 29.5 L188.5 30.4 L189.2 27.8 Q190.0 24.2 190.2 21.0 Q190.5 17.0 190.0 12.8 L188.3 12.2 L188.6 10.6 Z"/>
        {/* brazo derecho extendido hacia abajo */}
        <path d="M189.2 11.6 Q186.7 15.3 185.2 20.1 Q184.4 22.9 184.0 25.7 L186.2 26.2 Q186.8 22.5 188.1 19.0 Q189.1 16.1 190.2 13.9 Z"/>
        <path d="M183.1 25.5 Q184.8 25.3 185.3 26.7 Q185.1 28.1 183.8 28.2 Q182.7 27.9 183.1 25.5 Z"/>
        <path d="M181.1 26.3 L186.4 28.1 L186.0 29.2 L180.8 27.5 Z"/>
        <path d="M182.7 28.8 L184.1 29.3 L180.4 44.0 Q179.9 42.6 180.5 41.0 Z"/>
        {/* brazo izquierdo flexionado */}
        <path d="M200.8 11.6 Q202.6 15.1 202.8 18.9 Q202.9 21.7 201.6 23.9 L199.4 22.9 Q200.2 20.1 199.9 17.1 Q199.7 14.7 199.2 13.1 Z"/>
        {/* folio semi-enrollado, papel claro bajo el antebrazo */}
        <g transform="rotate(18 200.2 25.6)"><rect x="199.4" y="22.2" width="1.7" height="7.2" rx=".85" className="cerros-papel"/></g>
        {/* pierna derecha recta, bota */}
        <path d="M191.3 30.8 L194.5 30.8 L194.0 37.0 Q193.9 40.8 194.2 44.5 L196.5 45.4 L196.5 46.6 L189.6 46.6 L189.9 44.7 L190.4 37.2 Q190.7 33.9 191.3 30.8 Z"/>
        {/* pierna izquierda adelantada y flexionada, bota */}
        <path d="M195.4 30.8 L198.8 31.0 L199.7 35.9 L198.4 37.5 L198.7 44.5 L201.5 45.4 L201.5 46.6 L195.5 46.6 L195.7 44.7 L196.2 37.9 L195.4 34.2 Z"/>
        {/* Pedestal hexagonal esbelto con placa */}
        <rect x="183" y="46.6" width="24" height="1.8" rx=".8" className="cerros-pedestal"/>
        <path d="M187 48.4 L203 48.4 L201.4 53.2 L188.6 53.2 Z" className="cerros-pedestal"/>
        <rect x="181" y="53.2" width="28" height="2.4" rx="1" className="cerros-pedestal"/>
        <rect x="191.5" y="49.9" width="7" height="1.6" rx=".8" className="cerros-luz"/>
      </g>);
    case 'capitolio': return (<g className={c}><path d="M160 34 L195 22 L230 34 Z"/><rect x="164" y="36" width="62" height="4"/>{[168,180,192,204,216].map(x=><rect key={x} x={x} y="40" width="5" height="9"/>)}</g>);
    case 'casa-narino': return (<g className={c}><rect x="162" y="36" width="66" height="13"/><path d="M158 36 L195 26 L232 36 Z"/>{[170,184,198,212].map(x=><rect key={x} x={x} y="39" width="4" height="10" className="cerros-luz"/>)}</g>);
    case 'candelaria': return (<g className={c}><path d="M156 49 L156 36 L168 29 L180 36 L180 49 Z M180 49 L180 33 L193 26 L206 33 L206 49 Z M206 49 L206 37 L218 31 L230 37 L230 49 Z"/></g>);
    case 'chorro': return (<g className={c}><rect x="190" y="34" width="10" height="15"/><circle cx="195" cy="30" r="5"/><path d="M172 49 L218 49 L212 42 L178 42 Z"/><path d="M160 49 L160 38 L170 33 L180 38 L180 49 Z M212 49 L212 38 L222 33 L232 38 L232 49 Z"/></g>);
    case 'museo-oro': return (<g className={c}><rect x="166" y="30" width="58" height="19"/><circle cx="195" cy="39" r="7" className="cerros-luz"/></g>);
    case 'museo-nacional': return (<g className={c}><rect x="164" y="34" width="62" height="15"/><rect x="186" y="24" width="18" height="10"/><path d="M184 24 L195 16 L206 24 Z"/></g>);
    case 'teatro-colon': return (<g className={c}><rect x="164" y="32" width="62" height="17"/><path d="M160 32 L195 20 L230 32 Z"/><circle cx="195" cy="40" r="4" className="cerros-luz"/></g>);
    case 'santamaria': return (<g className={c}><path d="M158 49 L158 38 Q195 24 232 38 L232 49 Z"/><path d="M170 49 L170 40 Q195 32 220 40 L220 49 Z" className="cerros-luz"/></g>);
    case 'observatorio': return (<g className={c}><rect x="178" y="36" width="34" height="13"/><path d="M178 36 Q195 18 212 36 Z"/><rect x="200" y="20" width="3" height="14" transform="rotate(35 201 27)"/></g>);
    case 'guadalupe': return (<g className={c}><rect x="191" y="24" width="8" height="22"/><circle cx="195" cy="19" r="4"/><path d="M186 30 L204 30 L202 35 L188 35 Z"/></g>);
    case 'colpatria': return (<g className={c}><path d="M186 49 L189 8 L201 8 L204 49 Z"/><rect x="188" y="18" width="14" height="3" className="cerros-luz"/><rect x="187" y="30" width="16" height="3" className="cerros-luz"/></g>);
    case 'bacata': return (<g className={c}><path d="M178 49 L180 14 L192 14 L194 49 Z M196 49 L198 22 L210 22 L212 49 Z"/></g>);
    case 'planetario': return (<g className={c}><path d="M164 49 Q195 16 226 49 Z"/><circle cx="206" cy="30" r="2.5" className="cerros-luz"/><circle cx="184" cy="36" r="2" className="cerros-luz"/></g>);
    case 'maloka': return (<g className={c}><path d="M172 49 L182 26 L208 26 L218 49 Z"/><rect x="188" y="34" width="14" height="15" className="cerros-luz"/></g>);
    case 'virgilio': return (<g className={c}><path d="M158 49 Q195 28 232 49 L224 49 Q195 36 166 49 Z"/><rect x="190" y="38" width="10" height="11"/></g>);
    case 'jardin': return (<g className={c}>{[168,188,208,224].map((x,i)=>(<g key={x}><rect x={x-1.5} y="38" width="3" height="11"/><circle cx={x} cy={30-(i%2)*5} r={9-(i%2)*2}/></g>))}</g>);
    case 'campin': return (<g className={c}><path d="M156 49 L162 34 Q195 26 228 34 L234 49 Z"/><rect x="188" y="22" width="3" height="12"/><rect x="199" y="22" width="3" height="12"/><circle cx="195" cy="42" r="3" className="cerros-luz"/></g>);
    case 'cable': return (<g className={c}><path d="M150 18 Q195 30 240 14" fill="none" strokeWidth="2.5" className="cerros-filo"/><rect x="182" y="24" width="24" height="16" rx="4"/><rect x="187" y="28" width="14" height="7" rx="2" className="cerros-luz"/><rect x="192" y="18" width="4" height="7"/></g>);
    default: // monserrate
      return (<g className={c}><path d="M189 29 L189 16 L196 10 L203 16 L203 29 Z"/><rect x="194.6" y="3" width="2.8" height="8" rx="1"/><circle cx="196" cy="22" r="2.1" className="cerros-luz"/></g>);
  }
};

export const HorizonteCiudad: React.FC<{ id: string; mini?: boolean }> = ({ id, mini }) => (
  <div className={mini ? 'horizonte-mini' : 'cerros-monserrate'} aria-hidden="true">
    <svg viewBox="0 0 390 56" preserveAspectRatio="xMidYMax meet" focusable="false">
      <circle className="cerros-astro" cx="336" cy="11" r="8" />
      <path className="cerros-capa cerros-c3" d="M0 56 L46 32 L92 44 L140 20 L188 38 L236 16 L286 36 L332 24 L390 42 L390 56 Z" />
      <path className="cerros-capa cerros-c2" d="M0 56 L58 36 L112 47 L168 27 L224 44 L282 30 L390 50 L390 56 Z" />
      {/* En la Plaza la capa frontal va baja y plana: la estatua se
          lee contra el cielo, no fundida con el cerro oscuro. */}
      <path className="cerros-capa cerros-c1" d={id === 'plaza-bolivar'
        ? 'M0 56 L90 45 L170 52 L262 49 L390 56 Z'
        : 'M0 56 L76 40 L140 50 L196 29 L262 47 L390 56 Z'} />
      {id !== 'plaza-bolivar' && <path className="cerros-filo" d="M162 42 L196 29" />}
      <Landmark id={id} />
    </svg>
  </div>
);
export default HorizonteCiudad;
