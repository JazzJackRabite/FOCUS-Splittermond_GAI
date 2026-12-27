/**
 * Spielbrett: die Zeichnung (SVG) mit Rad der Zeit, Ablagen und Spielfeld. Jede Figur hat zwei Marker, einen auf dem Rad
 * und einen auf dem Spielfeld; gezogen wird jeder für sich.
 * Bedienung: ziehen; antippen wählt die Figur (beide Marker leuchten). Auf dem eigenen Feld gezogen, ändert ein Marker die
 * Reihenfolge. Auf dem Spielfeld verschiebt Ziehen am Hintergrund
 * den Ausschnitt, das Mausrad oder zwei Finger vergrößern. Tastatur: auf dem Rad rechts/links um einen Tick, auf/ab in
 * der Reihenfolge nach innen/außen, auf dem Spielfeld um einen halben Meter; in den Ablagen rechts/links zur nächsten,
 * von der letzten aufs Feld 0, Pos1 zurück in den Vorrat; Esc bricht das Ziehen ab.
 * Mit einem Zeichenwerkzeug malt die linke Maustaste auf dem Spielfeld, die mittlere verschiebt weiter den Ausschnitt; die
 * rechte ist immer der Geiststift. Das Rad bleibt dabei bedienbar.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Ghost, PenTool, Scan, ZoomIn, ZoomOut } from 'lucide-react';
import { Knopf, Wahlknopf } from '../../fundament';
import { einreihen, figurenAuf, ortName, type Brett, type Figur, type Ort } from './brett';
import {
  ABLAGEN, HEX, HEX_PFAD, abstand, allesZeigen, amBand, aufteilen, ersteSicht, hinein, imRundeck, kartenStein, massstab, meterText, nummerPlatz, ortBei, plaetze, schildBei, stelleBei,
  vergroessern, zuBild, zuMeter, SICHT_MAX, SICHT_MIN, type Aufteilung, type Punkt, type Sicht,
} from './geometrie';
import { Figurscheibe } from './symbole';
import type { Gezogen, Lage, Stift, Zugziel } from './runde';
import { Laufend, Zeichenebene, Zeichenleiste, stiftText, type Zeichenwahl } from './Zeichnen';
import { begradigt, ecken, istDing, istStrich, mass, trifft, vereinfachen, type Feldelement, type Strich, type Strichart } from './zeichnung';
import { Rahmen, ZIEHTYP, masse } from './Bildwerkzeuge';
import { gedrehtZu, groesserBis, type Ding } from './bilder';
import { neueKennung } from '../runde/vermittlung';
import { hoechstens } from './bewegung';

interface BrettflaecheProps {
  brett: Brett;
  /** Figuren, die andere gerade ziehen */
  gezogen: Record<string, Gezogen>;
  nameVon: (spieler: string) => string;
  gewaehlt: string | null;
  onWaehlen: (id: string | null) => void;
  darfZiehen: (f: Figur) => boolean;
  istMeine: (f: Figur) => boolean;
  /** eigene Figuren mit hellem Rand (der Host führt alle, dort sagt der Rand nichts) */
  eigeneZeigen: boolean;
  onZug: (id: string, nach: Ort) => void;
  /** neue Stelle in der Reihenfolge auf dem eigenen Feld (0 = ganz innen) */
  onOrdnen: (id: string, stelle: number) => void;
  onTicks: (id: string, ticks: number) => void;
  onGehen: (id: string, p: Punkt) => void;
  onZiehen: (id: string, ziel?: Zugziel) => void;
  /** Bewegungshandlung der eigenen Figur: so weit reicht sie von hier aus; `fest`: weiter lässt sie sich nicht ziehen */
  reichweite?: { id: string; nr: number; von: Punkt; weit: number; fest: boolean } | null;
  /** Striche und Bilder, unterste zuerst */
  zeichnung: Feldelement[];
  /** ändert sich, wenn ein gespeichertes Brett geladen wurde: dann alles zeigen */
  szene: number;
  /** laufende Stifte der anderen und eigene Geiststriche, die gerade verblassen */
  stifte: Record<string, Stift>;
  zeichnen: {
    ich: string; wahl: Zeichenwahl; istHost: boolean; bereit: boolean; zurueck: number;
    onWahl: (w: Partial<Zeichenwahl>) => void; onZurueck: () => void; onLeeren: () => void; onUmschalten: () => void;
    onStrich: (s: Omit<Strich, 'nr'>) => void; onRadieren: (ids: string[], gruppe: string) => void;
    onStift: (id: string, s: Omit<Stift, 'von' | 'zeit'> | null, ab?: number) => boolean;
  };
  bilder: {
    /** Lage der Bilder, die der Host gerade bewegt; Anteil der noch unterwegs befindlichen */
    geschoben: Record<string, Lage>; laden: Record<string, number>;
    /** nur beim Host */
    darf: boolean; gewaehlt: string | null; onWaehlen: (id: string | null) => void;
    onAendern: (d: Ding) => void; onLive: (d: Ding) => void;
    /** Maßstab: Die nächste Strecke, die gezogen wird, ist gemeint */
    misst: boolean; onGemessen: (a: Punkt, b: Punkt) => void;
    onDateien: (dateien: File[], p: Punkt) => void; onAusSammlung: (hash: string, p: Punkt) => void;
    /** Mitte und Größe des sichtbaren Ausschnitts in Metern, für Bilder ohne Zielpunkt */
    ausschnitt: React.MutableRefObject<{ x: number; y: number; b: number; h: number }>;
    /** Streifen über den Ablagen */
    leiste: React.ReactNode;
  };
}

type Bereich = 'rad' | 'karte';
/** nicht dichter: der Ersatzdienst verwirft sonst Nachrichten (vermittlung.ts) */
const SENDEN_ALLE_MS = 120;
/** Bis die rechte Maustaste losgelassen ist, öffnet sich kein Kontextmenü (Windows zeigt es erst beim Loslassen) */
function ohneMenue(): void {
  const halt = (e: Event) => e.preventDefault();
  window.addEventListener('contextmenu', halt, true);
  const fertig = () => { setTimeout(() => window.removeEventListener('contextmenu', halt, true), 60); window.removeEventListener('pointerup', fertig, true); window.removeEventListener('pointercancel', fertig, true); };
  window.addEventListener('pointerup', fertig, true);
  window.addEventListener('pointercancel', fertig, true);
}
const wenigBewegung = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Setzt den Marker an seinen Platz: beim Ziehen und wenn sich nur die Aufteilung ändert sofort, sonst gleitet er hin.
 * `weg` gibt den Zwischenpunkt an (auf dem Rad am Band entlang), ohne: geradeaus.
 */
