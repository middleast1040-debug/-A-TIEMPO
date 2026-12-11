import React, { useEffect, useRef } from 'react';

/**
 * Pantalla inicial de D' UNA — diseño aprobado por Jose
 * (2026-12-04, con su corrección del mismo día).
 *
 * La palabra se va formando poco a poco, como estaba: la D queda
 * FIJA desde el principio y las otras tres casillas forman las
 * ciudades una tras otra (BOG → BUC → MED → CAL → CTG → BUS → COL) hasta
 * quedar UNA, formando D' UNA. Solapas grandes (72×100, letra
 * 58 px) para que se vea bien. Al quedar D' UNA aparece el pin
 * amarillo (apóstrofo pegado a la D) y el eslogan: "Muévete, sin"
 * queda ESTABLE y la última palabra cambia como una solapa:
 * cuenta → anuncios → complicaciones. Al terminar de cargarse
 * todo, el inicio se detiene ~7 s en quietud total para poder
 * leerlo (Jose 2026-12-08; la pausa vive en los timers de
 * App.tsx: fundido a los 16,4 s) y luego entra a la app.
 *
 * Movimiento natural a 60 fps: solo transform y opacity (GPU),
 * la hoja superior cae acelerando como por gravedad y la inferior
 * aterriza con un leve asentamiento; las letras de cada palabra
 * giran escalonadas 50 ms. La línea amarilla es UN solo llenado
 * lineal que se completa justo cuando aterriza "complicaciones".
 * Fondo TODO azul marino, en día y en noche. Total ~16,4 s
 * (incluye la pausa final de lectura de ~7 s).
 */

interface SplashScreenProps {
  /** true = modo nocturno; false = diurno (el color lo decide el CSS). */
  isDark: boolean;
  /** true durante el fundido de salida antes de desmontarse. */
  leaving?: boolean;
}

/** Ciudades que se forman poco a poco y al final UNA, en el orden
 * de Jose (2026-12-04, Cartagena añadida 2026-12-08):
 * BOG, BUC, MED, CAL, CTG, BUS, COL, UNA. Sin mencionar
 * ninguna ciudad en el inicio (Jose 2026-12-08): solo las
 * solapas formándose y el eslogan. */
const WORDS = ['BOG', 'BUC', 'MED', 'CAL', 'CTG', 'BUS', 'COL'];
const FINAL_WORD = 'UNA';
const WORD_START_MS = 200;
/** Cada ciudad dura en pantalla para que se lea con calma. */
const WORD_STEP_MS = 950;
/** Las letras de cada palabra giran escalonadas, formándose. */
const LETTER_STAGGER_MS = 30;
/** Giro de solapa completo (caída + aterrizaje), natural y calmado. */
const FLIP_MS = 420;
/** Pin + eslogan cuando queda D' UNA (200 + 7×950 + 60 + 420 ≈ 7330). */
const PIN_MS = 7400;
/** La última palabra del eslogan cambia como solapa. */
const SLOGAN_WORDS = ['cuenta', 'anuncios', 'complicaciones'];
const WORD_FLIP_MS = [8200, 8950];

const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Una solapa del tablero del splash.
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

