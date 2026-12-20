import React, { useId } from 'react';

/**
 * Logo D' UNA — identidad aprobada AZUL (muestra-d-una-azul-2).
 *
 * D de solapa: cada letra vive en una celda física (dos mitades
 * planas, carácter partido por la bisagra, SIN remaches — los
 * puntos tapaban las letras). MATE (2026-11-23): sin degradados,
 * sin velos ni brillos; la solapa se reconoce por su forma y su
 * línea fina oscura de bisagra. Día: solapas blancas con letras en
 * azul #071733; noche: solapas azul #071733 con letras
 * blancas; héroe/general: solapas blancas con letras #071733.
 * SIN fondo en ninguna parte; día y noche del mismo tamaño
 * (header 76 px). Apóstrofo = pin amarillo #FFC400, PEGADO a la D
 * (4 px después de la celda D), antes del espacio: se lee
 * D' ␣UNA. Solo Quicksand 700 en todo.
 *
 * Geometría (corrección de nombre 2026-11-22): viewBox 0 0 370 120,
 * celdas x=[8,132,204,276], y=22, w=64, h=76, letra 56 px. Hueco D–U
 * de 60 (pin de 22 pegado a la D + espacio claro de 34) frente a 8
 * entre U–N y N–A: el espacio se lee claro, el pin es el apóstrofo.
 * Azul noche/logo (opción 2, 2026-11-23): #071733 — solapas
 * nocturnas #071733 con letras blancas; letras diurnas #071733
 * sobre solapas blancas. */

export interface LogoProps {
  /** Clase Tailwind de tamaño (p. ej. "text-2xl"). Se conserva por compatibilidad; el logo mide 76 px de alto en el encabezado. */
  className?: string;
  /** Alias de className, usado por algunos componentes antiguos. */
  sizeClass?: string;
  /** 'sm' | 'md' | 'lg' — atajo de tamaño si no se pasa className. */
  size?: 'sm' | 'md' | 'lg';
  /** Compatibilidad: antes mostraba texto junto a una imagen; hoy se ignora. */
  showText?: boolean;
  /** Compatibilidad: props antiguas, hoy no hacen nada. */
  flat?: boolean;
  /** Compatibilidad: props antiguas, hoy no hacen nada. */
  glow?: boolean;
  /** true = animación de trazado del splash (letras escribiéndose). */
  trace?: boolean;
  /** Variante explícita; por defecto 'auto' (clara de día, oscura de noche, por CSS). */
  variant?: 'light' | 'dark' | 'auto';
}

const SIZE_CLASSES: Record<NonNullable<LogoProps['size']>, string> = {
  sm: 'text-xl',
  md: 'text-2xl',
  lg: 'text-4xl',
};

type FlapPalette = {
  t0: string; tm?: string; tmo?: string; t1: string;
  b0: string; bm?: string; bmo?: string; b1: string;
  ink: string; hinge: string; edge: string; shade: string;
  cellStroke?: string; cellStrokeW?: number;
};

/* Día (muestra azul-2): solapas blancas PLANAS + letras en azul
   #071733 (el mismo azul del logo, opción 2, 2026-11-23).
   MATE (2026-11-23): sin degradado — las dos mitades son el mismo
   blanco #FFFFFF; sin velos ni brillos. SIN BORDES (2026-11-23):
   sin cellStroke — la celda se lee solo por la bisagra y el gap;
   el contorno gris #E2E8F0 tapaba el blanco plano. La noche
   tampoco lleva borde blanco (Jose, 2026-12-20). */
const LIGHT_PAL: FlapPalette = {
  t0: '#FFFFFF', t1: '#FFFFFF',
  b0: '#FFFFFF', b1: '#FFFFFF',
  ink: '#071733', hinge: 'rgba(10,30,74,.30)', edge: 'rgba(255,255,255,.9)',
  shade: 'rgba(10, 30, 74,.16)',
};

/* Noche (Jose, 2026-12-20, insistido): SIN borde de ningún color
   —ni blanco ni azul— igual que el diurno, que no lleva contorno.
   Solapa azul #0A1B38 plana, letras blancas, bisagra negra fina y
   LA MISMA sombra suave del diurno (mismo desplazamiento y
   difuminado), solo más oscura para leerse sobre el azul noche,
   como la sombra del logo en el screen de inicio. */
const DARK_PAL: FlapPalette = {
  t0: '#0A1B38', t1: '#0A1B38',
  b0: '#0A1B38', b1: '#0A1B38',
  ink: '#FFFFFF', hinge: 'rgba(0,0,0,0.5)', edge: 'rgba(255,255,255,.08)',
  shade: 'rgba(0,0,0,.45)',
};

const PIN_PATH =
  'M87 24 C80 24 76 30 76 35.5 C76 43 87 56 87 56 C87 56 98 43 98 35.5 C98 30 94 24 87 24 Z';

