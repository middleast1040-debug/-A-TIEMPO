import React, { useEffect, useRef } from 'react';
import { isVoiceAnnouncementsEnabled } from '../utils/a11ySettings';
import { speakDepartureAnnouncement, stopSpeech } from '../utils/textToSpeech';

/**
 * Tablero split-flap de D' UNA — identidad aprobada AZUL
 * (muestra-d-una-azul-2).
 *
 * Solapas físicas de verdad: dos mitades con degradado, carácter
 * partido por la bisagra (SIN remaches: tapaban las letras), sombra
 * que barre al girar y giro visible ~650 ms en cada segundo
 * (animación WAAPI, como la muestra). De día el panel es TODO
 * BLANCO con dígitos en azul #071733 y dos puntos amarillos; de
 * noche panel marino profundo con dígitos blancos. Urgencia
 * (≤120 s): dígitos del color del cronómetro del modo (azul #071733 de
 * día, blanco de noche), borde amarillo. YA: celda SAL/YA en amarillo
 * sólido y textos oscuros.
 *
 * Dígitos en Quicksand 700. Celda SAL/EN/YA 60×92 px;
 * dígitos 92 px de alto, fuente clamp(38px,20cqw,64px).
 */

/**
 * ¿Hay que animar poco o nada? El sistema operativo (prefers-reduced-
 * motion) O el interruptor "Reducir animaciones" de Ajustes →
 * Accesibilidad (clase `a11y-reduce-motion` en <html>). Se consulta
 * en cada cambio de dígito/palabra, no una sola vez al cargar el
 * módulo, para que el interruptor funcione sin recargar. Cuando es
 * verdad, el dígito nuevo se pone directo, sin giro de solapa.
 */
function motionReduced(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.classList.contains('a11y-reduce-motion')) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Palabra SAL / EN / YA en Quicksand (compatibilidad: la usaba FavoritesList). */
export const FlapWord: React.FC<{ word: string; className?: string }> = ({
  word,
  className,
}) => (
  <span
    className={`flapboard-word inline-flex items-center ${className ?? ''}`}
    aria-label={word}
  >
    {word}
  </span>
);

/** Celda de palabra SAL/EN/YA (64×80): "SAL" arriba (19 px) y "EN"/"YA"
    abajo (16 px), partidas por la bisagra — como la muestra. Al llegar a
    cero, la mitad de abajo gira a "YA" con animación de hoja. */
function FlapWordCell({ word, isYa }: { word: string; isYa: boolean }) {
  const botRef = useRef<HTMLSpanElement>(null);
  const leafBotRef = useRef<HTMLDivElement>(null);
  const leafBotTextRef = useRef<HTMLSpanElement>(null);
  const prevRef = useRef<string | null>(null);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = word;
    if (prev === null || prev === word || motionReduced()) {
      if (botRef.current) botRef.current.textContent = word;
      return;
    }
    const leaf = leafBotRef.current;
    if (!leaf || !leafBotTextRef.current) return;
    leafBotTextRef.current.textContent = word;
    leaf.style.visibility = 'visible';
    const a = leaf.animate(
      [
        { transform: 'rotateX(92deg)' },
        { transform: 'rotateX(-5deg)', offset: 0.8 },
        { transform: 'rotateX(0deg)' },
      ],
      { duration: 440, easing: 'cubic-bezier(.2,.5,.3,1)', fill: 'forwards' },
    );
    a.onfinish = () => {
      if (botRef.current) botRef.current.textContent = word;
      leaf.style.visibility = 'hidden';
      a.cancel();
    };
    return () => a.cancel();
  }, [word]);

  return (
    <div className="flap-word" role="status" aria-label={`Sal ${word}`}>
      <div className="fh fh-top"><span className="wg w1">SAL</span></div>
      <div className="fh fh-bot"><span ref={botRef} className="wg w2">{word}</span></div>
      <div className="leaf leaf-bot" ref={leafBotRef} aria-hidden="true">
        <span ref={leafBotTextRef} className="wg w2">{word}</span>
      </div>
      <div className="hinge" aria-hidden="true" />
      {isYa && <span className="sr-only">Sal ya</span>}
    </div>
  );
}