/** Giro de solapa de una celda del splash.
 * La hoja superior cae acelerando (gravedad) y la inferior
 * aterriza con un leve asentamiento: movimiento natural, solo
 * transform (GPU, 60 fps). */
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
    { duration: FLIP_MS / 2, easing: 'cubic-bezier(.55,.06,.85,.36)', fill: 'forwards' },
  );
  const a2 = lb.animate(
    [
      { transform: 'rotateX(92deg)' },
      { transform: 'rotateX(-3deg)', offset: 0.78 },
      { transform: 'rotateX(0deg)' },
    ],
    { duration: FLIP_MS / 2, delay: FLIP_MS / 2 - 8, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' },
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

/** Cambia la última palabra del eslogan con giro de solapa:
 * la palabra actual gira hacia abajo y sale, la nueva entra
 * girando desde arriba y se asienta. Solo transform/opacity. */
function flipSloganWord(slot: HTMLElement | null, nextIndex: number) {
  if (!slot) return;
  const words = Array.from(slot.querySelectorAll<HTMLElement>('.slogan-word'));
  const current = words.find((w) => w.classList.contains('on'));
  const next = words[nextIndex];
  if (!next || current === next) return;
  if (REDUCED_MOTION || !current) {
    current?.classList.remove('on');
    next.classList.add('on');
    return;
  }
  const out = current.animate(
    [
      { transform: 'rotateX(0deg)', opacity: 1 },
      { transform: 'rotateX(88deg)', opacity: 0.15 },
    ],
    { duration: 200, easing: 'cubic-bezier(.55,.06,.85,.36)', fill: 'forwards' },
  );
  out.onfinish = () => {
    current.classList.remove('on');
    out.cancel();
    next.classList.add('on');
    next.animate(
      [
        { transform: 'rotateX(-88deg)', opacity: 0.15 },
        { transform: 'rotateX(4deg)', opacity: 1, offset: 0.8 },
        { transform: 'rotateX(0deg)', opacity: 1 },
      ],
      { duration: 280, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' },
    );
  };
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ leaving = false }) => {
  // Inicio SIEMPRE nocturno (Jose, 2026-12-10), día y noche.
  const boardRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const sloganRef = useRef<HTMLParagraphElement>(null);
  const wordSlotRef = useRef<HTMLSpanElement>(null);
  const subRef = useRef<HTMLParagraphElement>(null);
  const footRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cells = [0, 1, 2, 3].map((i) =>
      boardRef.current?.querySelector<HTMLElement>(`#bf-${i}`) ?? null,
    );
    if (!cells[0]) return undefined;
    // La D queda FIJA en la primera casilla desde el principio:
    // pintada en el DOM y reforzada aquí sin giro; nunca se toca más.
    setBootCellInstant(cells[0], 'D');
    if (REDUCED_MOTION) {
      // Sin movimiento: el estado final de una vez.
      for (let i = 1; i <= 3; i++) setBootCellInstant(cells[i], FINAL_WORD.charAt(i - 1));
      pinRef.current?.classList.add('show');
      sloganRef.current?.classList.add('show');
      subRef.current?.classList.add('show');
      footRef.current?.classList.add('show');
      flipSloganWord(wordSlotRef.current, SLOGAN_WORDS.length - 1);
      return undefined;
    }
    // Las palabras se van formando poco a poco y de último UNA:
    // con la D fija se forma D' UNA. Sin nombres de ciudad.
    [...WORDS, FINAL_WORD].forEach((w, wi) => {
      for (let i = 1; i <= 3; i++) {
        timers.push(
          setTimeout(
            () => setBootCell(cells[i], w.charAt(i - 1)),
            WORD_START_MS + wi * WORD_STEP_MS + (i - 1) * LETTER_STAGGER_MS,
          ),
        );
      }
    });
    // Pin y eslogan ("Muévete, sin cuenta") al quedar D' UNA.
    timers.push(
      setTimeout(() => {
        pinRef.current?.classList.add('show');
        sloganRef.current?.classList.add('show');
        subRef.current?.classList.add('show');
        footRef.current?.classList.add('show');
      }, PIN_MS),
    );
    // La última palabra cambia como solapa y queda en
    // "complicaciones": "Muévete, sin complicaciones".
    WORD_FLIP_MS.forEach((ms, i) => {
      timers.push(setTimeout(() => flipSloganWord(wordSlotRef.current, i + 1), ms));
    });
    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  return (
    <div
      role="status"
      aria-label="Cargando D' UNA"
      className={`boot-splash boot-splash-dark ${leaving ? 'gone' : ''}`}
    >
      <div className="boot-board" ref={boardRef}>
        <BootFlap id="bf-0" initial="D" />
        <BootFlap id="bf-1" />
        <BootFlap id="bf-2" />
        <BootFlap id="bf-3" />
        <div className="boot-pin" id="boot-pin" ref={pinRef} aria-hidden="true">
          <svg viewBox="0 0 22 32" width="24" height="35">
            <path d="M11 0 C4 0 0 6 0 11.5 C0 19 11 32 11 32 C11 32 22 19 22 11.5 C22 6 18 0 11 0 Z" fill="#DFAF0A" />
            <circle cx="11" cy="11.5" r="4.5" fill="#071733" />
          </svg>
        </div>
      </div>

      {/* Línea amarilla bajo el tablero: UN solo llenado lineal
          (CSS: bootfill) que se completa cuando aterriza
          "complicaciones" (scaleX: solo transform, GPU). */}
      <div className="boot-progress" aria-hidden="true">
        <i />
      </div>

      {/* Solo el eslogan bajo la línea: ninguna ciudad se menciona
          en el inicio (Jose 2026-12-08). */}
      <div className="boot-caption">
        <p
          className="boot-slogan"
          id="boot-slogan"
          ref={sloganRef}
          aria-label="Muévete, sin complicaciones"
        >
          <span className="slogan-fixed" aria-hidden="true">Muévete, sin</span>
          <span className="slogan-word-slot" ref={wordSlotRef} aria-hidden="true">
            {SLOGAN_WORDS.map((w, i) => (
              <span key={w} className={`slogan-word${i === 0 ? ' on' : ''}`}>
                {w}
              </span>
            ))}
          </span>
        </p>
      </div>
      <p className="boot-sub" ref={subRef} aria-hidden="true">
        Gratis · Sin anuncios · Sin cuenta
      </p>
      <p className="boot-foot" ref={footRef} aria-hidden="true">
        Gracias por usar y compartir D' UNA.
      </p>
    </div>
  );
};

export default SplashScreen;
