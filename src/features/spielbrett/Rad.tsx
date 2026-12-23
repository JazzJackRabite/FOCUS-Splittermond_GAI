/**
 * Spielbrett: das Rad der Zeit als Zeichnung (SVG) mit ziehbaren Figuren, Zoom und Verschieben.
 * Bedienung: Figur ziehen; antippen wählt sie aus; mit der Tastatur Pfeil rechts/links um einen Tick. Zwei Finger oder
 * Strg + Mausrad vergrößern, vergrößert lässt sich das Brett am Hintergrund verschieben.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { Knopf } from '../../fundament';
import { FELDER, ortName, type Brett, type Figur, type Ort } from './brett';
import { FLAECHE, MITTE, RAD, STEIN, VORRAT, aufFeld, feldPfad, mittePfad, nummerPlatz, ortBei, plaetze, zwischen, type Lage, type Punkt } from './geometrie';
import { Figurscheibe } from './symbole';
import type { Gezogen } from './runde';

interface RadProps {
  brett: Brett;
  /** Figuren, die andere gerade ziehen, mit Name der Person */
  gezogen: Record<string, Gezogen>;
  nameVon: (spieler: string) => string;
  gewaehlt: string | null;
  onWaehlen: (id: string | null) => void;
  darfZiehen: (f: Figur) => boolean;
  istMeine: (f: Figur) => boolean;
  /** eigene Figuren mit hellem Rand (der Host führt alle, dort sagt der Rand nichts) */
  eigeneZeigen: boolean;
  onZug: (id: string, nach: Ort) => void;
  onTicks: (id: string, ticks: number) => void;
  onZiehen: (id: string, ort?: Punkt) => void;
}

