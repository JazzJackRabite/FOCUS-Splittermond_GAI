/**
 * Spielbrett: die Zeichnung (SVG) mit Rad der Zeit, Ablagen und Spielfeld. Jede Figur hat zwei Marker, einen auf dem Rad
 * und einen auf dem Spielfeld; gezogen wird jeder für sich.
 * Bedienung: ziehen; antippen wählt die Figur (beide Marker leuchten). Auf dem eigenen Feld gezogen, ändert ein Marker die
 * Reihenfolge. Auf dem Spielfeld verschiebt Ziehen am Hintergrund
 * den Ausschnitt, das Mausrad oder zwei Finger vergrößern. Tastatur: auf dem Rad rechts/links um einen Tick, auf/ab in
 * der Reihenfolge nach innen/außen, auf dem Spielfeld um einen halben Meter; Esc bricht das Ziehen ab.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Scan, ZoomIn, ZoomOut } from 'lucide-react';
import { Knopf } from '../../fundament';
import { einreihen, figurenAuf, ortName, type Brett, type Figur, type Ort } from './brett';
import {
  ABLAGEN, HEX, HEX_PFAD, abstand, allesZeigen, amBand, aufteilen, ersteSicht, istIn, kartenStein, massstab, meterText, nummerPlatz, ortBei, plaetze, schildBei, stelleBei,
  vergroessern, zuBild, zuMeter, SICHT_MAX, SICHT_MIN, type Aufteilung, type Punkt, type Sicht,
} from './geometrie';
import { Figurscheibe } from './symbole';
import type { Gezogen, Zugziel } from './runde';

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
}

type Bereich = 'rad' | 'karte';
/** nicht dichter: der Ersatzdienst verwirft sonst Nachrichten (vermittlung.ts) */
const SENDEN_ALLE_MS = 120;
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