/** Una celda de solapa con su letra, como en la muestra (flapCellSVG). */
function FlapCell({
  uid, i, x, y, w, h, ch, dark, pal,
}: {
  uid: string; i: number; x: number; y: number; w: number; h: number;
  ch: string; dark: boolean; pal: FlapPalette;
}) {
  const hy = y + h / 2;
  const cx = x + w / 2;
  const fs = Math.round(h * 0.74);
  const tY = Math.round(y + h * 0.755);
  return (
    <g>
      <clipPath id={`${uid}t${i}`}>
        <rect x={x} y={y} width={w} height={h / 2} />
      </clipPath>
      <clipPath id={`${uid}b${i}`}>
        <rect x={x} y={hy} width={w} height={h / 2} />
      </clipPath>
      {/* Misma sombra suave día y noche (Jose, 2026-12-20): mismo
          desplazamiento, radio y difuminado; de noche más oscura para
          que se lea sobre el fondo azul oscuro. */}
      <rect x={x + 1} y={y + 4} width={w} height={h} rx={11}
        fill={dark ? 'rgba(0,0,0,.45)' : 'rgba(10, 30, 74,.18)'} filter={`url(#${uid}ps)`} />
      {/* MATE: solapa plana — relleno sólido, sin degradado ni velos.
          La sombra suave trasera es solo profundidad, no brillo. */}
      <path
        d={`M${x} ${y + 8} a8 8 0 0 1 8-8 h${w - 16} a8 8 0 0 1 8 8 v${h / 2 - 8} h-${w} Z`}
        fill={pal.t0}
      />
      <path
        d={`M${x} ${hy} h${w} v${h / 2 - 8} a8 8 0 0 1 -8 8 h-${w - 16} a8 8 0 0 1 -8-8 Z`}
        fill={pal.b0}
      />
      {/* Borde de la celda como en el inicio: azul #1E3570, nunca
          blanco; un solo contorno redondeado, sin línea en la bisagra. */}
      {pal.cellStroke && (
        <rect x={x} y={y} width={w} height={h} rx={8} fill="none"
          stroke={pal.cellStroke} strokeWidth={pal.cellStrokeW ?? 1.6} />
      )}
      <g clipPath={`url(#${uid}t${i})`}>
        <text x={cx} y={tY} fontFamily="Quicksand" fontWeight={700} fontSize={fs} fill={pal.ink} textAnchor="middle">{ch}</text>
      </g>
      <g clipPath={`url(#${uid}b${i})`}>
        <text x={cx} y={tY} fontFamily="Quicksand" fontWeight={700} fontSize={fs} fill={pal.ink} textAnchor="middle">{ch}</text>
      </g>
      {/* Bisagra: solo la línea fina, día y noche igual, sin línea
          de luz blanca debajo (Jose, 2026-12-20). */}
      <rect x={x} y={hy - 1.3} width={w} height={2.6} fill={pal.hinge} />
    </g>
  );
}

/** SVG del logo D' UNA en una variante (light = día, dark = noche). */
export const DunaLogoSvg: React.FC<{ variant: 'light' | 'dark'; uid: string }> = ({ variant, uid }) => {
  const dark = variant === 'dark';
  const pal = dark ? DARK_PAL : LIGHT_PAL;
  const letters = ['D', 'U', 'N', 'A'];
  const xs = [8, 132, 204, 276];
  const cy = 22, cw = 64, chh = 76;
  return (
    <svg viewBox="0 0 370 120" role="img" aria-label="Logo D' UNA en celdas de tablero de solapas, sin fondo, con un pin amarillo como apóstrofo">
      <defs>
        <filter id={`${uid}ps`} x="-20%" y="-30%" width="140%" height="160%">
          <feGaussianBlur stdDeviation={4} />
        </filter>
      </defs>
      {letters.map((ch, i) => (
        <FlapCell key={ch} uid={uid} i={i} x={xs[i]} y={cy} w={cw} h={chh} ch={ch} dark={dark} pal={pal} />
      ))}
      {/* Apóstrofo = pin amarillo, pegado a la D (x 76–98, justo después
          de la celda D) y antes del espacio claro hasta la U (x 132). */}
      <path d={PIN_PATH} fill="#FFC400" />
      <circle cx={87} cy={35.5} r={4.5} fill={dark ? '#050F2A' : '#071733'} />
    </svg>
  );
};

/**
 * Wordmark D' UNA. Por defecto 'auto': renderiza las dos variantes y el
 * CSS muestra la clara de día y la oscura de noche (mismo tamaño).
 */
