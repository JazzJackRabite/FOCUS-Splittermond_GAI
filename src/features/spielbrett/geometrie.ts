/**
 * Spielbrett: Aufteilung der Zeichenfläche in Bildpunkten, passend zur Größe, die das Fenster hergibt.
 *
 * Außen läuft das Rad der Zeit als Bahn um das Spielfeld: gerade Seiten, an den Ecken große Bögen, 50 gleich breite, schmale
 * und lange Felder. Feld 0 liegt oben in der Mitte, gezählt wird im Uhrzeigersinn. Darunter Vorrat, Abwarten und Bereithalten.
 * Innen das Spielfeld: es hat eigene Koordinaten in Metern (brett.ts) und wird über die `Sicht` in Bildpunkte umgerechnet.
 * Jeder Browser teilt für sich auf; übertragen werden nur Feldnummern und Meter.
 */
import { FELDER, figurenAuf, type Brett, type Ort } from './brett';

export interface Punkt { x: number; y: number }
export interface Rechteck { x: number; y: number; b: number; h: number }
/** Rechteck mit runden Ecken */
export interface Rundeck extends Rechteck { r: number }
export type Ablage = 'vorrat' | 'abwarten' | 'bereithalten';
export const ABLAGEN: Ablage[] = ['vorrat', 'abwarten', 'bereithalten'];

export interface Feld {
  /** Umriss */
  pfad: string;
  mitte: Punkt;
  /** Richtung zum Spielfeld: dort steht, wer zuerst da war */
  innen: Punkt;
  /** Mitte der Zahl am inneren Ende */
  zahl: Punkt;
}
/** Die Bahn: Mittellinie als Rechteck mit runden Ecken, beiderseits die halbe Tiefe */
export interface Bahn {
  b: number; h: number;
  /** Halbmesser der Ecken an der Mittellinie; Abstand der Mittellinie vom Rand */
  r: number; rand: number;
  /** Länge eines Felds von innen nach außen, Breite an der Mittellinie */
  tiefe: number; feld: number;
}
export interface Aufteilung {
  b: number; h: number;
  bahn: Bahn;
  felder: Feld[];
  /** Umriss der ganzen Bahn außen */
  aussen: Rundeck;
  karte: Rundeck;
  ablagen: Record<Ablage, Rechteck>;
  /** Platz für den Namen der Ablage: links daneben, bei wenig Breite darüber */
  ablageTitel: 'links' | 'oben';
  /** Platz für die Knöpfe zum Zeichnen und Vergrößern: rechts neben den Ablagen; bei wenig Breite im Spielfeld */
  knoepfe: Punkt | null;
  /** Halbmesser der Marker auf dem Rad (in vollen Feldern kleiner, siehe `steinAuf`) */
  stein: number;
  /** Schriftgröße der Zahlen und der Streifen am inneren Ende, der für sie frei bleibt */
  schrift: number; zahlStreifen: number;
}

const zwischenwert = (von: number, x: number, bis: number): number => Math.min(bis, Math.max(von, x));
const rest = (x: number, n: number): number => ((x % n) + n) % n;

// ---------------------------------------------------------------- Bahn
/** Stücke der Mittellinie ab der Mitte oben, im Uhrzeigersinn: gerade (Anfang, Richtung) oder Viertelkreis (Mitte, Anfangswinkel) */
interface Stueck { laenge: number; gerade?: { von: Punkt; nach: Punkt }; bogen?: { um: Punkt; ab: number } }
function stuecke({ b, h, r, rand }: Bahn): Stueck[] {
  const l = rand, o = rand, re = b - rand, u = h - rand, viertel = (Math.PI / 2) * r, m = b / 2;
  const gerade = (x: number, y: number, dx: number, dy: number, laenge: number): Stueck => ({ laenge, gerade: { von: { x, y }, nach: { x: dx, y: dy } } });
  const bogen = (x: number, y: number, ab: number): Stueck => ({ laenge: viertel, bogen: { um: { x, y }, ab } });
  return [
    gerade(m, o, 1, 0, re - r - m), bogen(re - r, o + r, -Math.PI / 2),
    gerade(re, o + r, 0, 1, u - o - 2 * r), bogen(re - r, u - r, 0),
    gerade(re - r, u, -1, 0, re - l - 2 * r), bogen(l + r, u - r, Math.PI / 2),
    gerade(l, u - r, 0, -1, u - o - 2 * r), bogen(l + r, o + r, Math.PI),
    gerade(l + r, o, 1, 0, m - l - r),
  ];
}