/** Una celda de dígito con giro de solapa WAAPI al cambiar (~650 ms). */
function FlapDigit({ digit }: { digit: string }) {
  const topRef = useRef<HTMLSpanElement>(null);
  const botRef = useRef<HTMLSpanElement>(null);
  const leafTopRef = useRef<HTMLDivElement>(null);
  const leafBotRef = useRef<HTMLDivElement>(null);
  const leafTopTextRef = useRef<HTMLSpanElement>(null);
  const leafBotTextRef = useRef<HTMLSpanElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<string | null>(null);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = digit;
    if (prev === null || prev === digit || motionReduced()) {
      if (topRef.current) topRef.current.textContent = digit;
      if (botRef.current) botRef.current.textContent = digit;
      return;
    }
    const lt = leafTopRef.current;
    const lb = leafBotRef.current;
    const shade = shadeRef.current;
    if (!lt || !lb || !leafTopTextRef.current || !leafBotTextRef.current) return;
    leafTopTextRef.current.textContent = prev;
    leafBotTextRef.current.textContent = digit;
    if (topRef.current) topRef.current.textContent = digit;
    lt.style.visibility = 'visible';
    lb.style.visibility = 'visible';
    const a1 = lt.animate(
      [
        { transform: 'rotateX(0deg)' },
        { transform: 'rotateX(-92deg)' },
      ],
      // Sin filter: brightness() en cada fotograma repintaba y en el
      // teléfono se trababa el giro y luego saltaba (Jose, 2026-11-29).
      // La sombra la da el .flipshade por opacidad, como el splash.
      // Giro natural (Jose, 2026-12-02): antes la hoja se quedaba a
      // medio camino (-55°) y la letra se veía aplastada y forzada;
      // ahora cae de una vez, sin parada intermedia, como una solapa
      // real, y la hoja de abajo entra un poco antes para que el
      // cambio se sienta continuo.
      { duration: 280, easing: 'cubic-bezier(.55,.06,.68,.19)', fill: 'forwards' },
    );
    const a2 = lb.animate(
      [
        { transform: 'rotateX(92deg)' },
        { transform: 'rotateX(14deg)', offset: 0.62 },
        { transform: 'rotateX(-5deg)', offset: 0.84 },
        { transform: 'rotateX(0deg)' },
      ],
      { duration: 330, delay: 260, easing: 'cubic-bezier(.2,.55,.3,1)', fill: 'forwards' },
    );
    const a3 = shade
      ? shade.animate(
          [{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }],
          { duration: 660, easing: 'ease-in-out', fill: 'forwards' },
        )
      : null;
    a2.onfinish = () => {
      if (botRef.current) botRef.current.textContent = digit;
      lt.style.visibility = 'hidden';
      lb.style.visibility = 'hidden';
      a1.cancel();
      a2.cancel();
      if (a3) a3.cancel();
    };
    return () => {
      a1.cancel();
      a2.cancel();
      if (a3) a3.cancel();
    };
  }, [digit]);

  return (
    <div className="flap" aria-hidden="true">
      <div className="fh fh-top"><span ref={topRef} className="fg">{digit}</span></div>
      <div className="fh fh-bot"><span ref={botRef} className="fg">{digit}</span></div>
      <div className="leaf leaf-top" ref={leafTopRef}>
        <span ref={leafTopTextRef} className="fg">{digit}</span>
      </div>
      <div className="leaf leaf-bot" ref={leafBotRef}>
        <span ref={leafBotTextRef} className="fg">{digit}</span>
      </div>
      <div className="flipshade" ref={shadeRef} />
      <div className="hinge" />
    </div>
  );
}

