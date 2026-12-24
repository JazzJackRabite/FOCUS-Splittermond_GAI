/**
 * Spielbrett: Zeichnung auf dem Spielfeld. Alles steht in Metern wie die Figuren und wächst beim Vergrößern mit.
 * Bleibende Striche macht nur der Host; der Geiststift, der von selbst verschwindet, gehört allen (Entscheidung 24.12.2026).
 * Hier: Aufbau, Prüfung und Rechnen mit Strichen; übertragen und gespeichert werden sie in runde.ts.
 */
import { KARTE_RAND } from './brett';
import { FARBEN, istFarbe, type FarbId } from './symbole';
import { abstand, meterText, type Punkt } from './geometrie';
import { DINGE_HOECHSTENS, FELD_HOECHSTENS, dingLesen, eckenVon, type Ding } from './bilder';

export type Strichart = 'frei' | 'linie' | 'rechteck' | 'kreis';
export type Werkzeug = 'auswahl' | 'geist' | 'stift' | 'linie' | 'rechteck' | 'kreis' | 'radierer';
/** Die Farben der Figuren, dazu ein heller Ton für Mauern und Umrisse; Klassen ausgeschrieben, damit Tailwind sie findet */
export type Strichfarbe = FarbId | 'kreide';
export const STRICHFARBEN: { id: Strichfarbe; name: string; linie: string; flaeche: string }[] = [
  { id: 'kreide', name: 'Kreide', linie: 'stroke-schrift', flaeche: 'fill-schrift' },
  ...FARBEN.map((f) => ({ id: f.id, name: f.name, linie: { rubin: 'stroke-figur-rubin', bernstein: 'stroke-figur-bernstein', smaragd: 'stroke-figur-smaragd', saphir: 'stroke-figur-saphir', amethyst: 'stroke-figur-amethyst' }[f.id], flaeche: f.flaeche })),
];
export const strichfarbe = (id: Strichfarbe) => STRICHFARBEN.find((f) => f.id === id) ?? STRICHFARBEN[0];
export type Staerke = 1 | 2 | 3;
/** Strichbreite in Metern */
export const BREITE: Record<Staerke, number> = { 1: 0.06, 2: 0.14, 3: 0.32 };
export const STAERKENAME: Record<Staerke, string> = { 1: 'dünn', 2: 'mittel', 3: 'dick' };

export interface Strich {
  id: string;
  /** Reihenfolge beim Zeichnen: höhere liegen oben */
  nr: number;
  art: Strichart; farbe: Strichfarbe; staerke: Staerke;
  /** Rechteck und Kreis: Fläche halb durchsichtig gefüllt */
  voll?: true;
  /** x, y, x, y … in Metern; Linie: Anfang und Ende, Rechteck: zwei Ecken, Kreis: Mitte und ein Punkt am Rand */
  p: number[];
}

/** Was auf dem Spielfeld liegt: Striche und Bilder in einer Liste, damit Reihenfolge und Zurücknehmen für beides gelten */
export type Feldelement = Strich | Ding;
export const istDing = (e: Feldelement): e is Ding => e.art === 'bild';
export const istStrich = (e: Feldelement): e is Strich => e.art !== 'bild';

export const PUNKTE_HOECHSTENS = 600;
export const STRICHE_HOECHSTENS = 600;
/** alle Zahlen zusammen: rund 250 KB im Browserspeicher und bei der Übertragung an alle, die dazukommen */
export const ZAHLEN_HOECHSTENS = 40_000;

const zahl = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= KARTE_RAND * 2;
export const cm = (x: number): number => Math.round(x * 100) / 100;
export const punkteLesen = (x: unknown): number[] | null => (Array.isArray(x) && x.length % 2 === 0 && x.length <= PUNKTE_HOECHSTENS * 2 && x.every(zahl) ? x.map(cm) : null);
const ARTEN: Strichart[] = ['frei', 'linie', 'rechteck', 'kreis'];
export const istStrichart = (x: unknown): x is Strichart => ARTEN.includes(x as Strichart);
export const istStrichfarbe = (x: unknown): x is Strichfarbe => x === 'kreide' || istFarbe(x);
export const istStaerke = (x: unknown): x is Staerke => x === 1 || x === 2 || x === 3;

