/**
 * Spielbrett: Aufteilung der Zeichenfläche in Bildpunkten, passend zur Größe, die das Fenster hergibt.
 *
 * Außen läuft das Rad der Zeit als Band aus 50 Feldern um das Spielfeld, Feld 0 links oben, im Uhrzeigersinn – so
 * aufgeteilt, dass in jeder Ecke ein Fünferfeld liegt. Darunter Vorrat, Abwarten und Bereithalten. Innen das Spielfeld:
 * es hat eigene Koordinaten in Metern (brett.ts) und wird über die `Sicht` in Bildpunkte umgerechnet. Jeder Browser teilt
 * für sich auf; übertragen werden nur Feldnummern und Meter.
 */
import { FELDER, figurenAuf, type Brett, type Ort } from './brett';

export interface Punkt { x: number; y: number }
export interface Rechteck { x: number; y: number; b: number; h: number }
export type Ablage = 'vorrat' | 'abwarten' | 'bereithalten';
export const ABLAGEN: Ablage[] = ['vorrat', 'abwarten', 'bereithalten'];

export interface Aufteilung {
  b: number; h: number;
  felder: Rechteck[];
  /** Richtung vom Feld zum Spielfeld: dort steht, wer zuerst da war */
  innen: Punkt[];
  karte: Rechteck;
  ablagen: Record<Ablage, Rechteck>;
  /** Platz für den Namen der Ablage: links daneben, bei wenig Breite darüber */
  ablageTitel: 'links' | 'oben';
  /** Platz für die Knöpfe zum Vergrößern: rechts neben den Ablagen; bei wenig Breite im Spielfeld */
  knoepfe: Punkt | null;
  /** Halbmesser der Marker auf dem Rad (in vollen Feldern kleiner, siehe `steinAuf`) */
  stein: number;
}

const zwischenwert = (von: number, x: number, bis: number): number => Math.min(bis, Math.max(von, x));

export function aufteilen(breite: number, hoehe: number): Aufteilung {
  const b = Math.max(300, breite), h = Math.max(320, hoehe);
  const ablageTitel = b < 760 ? 'oben' : 'links';
  const ablageHoehe = ablageTitel === 'oben' ? 62 : zwischenwert(46, h * 0.075, 64);
  const radHoehe = h - ablageHoehe - 8;
  // Felder je Zeile: Ecken auf 0, 15, 25, 40 – hochkant 0, 10, 25, 35, sehr breit 0, 20, 25, 45
  const seite = b / radHoehe;
  const spalten = seite < 1 ? 11 : seite > 2.6 ? 21 : 16;
  const zeilen = FELDER / 2 - spalten;
  const fb = b / spalten;
  const tiefe = zwischenwert(30, Math.min(radHoehe * 0.115, fb * 1.15), 96);
  const fh = (radHoehe - 2 * tiefe) / zeilen;
  const felder: Rechteck[] = [], innen: Punkt[] = [];
  for (let n = 0; n < FELDER; n++) {
    if (n < spalten) { felder.push({ x: n * fb, y: 0, b: fb, h: tiefe }); innen.push({ x: 0, y: 1 }); } else if (n < spalten + zeilen) {
      felder.push({ x: b - tiefe, y: tiefe + (n - spalten) * fh, b: tiefe, h: fh }); innen.push({ x: -1, y: 0 });
    } else if (n < 2 * spalten + zeilen) {
      felder.push({ x: b - (n - spalten - zeilen + 1) * fb, y: radHoehe - tiefe, b: fb, h: tiefe }); innen.push({ x: 0, y: -1 });
    } else { felder.push({ x: 0, y: radHoehe - tiefe - (n - 2 * spalten - zeilen + 1) * fh, b: tiefe, h: fh }); innen.push({ x: 1, y: 0 }); }
  }
  const luft = 6, y = radHoehe + 8, knopfBreite = ablageTitel === 'links' ? 3 * 44 + 2 * 6 + 8 : 0, frei = b - 2 * 8 - knopfBreite;
  const anteil = [0.4, 0.3, 0.3];
  const ablagen = {} as Record<Ablage, Rechteck>;
  let x = 0;
  ABLAGEN.forEach((a, i) => { ablagen[a] = { x, y, b: frei * anteil[i], h: ablageHoehe }; x += frei * anteil[i] + 8; });
  return {
    b, h, felder, innen, ablagen, ablageTitel,
    knoepfe: knopfBreite ? { x: b - knopfBreite + 8, y: y + (ablageHoehe - 44) / 2 } : null,
    karte: { x: tiefe + luft, y: tiefe + luft, b: b - 2 * (tiefe + luft), h: radHoehe - 2 * (tiefe + luft) },
    stein: zwischenwert(9, Math.min(fb, fh, tiefe) * 0.35, 26),
  };
}