const FELDLISTE = Array.from({ length: FELDER }, (_, n) => ({ n, pfad: feldPfad(n), zahl: aufFeld(n, RAD.zahl) }));
const ZOOM_HOECHSTENS = 4;
/** nicht dichter: der Ersatzdienst verwirft sonst Nachrichten (vermittlung.ts) */
const SENDEN_ALLE_MS = 120;
const wenigBewegung = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Setzt die Figur an ihren Platz: beim Ziehen sofort, sonst gleitet sie hin */
function useGleiten(ref: React.RefObject<SVGGElement | null>, ziel: Punkt, sofort: boolean) {
  const jetzt = useRef(ziel);
  useLayoutEffect(() => {
    const setze = (p: Punkt) => { jetzt.current = p; ref.current?.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`); };
    const start = jetzt.current;
    if (sofort || wenigBewegung() || (start.x === ziel.x && start.y === ziel.y)) { setze(ziel); return; }
    const beginn = performance.now();
    let bild = 0;
    const schritt = (zeit: number) => {
      const t = Math.min(1, Math.max(0, (zeit - beginn) / 420));
      setze(zwischen(start, ziel, 1 - (1 - t) ** 3));
      if (t < 1) bild = requestAnimationFrame(schritt);
    };
    setze(start);
    bild = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(bild);
  }, [ref, ziel.x, ziel.y, sofort]);
}

const Stein: React.FC<{
  figur: Figur; ziel: Punkt; sofort: boolean; gewaehlt: boolean; meine: boolean; rand: boolean; ziehbar: boolean;
  onPointerDown: (e: React.PointerEvent, f: Figur) => void; onKeyDown: (e: React.KeyboardEvent, f: Figur) => void; onZeigen: (id: string | null) => void;
}> = ({ figur, ziel, sofort, gewaehlt, meine, rand, ziehbar, onPointerDown, onKeyDown, onZeigen }) => {
  const ref = useRef<SVGGElement>(null);
  useGleiten(ref, ziel, sofort);
  const nummer = figur.name.match(/ (\d{1,2})$/)?.[1];
  const np = nummerPlatz(ziel);
  return (
    <g
      ref={ref} data-figur={figur.id} role="button" tabIndex={0} aria-pressed={gewaehlt}
      aria-label={`${figur.name}, ${ortName(figur.ort)}${meine ? ', deine Figur' : ''}`}
      className={`group outline-none touch-none ${ziehbar ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
      onPointerDown={(e) => onPointerDown(e, figur)} onKeyDown={(e) => onKeyDown(e, figur)}
      onPointerEnter={() => onZeigen(figur.id)} onPointerLeave={() => onZeigen(null)}
    >
      {/* größere Trefferfläche für den Finger */}
      <circle r={STEIN + 7} fill="transparent" />
      <circle r={STEIN + 4} fill="none" strokeWidth={gewaehlt ? 4 : 2.5} className={gewaehlt ? 'stroke-gold-hell' : `group-focus-visible:stroke-gold-hell ${rand ? 'stroke-schrift' : 'stroke-transparent'}`} />
      <Figurscheibe symbol={figur.symbol} farbe={figur.farbe} r={STEIN} />
      {nummer && <g transform={`translate(${np.x} ${np.y})`}><circle r={11} className="fill-seite stroke-rahmen" strokeWidth={1.5} /><text textAnchor="middle" dy="5" fontSize={14} className="fill-schrift font-bold">{nummer}</text></g>}
    </g>
  );
};

/** Schild über einer Figur: Name, beim Ziehen auch das Ziel */
const Schild: React.FC<{ bei: Punkt; text: string; abstand: number; lage: Lage }> = ({ bei, text, abstand, lage }) => {
  const g = FLAECHE[lage];
  const breite = text.length * 10.2 + 26;
  const x = Math.min(g.x + g.b - breite / 2 - 4, Math.max(g.x + breite / 2 + 4, bei.x));
  const y = bei.y - STEIN - abstand < 20 ? bei.y + STEIN + 26 : bei.y - STEIN - abstand;
  return (
    <g transform={`translate(${x} ${y})`} className="pointer-events-none" aria-hidden="true">
      <rect x={-breite / 2} y={-18} width={breite} height={34} rx={8} className="fill-seite stroke-leise" strokeWidth={1.5} />
      <text textAnchor="middle" dy="5" fontSize={18} className="fill-schrift">{text}</text>
    </g>
  );
};

/** Hintergrund: ändert sich nur, wenn sich das Ziel beim Ziehen ändert */
const Grund = React.memo<{ ziel: Ort | null; lage: Lage }>(({ ziel, lage }) => (
  <g>
    <circle cx={MITTE} cy={MITTE} r={RAD.aussen + 6} className="fill-seite stroke-rahmen" strokeWidth={3} />
    {FELDLISTE.map(({ n, pfad, zahl }) => (
      <g key={n}>
        <path d={pfad} strokeWidth={2} className={`stroke-seite ${ziel === n ? 'fill-rahmen' : n % 2 ? 'fill-flaeche' : 'fill-erhoeht'}`} />
        <text x={zahl.x} y={zahl.y} textAnchor="middle" dy={n % 5 ? 6 : 7} fontSize={n % 5 ? 17 : 22} className={`font-titel font-bold ${n === 0 ? 'fill-gold-hell' : n % 5 ? 'fill-leise' : 'fill-schrift'}`}>{n}</text>
      </g>
    ))}
    {(['abwarten', 'bereithalten'] as const).map((s) => (
      <g key={s}>
        <path d={mittePfad(s)} strokeWidth={2} className={`stroke-rahmen ${ziel === s ? 'fill-rahmen' : 'fill-flaeche'}`} />
        <text x={MITTE + (s === 'abwarten' ? -92 : 92)} y={MITTE - 146} textAnchor="middle" fontSize={20} className={`font-titel font-bold ${ziel === s ? 'fill-schrift' : 'fill-leise'}`}>{s === 'abwarten' ? 'Abwarten' : 'Bereithalten'}</text>
      </g>
    ))}
    <rect x={VORRAT[lage].x} y={VORRAT[lage].y} width={VORRAT[lage].b} height={VORRAT[lage].h} rx={12} strokeWidth={2} strokeDasharray="8 7" className={`stroke-rahmen ${ziel === 'vorrat' ? 'fill-rahmen' : 'fill-flaeche'}`} />
    <text x={VORRAT[lage].x + (lage === 'hoch' ? 16 : VORRAT[lage].b / 2)} y={VORRAT[lage].y + 27} textAnchor={lage === 'hoch' ? 'start' : 'middle'} fontSize={18} className={`font-titel font-bold ${ziel === 'vorrat' ? 'fill-schrift' : 'fill-leise'}`}>{lage === 'hoch' ? 'Vorrat – noch nicht auf dem Rad' : 'Vorrat'}</text>
  </g>
));
Grund.displayName = 'Grund';

/** Ausschnitt: linke obere Ecke und Vergrößerung */
interface Ansicht { x: number; y: number; zoom: number }
const ganz = (lage: Lage): Ansicht => ({ x: FLAECHE[lage].x, y: FLAECHE[lage].y, zoom: 1 });
const begrenzt = (a: Ansicht, lage: Lage): Ansicht => {
  const g = FLAECHE[lage], zoom = Math.min(ZOOM_HOECHSTENS, Math.max(1, a.zoom));
  return { zoom, x: Math.min(g.x + g.b - g.b / zoom, Math.max(g.x, a.x)), y: Math.min(g.y + g.h - g.h / zoom, Math.max(g.y, a.y)) };
};
/** Vergrößern um einen Punkt, der an seiner Stelle bleibt */
const zoomen = (a: Ansicht, faktor: number, um: Punkt, lage: Lage): Ansicht => {
  const zoom = Math.min(ZOOM_HOECHSTENS, Math.max(1, a.zoom * faktor));
  const k = a.zoom / zoom;
  return begrenzt({ zoom, x: um.x - (um.x - a.x) * k, y: um.y - (um.y - a.y) * k }, lage);
};

/** quer ab der Breite, ab der die Spalte neben dem Brett steht (Tailwind lg) */
const BREIT = '(min-width: 1024px)';
function useLage(): Lage {
  const [breit, setBreit] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(BREIT).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const m = window.matchMedia(BREIT);
    const neu = () => setBreit(m.matches);
    neu();
    m.addEventListener?.('change', neu);
    return () => m.removeEventListener?.('change', neu);
  }, []);
  return breit ? 'quer' : 'hoch';
}

export const Rad: React.FC<RadProps> = ({ brett, gezogen, nameVon, gewaehlt, onWaehlen, darfZiehen, istMeine, eigeneZeigen, onZug, onTicks, onZiehen }) => {
  const svg = useRef<SVGSVGElement>(null);
  const lage = useLage();
  const flaeche = FLAECHE[lage];
  const [ansicht, setAnsicht] = useState(() => ganz(lage));
  useEffect(() => { setAnsicht(ganz(lage)); }, [lage]);
  const [zug, setZug] = useState<{ id: string; ort: Punkt } | null>(null);
  const [zeige, setZeige] = useState<string | null>(null);
  const orte = useMemo(() => plaetze(brett, lage), [brett, lage]);
  const zeiger = useRef(new Map<number, Punkt>());
  /** laufende Geste; `griff`: Abstand zwischen Finger und Mitte der Figur */
  const geste = useRef<{ art: 'stein'; id: string; start: Punkt; griff: Punkt; bewegt: boolean; ort: Punkt } | { art: 'flaeche'; start: Punkt; ansicht: Ansicht; bewegt: boolean } | { art: 'zwei' } | null>(null);
  const gesendet = useRef(0);

  const zuBrett = useCallback((p: Punkt, a: Ansicht = ansicht): Punkt => {
    const r = svg.current!.getBoundingClientRect();
    return { x: a.x + ((p.x - r.left) / (r.width || 1)) * (flaeche.b / a.zoom), y: a.y + ((p.y - r.top) / (r.height || 1)) * (flaeche.h / a.zoom) };
  }, [ansicht, flaeche]);

  // Strg + Mausrad; React meldet das Rad nur passiv an, deshalb von Hand. Safari auf dem iPhone beachtet touch-action im
  // SVG nicht überall: Das Ziehen einer Figur darf dort die Seite nicht rollen.
  const aktuell = useRef(ansicht);
  aktuell.current = ansicht;
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const rad = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const um = zuBrett({ x: e.clientX, y: e.clientY }, aktuell.current);
      setAnsicht((a) => zoomen(a, Math.exp(-e.deltaY * 0.0022), um, lage));
    };
    const finger = (e: TouchEvent) => { if (e.touches.length > 1 || aktuell.current.zoom > 1 || (e.target as Element).closest?.('[data-figur]')) e.preventDefault(); };
    el.addEventListener('wheel', rad, { passive: false });
    el.addEventListener('touchstart', finger, { passive: false });
    return () => { el.removeEventListener('wheel', rad); el.removeEventListener('touchstart', finger); };
  }, [zuBrett, lage]);

  const zugAbbrechen = () => {
    const g = geste.current;
    if (g?.art === 'stein' && g.bewegt) onZiehen(g.id);
    geste.current = null;
    setZug(null);
  };

  const steinRunter = (e: React.PointerEvent, f: Figur) => {
    if (e.button !== 0 || zeiger.current.size > 0) return;
    const p = zuBrett({ x: e.clientX, y: e.clientY });
    // wo die Figur gerade zu sehen ist – sie kann noch auf dem Weg zu ihrem Platz sein
    const [x, y] = (e.currentTarget.getAttribute('transform')?.match(/-?[\d.]+/g) ?? []).map(Number);
    const m = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : orte.get(f.id) ?? p;
    geste.current = { art: 'stein', id: f.id, start: { x: e.clientX, y: e.clientY }, griff: { x: m.x - p.x, y: m.y - p.y }, bewegt: false, ort: m };
  };

  const runter = (e: React.PointerEvent) => {
    zeiger.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (zeiger.current.size === 2) { zugAbbrechen(); geste.current = { art: 'zwei' }; return; }
    if (!geste.current && e.button === 0) geste.current = { art: 'flaeche', start: { x: e.clientX, y: e.clientY }, ansicht, bewegt: false };
    // sonst gingen Bewegungen außerhalb des Bretts verloren
    try { svg.current?.setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ }
  };

  const bewegt = (e: React.PointerEvent) => {
    const vorher = zeiger.current.get(e.pointerId);
    if (!vorher) return;
    const jetzt = { x: e.clientX, y: e.clientY };
    const g = geste.current;
    if (g?.art === 'zwei') {
      const anderer = [...zeiger.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
      zeiger.current.set(e.pointerId, jetzt);
      if (!anderer) return;
      const faktor = Math.hypot(jetzt.x - anderer.x, jetzt.y - anderer.y) / Math.max(1, Math.hypot(vorher.x - anderer.x, vorher.y - anderer.y));
      setAnsicht((a) => {
        const alt = zuBrett({ x: (vorher.x + anderer.x) / 2, y: (vorher.y + anderer.y) / 2 }, a);
        const neu = zuBrett({ x: (jetzt.x + anderer.x) / 2, y: (jetzt.y + anderer.y) / 2 }, a);
        return zoomen({ ...a, x: a.x - (neu.x - alt.x), y: a.y - (neu.y - alt.y) }, faktor, alt, lage);
      });
      return;
    }
    zeiger.current.set(e.pointerId, jetzt);
    if (!g) return;
    if (!g.bewegt && Math.hypot(jetzt.x - g.start.x, jetzt.y - g.start.y) < (e.pointerType === 'mouse' ? 4 : 9)) return;
    if (g.art === 'flaeche') {
      g.bewegt = true;
      if (g.ansicht.zoom === 1) return;
      const a = zuBrett(g.start, g.ansicht), b = zuBrett(jetzt, g.ansicht);
      setAnsicht(begrenzt({ ...g.ansicht, x: g.ansicht.x - (b.x - a.x), y: g.ansicht.y - (b.y - a.y) }, lage));
      return;
    }
    const f = brett.figuren.find((x) => x.id === g.id);
    if (!f || !darfZiehen(f)) { if (g.bewegt) zugAbbrechen(); return; }
    if (!g.bewegt) onWaehlen(g.id);
    g.bewegt = true;
    const p = zuBrett(jetzt);
    g.ort = { x: Math.min(flaeche.x + flaeche.b, Math.max(flaeche.x, p.x + g.griff.x)), y: Math.min(flaeche.y + flaeche.h, Math.max(flaeche.y, p.y + g.griff.y)) };
    setZug({ id: g.id, ort: g.ort });
    if (performance.now() - gesendet.current > SENDEN_ALLE_MS) { gesendet.current = performance.now(); onZiehen(g.id, g.ort); }
  };

  const hoch = (e: React.PointerEvent) => {
    if (!zeiger.current.delete(e.pointerId)) return;
    const g = geste.current;
    if (g?.art === 'zwei') { if (zeiger.current.size === 0) geste.current = null; return; }
    geste.current = null;
    setZug(null);
    if (!g) return;
    if (g.art === 'flaeche') { if (!g.bewegt) onWaehlen(null); return; }
    if (!g.bewegt) { onWaehlen(gewaehlt === g.id ? null : g.id); return; }
    const nach = ortBei(g.ort, lage);
    const f = brett.figuren.find((x) => x.id === g.id);
    if (nach !== null && f && f.ort !== nach) onZug(g.id, nach); else onZiehen(g.id);
  };

  const taste = (e: React.KeyboardEvent, f: Figur) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWaehlen(gewaehlt === f.id ? null : f.id); return; }
    if (e.key === 'Escape') { onWaehlen(null); return; }
    const ticks = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!ticks || typeof f.ort !== 'number' || !darfZiehen(f)) return;
    e.preventDefault();
    onWaehlen(f.id);
    onTicks(f.id, ticks);
  };

  const knopfzoom = (faktor: number) => setAnsicht((a) => zoomen(a, faktor, { x: a.x + flaeche.b / a.zoom / 2, y: a.y + flaeche.h / a.zoom / 2 }, lage));

  const ziel = zug ? ortBei(zug.ort, lage) : null;
  const zuletzt = zug?.id;
  // was gezogen wird, liegt obenauf; sonst bleibt die Reihenfolge gleich, damit die Tastatur ihre Figur nicht verliert
  const steine = zuletzt ? [...brett.figuren.filter((f) => f.id !== zuletzt), ...brett.figuren.filter((f) => f.id === zuletzt)] : brett.figuren;
  const schilder = brett.figuren.flatMap((f) => {
    const fremd = gezogen[f.id];
    if (zug?.id === f.id) return [<Schild key={f.id} lage={lage} bei={zug.ort} abstand={40} text={ziel === null ? `${f.name}: zurück` : ziel === f.ort ? f.name : `${f.name}: ${ortName(ziel)}`} />];
    if (fremd) return [<Schild key={f.id} lage={lage} bei={fremd} abstand={20} text={`${f.name} (${nameVon(fremd.von)})`} />];
    return zeige === f.id || gewaehlt === f.id ? [<Schild key={f.id} lage={lage} bei={orte.get(f.id)!} abstand={20} text={f.name} />] : [];
  });

  return (
    <div className="relative">
      <svg
        ref={svg} role="group" aria-label="Rad der Zeit" viewBox={`${ansicht.x} ${ansicht.y} ${flaeche.b / ansicht.zoom} ${flaeche.h / ansicht.zoom}`}
        className={`block w-full h-auto select-none ${ansicht.zoom > 1 ? 'touch-none cursor-move' : 'touch-pan-y'}`}
        onPointerDown={runter} onPointerMove={bewegt} onPointerUp={hoch}
        onPointerCancel={(e) => { zeiger.current.delete(e.pointerId); zugAbbrechen(); }}
      >
        <Grund ziel={ziel} lage={lage} />
        {steine.map((f) => (
          <Stein
            key={f.id} figur={f} ziel={zug?.id === f.id ? zug.ort : gezogen[f.id] ?? orte.get(f.id)!} sofort={zug?.id === f.id}
            gewaehlt={gewaehlt === f.id} meine={istMeine(f)} rand={eigeneZeigen && istMeine(f)} ziehbar={darfZiehen(f)} onPointerDown={steinRunter} onKeyDown={taste} onZeigen={setZeige}
          />
        ))}
        {schilder}
      </svg>
      <div className="absolute right-0 top-0 flex flex-col gap-1.5">
        <Knopf nurSymbol aria-label="Vergrößern" title="Vergrößern (Strg + Mausrad)" disabled={ansicht.zoom >= ZOOM_HOECHSTENS} onClick={() => knopfzoom(1.5)}><ZoomIn size={18} aria-hidden /></Knopf>
        {ansicht.zoom > 1 && <>
          <Knopf nurSymbol aria-label="Verkleinern" title="Verkleinern" onClick={() => knopfzoom(1 / 1.5)}><ZoomOut size={18} aria-hidden /></Knopf>
          <Knopf nurSymbol aria-label="Ganzes Brett zeigen" title="Ganzes Brett zeigen" onClick={() => setAnsicht(ganz(lage))}><Maximize size={18} aria-hidden /></Knopf>
        </>}
      </div>
    </div>
  );
};
