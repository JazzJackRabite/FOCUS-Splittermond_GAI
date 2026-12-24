/**
 * Spielbrett: Bilder auf dem Spielfeld (Dungeons, Gegenstände). Lage und Größe stehen in Metern, das Seitenverhältnis kommt
 * immer vom Bild. Nur der Host legt sie (Entscheidung 24.12.2026). Ebenen von unten: Boden, dann Gegenstände und
 * Zeichnung, obenauf die Figuren. Hier: Aufbau, Prüfung und Rechnen; die Daten liegen in bildlager.ts.
 */
import { KARTE_RAND, meter } from './brett';
import { BILDTYPEN, type Bildangabe } from '../runde/bilddatei';
import { kurz } from '../runde/kern';
import { abstand, type Punkt } from './geometrie';

export type { Bildangabe };
export interface Ding {
  art: 'bild';
  id: string;
  /** wie bei Strichen: höhere liegen oben */
  nr: number;
  bild: Bildangabe; name: string;
  /** Mitte in Metern, Breite in Metern, Drehung in Grad im Uhrzeigersinn */
  x: number; y: number; b: number; w: number;
  boden?: true;
  /** festgesetzt: Klicks gehen hindurch */
  fest?: true;
}
export const DINGE_HOECHSTENS = 120;
export const NAME_LAENGE = 60;
export const BREITE_MIN = 0.1;
export const BREITE_MAX = 200;
/** größtes Bild in Bytes; so viel braucht bei der Übertragung rund zehn Sekunden */
export const BYTES_HOECHSTENS = 8 * 1024 * 1024;
/**
 * alle verschiedenen Bilder auf dem Feld zusammen, in Bytes und Bildpunkten: Ausgepackt braucht jeder Punkt vier Bytes, und eine
 * winzige Datei kann ausgepackt sehr viel Platz brauchen. Ohne Grenze brächte ein Host die Browser der anderen zum Absturz.
 */
export const FELD_HOECHSTENS = { bytes: 300 * 1024 * 1024, punkte: 600e6 };

const zahl = (x: unknown, h: number): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= h;
/** größer macht `bildAufnehmen` keine */
const seite = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0 && (x as number) <= 8_192;
export const klemme = (von: number, x: number, bis: number): number => Math.min(bis, Math.max(von, x));
export const winkel = (w: number): number => Math.round((((w % 360) + 360) % 360) * 10) / 10 % 360;

export function bildangabeLesen(x: unknown): Bildangabe | null {
  const b = x as Partial<Bildangabe> | null;
  if (!b || typeof b.hash !== 'string' || !/^[0-9a-f]{64}$/.test(b.hash) || !BILDTYPEN.includes(b.typ!) || !seite(b.breite) || !seite(b.hoehe) || !Number.isInteger(b.bytes) || b.bytes! < 1 || b.bytes! > BYTES_HOECHSTENS) return null;
  return { hash: b.hash, typ: b.typ!, breite: b.breite, hoehe: b.hoehe, bytes: b.bytes! };
}
export function dingLesen(x: unknown): Ding | null {
  const d = x as Partial<Ding> | null, bild = bildangabeLesen(d?.bild);
  if (!d || !bild || typeof d.id !== 'string' || !/^[a-z0-9]{6,32}$/.test(d.id) || !Number.isSafeInteger(d.nr) || !zahl(d.x, KARTE_RAND * 2) || !zahl(d.y, KARTE_RAND * 2) || !zahl(d.b, BREITE_MAX) || d.b < BREITE_MIN || !zahl(d.w, 360)) return null;
  return { art: 'bild', id: d.id, nr: d.nr!, bild, name: kurz(typeof d.name === 'string' ? d.name : '', NAME_LAENGE) || 'Bild', x: meter(d.x), y: meter(d.y), b: meter(d.b), w: winkel(d.w), ...(d.boden === true ? { boden: true as const } : {}), ...(d.fest === true ? { fest: true as const } : {}) };
}

// ---------------------------------------------------------------- Rechnen
export const hoeheVon = (d: Pick<Ding, 'b' | 'bild'>): number => (d.b * d.bild.hoehe) / d.bild.breite;
const drehe = (p: Punkt, grad: number): Punkt => { const w = (grad * Math.PI) / 180, c = Math.cos(w), s = Math.sin(w); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }; };
/** Ecke (sx, sy je −1 oder 1), gedreht mit dem Bild */
export function eckeVon(d: Ding, sx: number, sy: number): Punkt {
  const p = drehe({ x: (sx * d.b) / 2, y: (sy * hoeheVon(d)) / 2 }, d.w);
  return { x: d.x + p.x, y: d.y + p.y };
}
/** alle vier, der Reihe nach außen herum */
export const eckenVon = (d: Ding): Punkt[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => eckeVon(d, x, y));
/** An einer Ecke gezogen: Die gegenüberliegende bleibt stehen, das Seitenverhältnis auch */
export function groesserBis(d: Ding, sx: number, sy: number, q: Punkt): Ding {
  const o = eckeVon(d, -sx, -sy), v = drehe({ x: q.x - o.x, y: q.y - o.y }, -d.w), voll = { x: sx * d.b, y: sy * hoeheVon(d) };
  const f = (v.x * voll.x + v.y * voll.y) / (voll.x ** 2 + voll.y ** 2);
  const b = meter(klemme(BREITE_MIN, d.b * f, BREITE_MAX)), m = drehe({ x: (sx * b) / 2, y: (sy * b * d.bild.hoehe) / d.bild.breite / 2 }, d.w);
  return { ...d, b, x: o.x + m.x, y: o.y + m.y };
}
/** Der Griff über dem Bild zeigt zur Maus; mit Raster in Schritten von 15° */
export function gedrehtZu(d: Ding, q: Punkt, raster: boolean): Ding {
  const w = (Math.atan2(q.y - d.y, q.x - d.x) * 180) / Math.PI + 90;
  return { ...d, w: winkel(raster ? Math.round(w / 15) * 15 : Math.round(w)) };
}
/** Maßstab: Die Strecke a–b im Bild soll `soll` Meter lang sein; a bleibt an seinem Platz */
export function nachStrecke(d: Ding, a: Punkt, b: Punkt, soll: number): Ding {
  const ist = abstand(a, b);
  if (!(ist > 0) || !(soll > 0)) return d;
  const f = klemme(BREITE_MIN, (d.b * soll) / ist, BREITE_MAX) / d.b;
  return { ...d, b: d.b * f, x: klemme(-KARTE_RAND, a.x + (d.x - a.x) * f, KARTE_RAND), y: klemme(-KARTE_RAND, a.y + (d.y - a.y) * f, KARTE_RAND) };
}
/** Größe beim ersten Legen: Boden füllt den Ausschnitt so weit, dass alle Griffe zu sehen sind, Gegenstände sind an der langen Seite 2 m */
export function ersteBreite(bild: Bildangabe, boden: boolean, ausschnitt: { b: number; h: number }): number {
  const v = bild.breite / bild.hoehe;
  return klemme(BREITE_MIN, boden ? Math.min(ausschnitt.b * 0.8, ausschnitt.h * 0.72 * v) : v >= 1 ? 2 : 2 * v, BREITE_MAX);
}