export const mitte = (r: Rechteck): Punkt => ({ x: r.x + r.b / 2, y: r.y + r.h / 2 });
export const istIn = (p: Punkt, r: Rechteck): boolean => p.x >= r.x && p.x <= r.x + r.b && p.y >= r.y && p.y <= r.y + r.h;

/** Länge eines Felds von innen nach außen und quer dazu */
const laengsQuer = (a: Aufteilung, feld: number): [number, number] => { const f = a.felder[feld]; return a.innen[feld].x ? [f.b, f.h] : [f.h, f.b]; };

/** Halbmesser der Marker an einem Ort: ab vier auf einem Feld so klein, dass sie in zwei Reihen passen */
export function steinAuf(a: Aufteilung, ort: Ort, anzahl: number): number {
  if (typeof ort !== 'number' || anzahl <= 3) return a.stein;
  const [laengs, quer] = laengsQuer(a, ort);
  return Math.max(7, Math.min(a.stein, 1.08 * Math.min(quer / 4 - 1, laengs / (2 * Math.ceil(anzahl / 2)) - 1)));
}

/** Mittelpunkt des n-ten von `anzahl` Markern an einem Ort */
export function platz(a: Aufteilung, ort: Ort, n: number, anzahl: number): Punkt {
  if (typeof ort === 'number') {
    const f = a.felder[ort], r = steinAuf(a, ort, anzahl), m = mitte(f), i = a.innen[ort];
    // allein: etwas aus der Ecke mit der Zahl gerückt
    if (anzahl === 1) return { x: m.x + Math.min(4, f.b / 2 - r - 1), y: m.y + Math.min(4, f.h / 2 - r - 1) };
    const [laengs, quer] = laengsQuer(a, ort);
    if (anzahl > 3) {
      // zwei Reihen: innen links, innen rechts, dahinter die nächsten beiden …
      const reihen = Math.ceil(anzahl / 2), weit = Math.min((reihen - 1) * (r + 1), laengs / 2 - r - 1), seitlich = Math.min(r + 1, quer / 2 - r - 1) * (n % 2 ? 1 : -1);
      const tief = weit - (Math.floor(n / 2) * 2 * weit) / (reihen - 1);
      return { x: m.x + i.x * tief + (i.x ? 0 : seitlich), y: m.y + i.y * tief + (i.x ? seitlich : 0) };
    }
    // von innen nach außen (GRW S. 157), abwechselnd links und rechts versetzt, damit alle zu sehen sind
    // die Zahl steht links oben: wer dieser Ecke am nächsten ist, rückt auf die andere Seite
    const vonDerZahl = i.x > 0 || i.y > 0 ? anzahl - 1 - n : n;
    const weit = laengs / 2 - r - 2, seitlich = Math.min(r + 1, quer / 2 - r - 1) * (vonDerZahl % 2 ? -1 : 1);
    const tief = weit - (n * 2 * weit) / (anzahl - 1);
    return { x: m.x + i.x * tief + (i.x ? 0 : seitlich), y: m.y + i.y * tief + (i.x ? seitlich : 0) };
  }
  const f = a.ablagen[ort], r = a.stein;
  const start = f.x + r + (a.ablageTitel === 'oben' ? 8 : ort === 'bereithalten' ? 134 : ort === 'abwarten' ? 106 : 88);
  const schritt = Math.min(r * 2 + 8, (f.x + f.b - r - 8 - start) / Math.max(1, anzahl - 1));
  return { x: start + n * schritt, y: a.ablageTitel === 'oben' ? f.y + f.h - r - 6 : f.y + f.h / 2 };
}

