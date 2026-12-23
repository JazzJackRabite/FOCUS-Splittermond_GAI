/**
 * Spielbrett: Maße und Orte der Zeichnung in den Einheiten des SVG. Das Rad füllt immer das Quadrat von 0 bis 1000, Feld 0
 * steht oben, gezählt wird im Uhrzeigersinn. Der Streifen für den Vorrat liegt am Handy darunter (hoch), auf breiten
 * Bildschirmen links daneben (quer), damit das ganze Brett ohne Rollen zu sehen ist.
 */
import { FELDER, figurenAuf, type Brett, type Ort } from './brett';

export type Lage = 'hoch' | 'quer';
export interface Rechteck { x: number; y: number; b: number; h: number }
/** Zeichenfläche und Vorrat je Lage */
export const FLAECHE: Record<Lage, Rechteck> = { hoch: { x: 0, y: 0, b: 1000, h: 1124 }, quer: { x: -124, y: 0, b: 1124, h: 1000 } };
export const VORRAT: Record<Lage, Rechteck> = { hoch: { x: 2, y: 1014, b: 996, h: 106 }, quer: { x: -122, y: 2, b: 104, h: 996 } };
export const MITTE = 500;
export const STEIN = 27;
export const RAD = { innen: 268, zahl: 291, spur: 344, aussen: 490 };

export interface Punkt { x: number; y: number }

const bogen = (grad: number, r: number): Punkt => { const w = (grad - 90) * (Math.PI / 180); return { x: MITTE + r * Math.cos(w), y: MITTE + r * Math.sin(w) }; };
const JE_FELD = 360 / FELDER;
export const aufFeld = (feld: number, r: number): Punkt => bogen(feld * JE_FELD, r);

/** Umriss eines Felds */
export function feldPfad(feld: number): string {
  const a = (feld - 0.5) * JE_FELD, b = (feld + 0.5) * JE_FELD;
  const p = [bogen(a, RAD.innen), bogen(a, RAD.aussen), bogen(b, RAD.aussen), bogen(b, RAD.innen)].map((q) => `${q.x.toFixed(2)} ${q.y.toFixed(2)}`);
  return `M${p[0]}L${p[1]}A${RAD.aussen} ${RAD.aussen} 0 0 1 ${p[2]}L${p[3]}A${RAD.innen} ${RAD.innen} 0 0 0 ${p[0]}Z`;
}

/** halbe Scheibe in der Mitte: links Abwarten, rechts Bereithalten (wie in der Vorlage GRW S. 343) */
export function mittePfad(seite: 'abwarten' | 'bereithalten'): string {
  const r = RAD.innen - 12, x = MITTE + (seite === 'abwarten' ? -5 : 5);
  const h = Math.sqrt(r * r - 25);
  return `M${x} ${MITTE - h}A${r} ${r} 0 0 ${seite === 'abwarten' ? 0 : 1} ${x} ${MITTE + h}Z`;
}

/** Plätze in der linken Hälfte der Mitte, von oben innen nach außen; die rechte Hälfte ist gespiegelt */
const PLAETZE: Punkt[] = [];
for (let zeile = 0; zeile < 5; zeile++) for (let spalte = 0; spalte < 4; spalte++) {
  const p = { x: -42 - spalte * 58, y: -92 + zeile * 60 };
  if (Math.hypot(p.x, p.y) + STEIN < RAD.innen - 16) PLAETZE.push(p);
}

/** Mittelpunkt des n-ten von `anzahl` Steinen an einem Ort */
export function platz(ort: Ort, n: number, anzahl: number, lage: Lage): Punkt {
  if (typeof ort === 'number') {
    // von innen nach außen (GRW S. 157); bis drei nebeneinander, darüber rücken sie zusammen
    const schritt = Math.min(STEIN * 2 - 2, (RAD.aussen - STEIN + 8 - RAD.spur) / Math.max(1, anzahl - 1));
    return aufFeld(ort, RAD.spur + n * schritt);
  }
  if (ort === 'vorrat') {
    const v = VORRAT[lage];
    const schritt = Math.min(STEIN * 2 + 10, (lage === 'hoch' ? v.b - 76 : v.h - 110) / Math.max(1, anzahl - 1));
    return lage === 'hoch' ? { x: v.x + 38 + n * schritt, y: v.y + 66 } : { x: v.x + v.b / 2, y: v.y + 72 + n * schritt };
  }
  const p = PLAETZE[n % PLAETZE.length], versatz = Math.floor(n / PLAETZE.length) * 12;
  return { x: MITTE + (ort === 'abwarten' ? p.x : -p.x) + versatz, y: MITTE + p.y + versatz };
}

/** Orte aller Steine */
export function plaetze(brett: Brett, lage: Lage): Map<string, Punkt> {
  const out = new Map<string, Punkt>();
  for (const ort of new Set(brett.figuren.map((f) => f.ort))) {
    const da = figurenAuf(brett, ort);
    da.forEach((f, i) => out.set(f.id, platz(ort, i, da.length, lage)));
  }
  return out;
}

/** Welcher Ort liegt unter diesem Punkt? null: neben dem Brett */
export function ortBei({ x, y }: Punkt, lage: Lage): Ort | null {
  const v = VORRAT[lage];
  if (lage === 'hoch' ? y >= v.y - 6 : x <= v.x + v.b + 6) return 'vorrat';
  const d = Math.hypot(x - MITTE, y - MITTE);
  if (d < RAD.innen) return x < MITTE ? 'abwarten' : 'bereithalten';
  if (d > RAD.aussen + 45) return null;
  const grad = (Math.atan2(y - MITTE, x - MITTE) * 180) / Math.PI + 90;
  return ((Math.round(grad / JE_FELD) % FELDER) + FELDER) % FELDER;
}

const imRing = (p: Punkt): boolean => { const r = Math.hypot(p.x - MITTE, p.y - MITTE); return r > RAD.innen && r < RAD.aussen + 10; };

/** Platz der kleinen Nummer an einer Figur: auf dem Rad seitlich, damit sie im Stapel nicht unter der nächsten verschwindet */
export function nummerPlatz(p: Punkt): Punkt {
  const w = imRing(p) ? Math.atan2(p.y - MITTE, p.x - MITTE) + Math.PI / 2 + 0.35 : Math.PI / 4;
  return { x: STEIN * Math.cos(w), y: STEIN * Math.sin(w) };
}

/** Zwischenpunkt einer Bewegung (t von 0 bis 1): auf dem Rad entlang des Kreises, sonst gerade */
export function zwischen(a: Punkt, b: Punkt, t: number): Punkt {
  const ra = Math.hypot(a.x - MITTE, a.y - MITTE), rb = Math.hypot(b.x - MITTE, b.y - MITTE);
  if (!imRing(a) || !imRing(b)) return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  const wa = Math.atan2(a.y - MITTE, a.x - MITTE);
  let dw = Math.atan2(b.y - MITTE, b.x - MITTE) - wa;
  if (dw > Math.PI) dw -= 2 * Math.PI; else if (dw < -Math.PI) dw += 2 * Math.PI;
  const r = ra + (rb - ra) * t, w = wa + dw * t;
  return { x: MITTE + r * Math.cos(w), y: MITTE + r * Math.sin(w) };
}
