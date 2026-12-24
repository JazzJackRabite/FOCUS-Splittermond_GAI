/** Kartograph: Entfernungen, Koordinaten und Maßstabsleiste. Reine Funktionen; Punkte in Bildpunkten (karte.ts). */
import type { Einheit, Kartenbild, Massstab, Punkt } from './karte';

/** internationale Meile */
export const KM_JE_MEILE = 1.609344;
export const zuKm = (wert: number, einheit: Einheit): number => (einheit === 'meilen' ? wert * KM_JE_MEILE : wert);
export const ausKm = (km: number, einheit: Einheit): number => (einheit === 'meilen' ? km / KM_JE_MEILE : km);
export const EINHEITEN: Record<Einheit, { kurz: string; name: string }> = { km: { kurz: 'km', name: 'Kilometer' }, meilen: { kurz: 'Meilen', name: 'Meilen' } };

export const abstand = (a: readonly number[], b: readonly number[]): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const laenge = (punkte: readonly (readonly number[])[]): number => punkte.slice(1).reduce((s, p, i) => s + abstand(punkte[i], p), 0);
export const gesamtlaenge = (teile: readonly (readonly (readonly number[])[])[]): number => teile.reduce((s, t) => s + laenge(t), 0);

/** Ein + sitzt nur auf Abschnitten, die mindestens so viele Bildschirmpunkte lang sind: sonst läge es auf den Punkten daneben */
export const PLUS_AB = 46;
/** Mitten der Abschnitte, an denen sich ein Punkt einfügen lässt: im Teil `teil` an der Stelle `vor`. `aufloesung`: Bildpunkte je Bildschirmpunkt */
export const zwischenpunkte = (teile: readonly (readonly (readonly number[])[])[], aufloesung: number): { teil: number; vor: number; bei: Punkt }[] =>
  teile.flatMap((t, teil) => t.slice(1).flatMap((q, i) => (abstand(t[i], q) / aufloesung < PLUS_AB ? [] : [{ teil, vor: i + 1, bei: [(t[i][0] + q[0]) / 2, (t[i][1] + q[1]) / 2] as Punkt }])));

const zahl = (x: number, stellen: number, fest = false) => x.toLocaleString('de-DE', { maximumFractionDigits: stellen, minimumFractionDigits: fest ? stellen : 0 });
/** so viele Nachkommastellen, wie die Größe hergibt */
const stellenFuer = (x: number) => (x >= 100 ? 0 : x >= 10 ? 1 : 2);

/** Entfernung als Text; unter einem Kilometer in Metern */
export function entfernung(km: number, einheit: Einheit): string {
  if (einheit === 'km' && km < 0.9995) return `${zahl(km * 1000, km < 0.01 ? 1 : 0)} m`;
  const w = ausKm(km, einheit);
  return `${zahl(w, stellenFuer(w))} ${einheit === 'meilen' && zahl(w, stellenFuer(w)) === '1' ? 'Meile' : EINHEITEN[einheit].kurz}`;
}
export const strecke = (pixel: number, m: Massstab): string => entfernung(pixel * m.kmJePixel, m.einheit);

/** Nachkommastellen der Koordinaten: ein Bildpunkt soll noch zu unterscheiden sein */
export const koordinatenStellen = (m: Massstab): number => Math.min(4, Math.max(0, Math.ceil(-Math.log10(ausKm(m.kmJePixel, m.einheit)))));
/** Ostwert und Nordwert, z. B. „O 214,6 · N 187,3 km“; ohne Maßstab in Bildpunkten */
export function koordinaten([x, y]: readonly number[], m: Massstab | null): string {
  if (!m) return `O ${zahl(x, 0)} · N ${zahl(y, 0)} Bildpunkte`;
  const s = koordinatenStellen(m), w = (v: number) => zahl(ausKm(v * m.kmJePixel, m.einheit), s, true);
  return `O ${w(x)} · N ${w(y)} ${EINHEITEN[m.einheit].kurz}`;
}

/** größte „glatte“ Zahl (1, 2, 5 × Zehnerpotenz), die nicht über `hoechstens` liegt */
export function glatt(hoechstens: number): number {
  if (!(hoechstens > 0)) return 0;
  const p = 10 ** Math.floor(Math.log10(hoechstens));
  const m = hoechstens / p * (1 + 1e-9);
  return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
}