export function strichLesen(x: unknown): Strich | null {
  const s = x as Partial<Strich> | null;
  if (!s || typeof s.id !== 'string' || !/^[a-z0-9]{6,32}$/.test(s.id) || !Number.isSafeInteger(s.nr) || !istStrichart(s.art) || !istStrichfarbe(s.farbe) || !istStaerke(s.staerke)) return null;
  const p = punkteLesen(s.p);
  if (!p || p.length < 2 || (s.art !== 'frei' && p.length !== 4)) return null;
  return { id: s.id, nr: s.nr!, art: s.art, farbe: s.farbe, staerke: s.staerke, ...(s.voll === true && s.art !== 'frei' && s.art !== 'linie' ? { voll: true as const } : {}), p };
}
/** Passt das Bild zu den anderen aufs Feld? Dasselbe Bild zählt nur einmal. Merkt es sich in `da`, wenn ja. */
function bildPasst(da: Map<string, Ding>, neu: Ding): boolean {
  if (da.has(neu.bild.hash)) return true;
  let bytes = neu.bild.bytes, punkte = neu.bild.breite * neu.bild.hoehe;
  for (const { bild } of da.values()) { bytes += bild.bytes; punkte += bild.breite * bild.hoehe; }
  if (bytes > FELD_HOECHSTENS.bytes || punkte > FELD_HOECHSTENS.punkte) return false;
  da.set(neu.bild.hash, neu);
  return true;
}
/** nur Gültiges, jede Kennung einmal, in der Reihenfolge des Zeichnens */
export function zeichnungLesen(x: unknown): Feldelement[] {
  const da = new Map<string, Feldelement>();
  let zahlen = 0, dinge = 0;
  const bilder = new Map<string, Ding>();
  for (const roh of Array.isArray(x) ? x.slice(0, STRICHE_HOECHSTENS + DINGE_HOECHSTENS) : []) {
    const e = dingLesen(roh) ?? strichLesen(roh);
    if (!e || da.has(e.id) || (istDing(e) ? ++dinge > DINGE_HOECHSTENS || !bildPasst(bilder, e) : (zahlen += e.p.length) > ZAHLEN_HOECHSTENS)) continue;
    da.set(e.id, e);
  }
  return [...da.values()].sort((a, b) => a.nr - b.nr);
}
export const passtNoch = (z: Feldelement[], neu: Feldelement): boolean => (istDing(neu)
  ? z.filter(istDing).length < DINGE_HOECHSTENS && bildPasst(new Map(z.filter(istDing).map((d) => [d.bild.hash, d])), neu)
  : z.filter(istStrich).length < STRICHE_HOECHSTENS && z.reduce((n, a) => n + (istDing(a) ? 0 : a.p.length), neu.p.length) <= ZAHLEN_HOECHSTENS);

// ---------------------------------------------------------------- Rechnen
const punkt = (p: number[], i: number): Punkt => ({ x: p[i * 2], y: p[i * 2 + 1] });
function zurStrecke(q: Punkt, a: Punkt, b: Punkt): number {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l)) : 0;
  return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
}

