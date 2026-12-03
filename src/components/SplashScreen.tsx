import React, { useEffect, useRef } from 'react';

/**
 * Pantalla inicial de carga de D' UNA — identidad aprobada AZUL (muestra-d-una-azul-2),
 * ritmo y visibilidad ajustados a pedido de Jose (2026-11-22).
 *
 * 4 solapas físicas 64×88. Concepto de Jose: la primera casilla
 * lleva la D FIJA desde el principio (nunca se mueve) y las otras
 * tres forman palabras COMPLETAS, una tras otra, con sentido:
 * BOG → BUC → CAL → MED → BAR → CTG → BUS → COL → UNA. Las tres
 * letras cambian JUNTAS con un giro de solapa suave y elegante
 * (~600 ms por palabra, giro ~260 ms, para que cada palabra se lea
 * con calma). Al final queda UNA y, con la D fija, se forma
 * D' UNA: EN ESE MISMO INSTANTE aparecen el pin amarillo (22×32,
 * mismo tamaño de siempre, PEGADO a la D —5 px después de la celda
 * D— y con el espacio claro antes de la U, con sombra suave para
 * que se lea como apóstrofo) y el eslogan
 * "Muévete, sin complicaciones" (Quicksand 700, 20 px).
 * El momento final se ve con calma ~1,5 s antes del fundido.
 * Total ~7,2 s. Fondo TODO azul marino, en día y en noche.
 * Mismo diseño que el logo de la app, a lo grande.
 * Pulido 2026-11-22 (nivel Maas): el giro usa SOLO transform
 * (GPU, 60 fps) — la sombra del giro la da el .flipshade por
 * opacidad, sin filter que repinte; la línea amarilla es UN solo
 * llenado lineal con scaleX (sin pasos por palabra), no con width
 * (sin layout).
 */

interface SplashScreenProps {
  /** true = modo nocturno; false = diurno (el color lo decide el CSS). */
  isDark: boolean;
  /** true durante el fundido de salida antes de desmontarse. */
  leaving?: boolean;
}

const WORDS = ['BOG', 'BUC', 'CAL', 'MED', 'BAR', 'CTG', 'BUS', 'COL'];
const FINAL_WORD = 'UNA';
/** ~600 ms por palabra: cada palabra se lee con calma. */
const STEP_MS = 600;
/** Giro de solapa ~260 ms, suave y elegante. */
const FLIP_MS = 260;
const START_MS = 150;
/** El pin y el eslogan aparecen EXACTAMENTE cuando queda UNA,
 * sin retraso: el pin debe verse durante TODO el momento final. */
const PIN_MS = START_MS + WORDS.length * STEP_MS;

const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Una solapa del tablero del splash (58×80, letra 44 px).
 * `initial` pinta la letra desde el primer fotograma, sin giro:
 * es como queda la D fija en la primera casilla. */
function BootFlap({ id, initial = '' }: { id: string; initial?: string }) {
  return (
    <div className="flap" id={id} data-ch={initial} aria-hidden="true">
      <div className="fh fh-top"><span className="fg">{initial}</span></div>
      <div className="fh fh-bot"><span className="fg">{initial}</span></div>
      <div className="leaf leaf-top"><span className="fg" /></div>
      <div className="leaf leaf-bot"><span className="fg" /></div>
      <span className="flipshade" />
      <span className="hinge" />
    </div>
  );
}