/** kleinste „glatte“ Zahl, die nicht unter `mindestens` liegt */
export function glattAuf(mindestens: number): number {
  if (!(mindestens > 0)) return 0;
  const p = 10 ** Math.floor(Math.log10(mindestens));
  const m = mindestens / p * (1 - 1e-9);
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

/** Maßstabsleiste: glatte Länge, die in `platz` Bildschirmpunkte passt. `aufloesung`: Bildpunkte je Bildschirmpunkt */
export function leiste(m: Massstab, aufloesung: number, platz: number): { breite: number; text: string } {
  const jeSchirmpunkt = ausKm(aufloesung * m.kmJePixel, m.einheit);
  const wert = glatt(platz * jeSchirmpunkt);
  return { breite: wert / jeSchirmpunkt, text: entfernung(zuKm(wert, m.einheit), m.einheit) };
}

/** Maßstab aus einer gezogenen Linie und ihrer wirklichen Länge */
export const massstabAus = (pixel: number, wert: number, einheit: Einheit): Massstab => ({ kmJePixel: zuKm(wert, einheit) / pixel, einheit });

/** Linien des Koordinatengitters im sichtbaren Ausschnitt [links, unten, rechts, oben] */
export function gitter(m: Massstab, bild: Kartenbild, aufloesung: number, sicht: readonly number[], abstandSchirm = 120): { achse: 'o' | 'n'; bei: number; von: Punkt; bis: Punkt; text: string }[] {
  const jePixel = ausKm(m.kmJePixel, m.einheit);
  // nächstgrößere glatte Weite, damit die Linien nie enger stehen als gewünscht
  const weite = glattAuf(abstandSchirm * aufloesung * jePixel);
  const s = Math.min(4, Math.max(0, -Math.floor(Math.log10(weite) + 1e-9)));
  const [l, u, r, o] = [Math.max(0, sicht[0]), Math.max(0, sicht[1]), Math.min(bild.breite, sicht[2]), Math.min(bild.hoehe, sicht[3])];
  const out: ReturnType<typeof gitter> = [];
  if (l >= r || u >= o || !(weite > 0)) return out;
  const schritt = weite / jePixel;
  for (let n = Math.ceil(l / schritt - 1e-9) + 0; n * schritt <= r + 1e-6; n++) out.push({ achse: 'o', bei: n * weite, von: [n * schritt, u], bis: [n * schritt, o], text: zahl(n * weite, s) });
  for (let n = Math.ceil(u / schritt - 1e-9) + 0; n * schritt <= o + 1e-6; n++) out.push({ achse: 'n', bei: n * weite, von: [l, n * schritt], bis: [r, n * schritt], text: zahl(n * weite, s) });
  return out;
}

/**
 * Platz für das Infofenster [links, oben] in der Kartenfläche, damit beim Anwählen die Karte stehen bleibt: über der Stelle, sonst
 * darunter oder daneben, und möglichst nicht auf den Punkten in `meiden`. Rechts oben stehen die Knöpfe, unten Maßstab und Koordinaten.
 */
export function fensterplatz({ flaeche: [B, H], fenster: [b, h], bei: [x, y], luft, meiden = [] }: {
  flaeche: readonly number[]; fenster: readonly number[]; bei: readonly number[]; luft: { oben: number; unten: number; seite: number }; meiden?: readonly (readonly number[])[];
}): [number, number] {
  const RAND = 8, KNOEPFE = { breite: 60, hoehe: 160 }, unterkante = H - 38;
  const in_ = (v: number, von: number, bis: number) => Math.max(von, Math.min(v, bis));
  const rechts = (oben: number) => B - b - (oben < KNOEPFE.hoehe ? KNOEPFE.breite : RAND);
  const spalte = (oben: number): [number, number] => [in_(x - b / 2, RAND, rechts(oben)), oben];
  const zeile = in_(y - luft.oben / 2 - h / 2, RAND, unterkante - h);
  const ueber = spalte(y - luft.oben - h), unter = spalte(y + luft.unten);
  const passende = ([
    [ueber, ueber[1] >= RAND], [unter, unter[1] + h <= unterkante],
    [[x + luft.seite, zeile], x + luft.seite <= rechts(zeile)], [[x - luft.seite - b, zeile], x - luft.seite - b >= RAND && x - luft.seite - b <= rechts(zeile)],
  ] as [[number, number], boolean][]).filter(([, passt]) => passt).map(([platz]) => platz);
  const verdeckt = ([l, o]: [number, number]) => meiden.filter(([p, q]) => p > l - 8 && p < l + b + 8 && q > o - 8 && q < o + h + 8).length;
  if (passende.length) return passende.reduce((bester, k) => (verdeckt(k) < verdeckt(bester) ? k : bester));
  // nirgends genug Platz (kleines Handy): ganz in die Fläche, auf der Seite mit mehr Raum
  return spalte(in_(y > H / 2 ? ueber[1] : unter[1], RAND, unterkante - h));
}

/** Zahl aus einer Eingabe mit Komma oder Punkt; Tausenderpunkte wie „1.250“ gelten als Tausender */
export function zahlLesen(x: string): number | null {
  let t = x.replace(/[\s\u00a0\u202f]/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '');
  t = t.replace(',', '.');
  return /^-?\d+(\.\d+)?$|^-?\.\d+$/.test(t) ? Number(t) : null;
}

/** Dauer einer Strecke bei gegebener Tagesleistung, auf halbe Tage */
export function reisedauer(km: number, kmAmTag: number): string | null {
  if (!(kmAmTag > 0) || !(km > 0)) return null;
  const t = km / kmAmTag;
  if (t <= 0.25) return 'wenige Stunden';
  if (t <= 0.6) return 'etwa ein halber Tag';
  const halbe = Math.round(t * 2) / 2;
  return halbe <= 1 ? 'etwa ein Tag' : `etwa ${zahl(t > 20 ? Math.round(t) : halbe, 1)} Tage`;
}