export const DunaWordmark: React.FC<{ className?: string; trace?: boolean; variant?: 'light' | 'dark' | 'auto' }> = ({
  className,
  trace = false,
  variant = 'auto',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <span
      className={`duna-wordmark ${trace ? 'duna-splash-trace' : ''} ${className ?? ''}`}
      role="img"
      aria-label="D' UNA"
    >
      {variant === 'auto' ? (
        <>
          <span className="duna-logo-light" aria-hidden={variant === 'auto' ? undefined : true}>
            <DunaLogoSvg variant="light" uid={`${uid}l`} />
          </span>
          <span className="duna-logo-dark" aria-hidden>
            <DunaLogoSvg variant="dark" uid={`${uid}d`} />
          </span>
        </>
      ) : (
        <DunaLogoSvg variant={variant} uid={`${uid}s`} />
      )}
    </span>
  );
};

export const Logo: React.FC<LogoProps> = ({
  className,
  sizeClass,
  size = 'md',
  showText: _showText = false,
  flat: _flat = false,
  glow: _glow = false,
  trace = false,
  variant = 'auto',
}) => {
  const textClass = sizeClass ?? className ?? SIZE_CLASSES[size];
  return <DunaWordmark className={textClass} trace={trace} variant={variant} />;
};

/** Nombre usado por el Header. */
export const DunaLogo = Logo;

/** Alias de compatibilidad (lo usa HomeScreenWidgetModal). */
export const ATiempoEmblem = Logo;

/**
 * Icono de la app (muestra azul-2): TODO azul #071733 — el icono entero
 * es UNA sola solapa con su línea de bisagra, D grande blanca y pin
 * amarillo como apóstrofo en la esquina superior derecha, todo dentro
 * del margen. viewBox 0 0 120 120. MATE (2026-11-23): PLANO — sin
 * degradados, sin velos, sin brillos; solo la línea fina de bisagra.
 */
export const DunaAppIcon: React.FC<{ className?: string }> = ({ className }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  /* Icono: TODO #071733 exacto (opción 2, 2026-11-23); D blanca plana. */
  const pal: FlapPalette = {
    t0: '#071733', t1: '#071733',
    b0: '#071733', b1: '#071733',
    // Bisagra NEGRA (Jose, 2026-11-29: el icono sí parecía una
    // solapa con la raya NEGRA, no gris — la raya blanca al 55%
    // no era así; restaurada a #050F2A, como el original).
    ink: '#FFFFFF', hinge: '#050F2A', edge: 'rgba(255,255,255,.35)',
    shade: 'rgba(0,0,0,.4)',
    cellStroke: 'rgba(255,255,255,.35)', cellStrokeW: 0.9,
  };
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label="Icono de D' UNA: la D en solapa con el pin amarillo" className={className}>
      <rect x="2" y="2" width="116" height="116" rx="27" fill="#071733" />
      {/* Celda D grande: fs 0.88 × 96 ≈ 84 px, bisagra 3.4, sin remaches. */}
      <FlapCellLarge uid={uid} pal={pal} />
      <path d="M99 11 C93.5 11 91 15.5 91 20 C91 26.5 99 34 99 34 C99 34 107 26.5 107 20 C107 15.5 104.5 11 99 11 Z" fill="#FFC400" />
      <circle cx={99} cy={20} r={3.6} fill="#071733" />
    </svg>
  );
};

/** Celda de la D del icono (x=1, y=12, w=118, h=96, letra 84 px).
 * MATE: rellenos planos #071733, D blanca sólida, SOLO la línea
 * fina oscura de bisagra — sin velos ni degradados. */
function FlapCellLarge({ uid, pal }: { uid: string; pal: FlapPalette }) {
  const x = 1, y = 12, w = 118, h = 96;
  const hy = y + h / 2;
  const cx = x + w / 2;
  const fs = Math.round(h * 0.88);
  const tY = Math.round(y + h * 0.755);
  return (
    <g>
      <clipPath id={`${uid}t0`}><rect x={x} y={y} width={w} height={h / 2} /></clipPath>
      <clipPath id={`${uid}b0`}><rect x={x} y={hy} width={w} height={h / 2} /></clipPath>
      <path d={`M${x} ${y + 8} a8 8 0 0 1 8-8 h${w - 16} a8 8 0 0 1 8 8 v${h / 2 - 8} h-${w} Z`} fill={pal.t0} />
      <path d={`M${x} ${hy} h${w} v${h / 2 - 8} a8 8 0 0 1 -8 8 h-${w - 16} a8 8 0 0 1 -8-8 Z`} fill={pal.b0} />
      <g clipPath={`url(#${uid}t0)`}>
        <text x={cx} y={tY} fontFamily="Quicksand" fontWeight={700} fontSize={fs} fill={pal.ink} textAnchor="middle">D</text>
      </g>
      <g clipPath={`url(#${uid}b0)`}>
        <text x={cx} y={tY} fontFamily="Quicksand" fontWeight={700} fontSize={fs} fill={pal.ink} textAnchor="middle">D</text>
      </g>
      <rect x={x} y={hy - 1.7} width={w} height={3.4} fill={pal.hinge} />
    </g>
  );
}

export default Logo;
