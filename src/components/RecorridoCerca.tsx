import React, { useEffect, useState } from 'react';
import { getRouteByCode, type CatalogStop } from '../services/gtfsCatalogService';

/**
 * Recorrido cerca del tablero (Jose, 2026-12-20): franja compacta
 * justo debajo del tablero con las paradas REALES del GTFS oficial
 * en orden — estás aquí, las siguientes y tu destino — sin tener
 * que bajar hasta «Más opciones». Tocar abre el recorrido completo.
 * Sin datos oficiales no se inventan paradas: solo origen → destino.
 */
interface Props {
  routeCode: string;
  originStop: string;
  destinationStop: string;
  onOpenJourney: () => void;
}

const clean = (name: string) =>
  name.replace(/^estación\s+/i, '').replace(/\s+[A-D]\s*-\s*\d+(?:\s*ó\s*\d+)?(?:-nw)?$/i, '').replace(/\s+T\d+$/i, '').trim();
const norm = (s: string) => clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

interface Strip { stops: CatalogStop[]; from: number; to: number }

export const RecorridoCerca: React.FC<Props> = ({ routeCode, originStop, destinationStop, onOpenJourney }) => {
  const [strip, setStrip] = useState<Strip | null>(null);

  useEffect(() => {
    let alive = true;
    setStrip(null);
    void (async () => {
      try {
        const route = await getRouteByCode(routeCode);
        if (!alive || !route) return;
        const o = norm(originStop); const d = norm(destinationStop);
        let best: Strip | null = null; let bestScore = -1;
        for (const dir of route.directions) {
          const names = dir.stops.map((s) => norm(s.name));
          const from = names.findIndex((n) => n === o || n.startsWith(o) || o.startsWith(n));
          let to = names.findIndex((n, i) => i > Math.max(from, 0) && (n === d || n.startsWith(d) || d.startsWith(n)));
          if (to < 0) to = dir.stops.length - 1;
          const labelHit = norm(dir.label).includes(d) ? 2 : 0;
          const score = (from >= 0 ? 4 : 0) + (to > from ? 2 : 0) + labelHit;
          if (score > bestScore && dir.stops.length > 1) {
            bestScore = score;
            best = { stops: dir.stops, from: Math.max(from, 0), to: Math.max(to, Math.max(from, 0) + 1) };
          }
        }
        if (alive) setStrip(best);
      } catch { /* sin datos: origen → destino, nada inventado */ }
    })();
    return () => { alive = false; };
  }, [routeCode, originStop, destinationStop]);

  const segment = strip ? strip.stops.slice(strip.from, strip.to + 1) : [];
  const remaining = segment.length > 1 ? segment.length - 1 : null;
  // Puntos a mostrar: tú, las dos siguientes y tu destino.
  const points: { name: string; kind: 'you' | 'next' | 'dest' }[] = segment.length > 1
    ? [
        { name: clean(segment[0].name), kind: 'you' },
        ...(segment[1] && segment.length > 2 ? [{ name: clean(segment[1].name), kind: 'next' as const }] : []),
        ...(segment[2] && segment.length > 3 ? [{ name: clean(segment[2].name), kind: 'next' as const }] : []),
        { name: clean(segment[segment.length - 1].name), kind: 'dest' },
      ]
    : [
        { name: clean(originStop), kind: 'you' },
        { name: clean(destinationStop), kind: 'dest' },
      ];

  return (
    <button type="button" className="recorrido-cerca" onClick={onOpenJourney}
      aria-label={`Tu recorrido ${routeCode} de ${clean(originStop)} a ${clean(destinationStop)}. Ver recorrido completo.`}>
      <span className="recorrido-cerca-head">
        <span>TU RECORRIDO</span>
        <span className="recorrido-cerca-meta">
          {remaining !== null ? `${remaining} paradas · ` : ''}Ver todo ›
        </span>
      </span>
      <span className="recorrido-cerca-line" aria-hidden="true">
        <i className="recorrido-cerca-track" />
        {points.map((p, i) => (
          <span key={i} className={`recorrido-cerca-point is-${p.kind}`}
            style={{ left: `${points.length === 1 ? 0 : (i / (points.length - 1)) * 100}%` }}>
            <i />
            <em>{p.kind === 'you' ? 'Estás aquí' : p.kind === 'dest' ? 'Destino' : 'Siguiente'}</em>
            <strong>{p.name}</strong>
          </span>
        ))}
      </span>
    </button>
  );
};