function useGleiten(ref: React.RefObject<SVGGElement | null>, ziel: Punkt, sofort: boolean, aufteilung?: Aufteilung, feld?: Ort) {
  const jetzt = useRef(ziel);
  const vorher = useRef({ aufteilung, feld });
  useLayoutEffect(() => {
    const setze = (p: Punkt) => { jetzt.current = p; ref.current?.setAttribute('transform', `translate(${p.x.toFixed(3)} ${p.y.toFixed(3)})`); };
    const start = jetzt.current, von = vorher.current;
    vorher.current = { aufteilung, feld };
    // im Hintergrund zeichnet der Browser keine Bilder: gleich ans Ziel, sonst steht der Marker beim Zurückkommen noch am alten Platz
    if (sofort || document.hidden || von.aufteilung !== aufteilung || wenigBewegung() || (start.x === ziel.x && start.y === ziel.y)) { setze(ziel); return; }
    const band = aufteilung && typeof von.feld === 'number' && typeof feld === 'number' && von.feld !== feld ? { a: aufteilung, von: von.feld, nach: feld } : null;
    const dauer = band ? 620 : 380, beginn = performance.now();
    let bild = 0;
    const schritt = (zeit: number) => {
      const t = Math.min(1, Math.max(0, (zeit - beginn) / dauer)), w = 1 - (1 - t) ** 3;
      setze(t === 1 ? ziel : band ? amBand(band.a, band.von, band.nach, start, ziel, w) : { x: start.x + (ziel.x - start.x) * w, y: start.y + (ziel.y - start.y) * w });
      if (t < 1) bild = requestAnimationFrame(schritt);
    };
    setze(start);
    bild = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(bild);
  }, [ref, ziel.x, ziel.y, sofort, aufteilung, feld]);
}

/** Marker unter dem Mauszeiger */
interface Gezeigt { id: string; bereich: Bereich }