interface MarkerProps {
  figur: Figur; bereich: Bereich; ziel: Punkt; r: number; aufteilung?: Aufteilung; sofort: boolean;
  gewaehlt: boolean; rand: boolean; ziehbar: boolean; beschriftung: string;
  onTaste: (e: React.KeyboardEvent, f: Figur, bereich: Bereich) => void; onZeigen: (id: string | null) => void;
}
const Marker: React.FC<MarkerProps> = ({ figur, bereich, ziel, r, aufteilung, sofort, gewaehlt, rand, ziehbar, beschriftung, onTaste, onZeigen }) => {
  const ref = useRef<SVGGElement>(null);
  useGleiten(ref, ziel, sofort, aufteilung, bereich === 'rad' ? figur.ort : undefined);
  const nummer = figur.name.match(/ (\d{1,2})$/)?.[1];
  const np = nummerPlatz(aufteilung ?? null, figur.ort, r);
  return (
    <g
      ref={ref} data-figur={figur.id} data-bereich={bereich} role="button" tabIndex={0} aria-pressed={gewaehlt} aria-label={beschriftung}
      className={`group outline-none touch-none ${ziehbar ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
      onKeyDown={(e) => onTaste(e, figur, bereich)} onPointerEnter={() => onZeigen(figur.id)} onPointerLeave={() => onZeigen(null)}
    >
      <circle r={r * 1.15} fill="transparent" />
      <circle r={r * 1.13} fill="none" strokeWidth={r * (gewaehlt ? 0.16 : 0.09)} className={gewaehlt ? 'stroke-gold-hell' : `group-focus-visible:stroke-gold-hell ${rand ? 'stroke-schrift' : 'stroke-transparent'}`} />
      <Figurscheibe symbol={figur.symbol} farbe={figur.farbe} r={r} />
      {nummer && (
        <g transform={`translate(${np.x} ${np.y}) scale(${r / 27})`}>
          <circle r={12} className="fill-seite stroke-rahmen" strokeWidth={1.5} /><text textAnchor="middle" dy="5.5" fontSize={16} className="fill-schrift font-bold">{nummer}</text>
        </g>
      )}
    </g>
  );
};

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
    {a.felder.map((f, n) => (
      <rect
        key={n} x={f.x + 1.5} y={f.y + 1.5} width={f.b - 3} height={f.h - 3} rx={6} strokeWidth={ziel === n ? 2.5 : 1}
        className={`${ziel === n ? 'fill-rahmen stroke-gold-hell' : n % 5 ? 'fill-flaeche stroke-rahmen' : 'fill-rahmen stroke-leise'}`}
      />
    ))}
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

/** Zahlen über den Markern, damit sie auch auf besetzten Feldern zu lesen sind */
const Zahlen = React.memo<{ a: Aufteilung; /** volle Felder (Nummern, durch Komma getrennt): Zahl kräftiger */ voll: string }>(({ a, voll }) => {
  const kraeftig = new Set(voll.split(',').map(Number));
  const fs = Math.min(17, Math.max(10, Math.min(a.felder[0].b, a.felder[0].h) * 0.22));
  return (
    <g className="pointer-events-none" aria-hidden="true">
      {a.felder.map((f, n) => (
        <text key={n} x={f.x + 6} y={f.y + 4 + fs} fontSize={n % 5 ? fs : fs * 1.2} strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }} className={`font-titel font-bold ${kraeftig.has(n) && voll ? 'fill-schrift stroke-seite' : n % 5 ? 'fill-leise stroke-flaeche' : `${n ? 'fill-schrift' : 'fill-gold-hell'} stroke-rahmen`}`}>{n}</text>
      ))}
    </g>
  );
});
Zahlen.displayName = 'Zahlen';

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
  | { art: 'zwei' };
/** was gerade gezogen wird: auf dem Rad in Bildpunkten, auf dem Spielfeld in Metern */
interface Zug { id: string; bereich: Bereich; p: Punkt }

export const Brettflaeche: React.FC<BrettflaecheProps> = ({ brett, gezogen, nameVon, gewaehlt, onWaehlen, darfZiehen, istMeine, eigeneZeigen, onZug, onOrdnen, onTicks, onGehen, onZiehen }) => {
  const kasten = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null);
  const { b, h } = useGroesse(kasten);
  const a = useMemo(() => aufteilen(b, h), [b, h]);
  const [gewollt, setSicht] = useState<Sicht | null>(null);
  const sicht = gewollt ?? ersteSicht(a.karte);
  const [zug, setZug] = useState<Zug | null>(null);
  const [zeige, setZeige] = useState<string | null>(null);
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
      if (!istIn(p, jetzt.karte)) return;
      e.preventDefault();
      setSicht(vergroessern(jetzt.karte, s, Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode === 1 ? 33 : 1))) * 0.0018), p));
    };
    const finger = (e: TouchEvent) => { if (istIn(punkt(e.touches[0]), aktuell.current.a.karte) || (e.target as Element).closest?.('[data-figur]')) e.preventDefault(); };
    el.addEventListener('wheel', rad, { passive: false });
    el.addEventListener('touchstart', finger, { passive: false });
    return () => { el.removeEventListener('wheel', rad); el.removeEventListener('touchstart', finger); };
  }, []);

  const abbrechen = () => {
    const g = geste.current;
    if (g?.art === 'marker' && g.bewegt) onZiehen(g.id);
    geste.current = null;
    setZug(null);
  };

  aktuell.current = { a, sicht, puls: () => { const z = zug && alsZiel(zug); if (z) onZiehen(zug.id, z); } };
  const ziehtGerade = zug !== null;
  useEffect(() => {
    if (!ziehtGerade) return;
    // wer stillhält und misst, soll bei den anderen nicht verschwinden
    const puls = setInterval(() => aktuell.current.puls(), 2_000);
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); abbrechen(); } };
    window.addEventListener('keydown', taste, true);
    return () => { clearInterval(puls); window.removeEventListener('keydown', taste, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ziehtGerade]);

  const runter = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    const p = punkt(e);
    fokus.current = null;
    zeiger.current.set(e.pointerId, p);
    if (zeiger.current.size === 2) { abbrechen(); geste.current = { art: 'zwei' }; return; }
    const el = e.button === 0 ? (e.target as Element).closest<SVGGElement>('[data-figur]') : null;
    if (el) {
      const bereich = el.dataset.bereich as Bereich;
      // wo der Marker gerade zu sehen ist – er kann noch auf dem Weg zu seinem Platz sein
      const [x, y] = (el.getAttribute('transform')?.match(/-?[\d.]+/g) ?? ['0', '0']).map(Number);
      const q = bereich === 'karte' ? zuMeter(a.karte, sicht, p) : p;
      geste.current = { art: 'marker', bereich, id: el.dataset.figur!, start: p, griff: { x: x - q.x, y: y - q.y }, bewegt: false };
    } else geste.current = { art: 'flaeche', start: p, sicht: istIn(p, a.karte) ? sicht : null, bewegt: false };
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
      const k = a.karte, q = zuMeter(k, sicht, { x: Math.min(k.x + k.b, Math.max(k.x, p.x)), y: Math.min(k.y + k.h, Math.max(k.y, p.y)) });
      ziel = { x: q.x + g.griff.x, y: q.y + g.griff.y };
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
    if (!g) return;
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
    if ((!x && !y) || !darfZiehen(f)) return;
    if (bereich === 'rad' && x && typeof f.ort !== 'number') return;
    e.preventDefault();
    onWaehlen(f.id);
    fokus.current = { id: f.id, bereich };
    if (bereich === 'rad' && x) onTicks(f.id, x);
    else if (bereich === 'rad') onOrdnen(f.id, Math.max(0, figurenAuf(brett, f.ort).findIndex((z) => z.id === f.id) + y));
    else onGehen(f.id, { x: f.x + x * 0.5, y: f.y + y * 0.5 });
  };

  // Ein Zug mit der Tastatur sortiert die Marker neu; der Browser nimmt der verschobenen Figur dabei den Fokus
  useLayoutEffect(() => {
    const z = fokus.current;
    if (!z || document.activeElement !== document.body) return;
    svg.current?.querySelector<SVGGElement>(`[data-figur="${z.id}"][data-bereich="${z.bereich}"]`)?.focus({ preventScroll: true });
  });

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
  const jeFeld = new Map<Ort, number>();
  for (const f of vorschau) jeFeld.set(f.ort, (jeFeld.get(f.ort) ?? 0) + 1);
  const voll = [...jeFeld].filter(([ort, n]) => typeof ort === 'number' && n > 2).map(([ort]) => ort).join(',');
  const rk = r * sicht.s;
  const zielText = (f: Figur): string => {
    if (radZiel === null) return 'zurück';
    const da = figurenAuf({ ...brett, figuren: vorschau }, radZiel);
    return `${ortName(radZiel)}${da.length > 1 ? ` · ${da.findIndex((x) => x.id === f.id) + 1}. von ${da.length}` : ''}`;
  };
  const schilder = brett.figuren.flatMap((f) => {
    const g = fremd(f), weg = wege.find((w) => w.f.id === f.id);
    if (weg) return [<Schild key={`${f.id}k`} bei={weg.nach} hoehe={rk} a={a} stark text={meterText(weg.weite) + (weg.wer ? ` · ${nameVon(weg.wer)}` : '')} />];
    if (zug?.id === f.id) return [<Schild key={`${f.id}r`} bei={zug.p} hoehe={a.stein} a={a} ort={radZiel ?? undefined} stark text={zielText(f)} />];
    if (g && 'ort' in g) return [<Schild key={`${f.id}r`} bei={aufRad(f)} hoehe={a.stein} a={a} ort={g.ort} text={`${f.name} · ${nameVon(g.von)}`} />];
    if (zeige !== f.id && gewaehlt !== f.id) return [];
    const p = zuBild(k, sicht, f);
    return [
      <Schild key={`${f.id}r`} bei={orte.get(f.id)!} hoehe={a.stein} a={a} ort={f.ort} text={f.name} />,
      ...(istIn(p, k) ? [<Schild key={`${f.id}k`} bei={p} hoehe={rk} a={a} text={f.name} />] : []),
    ];
  });
  const strich = massstab(sicht.s);

  return (
    <div ref={kasten} className="relative w-full h-full min-h-[420px]">
      <svg
        ref={svg} role="group" aria-label="Spielbrett" width={a.b} height={a.h} viewBox={`0 0 ${a.b} ${a.h}`} className="absolute inset-0 select-none"
        onPointerDown={runter} onPointerMove={bewegt} onPointerUp={hoch} onPointerCancel={(e) => { zeiger.current.delete(e.pointerId); abbrechen(); }}
        onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
      >
        <defs>
          <pattern id="spielbrett-hex" patternUnits="userSpaceOnUse" width={HEX.breite} height={HEX.hoehe} patternTransform={`translate(${o.x} ${o.y}) scale(${sicht.s})`}>
            <path d={HEX_PFAD} fill="none" className="stroke-rahmen" strokeWidth={1.1 / sicht.s} />
          </pattern>
          <clipPath id="spielbrett-feld"><rect x={k.x} y={k.y} width={k.b} height={k.h} rx={10} /></clipPath>
        </defs>
        <Rad a={a} ziel={radZiel} />

        {/* Spielfeld */}
        <g role="group" aria-label="Spielfeld">
          <rect x={k.x} y={k.y} width={k.b} height={k.h} rx={10} className="fill-seite cursor-move" />
          {/* weit herausgezoomt wären die Sechsecke nur noch ein Grauschleier */}
          <rect x={k.x} y={k.y} width={k.b} height={k.h} rx={10} fill="url(#spielbrett-hex)" opacity={Math.min(1, Math.max(0, (sicht.s - 7) / 9))} className="pointer-events-none" />
          <g clipPath="url(#spielbrett-feld)">
            {wege.map(({ f, von, nach }) => (
              <g key={f.id} className="pointer-events-none">
                <circle cx={von.x} cy={von.y} r={rk} fill="none" strokeWidth={1.5} strokeDasharray="4 4" strokeOpacity={0.6} className="stroke-schrift" />
                <line x1={von.x} y1={von.y} x2={nach.x} y2={nach.y} strokeWidth={2} strokeDasharray="7 6" strokeOpacity={0.55} className="stroke-schrift" />
              </g>
            ))}
            <g transform={`translate(${o.x} ${o.y}) scale(${sicht.s})`}>
              {reihe.map((f) => (
                <Marker
                  key={f.id} figur={f} bereich="karte" ziel={aufKarte(f)} r={r * 0.94} sofort={zug?.id === f.id && zug.bereich === 'karte'} gewaehlt={gewaehlt === f.id}
                  rand={eigeneZeigen && istMeine(f)} ziehbar={darfZiehen(f)} beschriftung={`${f.name} auf dem Spielfeld${istMeine(f) ? ', deine Figur' : ''}`} onTaste={taste} onZeigen={setZeige}
                />
              ))}
            </g>
          </g>
          <rect x={k.x} y={k.y} width={k.b} height={k.h} rx={10} fill="none" strokeWidth={1.5} className="stroke-rahmen pointer-events-none" />
          <g transform={`translate(${k.x + 14} ${k.y + k.h - 14})`} className="pointer-events-none" aria-hidden="true">
            <path d={`M0 -7V0H${strich * sicht.s}V-7`} fill="none" strokeWidth={1.5} className="stroke-schrift" />
            <text x={(strich * sicht.s) / 2} y={-7} textAnchor="middle" fontSize={12} strokeWidth={4} style={{ paintOrder: 'stroke' }} className="fill-schrift stroke-seite">{strich} m</text>
          </g>
        </g>

        {/* Marker auf dem Rad und in den Ablagen */}
        {radReihe.map((f) => {
          const g = fremd(f);
          return (
            <Marker
              key={f.id} figur={g && 'ort' in g ? { ...f, ort: g.ort } : f} bereich="rad" aufteilung={a} ziel={aufRad(f)} r={zug?.id === f.id ? a.stein : orte.get(f.id)!.r} sofort={zug?.id === f.id && zug.bereich === 'rad'} gewaehlt={gewaehlt === f.id}
              rand={eigeneZeigen && istMeine(f)} ziehbar={darfZiehen(f)} beschriftung={`${f.name}, ${ortName(f.ort)}${istMeine(f) ? ', deine Figur' : ''}`} onTaste={taste} onZeigen={setZeige}
            />
          );
        })}
        <Zahlen a={a} voll={voll} />
        {schilder}
      </svg>
      <div className={`absolute flex gap-1.5 ${a.knoepfe ? '' : 'flex-col'}`} style={a.knoepfe ? { left: a.knoepfe.x, top: a.knoepfe.y } : { right: a.b - k.x - k.b + 8, top: k.y + 8 }}>
        <Knopf nurSymbol aria-label="Vergrößern" title="Vergrößern (Mausrad)" disabled={sicht.s >= SICHT_MAX} onClick={() => setSicht(vergroessern(k, sicht, 1.4, { x: k.x + k.b / 2, y: k.y + k.h / 2 }))}><ZoomIn size={18} aria-hidden /></Knopf>
        <Knopf nurSymbol aria-label="Verkleinern" title="Verkleinern (Mausrad)" disabled={sicht.s <= SICHT_MIN} onClick={() => setSicht(vergroessern(k, sicht, 1 / 1.4, { x: k.x + k.b / 2, y: k.y + k.h / 2 }))}><ZoomOut size={18} aria-hidden /></Knopf>
        <Knopf nurSymbol aria-label="Alle Figuren zeigen" title="Alle Figuren zeigen" onClick={() => setSicht(allesZeigen(k, brett.figuren))}><Scan size={18} aria-hidden /></Knopf>
      </div>
    </div>
  );
};