/** Punkte weglassen, die weniger als `genau` Meter neben der Linie liegen (Douglas-Peucker), bis auch die Höchstzahl passt */
export function vereinfachen(p: number[], genau: number): number[] {
  const n = p.length / 2;
  if (n < 3) return p.map(cm);
  const bleibt = new Uint8Array(n);
  bleibt[0] = bleibt[n - 1] = 1;
  const offen: [number, number][] = [[0, n - 1]];
  while (offen.length) {
    const [a, b] = offen.pop()!;
    let weit = genau, wo = -1;
    for (let i = a + 1; i < b; i++) { const d = zurStrecke(punkt(p, i), punkt(p, a), punkt(p, b)); if (d > weit) { weit = d; wo = i; } }
    if (wo > 0) { bleibt[wo] = 1; offen.push([a, wo], [wo, b]); }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (bleibt[i]) out.push(cm(p[i * 2]), cm(p[i * 2 + 1]));
  return out.length > PUNKTE_HOECHSTENS * 2 ? vereinfachen(p, genau * 1.6) : out;
}

/** Pfad eines Freihandstrichs: weich durch die Mitten zwischen den Punkten */
export function freiPfad(p: number[]): string {
  const n = p.length / 2, z = (x: number) => String(Math.round(x * 1000) / 1000);
  if (!n) return '';
  if (n === 1) return `M${z(p[0])} ${z(p[1])}h0.001`;
  let d = `M${z(p[0])} ${z(p[1])}`;
  for (let i = 1; i < n - 1; i++) d += `Q${z(p[i * 2])} ${z(p[i * 2 + 1])} ${z((p[i * 2] + p[i * 2 + 2]) / 2)} ${z((p[i * 2 + 1] + p[i * 2 + 3]) / 2)}`;
  return `${d}L${z(p[n * 2 - 2])} ${z(p[n * 2 - 1])}`;
}

/** Umschalttaste: Linie in Schritten von 45°, Quadrat, Kreis mit Halbmesser in halben Metern */
export function begradigt(art: Strichart, von: Punkt, nach: Punkt): Punkt {
  const dx = nach.x - von.x, dy = nach.y - von.y, l = Math.hypot(dx, dy);
  if (!l) return nach;
  if (art === 'rechteck') { const s = Math.max(Math.abs(dx), Math.abs(dy)); return { x: von.x + (dx < 0 ? -s : s), y: von.y + (dy < 0 ? -s : s) }; }
  if (art === 'kreis') { const r = Math.max(0.5, Math.round(l * 2) / 2); return { x: von.x + (dx / l) * r, y: von.y + (dy / l) * r }; }
  const w = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), weit = dx * Math.cos(w) + dy * Math.sin(w);
  return { x: von.x + Math.cos(w) * weit, y: von.y + Math.sin(w) * weit };
}

/** Maß, das beim Zeichnen danebensteht; Freihand hat keines */
export function mass(art: Strichart | 'geist', p: number[]): string {
  if (p.length !== 4 || art === 'frei' || art === 'geist') return '';
  const a = punkt(p, 0), b = punkt(p, 1);
  if (art === 'rechteck') return `${meterText(Math.abs(a.x - b.x)).replace(' m', '')} × ${meterText(Math.abs(a.y - b.y))}`;
  return art === 'kreis' ? `Radius ${meterText(abstand(a, b))}` : meterText(abstand(a, b));
}

/** Trifft der Radierer (Halbmesser `weit` in Metern) diesen Strich? Bei gefüllten Flächen zählt auch das Innere. */
export function trifft(s: Strich, q: Punkt, weit: number): boolean {
  const w = weit + BREITE[s.staerke] / 2, a = punkt(s.p, 0);
  if (s.p.length === 2) return abstand(a, q) <= w;
  const b = punkt(s.p, 1);
  if (s.art === 'kreis') { const d = abstand(a, q), r = abstand(a, b); return s.voll ? d <= r + w : Math.abs(d - r) <= w; }
  if (s.art === 'rechteck') {
    const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)], [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const in_ = (m: number) => q.x >= x1 - m && q.x <= x2 + m && q.y >= y1 - m && q.y <= y2 + m;
    return in_(w) && (!!s.voll || !(q.x > x1 + w && q.x < x2 - w && q.y > y1 + w && q.y < y2 - w));
  }
  for (let i = 1; i < s.p.length / 2; i++) if (zurStrecke(q, punkt(s.p, i - 1), punkt(s.p, i)) <= w) return true;
  return false;
}

/** äußerste Punkte, damit „Alles zeigen“ auch die Zeichnung erfasst */
export function ecken(z: Feldelement[]): Punkt[] {
  return z.flatMap((s) => {
    if (istDing(s)) return eckenVon(s);
    const xs = s.p.filter((_, i) => i % 2 === 0), ys = s.p.filter((_, i) => i % 2 === 1), r = s.art === 'kreis' ? abstand(punkt(s.p, 0), punkt(s.p, 1)) : 0;
    const x = r ? [s.p[0] - r, s.p[0] + r] : [Math.min(...xs), Math.max(...xs)], y = r ? [s.p[1] - r, s.p[1] + r] : [Math.min(...ys), Math.max(...ys)];
    return [{ x: x[0], y: y[0] }, { x: x[1], y: y[1] }];
  });
}