export interface FlapBoardProps {
  /** Segundos restantes (puede ser <= 0: muestra YA, 00:00). */
  totalSecondsRemaining: number;
  /** 'lg' = tarjeta principal; 'sm' = compacta (comparar rutas). */
  size?: 'lg' | 'sm';
  /** Mostrar la palabra SAL EN / YA (false = solo dígitos). */
  showWord?: boolean;
  className?: string;
  /**
   * Encabezado del tablero DENTRO de la tarjeta (muestra azul-2):
   * chip de ruta + destino + sublínea. Solo se renderiza cuando
   * se pasa routeCode (la tarjeta principal); la compacta sigue
   * siendo solo solapas.
   */
  routeCode?: string;
  /** Destino que muestra el bus (headsign), p. ej. "Portal Tunal". */
  destination?: string;
  /** Sublínea de servicio, p. ej. la zona/troncales de la ruta. */
  sub?: string;
  /** Píldora EN VIVO dentro del tablero — solo con datos en vivo. */
  live?: boolean;
  /** Oculta el encabezado interno (el héroe premium lo dibuja al lado). */
  hideTop?: boolean;
}

export const FlapBoard: React.FC<FlapBoardProps> = ({
  totalSecondsRemaining,
  size = 'lg',
  showWord = true,
  className,
  routeCode,
  destination,
  sub,
  live = false,
  hideTop = false,
}) => {
  const clamped = Math.max(0, Math.floor(totalSecondsRemaining));
  const isZero = totalSecondsRemaining <= 0;
  const urgent = !isZero && clamped <= 120;
  const mins = Math.min(99, Math.floor(clamped / 60));
  const secs = clamped % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  const word = isZero ? 'YA' : 'EN';

  /**
   * Lectura en voz alta (Ajustes → Accesibilidad, rescatada del modal
   * viejo "Modo Apoyo & Accesibilidad" el 2026-11-22): cuando el
   * tablero cruza a YA, la app anuncia la salida en voz alta, UNA
   * sola vez por cruce (cada YA es un bus distinto; el ciclo de
   * ejemplo vuelve a anunciar en el siguiente). Por defecto apagada:
   * solo suena si el usuario activó la opción. Al salir de YA (nuevo
   * ciclo) o al desmontar, se calla cualquier anuncio pendiente.
   */
  const prevZeroRef = useRef(false);
  useEffect(() => {
    const prevZero = prevZeroRef.current;
    prevZeroRef.current = isZero;
    if (!isZero) {
      stopSpeech();
      return;
    }
    if (prevZero) return; // este YA ya se anunció
    if (!isVoiceAnnouncementsEnabled()) return;
    const spokenRoute = routeCode ? ` ${routeCode}` : '';
    const spokenDest = destination ? ` hacia ${destination}` : '';
    void speakDepartureAnnouncement(`Sal ya. Tu bus${spokenRoute}${spokenDest} sale ahora.`);
    return () => stopSpeech();
  }, [isZero, routeCode, destination]);

  return (
    <div
      className={`flapboard board ${urgent ? 'urgent' : ''} ${isZero ? 'ya' : ''} ${
        size === 'sm' ? 'flapboard-sm' : ''
      } ${routeCode && !hideTop ? 'has-top' : ''} ${className ?? ''}`}
      role="timer"
      aria-label={isZero ? 'Sal ya' : `Sal en ${mins} minutos ${secs} segundos`}
    >
      {/* Encabezado dentro de la tarjeta, como la muestra azul-2. */}
      {routeCode && !hideTop && (
        <div className="board-top">
          <div className="board-route">
            <span className="route-chip">{routeCode}</span>
            <div>
              <div className="board-dest">{destination ?? routeCode}</div>
              {sub && <div className="board-sub">{sub}</div>}
            </div>
          </div>
          {live && (
            <span className="live-pill">
              <span className="live-dot" />
              EN VIVO
            </span>
          )}
        </div>
      )}
      <div className="flap-row">
        {showWord && <FlapWordCell word={word} isYa={isZero} />}
        <div className="flaps">
          <FlapDigit digit={mm[0]} />
          <FlapDigit digit={mm[1]} />
          <span className="flap-colon" aria-hidden="true">:</span>
          <FlapDigit digit={ss[0]} />
          <FlapDigit digit={ss[1]} />
        </div>
      </div>
    </div>
  );
};

export default FlapBoard;