interface MarkerProps {
  figur: Figur; bereich: Bereich; ziel: Punkt; r: number; aufteilung?: Aufteilung; sofort: boolean;
  gewaehlt: boolean; rand: boolean; ziehbar: boolean; beschriftung: string;
  onTaste: (e: React.KeyboardEvent, f: Figur, bereich: Bereich) => void; onZeigen: (z: Gezeigt | null) => void;
}
/** Bewegt sich einer von sechzig, zeichnet sich nur der neu; verglichen wird nach Werten, denn jeder Stand bringt neue Objekte mit */
const gleicherMarker = (x: MarkerProps, y: MarkerProps): boolean => (Object.keys(y) as (keyof MarkerProps)[]).every((k) => (k === 'ziel' ? x.ziel.x === y.ziel.x && x.ziel.y === y.ziel.y : k === 'figur' ? (Object.keys({ ...x.figur, ...y.figur }) as (keyof Figur)[]).every((e) => x.figur[e] === y.figur[e]) : x[k] === y[k]));
const Marker = React.memo<MarkerProps>(({ figur, bereich, ziel, r, aufteilung, sofort, gewaehlt, rand, ziehbar, beschriftung, onTaste, onZeigen }) => {
  const ref = useRef<SVGGElement>(null);
  useGleiten(ref, ziel, sofort, aufteilung, bereich === 'rad' ? figur.ort : undefined);
  const nummer = figur.name.match(/ (\d{1,2})$/)?.[1];
  const np = nummerPlatz(aufteilung ?? null, figur.ort, r);
  return (
    <g
      ref={ref} data-figur={figur.id} data-bereich={bereich} role="button" tabIndex={0} aria-pressed={gewaehlt} aria-label={beschriftung}
      className={`group outline-none touch-none ${ziehbar ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
      onKeyDown={(e) => onTaste(e, figur, bereich)} onPointerEnter={() => onZeigen({ id: figur.id, bereich })} onPointerLeave={() => onZeigen(null)}
    >
      <circle r={r * 1.15} fill="transparent" />
      <circle r={r * 1.13} fill="none" strokeWidth={r * (gewaehlt ? 0.16 : 0.09)} className={gewaehlt ? 'stroke-gold-hell' : `group-focus-visible:stroke-gold-hell ${rand ? 'stroke-schrift' : 'stroke-transparent'}`} />
      <Figurscheibe symbol={figur.symbol} farbe={figur.farbe} r={r} tot={figur.tot} />
      {nummer && (
        <g transform={`translate(${np.x} ${np.y}) scale(${r / 27})`}>
          <circle r={12} className="fill-seite stroke-rahmen" strokeWidth={1.5} /><text textAnchor="middle" dy="5.5" fontSize={16} className="fill-schrift font-bold">{nummer}</text>
        </g>
      )}
    </g>
  );
}, gleicherMarker);
Marker.displayName = 'Marker';

/** Schild zu einem Marker: Name, Ziel oder Entfernung. Auf dem Spielfeld darüber, auf dem Rad (`ort`) zum Spielfeld hin. */
const Schild: React.FC<{ bei: Punkt; hoehe: number; text: string; a: Aufteilung; ort?: Ort; stark?: boolean }> = ({ bei, hoehe, text, a, ort, stark }) => {
  const fs = stark ? 15 : 13, b = text.length * fs * 0.6 + 18, h = fs + 11;
  const oben = bei.y - hoehe - h / 2 - 6;
  const p = ort !== undefined ? schildBei(a, ort, bei, b, h) : { x: bei.x, y: oben < h / 2 ? bei.y + hoehe + h / 2 + 6 : oben };
  const x = Math.min(a.b - b / 2 - 2, Math.max(b / 2 + 2, p.x)), y = p.y;
  return (
    <g transform={`translate(${x} ${y})`} className="pointer-events-none" aria-hidden="true">
      <rect x={-b / 2} y={-h / 2} width={b} height={h} rx={7} className="fill-seite stroke-leise" strokeWidth={1} />
      <text textAnchor="middle" dy={fs * 0.35} fontSize={fs} className={`fill-schrift ${stark ? 'font-bold' : ''}`}>{text}</text>
    </g>
  );
};

/** Felder des Rads und Ablagen; ändert sich nur mit der Aufteilung oder dem Ziel beim Ziehen */
const Rad = React.memo<{ a: Aufteilung; ziel: Ort | null }>(({ a, ziel }) => (
  <g>
    {a.felder.map((f, n) => <path key={n} d={f.pfad} strokeWidth={1.5} strokeLinejoin="round" className={`stroke-seite ${n % 2 ? 'fill-flaeche' : 'fill-erhoeht'}`} />)}
    <rect x={a.aussen.x} y={a.aussen.y} width={a.aussen.b} height={a.aussen.h} rx={a.aussen.r} fill="none" strokeWidth={2} className="stroke-rahmen" />
    {typeof ziel === 'number' && <path d={a.felder[ziel].pfad} strokeWidth={2.5} strokeLinejoin="round" className="fill-rahmen stroke-gold-hell" />}
    {a.felder.map((f, n) => <text key={n} x={f.zahl.x} y={f.zahl.y} textAnchor="middle" dominantBaseline="central" fontSize={n % 5 ? a.schrift : a.schrift * 1.28} className={`font-titel font-bold pointer-events-none ${n === 0 ? 'fill-gold-hell' : n % 5 ? 'fill-leise' : 'fill-schrift'}`} aria-hidden="true">{n}</text>)}
    {ABLAGEN.map((s) => {
      const r = a.ablagen[s], oben = a.ablageTitel === 'oben';
      return (
        <g key={s}>
          <rect x={r.x + 1} y={r.y + 1} width={r.b - 2} height={r.h - 2} rx={8} strokeWidth={ziel === s ? 2.5 : 1} strokeDasharray={s === 'vorrat' && ziel !== s ? '6 5' : undefined} className={ziel === s ? 'fill-rahmen stroke-gold-hell' : 'fill-flaeche stroke-rahmen'} />
          <text x={r.x + 12} y={oben ? r.y + 17 : r.y + r.h / 2 + 5} fontSize={oben ? 11 : 14} className={`font-titel font-bold ${ziel === s ? 'fill-schrift' : 'fill-leise'}`}>{{ vorrat: 'Vorrat', abwarten: 'Abwarten', bereithalten: 'Bereithalten' }[s]}</text>
        </g>
      );
    })}
  </g>
));
Rad.displayName = 'Rad';

/** Strecke für den Maßstab: dünn und mit Enden, damit sie sich genau anlegen lässt */
const Strecke: React.FC<{ von: Punkt; nach: Punkt }> = ({ von, nach }) => (
  <g className="fill-none pointer-events-none">
    {['stroke-seite', 'stroke-gold-hell'].map((farbe, k) => (
      <g key={farbe} className={farbe} strokeWidth={k ? 2 : 5} strokeOpacity={k ? 1 : 0.6}><line x1={von.x} y1={von.y} x2={nach.x} y2={nach.y} />{[von, nach].map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={5} />)}</g>
    ))}
  </g>
);

/** Größe des umgebenden Kastens in Bildpunkten */
function useGroesse(ref: React.RefObject<HTMLElement | null>): { b: number; h: number } {
  const [g, setG] = useState({ b: 1000, h: 680 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const messen = () => { const b = Math.round(el.clientWidth), h = Math.round(el.clientHeight); if (b && h) setG((x) => (x.b === b && x.h === h ? x : { b, h })); };
    messen();
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(messen);
    o.observe(el);
    return () => o.disconnect();
  }, [ref]);
  return g;
}

type Geste =
  | { art: 'marker'; bereich: Bereich; id: string; start: Punkt; /** Abstand vom Zeiger zur Mitte des Markers */ griff: Punkt; bewegt: boolean }
  | { art: 'flaeche'; start: Punkt; sicht: Sicht | null; bewegt: boolean }
  /** `gesendet`: so viele Zahlen kennen die anderen schon */
  | { art: 'stift'; id: string; stift: Omit<Stift, 'von' | 'zeit'>; gesendet: number }
  | { art: 'radieren'; gruppe: string }
  | { art: 'messen'; von: Punkt }
  | { art: 'ding'; griff: string | null; start: Punkt; anfang: Ding; jetzt: Ding; bewegt: boolean }
  | { art: 'zwei' };
/** was gerade gezogen wird: auf dem Rad in Bildpunkten, auf dem Spielfeld in Metern */
interface Zug { id: string; bereich: Bereich; p: Punkt }

export const Brettflaeche: React.FC<BrettflaecheProps> = ({ brett, gezogen, nameVon, gewaehlt, onWaehlen, darfZiehen, istMeine, eigeneZeigen, onZug, onOrdnen, onTicks, onGehen, onZiehen, reichweite, zeichnung, szene, stifte, zeichnen, bilder }) => {
  const kasten = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null);
  const { b, h } = useGroesse(kasten);
  const a = useMemo(() => aufteilen(b, h), [b, h]);
  const [gewollt, setSicht] = useState<Sicht | null>(null);
  const sicht = gewollt ?? ersteSicht(a.karte);
  const [zug, setZug] = useState<Zug | null>(null);
  /** eigener Strich, solange der Stift aufliegt */
  const [strich, setStrich] = useState<{ id: string; stift: Omit<Stift, 'von' | 'zeit'> } | null>(null);
  /** Bild, das gerade verschoben, vergrößert oder gedreht wird */
  const [dingZug, setDingZug] = useState<Ding | null>(null);
  const [strecke, setStrecke] = useState<[Punkt, Punkt] | null>(null);
  const [ueber, setUeber] = useState(false);
  const { wahl } = zeichnen;
  const malt = wahl.werkzeug !== 'auswahl' && zeichnen.bereit;
  const [zeige, setZeige] = useState<Gezeigt | null>(null);
  const zeiger = useRef(new Map<number, Punkt>());
  const geste = useRef<Geste | null>(null);
  const fokus = useRef<{ id: string; bereich: Bereich } | null>(null);
  /** gebremstes Senden beim Ziehen; der letzte Stand geht immer hinaus */
  const gesendet = useRef({ zeit: 0, spaeter: undefined as ReturnType<typeof setTimeout> | undefined });
  // für Ereignisse, die außerhalb von React angemeldet sind
  const aktuell = useRef<{ a: Aufteilung; sicht: Sicht; puls: () => void }>({ a, sicht, puls: () => {} });

  const punkt = (e: { clientX: number; clientY: number }): Punkt => { const r = svg.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const alsZiel = (z: Zug): Zugziel | undefined => {
    if (z.bereich === 'karte') return z.p;
    const ort = ortBei(a, z.p);
    if (ort === null) return undefined;
    const da = figurenAuf(brett, ort);
    return da.length > 1 && da.some((f) => f.id === z.id) ? { ort, stelle: stelleBei(a, ort, da.length, z.p) } : { ort };
  };

  // Mausrad über dem Spielfeld vergrößert (React meldet das Rad nur passiv an). Finger auf Markern und Spielfeld rollen die
  // Seite nicht; Safari auf iPhone und iPad beachtet touch-action im SVG nicht überall.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const rad = (e: WheelEvent) => {
      const { a: jetzt, sicht: s } = aktuell.current, p = punkt(e);
      if (!imRundeck(p, jetzt.karte)) return;
      e.preventDefault();
      setSicht(vergroessern(jetzt.karte, s, Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode === 1 ? 33 : 1))) * 0.0018), p));
    };
    const finger = (e: TouchEvent) => { if (imRundeck(punkt(e.touches[0]), aktuell.current.a.karte) || (e.target as Element).closest?.('[data-figur], [data-ding], [data-griff]')) e.preventDefault(); };
    el.addEventListener('wheel', rad, { passive: false });
    el.addEventListener('touchstart', finger, { passive: false });
    return () => { el.removeEventListener('wheel', rad); el.removeEventListener('touchstart', finger); };
  }, []);

  const abbrechen = () => {
    const g = geste.current;
    if (g?.art === 'marker' && g.bewegt) onZiehen(g.id);
    if (g?.art === 'stift') zeichnen.onStift(g.id, null);
    clearTimeout(gesendet.current.spaeter);
    geste.current = null;
    setZug(null); setStrich(null); setDingZug(null); setStrecke(null);
    if (g?.art === 'ding' && g.bewegt) bilder.onLive(g.anfang);
  };

  aktuell.current = { a, sicht, puls: () => { const g = geste.current, z = zug && alsZiel(zug); if (z) onZiehen(zug.id, z); else if (g?.art === 'stift') sendeStift(g); else if (g?.art === 'ding' && g.bewegt) bilder.onLive(g.jetzt); } };
  const ziehtGerade = zug !== null || strich !== null || dingZug !== null || strecke !== null;
  useEffect(() => {
    if (!ziehtGerade) return;
    // wer stillhält und misst, soll bei den anderen nicht verschwinden
    const puls = setInterval(() => aktuell.current.puls(), 2_000);
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); abbrechen(); } };
    window.addEventListener('keydown', taste, true);
    return () => { clearInterval(puls); window.removeEventListener('keydown', taste, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ziehtGerade]);

  // ---------------------------------------------------------------- Zeichnen
  const sendeStift = (g: Extract<Geste, { art: 'stift' }>, ende = false) => {
    const { stift } = g, frei = stift.art === 'geist' || stift.art === 'frei';
    if (!zeichnen.onStift(g.id, ende ? { ...stift, ende: true } : stift, frei ? g.gesendet : 0)) { if (geste.current === g) geste.current = null; setStrich(null); return; }
    if (frei) g.gesendet = stift.p.length;
  };
  /** höchstens so oft wie beim Ziehen von Figuren; der letzte Zwischenstand geht immer hinaus */
  const sendeStiftBald = (g: Extract<Geste, { art: 'stift' }>) => {
    const s = gesendet.current;
    clearTimeout(s.spaeter);
    s.spaeter = setTimeout(() => { s.zeit = performance.now(); if (geste.current === g) sendeStift(g); }, Math.max(0, SENDEN_ALLE_MS - (performance.now() - s.zeit)));
  };
  const imFeld = (p: Punkt): Punkt => zuMeter(a.karte, sicht, hinein(p, a.karte));
  const stiftAn = (p: Punkt, art: Strichart | 'geist') => {
    const q = imFeld(p), frei = art === 'geist' || art === 'frei';
    const stift = { art, farbe: wahl.farbe, staerke: art === 'geist' ? 1 as const : wahl.staerke, ...(wahl.voll && (art === 'rechteck' || art === 'kreis') ? { voll: true as const } : {}), p: frei ? [q.x, q.y] : [q.x, q.y, q.x, q.y] };
    const g = { art: 'stift' as const, id: neueKennung(), stift, gesendet: 0 };
    geste.current = g;
    setStrich({ id: g.id, stift });
    sendeStiftBald(g);
  };
  const stiftWeiter = (g: Extract<Geste, { art: 'stift' }>, e: React.PointerEvent) => {
    const alt = g.stift.p;
    if (g.stift.art === 'geist' || g.stift.art === 'frei') {
      const neu: number[] = [];
      let [x, y] = alt.slice(-2);
      // alle Zwischenpunkte, die der Browser zu einem Ereignis zusammengefasst hat: schnelle Bögen bleiben rund
      const alle = e.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const t of alle.length ? alle : [e.nativeEvent]) {
        const q = imFeld(punkt(t));
        if (Math.hypot(q.x - x, q.y - y) * sicht.s < 2) continue;
        neu.push(q.x, q.y); ({ x, y } = q);
      }
      if (!neu.length) return;
      g.stift = { ...g.stift, p: [...alt, ...neu] };
      // sehr langer Geiststrich: in einem neuen weiter, der Anfang schwindet schon
      if (g.stift.art === 'geist' && g.stift.p.length > 900) { sendeStift(g, true); if (geste.current === g) stiftAn(punkt(e), 'geist'); return; }
    } else {
      const von = { x: alt[0], y: alt[1] }, q = imFeld(punkt(e)), z = e.shiftKey ? begradigt(g.stift.art, von, q) : q;
      g.stift = { ...g.stift, p: [von.x, von.y, z.x, z.y] };
    }
    setStrich({ id: g.id, stift: g.stift });
    sendeStiftBald(g);
  };
  const stiftAus = (g: Extract<Geste, { art: 'stift' }>) => {
    const { art, farbe, staerke, voll, p } = g.stift;
    setStrich(null);
    if (art === 'geist') { sendeStift(g, true); return; }
    // angeklickt statt gezogen: keine Form
    if (art !== 'frei' && Math.hypot(p[2] - p[0], p[3] - p[1]) * sicht.s < 4) { zeichnen.onStift(g.id, null); return; }
    zeichnen.onStrich({ id: g.id, art, farbe, staerke, ...(voll ? { voll } : {}), p: art === 'frei' ? vereinfachen(p, 0.7 / sicht.s) : p });
  };
  const radiere = (p: Punkt, gruppe: string) => {
    const q = zuMeter(a.karte, sicht, p), ids = zeichnung.filter(istStrich).filter((s) => trifft(s, q, 7 / sicht.s)).map((s) => s.id);
    if (ids.length) zeichnen.onRadieren(ids, gruppe);
  };

  // ---------------------------------------------------------------- Bilder
  const dingWeiter = (g: Extract<Geste, { art: 'ding' }>, p: Punkt, raster: boolean) => {
    if (!g.bewegt && abstand(p, g.start) < 4) return;
    if (!g.bewegt) bilder.onWaehlen(g.anfang.id);
    g.bewegt = true;
    const d = g.anfang, q = zuMeter(a.karte, sicht, p), s = zuMeter(a.karte, sicht, g.start);
    if (g.griff === null) g.jetzt = { ...d, x: d.x + q.x - s.x, y: d.y + q.y - s.y };
    else if (g.griff === 'dreh') g.jetzt = gedrehtZu(d, q, raster);
    else { const [sx, sy] = g.griff.split(',').map(Number); g.jetzt = groesserBis(d, sx, sy, q); }
    setDingZug(g.jetzt);
    const t = gesendet.current;
    clearTimeout(t.spaeter);
    t.spaeter = setTimeout(() => { t.zeit = performance.now(); if (geste.current === g) bilder.onLive(g.jetzt); }, Math.max(0, SENDEN_ALLE_MS - (performance.now() - t.zeit)));
  };
  const ablegen = (e: React.DragEvent) => {
    const hash = e.dataTransfer.getData(ZIEHTYP), dateien = [...e.dataTransfer.files], p = punkt(e);
    e.preventDefault();
    setUeber(false);
    const q = imRundeck(p, a.karte) ? zuMeter(a.karte, sicht, p) : { x: sicht.x, y: sicht.y };
    if (hash) bilder.onAusSammlung(hash, q); else if (dateien.length) bilder.onDateien(dateien, q);
  };

  const runter = (e: React.PointerEvent) => {
    if (e.button > 2) return;
    const p = punkt(e);
    // rechte Maustaste: Geiststift, ohne erst das Werkzeug zu wechseln
    if (e.button === 2 && (!zeichnen.bereit || geste.current || !imRundeck(p, a.karte))) return;
    fokus.current = null;
    zeiger.current.set(e.pointerId, p);
    if (zeiger.current.size === 2) { abbrechen(); geste.current = { art: 'zwei' }; return; }
    if (e.button === 2 || (malt && e.button === 0 && imRundeck(p, a.karte))) {
      try { svg.current?.setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ }
      if (e.button === 2) ohneMenue();
      if (e.button === 2 || wahl.werkzeug === 'geist') stiftAn(p, 'geist');
      else if (wahl.werkzeug === 'radierer') { const gruppe = neueKennung(); geste.current = { art: 'radieren', gruppe }; radiere(p, gruppe); } else stiftAn(p, wahl.werkzeug === 'stift' ? 'frei' : wahl.werkzeug as Strichart);
      return;
    }
    if (bilder.misst && e.button === 0 && imRundeck(p, a.karte)) {
      geste.current = { art: 'messen', von: zuMeter(a.karte, sicht, p) };
      try { svg.current?.setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ }
      return;
    }
    const dort = e.target as Element;
    const griff = bilder.darf && e.button === 0 ? dort.closest<SVGGElement>('[data-griff]')?.dataset.griff : undefined;
    const dingId = bilder.darf && e.button === 0 ? (griff ? bilder.gewaehlt : dort.closest<SVGGElement>('[data-ding]')?.dataset.ding) : undefined;
    const ding = dingId ? zeichnung.find((x) => x.id === dingId) : undefined;
    const el = e.button === 0 ? dort.closest<SVGGElement>('[data-figur]') : null;
    if (ding && istDing(ding)) geste.current = { art: 'ding', griff: griff ?? null, start: p, anfang: ding, jetzt: ding, bewegt: false };
    else if (el) {
      const bereich = el.dataset.bereich as Bereich;
      // wo der Marker gerade zu sehen ist – er kann noch auf dem Weg zu seinem Platz sein
      const [x, y] = (el.getAttribute('transform')?.match(/-?[\d.]+/g) ?? ['0', '0']).map(Number);
      const q = bereich === 'karte' ? zuMeter(a.karte, sicht, p) : p;
      geste.current = { art: 'marker', bereich, id: el.dataset.figur!, start: p, griff: { x: x - q.x, y: y - q.y }, bewegt: false };
    } else geste.current = { art: 'flaeche', start: p, sicht: imRundeck(p, a.karte) ? sicht : null, bewegt: false };
    // sonst gingen Bewegungen außerhalb des Bretts verloren
    try { svg.current?.setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ }
  };

  const bewegt = (e: React.PointerEvent) => {
    const vorher = zeiger.current.get(e.pointerId);
    if (!vorher) return;
    const p = punkt(e), g = geste.current;
    zeiger.current.set(e.pointerId, p);
    if (!g) return;
    if (g.art === 'zwei') {
      const o = [...zeiger.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
      if (!o) return;
      const alt = { x: (vorher.x + o.x) / 2, y: (vorher.y + o.y) / 2 }, neu = { x: (p.x + o.x) / 2, y: (p.y + o.y) / 2 };
      const s = { ...sicht, x: sicht.x - (neu.x - alt.x) / sicht.s, y: sicht.y - (neu.y - alt.y) / sicht.s };
      setSicht(vergroessern(a.karte, s, abstand(p, o) / Math.max(1, abstand(vorher, o)), neu));
      return;
    }
    if (g.art === 'stift') { stiftWeiter(g, e); return; }
    if (g.art === 'radieren') { radiere(p, g.gruppe); return; }
    if (g.art === 'messen') { setStrecke([g.von, zuMeter(a.karte, sicht, hinein(p, a.karte))]); return; }
    if (g.art === 'ding') { dingWeiter(g, p, e.shiftKey); return; }
    if (!g.bewegt && abstand(p, g.start) < (e.pointerType === 'mouse' ? 4 : 9)) return;
    if (g.art === 'flaeche') {
      g.bewegt = true;
      if (g.sicht) setSicht({ ...g.sicht, x: g.sicht.x - (p.x - g.start.x) / g.sicht.s, y: g.sicht.y - (p.y - g.start.y) / g.sicht.s });
      return;
    }
    const f = brett.figuren.find((x) => x.id === g.id);
    if (!f || !darfZiehen(f)) { if (g.bewegt) abbrechen(); return; }
    if (!g.bewegt) onWaehlen(g.id);
    g.bewegt = true;
    let ziel: Punkt;
    if (g.bereich === 'karte') {
      // die Mitte des Markers bleibt im Spielfeld, auch in den runden Ecken
      const q = zuMeter(a.karte, sicht, p);
      ziel = zuMeter(a.karte, sicht, hinein(zuBild(a.karte, sicht, { x: q.x + g.griff.x, y: q.y + g.griff.y }), a.karte));
      if (reichweite?.fest && reichweite.id === g.id) ziel = hoechstens(reichweite.von, ziel, reichweite.weit);
    } else ziel = { x: Math.min(a.b, Math.max(0, p.x + g.griff.x)), y: Math.min(a.h, Math.max(0, p.y + g.griff.y)) };
    const neu: Zug = { id: g.id, bereich: g.bereich, p: ziel };
    setZug(neu);
    const z = alsZiel(neu), s = gesendet.current;
    clearTimeout(s.spaeter);
    if (z) s.spaeter = setTimeout(() => { s.zeit = performance.now(); if (geste.current === g) onZiehen(g.id, z); }, Math.max(0, SENDEN_ALLE_MS - (performance.now() - s.zeit)));
  };

  const hoch = (e: React.PointerEvent) => {
    if (!zeiger.current.delete(e.pointerId)) return;
    const g = geste.current, z = zug;
    clearTimeout(gesendet.current.spaeter);
    if (g?.art === 'zwei') { if (zeiger.current.size === 0) geste.current = null; return; }
    geste.current = null;
    setZug(null);
    if (g?.art === 'stift') { stiftAus(g); return; }
    if (!g || g.art === 'radieren') return;
    if (g.art === 'messen') { setStrecke(null); if (strecke && abstand(...strecke) * sicht.s > 4) bilder.onGemessen(...strecke); return; }
    if (g.art === 'ding') { setDingZug(null); if (g.bewegt) bilder.onAendern(g.jetzt); else bilder.onWaehlen(g.anfang.id); return; }
    if (g.art === 'flaeche') { if (!g.bewegt) onWaehlen(null); return; }
    if (!g.bewegt) { onWaehlen(gewaehlt === g.id ? null : g.id); return; }
    const f = brett.figuren.find((x) => x.id === g.id);
    if (!f || !z) return;
    if (z.bereich === 'karte') { onGehen(f.id, z.p); return; }
    const nach = alsZiel(z);
    if (!nach || !('ort' in nach)) onZiehen(f.id);
    else if (nach.ort !== f.ort) onZug(f.id, nach.ort);
    else if (nach.stelle !== undefined && figurenAuf(brett, f.ort)[nach.stelle]?.id !== f.id) onOrdnen(f.id, nach.stelle);
    else onZiehen(f.id);
  };

  const taste = (e: React.KeyboardEvent, f: Figur, bereich: Bereich) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWaehlen(gewaehlt === f.id ? null : f.id); return; }
    if (e.key === 'Escape') { onWaehlen(null); return; }
    const [x, y] = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
    const heim = bereich === 'rad' && e.key === 'Home';
    if ((!x && !y && !heim) || !darfZiehen(f)) return;
    // ohne Ziehen auch von Ablage zu Ablage und aufs Rad
    const ablage = bereich === 'rad' && x && typeof f.ort !== 'number' ? ABLAGEN[ABLAGEN.indexOf(f.ort) + x] ?? (x > 0 ? 0 : f.ort) : null;
    e.preventDefault();
    onWaehlen(f.id);
    fokus.current = { id: f.id, bereich };
    const nach = heim ? 'vorrat' : ablage;
    if (nach !== null) { if (nach !== f.ort) onZug(f.id, nach); } else if (bereich === 'rad' && x) onTicks(f.id, x);
    else if (bereich === 'rad') onOrdnen(f.id, Math.max(0, figurenAuf(brett, f.ort).findIndex((z) => z.id === f.id) + y));
    else onGehen(f.id, { x: f.x + x * 0.5, y: f.y + y * 0.5 });
  };

  // immer dieselbe Funktion, sonst zeichneten sich alle Marker jedes Mal neu
  const tasteJetzt = useRef(taste);
  tasteJetzt.current = taste;
  const [tasteFest] = useState(() => (...x: Parameters<typeof taste>) => tasteJetzt.current(...x));
  // Ein Zug mit der Tastatur sortiert die Marker neu; der Browser nimmt der verschobenen Figur dabei den Fokus
  useLayoutEffect(() => {
    const z = fokus.current;
    if (!z || document.activeElement !== document.body) return;
    svg.current?.querySelector<SVGGElement>(`[data-figur="${z.id}"][data-bereich="${z.bereich}"]`)?.focus({ preventScroll: true });
  });

  // Der ganze Kreis soll zu sehen sein, sobald eine Bewegung gewählt ist. Wird sie ohne Zug beendet, gilt wieder die Sicht von vorher
  const angepasst = useRef<{ vorher: Sicht | null; jetzt: Sicht; figur: string; bei: Punkt } | null>(null);
  useEffect(() => {
    const x = angepasst.current, f = x && gewollt === x.jetzt ? brett.figuren.find((y) => y.id === x.figur) : undefined;
    const zurueck = !!f && abstand(f, x!.bei) < 0.02, basis = zurueck ? x!.vorher : gewollt, sicht = basis ?? ersteSicht(a.karte);
    angepasst.current = null;
    if (zurueck) setSicht(basis);
    if (!reichweite) return;
    const { von, weit } = reichweite, rand = [[weit, 0], [-weit, 0], [0, weit], [0, -weit]].map(([x, y]) => ({ x: von.x + x, y: von.y + y }));
    if (!rand.some((p) => !imRundeck(zuBild(a.karte, sicht, p), a.karte))) return;
    const jetzt = allesZeigen(a.karte, rand);
    angepasst.current = { vorher: basis, jetzt, figur: reichweite.id, bei: von };
    setSicht(jetzt);
  }, [reichweite?.nr]);

  const zuletztGezeigt = useRef(szene);
  useEffect(() => { if (szene === zuletztGezeigt.current) return; zuletztGezeigt.current = szene; setSicht(allesZeigen(a.karte, [...brett.figuren, ...ecken(zeichnung)])); }, [szene]);

  // ---------------------------------------------------------------- Ebenen
  const elemente = useMemo(() => zeichnung.map((e): Feldelement => {
    if (!istDing(e)) return e;
    const l = bilder.geschoben[e.id];
    return dingZug?.id === e.id ? dingZug : l ? { ...e, x: l.x, y: l.y, b: l.b, w: l.w } : e;
  }), [zeichnung, dingZug, bilder.geschoben]);
  const boden = useMemo(() => elemente.filter((e) => istDing(e) && e.boden), [elemente]);
  const oben = useMemo(() => elemente.filter((e) => !istDing(e) || !e.boden), [elemente]);
  const greifbar = bilder.darf && !malt && !bilder.misst;
  const gerahmt = bilder.darf && !malt ? elemente.find((e): e is Ding => e.id === bilder.gewaehlt && istDing(e)) : undefined;

  // ---------------------------------------------------------------- Zeichnen
  const k = a.karte, r = kartenStein(sicht.s), o = zuBild(k, sicht, { x: 0, y: 0 });
  const eigenesZiel = zug?.bereich === 'rad' ? alsZiel(zug) : undefined;
  const radZiel = eigenesZiel && 'ort' in eigenesZiel ? eigenesZiel.ort : null;
  // was gezogen wird, liegt obenauf
  const reihe = zug ? [...brett.figuren.filter((f) => f.id !== zug.id), ...brett.figuren.filter((f) => f.id === zug.id)] : brett.figuren;
  const fremd = (f: Figur) => (zug?.id === f.id ? undefined : gezogen[f.id]);
  const aufKarte = (f: Figur): Punkt => { const g = fremd(f); return zug?.id === f.id && zug.bereich === 'karte' ? zug.p : g && 'x' in g ? g : f; };
  // Vorschau auf dem Rad: wohin gezogen wird, machen die anderen schon Platz. Zieht jemand anderes, steht der Marker auf
  // dem Feld, über dem er schwebt.
  let vorschau = brett.figuren;
  for (const f of brett.figuren) {
    const z = zug?.id === f.id ? eigenesZiel : fremd(f);
    if (z && 'ort' in z) vorschau = einreihen(vorschau, f.id, z.ort, z.stelle, Number.MAX_SAFE_INTEGER);
  }
  const orte = plaetze(a, { ...brett, figuren: vorschau });
  const aufRad = (f: Figur): Punkt => (zug?.id === f.id && zug.bereich === 'rad' ? zug.p : orte.get(f.id)!);
  const wege = brett.figuren.flatMap((f) => { const p = aufKarte(f); return p === f ? [] : [{ f, von: zuBild(k, sicht, f), nach: zuBild(k, sicht, p), weite: abstand(f, p), wer: fremd(f)?.von }]; });
  // im Stapel liegt obenauf, wer zuerst dran ist
  const folge = new Map(vorschau.map((f) => [f.id, f.folge]));
  const radReihe = [...brett.figuren].sort((x, y) => (zug?.id === x.id ? 1 : zug?.id === y.id ? -1 : folge.get(y.id)! - folge.get(x.id)!));
  const rk = r * sicht.s;
  /** Feld und Stelle in der Reihenfolge, 1 = ganz innen, also zuerst dran: „Feld 12 · 2. von 3“ */
  const stelleText = (f: Figur, ort: Ort): string => {
    const da = figurenAuf({ ...brett, figuren: vorschau }, ort), n = da.findIndex((x) => x.id === f.id) + 1;
    // allein auf dem Feld, oder gerade über ein anderes Feld gezogen: ohne Stelle
    return `${ortName(ort)}${da.length > 1 && n ? ` · ${n}. von ${da.length}` : ''}`;
  };
  // das Schild unter dem Mauszeiger liegt obenauf
  const mitSchild = zeige ? [...brett.figuren].sort((x, y) => Number(x.id === zeige.id) - Number(y.id === zeige.id)) : brett.figuren;
  const schilder = mitSchild.flatMap((f) => {
    const g = fremd(f), weg = wege.find((w) => w.f.id === f.id);
    if (weg) return [<Schild key={`${f.id}k`} bei={weg.nach} hoehe={rk} a={a} stark text={meterText(weg.weite) + (reichweite?.id === f.id && !weg.wer ? ` von ${meterText(reichweite.weit)}${weg.weite > reichweite.weit + 0.005 ? ' (zu weit)' : ''}` : '') + (weg.wer ? ` · ${nameVon(weg.wer)}` : '')} />];
    if (zug?.id === f.id) return [<Schild key={`${f.id}r`} bei={zug.p} hoehe={a.stein} a={a} ort={radZiel ?? undefined} stark text={radZiel === null ? 'zurück' : stelleText(f, radZiel)} />];
    if (g && 'ort' in g) return [<Schild key={`${f.id}r`} bei={aufRad(f)} hoehe={a.stein} a={a} ort={g.ort} text={`${f.name} · ${nameVon(g.von)}`} />];
    if (zeige?.id !== f.id && (gewaehlt !== f.id || malt)) return [];
    const p = zuBild(k, sicht, f);
    // beim Darüberfahren dazu die Stelle auf dem Rad, an dem Marker, auf dem die Maus steht
    const text = (bereich: Bereich) => (zeige?.id === f.id && zeige.bereich === bereich ? `${f.name} · ${stelleText(f, f.ort)}` : f.name);
    return [
      <Schild key={`${f.id}r`} bei={orte.get(f.id)!} hoehe={a.stein} a={a} ort={f.ort} text={text('rad')} />,
      ...(imRundeck(p, k) ? [<Schild key={`${f.id}k`} bei={p} hoehe={rk} a={a} text={text('karte')} />] : []),
    ];
  });
  const laufend: [string, Omit<Stift, 'von' | 'zeit'>][] = [...Object.entries(stifte), ...(strich ? [[strich.id, strich.stift] as [string, typeof strich.stift]] : [])];
  const amStift = (p: number[]): Punkt => { const [x, y] = p.slice(-2); return hinein(zuBild(k, sicht, { x, y }), k); };
  const stiftSchilder = [
    ...Object.entries(stifte).filter(([, s]) => s.p.length && !s.ende && s.von !== zeichnen.ich).map(([id, s]) => <Schild key={id} bei={amStift(s.p)} hoehe={8} a={a} text={stiftText(s, nameVon(s.von))} />),
    ...(strich && stiftText(strich.stift) ? [<Schild key={strich.id} bei={amStift(strich.stift.p)} hoehe={8} a={a} stark text={stiftText(strich.stift)} />] : []),
  ];
  bilder.ausschnitt.current = { x: sicht.x, y: sicht.y, b: k.b / sicht.s, h: k.h / sicht.s };
  const leiste = massstab(sicht.s);
  // der Maßstab beginnt dort, wo die runde Ecke Platz lässt
  const ecke = k.r - Math.sqrt(k.r ** 2 - Math.max(0, k.r - 14) ** 2);

  return (
    <div
      ref={kasten} className="relative w-full h-full min-h-[420px]"
      onDragOver={(e) => { const t = e.dataTransfer.types; if (!t.includes('Files') && !t.includes(ZIEHTYP)) return; e.preventDefault(); e.dataTransfer.dropEffect = bilder.darf ? 'copy' : 'none'; if (bilder.darf !== ueber) setUeber(bilder.darf); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setUeber(false); }} onDrop={ablegen}
    >
      <svg
        ref={svg} role="group" aria-label="Spielbrett" width={a.b} height={a.h} viewBox={`0 0 ${a.b} ${a.h}`} className="absolute inset-0 select-none"
        onPointerDown={runter} onPointerMove={bewegt} onPointerUp={hoch} onPointerCancel={(e) => { zeiger.current.delete(e.pointerId); abbrechen(); }}
        onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
      >
        <defs>
          <pattern id="spielbrett-hex" patternUnits="userSpaceOnUse" width={HEX.breite} height={HEX.hoehe} patternTransform={`translate(${o.x} ${o.y}) scale(${sicht.s})`}>
            <path d={HEX_PFAD} fill="none" className="stroke-rahmen" strokeWidth={1.1 / sicht.s} />
          </pattern>
          <clipPath id="spielbrett-feld"><rect x={k.x} y={k.y} width={k.b} height={k.h} rx={k.r} /></clipPath>
        </defs>
        <Rad a={a} ziel={radZiel} />

        {/* Spielfeld */}
        <g role="group" aria-label="Spielfeld">
          <rect x={k.x} y={k.y} width={k.b} height={k.h} rx={k.r} className={`fill-seite ${malt || bilder.misst ? 'cursor-crosshair' : 'cursor-move'}`} />
          <g clipPath="url(#spielbrett-feld)"><g transform={`translate(${o.x} ${o.y}) scale(${sicht.s})`}><Zeichenebene name="boden" elemente={boden} laden={bilder.laden} greifbar={greifbar} /></g></g>
          {/* Raster über dem Boden, damit man auf einer Karte zählen kann; weit herausgezoomt wäre es nur ein Grauschleier */}
          <rect x={k.x} y={k.y} width={k.b} height={k.h} rx={k.r} fill="url(#spielbrett-hex)" opacity={Math.min(1, Math.max(0, (sicht.s - 7) / 9))} className="pointer-events-none" />
          <g clipPath="url(#spielbrett-feld)">
            <g transform={`translate(${o.x} ${o.y}) scale(${sicht.s})`}>
              <Zeichenebene name="zeichnung" elemente={oben} laden={bilder.laden} greifbar={greifbar} />
              <g className="pointer-events-none">{laufend.filter(([, s]) => s.art !== 'geist').map(([id, s]) => <Laufend key={id} s={s} />)}</g>
            </g>
            {reichweite && (() => {
              const m = zuBild(k, sicht, reichweite.von);
              return <circle data-testid="reichweite" cx={m.x} cy={m.y} r={reichweite.weit * sicht.s} strokeWidth={2} strokeDasharray="8 6" className="fill-gold/10 stroke-gold-hell pointer-events-none" />;
            })()}
            {wege.map(({ f, von, nach }) => (
              <g key={f.id} className="pointer-events-none">
                <circle cx={von.x} cy={von.y} r={rk} fill="none" strokeWidth={1.5} strokeDasharray="4 4" strokeOpacity={0.6} className="stroke-schrift" />
                <line x1={von.x} y1={von.y} x2={nach.x} y2={nach.y} strokeWidth={2} strokeDasharray="7 6" strokeOpacity={0.55} className="stroke-schrift" />
              </g>
            ))}
            <g transform={`translate(${o.x} ${o.y}) scale(${sicht.s})`} className={malt || bilder.misst ? 'pointer-events-none' : undefined}>
              {reihe.map((f) => (
                <Marker
                  key={f.id} figur={f} bereich="karte" ziel={aufKarte(f)} r={r * 0.94} sofort={zug?.id === f.id && zug.bereich === 'karte'} gewaehlt={gewaehlt === f.id}
                  rand={eigeneZeigen && istMeine(f)} ziehbar={darfZiehen(f)} beschriftung={`${f.name} auf dem Spielfeld${f.tot ? ', tot' : ''}${istMeine(f) ? ', deine Figur' : ''}`} onTaste={tasteFest} onZeigen={setZeige}
                />
              ))}
            </g>
            {/* der Geiststift liegt über den Figuren: Er zeigt oft genau auf sie */}
            <g transform={`translate(${o.x} ${o.y}) scale(${sicht.s})`} className="pointer-events-none">
              {laufend.filter(([, s]) => s.art === 'geist').map(([id, s]) => <Laufend key={id} s={s} ende={s.ende} />)}
            </g>
            {gerahmt && !bilder.misst && <Rahmen d={gerahmt} alsBild={(p) => zuBild(k, sicht, p)} text={dingZug && geste.current?.art === 'ding' && geste.current.griff === 'dreh' ? `${gerahmt.w.toLocaleString('de-DE')}°` : masse(gerahmt)} />}
            {strecke && <Strecke von={zuBild(k, sicht, strecke[0])} nach={zuBild(k, sicht, strecke[1])} />}
          </g>
          <rect x={k.x} y={k.y} width={k.b} height={k.h} rx={k.r} fill="none" strokeWidth={1.5} className="stroke-rahmen pointer-events-none" />
          <g transform={`translate(${k.x + 14 + ecke} ${k.y + k.h - 14})`} className="pointer-events-none" aria-hidden="true">
            {/* dunkler Saum: lesbar auch auf hellem Boden */}
            <path d={`M0 -7V0H${leiste * sicht.s}V-7`} fill="none" strokeWidth={5} strokeOpacity={0.75} strokeLinejoin="round" strokeLinecap="round" className="stroke-seite" />
            <path d={`M0 -7V0H${leiste * sicht.s}V-7`} fill="none" strokeWidth={1.5} className="stroke-schrift" />
            <text x={(leiste * sicht.s) / 2} y={-7} textAnchor="middle" fontSize={12} strokeWidth={4} style={{ paintOrder: 'stroke' }} className="fill-schrift stroke-seite">{leiste} m</text>
          </g>
        </g>

        {/* Marker auf dem Rad und in den Ablagen */}
        {radReihe.map((f) => {
          const g = fremd(f);
          return (
            <Marker
              key={f.id} figur={g && 'ort' in g ? { ...f, ort: g.ort } : f} bereich="rad" aufteilung={a} ziel={aufRad(f)} r={zug?.id === f.id ? a.stein : orte.get(f.id)!.r} sofort={zug?.id === f.id && zug.bereich === 'rad'} gewaehlt={gewaehlt === f.id}
              rand={eigeneZeigen && istMeine(f)} ziehbar={darfZiehen(f)} beschriftung={`${f.name}, ${stelleText(f, f.ort).replace(' · ', ', ')}${f.tot ? ', tot' : ''}${istMeine(f) ? ', deine Figur' : ''}`} onTaste={tasteFest} onZeigen={setZeige}
            />
          );
        })}
        {schilder}
        {stiftSchilder}
        {strecke && <Schild bei={zuBild(k, sicht, strecke[1])} hoehe={8} a={a} stark text={mass('linie', [strecke[0].x, strecke[0].y, strecke[1].x, strecke[1].y])} />}
        {ueber && <rect x={k.x} y={k.y} width={k.b} height={k.h} rx={k.r} strokeWidth={3} className="fill-gold/10 stroke-gold-hell pointer-events-none" />}
      </svg>
      <div className={`absolute flex gap-1.5 ${a.knoepfe ? '' : '-translate-x-1/2'}`} style={a.knoepfe ? { left: a.knoepfe.x, top: a.knoepfe.y } : { left: a.b / 2, top: k.y + 6 }}>
        <Wahlknopf gewaehlt={malt} mittig disabled={!zeichnen.bereit} className="w-11 p-0!" aria-label={zeichnen.istHost ? 'Zeichnen' : 'Geiststift'} title={malt ? 'Zeichnen beenden (Esc)' : zeichnen.istHost ? 'Zeichnen (S)' : 'Geiststift (G): zeigen, ohne etwas zu hinterlassen'} onClick={zeichnen.onUmschalten}>{zeichnen.istHost ? <PenTool size={18} aria-hidden /> : <Ghost size={19} aria-hidden />}</Wahlknopf>
        <Knopf nurSymbol aria-label="Vergrößern" title="Vergrößern (Mausrad)" disabled={sicht.s >= SICHT_MAX} onClick={() => setSicht(vergroessern(k, sicht, 1.4, { x: k.x + k.b / 2, y: k.y + k.h / 2 }))}><ZoomIn size={18} aria-hidden /></Knopf>
        <Knopf nurSymbol aria-label="Verkleinern" title="Verkleinern (Mausrad)" disabled={sicht.s <= SICHT_MIN} onClick={() => setSicht(vergroessern(k, sicht, 1 / 1.4, { x: k.x + k.b / 2, y: k.y + k.h / 2 }))}><ZoomOut size={18} aria-hidden /></Knopf>
        <Knopf nurSymbol aria-label="Alles zeigen" title="Alle Figuren, Bilder und Zeichnungen zeigen" onClick={() => setSicht(allesZeigen(k, [...brett.figuren, ...ecken(zeichnung)]))}><Scan size={18} aria-hidden /></Knopf>
      </div>
      {(malt || bilder.leiste) && (
        <div className="absolute" style={{ left: 0, bottom: 0, width: a.ablagen.bereithalten.x + a.ablagen.bereithalten.b, minHeight: a.ablagen.vorrat.h, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
          {!malt ? bilder.leiste : <Zeichenleiste wahl={wahl} istHost={zeichnen.istHost} zurueck={zeichnen.zurueck} leer={!zeichnung.some(istStrich)} onWahl={zeichnen.onWahl} onZurueck={zeichnen.onZurueck} onLeeren={zeichnen.onLeeren} />}
        </div>
      )}
    </div>
  );
};