/** Mitte eines Schilds zu einem Ort auf dem Rad: zum Spielfeld hin, damit es keinen Marker verdeckt */
export function schildBei(a: Aufteilung, ort: Ort, marker: Punkt, b: number, h: number): Punkt {
  if (typeof ort !== 'number') return { x: marker.x, y: a.ablagen[ort].y - h / 2 - 2 };
  const f = a.felder[ort], i = a.innen[ort], m = mitte(f);
  return i.x ? { x: m.x + i.x * (f.b / 2 + b / 2 + 4), y: m.y } : { x: m.x, y: m.y + i.y * (f.h / 2 + h / 2 + 4) };
}

/** Orte aller Marker auf dem Rad und in den Ablagen, mit ihrem Halbmesser */
export function plaetze(a: Aufteilung, brett: Brett): Map<string, Punkt & { r: number }> {
  const out = new Map<string, Punkt & { r: number }>();
  for (const ort of new Set(brett.figuren.map((f) => f.ort))) {
    const da = figurenAuf(brett, ort);
    const r = steinAuf(a, ort, da.length);
    da.forEach((f, i) => out.set(f.id, { ...platz(a, ort, i, da.length), r }));
  }
  return out;
}

/** Welcher Ort des Rads liegt unter diesem Punkt? null: Spielfeld oder daneben */
export function ortBei(a: Aufteilung, p: Punkt): Ort | null {
  for (const s of ABLAGEN) if (istIn(p, { ...a.ablagen[s], y: a.ablagen[s].y - 4, h: a.ablagen[s].h + 8 })) return s;
  // ein Stück weit ins Spielfeld hinein gilt noch das Feld: so genau muss niemand zielen
  const k = a.karte, rand = a.stein * 0.7;
  if (istIn(p, { x: k.x + rand, y: k.y + rand, b: k.b - 2 * rand, h: k.h - 2 * rand })) return null;
  let bestes = 0, weite = Infinity;
  a.felder.forEach((f, n) => {
    const d = Math.hypot(Math.max(f.x - p.x, 0, p.x - f.x - f.b), Math.max(f.y - p.y, 0, p.y - f.y - f.h));
    if (d < weite) { weite = d; bestes = n; }
  });
  return weite <= Math.max(rand + 8, 20) ? bestes : null;
}

/** Welcher von `anzahl` Plätzen an diesem Ort liegt am nächsten? (0 = ganz innen) */
export function stelleBei(a: Aufteilung, ort: Ort, anzahl: number, p: Punkt): number {
  let beste = 0, weite = Infinity;
  for (let i = 0; i < anzahl; i++) { const q = platz(a, ort, i, anzahl), d = abstand(p, q); if (d < weite) { weite = d; beste = i; } }
  return beste;
}

/** Zwischenpunkt auf dem Weg zweier Felder: am Band entlang, auf dem kürzeren Weg (t von 0 bis 1) */
export function amBand(a: Aufteilung, von: number, nach: number, start: Punkt, ziel: Punkt, t: number): Punkt {
  let d = nach - von;
  if (d > FELDER / 2) d -= FELDER; else if (d < -FELDER / 2) d += FELDER;
  const u = von + d * t, g = Math.floor(u), rest = u - g;
  const bei = (n: number) => mitte(a.felder[((n % FELDER) + FELDER) % FELDER]);
  const p = bei(g), q = bei(g + 1), mv = bei(von), mn = bei(nach);
  // Abstand zur Feldmitte am Anfang geht in den am Ende über
  const vx = start.x - mv.x, vy = start.y - mv.y, nx = ziel.x - mn.x, ny = ziel.y - mn.y;
  return { x: p.x + (q.x - p.x) * rest + vx + (nx - vx) * t, y: p.y + (q.y - p.y) * rest + vy + (ny - vy) * t };
}