/** Giro de solapa de una celda del splash (porta setBootCell). */
function setBootCell(el: HTMLElement | null, ch: string) {
  if (!el) return;
  const cur = el.getAttribute('data-ch') ?? '';
  if (cur === ch) return;
  el.setAttribute('data-ch', ch);
  const topG = el.querySelector('.fh-top .fg') as HTMLElement | null;
  const botG = el.querySelector('.fh-bot .fg') as HTMLElement | null;
  if (!topG || !botG) return;
  if (REDUCED_MOTION) {
    topG.textContent = ch;
    botG.textContent = ch;
    return;
  }
  const lt = el.querySelector('.leaf-top') as HTMLElement | null;
  const lb = el.querySelector('.leaf-bot') as HTMLElement | null;
  const shade = el.querySelector('.flipshade') as HTMLElement | null;
  if (!lt || !lb) return;
  const ltG = lt.querySelector('.fg') as HTMLElement | null;
  const lbG = lb.querySelector('.fg') as HTMLElement | null;
  if (!ltG || !lbG) return;
  ltG.textContent = cur;
  lbG.textContent = ch;
  topG.textContent = ch;
  lt.style.visibility = 'visible';
  lb.style.visibility = 'visible';
  const a1 = lt.animate(
    [
      { transform: 'rotateX(0deg)' },
      { transform: 'rotateX(-92deg)' },
    ],
    { duration: FLIP_MS / 2, easing: 'cubic-bezier(.45,.05,.8,.35)', fill: 'forwards' },
  );
  const a2 = lb.animate(
    [
      { transform: 'rotateX(92deg)' },
      { transform: 'rotateX(-4deg)', offset: 0.8 },
      { transform: 'rotateX(0deg)' },
    ],
    { duration: FLIP_MS / 2, delay: FLIP_MS / 2 - 5, easing: 'cubic-bezier(.25,.6,.35,1)', fill: 'forwards' },
  );
  if (shade) {
    shade.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }],
      { duration: FLIP_MS, easing: 'ease-in-out', fill: 'forwards' },
    );
  }
  a2.onfinish = () => {
    botG.textContent = ch;
    lt.style.visibility = 'hidden';
    lb.style.visibility = 'hidden';
    a1.cancel();
    a2.cancel();
  };
}

/** Pone una letra en una celda del splash sin animación (la D fija). */
function setBootCellInstant(el: HTMLElement | null, ch: string) {
  if (!el) return;
  el.setAttribute('data-ch', ch);
  const topG = el.querySelector('.fh-top .fg') as HTMLElement | null;
  const botG = el.querySelector('.fh-bot .fg') as HTMLElement | null;
  if (topG) topG.textContent = ch;
  if (botG) botG.textContent = ch;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ isDark, leaving = false }) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const sloganRef = useRef<HTMLParagraphElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cells = [0, 1, 2, 3].map((i) =>
      boardRef.current?.querySelector<HTMLElement>(`#bf-${i}`) ?? null,
    );
    if (!cells[0]) return undefined;
    // La D queda FIJA en la primera casilla desde el principio:
    // pintada en el DOM y reforzada aquí sin giro; nunca se toca más.
    setBootCellInstant(cells[0], 'D');
    // Palabras completas en las otras tres casillas: las tres letras
    // cambian JUNTAS en cada paso, con el giro de solapa suave.
    WORDS.forEach((w, wi) => {
      timers.push(
        setTimeout(() => {
          for (let i = 1; i <= 3; i++) setBootCell(cells[i], w.charAt(i - 1));
        }, START_MS + wi * STEP_MS),
      );
    });
    // De último, UNA: con la D fija se forma D' UNA.
    timers.push(
      setTimeout(() => {
        for (let i = 1; i <= 3; i++) setBootCell(cells[i], FINAL_WORD.charAt(i - 1));
      }, START_MS + WORDS.length * STEP_MS),
    );
    // Pin y eslogan EXACTAMENTE cuando queda UNA, sin retraso.
    timers.push(
      setTimeout(() => {
        pinRef.current?.classList.add('show');
        sloganRef.current?.classList.add('show');
        dotsRef.current?.classList.add('fade');
      }, PIN_MS),
    );
    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  return (
    <div
      role="status"
      aria-label="Cargando D' UNA"
      className={`boot-splash ${isDark ? 'boot-splash-dark' : ''} ${leaving ? 'gone' : ''}`}
    >
      <div className="boot-board" ref={boardRef}>
        <BootFlap id="bf-0" initial="D" />
        <BootFlap id="bf-1" />
        <BootFlap id="bf-2" />
        <BootFlap id="bf-3" />
        <div className="boot-pin" id="boot-pin" ref={pinRef} aria-hidden="true">
          <svg viewBox="0 0 22 32" width="22" height="32">
            <path d="M11 0 C4 0 0 6 0 11.5 C0 19 11 32 11 32 C11 32 22 19 22 11.5 C22 6 18 0 11 0 Z" fill="#FFC400" />
            <circle cx="11" cy="11.5" r="4.5" fill="#071733" />
          </svg>
        </div>
      </div>

      {/* Línea amarilla muy sutil bajo el tablero: UN solo llenado
          lineal y suave (CSS: bootfill) que se completa justo cuando
          queda UNA (scaleX: solo transform, GPU). */}
      <div className="boot-progress" aria-hidden="true">
        <i />
      </div>

      <p className="boot-slogan" id="boot-slogan" ref={sloganRef}>
        Muévete, sin complicaciones
      </p>

      <div className="splash-dots" id="boot-dots" ref={dotsRef} aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
};

export default SplashScreen;