/** Punkt auf der Bahn: `weg` in Feldern (0 = Mitte von Feld 0), `quer` von der Mittellinie nach außen; dazu die Richtung nach innen */
export function aufBahn(b: Bahn, weg: number, quer: number): Punkt & { innen: Punkt } {
  let s = rest(weg, FELDER) * b.feld;
  const alle = stuecke(b);
  for (const [i, st] of alle.entries()) {
    if (s > st.laenge && i < alle.length - 1) { s -= st.laenge; continue; }
    if (st.gerade) {
      const { von, nach } = st.gerade, innen = { x: -nach.y, y: nach.x };
      return { x: von.x + nach.x * s - innen.x * quer, y: von.y + nach.y * s - innen.y * quer, innen };
    }
    const { um, ab } = st.bogen!, w = ab + s / b.r, c = Math.cos(w), d = Math.sin(w);
    return { x: um.x + c * (b.r + quer), y: um.y + d * (b.r + quer), innen: { x: -c, y: -d } };
  }
  throw new Error('leere Bahn');
}

/** Umkehrung: wo auf der Bahn liegt dieser Punkt? null in der Mitte des Bretts, wo es keine eindeutige Antwort gibt */
export function vonBahn(b: Bahn, p: Punkt): { weg: number; quer: number } | null {
  const x1 = b.rand + b.r, x2 = b.b - b.rand - b.r, y1 = b.rand + b.r, y2 = b.h - b.rand - b.r;
  const c = { x: zwischenwert(x1, p.x, x2), y: zwischenwert(y1, p.y, y2) };
  const v = { x: p.x - c.x, y: p.y - c.y }, d = Math.hypot(v.x, v.y);
  if (d < 1e-6) return null;
  const waag = x2 - x1, senk = y2 - y1, viertel = (Math.PI / 2) * b.r, m = b.b / 2;
  const winkel = Math.atan2(v.y, v.x), im = (ab: number) => (winkel - ab) * b.r;
  let s: number;
  if (v.y < 0 && !v.x) s = p.x - m;
  else if (v.x > 0 && v.y < 0) s = waag / 2 + im(-Math.PI / 2);
  else if (v.x > 0 && !v.y) s = waag / 2 + viertel + (p.y - y1);
  else if (v.x > 0) s = waag / 2 + viertel + senk + im(0);
  else if (!v.x) s = waag / 2 + 2 * viertel + senk + (x2 - p.x);
  else if (v.y > 0) s = 1.5 * waag + 2 * viertel + senk + im(Math.PI / 2);
  else if (!v.y) s = 1.5 * waag + 3 * viertel + senk + (y2 - p.y);
  else s = -waag / 2 - viertel + (winkel + Math.PI) * b.r;
  return { weg: rest(s / b.feld, FELDER), quer: d - b.r };
}