/** Platz der kleinen Nummer an einem Marker auf dem Rad: seitlich, damit sie im Stapel nicht verschwindet */
export function nummerPlatz(a: Aufteilung | null, ort: Ort, r: number): Punkt {
  const quer = a && typeof ort === 'number' && a.innen[ort].x !== 0;
  return quer ? { x: r * 0.8, y: r * 0.62 } : { x: r * 0.72, y: r * 0.72 };
}

// ---------------------------------------------------------------- Spielfeld
/** Ausschnitt des Spielfelds: Mitte in Metern und Bildpunkte je Meter */
export interface Sicht { x: number; y: number; s: number }
export const SICHT_MIN = 5;
export const SICHT_MAX = 110;

/** Anfang: rund 24 Meter breit, die Mitte in der Mitte */
export const ersteSicht = (k: Rechteck): Sicht => ({ x: 0, y: 0, s: zwischenwert(20, k.b / 24, 60) });
export const zuBild = (k: Rechteck, s: Sicht, p: Punkt): Punkt => ({ x: k.x + k.b / 2 + (p.x - s.x) * s.s, y: k.y + k.h / 2 + (p.y - s.y) * s.s });
export const zuMeter = (k: Rechteck, s: Sicht, p: Punkt): Punkt => ({ x: s.x + (p.x - k.x - k.b / 2) / s.s, y: s.y + (p.y - k.y - k.h / 2) / s.s });

/** Vergrößern um einen Bildpunkt, unter dem derselbe Ort bleibt */
export function vergroessern(k: Rechteck, s: Sicht, faktor: number, um: Punkt): Sicht {
  const m = zuMeter(k, s, um), neu = zwischenwert(SICHT_MIN, s.s * faktor, SICHT_MAX);
  return { s: neu, x: m.x - (um.x - k.x - k.b / 2) / neu, y: m.y - (um.y - k.y - k.h / 2) / neu };
}

/** Ausschnitt, in dem alle Figuren zu sehen sind */
export function allesZeigen(k: Rechteck, punkte: Punkt[]): Sicht {
  if (!punkte.length) return ersteSicht(k);
  const xs = punkte.map((p) => p.x), ys = punkte.map((p) => p.y);
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, s: zwischenwert(SICHT_MIN, Math.min(k.b / (x2 - x1 + 5), k.h / (y2 - y1 + 4)), 60) };
}

/** Halbmesser eines Markers auf dem Spielfeld in Metern: 1 m Durchmesser; ganz klein gezoomt bleibt er sichtbar */
export const kartenStein = (s: number): number => Math.max(0.5, 7 / s);

/** Sechsecke mit 1 m Abstand gegenüberliegender Seiten, Spitze oben; Kachel 1 m × √3 m */
export const HEX = { breite: 1, hoehe: Math.sqrt(3) };
const e = 1 / Math.sqrt(3);
const z = (x: number) => x.toFixed(4);
export const HEX_PFAD = `M0.5 0V${z(e / 2)}L1 ${z(e)}V${z(2 * e)}L0.5 ${z(2.5 * e)}V${z(3 * e)}M0.5 ${z(2.5 * e)}L0 ${z(2 * e)}V${z(e)}L0.5 ${z(e / 2)}`;

/** Länge für den Maßstab: rund, und auf dem Bild gut zu sehen */
export const massstab = (s: number): number => [1, 2, 5, 10, 20, 50].find((m) => m * s >= 64) ?? 50;

export const abstand = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.y - b.y);
export const meterText = (m: number): string => `${m.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;