/** Umriss eines Felds: die Ränder folgen der Bahn, die Trennlinien stehen quer dazu */
function feldPfad(b: Bahn, n: number): string {
  const t = b.tiefe / 2, stellen = [-0.5, 0.5];
  // wo eine Gerade in einen Bogen übergeht, braucht der Umriss einen Zwischenpunkt
  let s = 0;
  for (const st of stuecke(b)) { s += st.laenge; const u = rest(s / b.feld - n + FELDER / 2, FELDER) - FELDER / 2; if (Math.abs(u) < 0.499) stellen.push(u); }
  stellen.sort((x, y) => x - y);
  const fein: number[] = [];
  stellen.forEach((u, i) => { if (i) for (let j = 1; j <= 4; j++) fein.push(stellen[i - 1] + ((u - stellen[i - 1]) * j) / 4); else fein.push(u); });
  const z = (q: Punkt) => `${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
  return `M${[...fein.map((u) => z(aufBahn(b, n + u, t))), ...fein.reverse().map((u) => z(aufBahn(b, n + u, -t)))].join('L')}Z`;
}

export function aufteilen(breite: number, hoehe: number): Aufteilung {
  const b = Math.max(300, breite), h = Math.max(320, hoehe);
  const ablageTitel = b < 760 ? 'oben' : 'links';
  const ablageHoehe = ablageTitel === 'oben' ? 62 : zwischenwert(46, h * 0.075, 64);
  const radHoehe = h - ablageHoehe - 8, kurz = Math.min(b, radHoehe);
  const aussenR = kurz * RUNDUNG;
  const mitTiefe = (tiefe: number): Bahn => {
    const rand = tiefe / 2 + 1, r = aussenR - tiefe / 2, gerade = 2 * (b + radHoehe - 4 * rand - 4 * r);
    return { b, h: radHoehe, r, rand, tiefe, feld: (gerade + 2 * Math.PI * r) / FELDER };
  };
  // sehr breite Fenster: Die Felder werden breiter, also auch länger, damit sie schmal wirken
  const entwurf = mitTiefe(kurz * TIEFE);
  const bahn = mitTiefe(zwischenwert(50, Math.max(entwurf.tiefe, Math.min(kurz * 0.23, entwurf.feld * 2)), 180));
  const { r, tiefe } = bahn;
  // an der schmalsten Stelle, innen in den Bögen, müssen zwei Ziffern Platz haben
  const engste = (bahn.feld * (r - tiefe / 2)) / r;
  const schrift = zwischenwert(9, Math.min(bahn.feld * 0.27, engste * 0.5), 19), zahlStreifen = schrift * 1.9 + 3;
  const felder = Array.from({ length: FELDER }, (_, n): Feld => {
    const { innen, ...mitte } = aufBahn(bahn, n, 0), { x, y } = aufBahn(bahn, n, -tiefe / 2 + 2 + zahlStreifen / 2);
    return { pfad: feldPfad(bahn, n), mitte, innen, zahl: { x, y } };
  });
  const luft = 6, y = radHoehe + 8, knopfBreite = ablageTitel === 'links' ? 4 * 44 + 3 * 6 + 8 : 0, frei = b - 2 * 8 - knopfBreite;
  const anteil = [0.4, 0.3, 0.3];
  const ablagen = {} as Record<Ablage, Rechteck>;
  let x = 0;
  ABLAGEN.forEach((a, i) => { ablagen[a] = { x, y, b: frei * anteil[i], h: ablageHoehe }; x += frei * anteil[i] + 8; });
  const k = tiefe + 1 + luft;
  return {
    b, h, bahn, felder, ablagen, ablageTitel, schrift, zahlStreifen,
    knoepfe: knopfBreite ? { x: b - knopfBreite + 8, y: y + (ablageHoehe - 44) / 2 } : null,
    aussen: { x: 1, y: 1, b: b - 2, h: radHoehe - 2, r: aussenR },
    karte: { x: k, y: k, b: b - 2 * k, h: radHoehe - 2 * k, r: Math.max(10, aussenR - k) },
    stein: zwischenwert(8, bahn.feld * 0.28, 19),
  };
}
/** Länge der Felder und Rundung der Ecken, gemessen an der kürzeren Seite */
const TIEFE = 0.19;
const RUNDUNG = 0.35;

export const mitte = (r: Rechteck): Punkt => ({ x: r.x + r.b / 2, y: r.y + r.h / 2 });
export const istIn = (p: Punkt, r: Rechteck): boolean => p.x >= r.x && p.x <= r.x + r.b && p.y >= r.y && p.y <= r.y + r.h;
/** nächster Punkt innerhalb des Rechtecks mit runden Ecken */
export function hinein(p: Punkt, k: Rundeck): Punkt {
  const q = { x: zwischenwert(k.x, p.x, k.x + k.b), y: zwischenwert(k.y, p.y, k.y + k.h) };
  const c = { x: zwischenwert(k.x + k.r, q.x, k.x + k.b - k.r), y: zwischenwert(k.y + k.r, q.y, k.y + k.h - k.r) }, d = abstand(q, c);
  return d <= k.r ? q : { x: c.x + ((q.x - c.x) * k.r) / d, y: c.y + ((q.y - c.y) * k.r) / d };
}
export const imRundeck = (p: Punkt, k: Rundeck): boolean => abstand(p, hinein(p, k)) < 0.01;

/** für die Marker frei: Anfang und Ende auf der Bahn, von innen nach außen */
const freierTeil = (a: Aufteilung): [number, number] => [-a.bahn.tiefe / 2 + 2 + a.zahlStreifen, a.bahn.tiefe / 2 - 3];

/** Halbmesser und Zahl der Reihen auf einem Feld: solange es geht hintereinander, dann zu zweit nebeneinander */
function reihen(a: Aufteilung, anzahl: number): { r: number; zwei: boolean } {
  const [von, bis] = freierTeil(a), laenge = bis - von;
  const eine = Math.min(a.stein, (laenge / anzahl) * 0.51), zwei = Math.min(a.stein, a.bahn.feld / 4 - 0.5, (laenge / Math.ceil(anzahl / 2)) * 0.51);
  return anzahl > 2 && zwei > eine * 1.05 ? { r: Math.max(7, zwei), zwei: true } : { r: Math.max(7, eine), zwei: false };
}
/** Halbmesser der Marker an einem Ort: Wird es voll, werden sie kleiner */
export const steinAuf = (a: Aufteilung, ort: Ort, anzahl: number): number => (typeof ort === 'number' ? reihen(a, anzahl).r : a.stein);

/** Mittelpunkt des n-ten von `anzahl` Markern an einem Ort */
export function platz(a: Aufteilung, ort: Ort, n: number, anzahl: number): Punkt {
  if (typeof ort === 'number') {
    // von innen nach außen (GRW S. 157): der erste steht an der Zahl, und dort bleibt er, wenn weitere dazukommen
    const { r, zwei } = reihen(a, anzahl), [von, bis] = freierTeil(a), zeilen = zwei ? Math.ceil(anzahl / 2) : anzahl;
    const schritt = Math.min(2 * r + 4, (bis - von - 2 * r) / Math.max(1, zeilen - 1));
    const quer = von + r + (zwei ? Math.floor(n / 2) : n) * schritt;
    const breite = (a.bahn.feld * (a.bahn.r + quer)) / a.bahn.r;
    const seite = zwei ? ((n % 2 ? 1 : -1) * Math.min(r + 1, breite / 2 - r - 0.5)) / breite : 0;
    const { x, y } = aufBahn(a.bahn, ort + seite, quer);
    return { x, y };
  }
  const f = a.ablagen[ort], r = a.stein;
  const start = f.x + r + (a.ablageTitel === 'oben' ? 8 : ort === 'bereithalten' ? 134 : ort === 'abwarten' ? 106 : 88);
  const schritt = Math.min(r * 2 + 8, (f.x + f.b - r - 8 - start) / Math.max(1, anzahl - 1));
  return { x: start + n * schritt, y: a.ablageTitel === 'oben' ? f.y + f.h - r - 6 : f.y + f.h / 2 };
}

/** Mitte eines Schilds zu einem Ort auf dem Rad: zum Spielfeld hin, damit es keinen Marker verdeckt */
export function schildBei(a: Aufteilung, ort: Ort, marker: Punkt, b: number, h: number): Punkt {
  if (typeof ort !== 'number') return { x: marker.x, y: a.ablagen[ort].y - h / 2 - 2 };
  const { mitte: m, innen: i } = a.felder[ort], weit = a.bahn.tiefe / 2 + 8;
  // an den Bögen liegt eine Ecke des Schilds am Feld, so ragt es nicht über die Nachbarfelder
  const seite = (x: number) => zwischenwert(-1, x * 2.6, 1);
  return { x: m.x + i.x * weit + (seite(i.x) * b) / 2, y: m.y + i.y * weit + (seite(i.y) * h) / 2 };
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
  const da = vonBahn(a.bahn, p);
  // ein Stück weit ins Spielfeld hinein und über den Rand hinaus gilt noch das Feld: so genau muss niemand zielen
  if (!da || da.quer < -a.bahn.tiefe / 2 - 6 - a.stein * 0.7 || da.quer > a.bahn.tiefe / 2 + 28) return null;
  return rest(Math.round(da.weg), FELDER);
}

/** Welcher von `anzahl` Plätzen an diesem Ort liegt am nächsten? (0 = ganz innen) */
export function stelleBei(a: Aufteilung, ort: Ort, anzahl: number, p: Punkt): number {
  let beste = 0, weite = Infinity;
  for (let i = 0; i < anzahl; i++) { const q = platz(a, ort, i, anzahl), d = abstand(p, q); if (d < weite) { weite = d; beste = i; } }
  return beste;
}

/** Zwischenpunkt auf dem Weg zweier Felder: an der Bahn entlang, auf dem kürzeren Weg (t von 0 bis 1) */
export function amBand(a: Aufteilung, von: number, nach: number, start: Punkt, ziel: Punkt, t: number): Punkt {
  const p = vonBahn(a.bahn, start) ?? { weg: von, quer: 0 }, q = vonBahn(a.bahn, ziel) ?? { weg: nach, quer: 0 };
  const d = rest(q.weg - p.weg + FELDER / 2, FELDER) - FELDER / 2;
  const { x, y } = aufBahn(a.bahn, p.weg + d * t, p.quer + (q.quer - p.quer) * t);
  return { x, y };
}

/** Platz der kleinen Nummer an einem Marker auf dem Rad: quer zum Feld, damit sie im Stapel nicht verschwindet */
export function nummerPlatz(a: Aufteilung | null, ort: Ort, r: number): Punkt {
  if (!a || typeof ort !== 'number') return { x: r * 0.72, y: r * 0.72 };
  const i = a.felder[ort].innen, v = i.y - i.x >= 0 ? 1 : -1;
  return { x: i.y * v * r * 0.92, y: -i.x * v * r * 0.92 };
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
export function allesZeigen(k: Rundeck, punkte: Punkt[]): Sicht {
  if (!punkte.length) return ersteSicht(k);
  const xs = punkte.map((p) => p.x), ys = punkte.map((p) => p.y);
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = { x: (x1 + x2) / 2, y: (y1 + y2) / 2, s: zwischenwert(SICHT_MIN, Math.min(k.b / (x2 - x1 + 5), k.h / (y2 - y1 + 4)), 60) };
  // niemand soll hinter einer runden Ecke verschwinden
  const eng = (z: Sicht): Rundeck => ({ x: k.x + z.s, y: k.y + z.s, b: k.b - 2 * z.s, h: k.h - 2 * z.s, r: Math.max(0, k.r - z.s) });
  while (s.s > SICHT_MIN && punkte.some((p) => !imRundeck(zuBild(k, s, p), eng(s)))) s.s = Math.max(SICHT_MIN, s.s * 0.95);
  return s;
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
