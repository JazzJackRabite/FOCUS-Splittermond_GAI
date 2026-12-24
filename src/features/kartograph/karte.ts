/**
 * Splittermond Kartograph: Inhalt einer Karte und was wer damit tun darf. Reine Funktionen ohne Netz und ohne Oberfläche.
 *
 * Bezugssystem: Alle Punkte stehen in Bildpunkten des Kartenbilds, Nullpunkt unten links, x nach Osten, y nach Norden. Der
 * Maßstab (Kilometer je Bildpunkt) macht daraus Entfernungen und Koordinaten (geometrie.ts). So verrutscht nichts, wenn der
 * Maßstab später berichtigt wird. Gerechnet wird mit einer ebenen Karte, ohne Erdkrümmung.
 */
import { istId, kurz, ohneSteuerzeichen, type Lose, type Spieler } from '../runde/kern';
import { istFarbe, type FarbId } from '../spielbrett/symbole';
import { istZeichen, type ZeichenId } from './zeichen';

export const ORTE_HOECHSTENS = 500;
export const WEGE_HOECHSTENS = 200;
/** Punkte aller Teile einer Linie zusammen */
export const PUNKTE_HOECHSTENS = 1000;
export const TEILE_HOECHSTENS = 40;
/** Gäste füllen eine Karte nie ganz: Der Host kann immer noch etwas eintragen */
export const GAST_HOECHSTENS = { orte: 400, wege: 150 };
/** Punkte aller Linien zusammen. Mehr zeichnet kein Handy mehr flüssig, und gespeichert bremste die Karte jedes Mal wieder. */
export const KARTENPUNKTE_HOECHSTENS = 20_000;
export const NAME_LAENGE = 60;
export const TEXT_LAENGE = 1000;

/** Bildpunkte, Nullpunkt unten links */
export type Punkt = [number, number];

export type Einheit = 'km' | 'meilen';
export interface Massstab { kmJePixel: number; einheit: Einheit }
/** Das Bild selbst liegt im Lager (lager.ts) unter seinem Fingerabdruck */
export interface Kartenbild { hash: string; typ: Bildtyp; breite: number; hoehe: number; bytes: number }
export type Bildtyp = 'image/png' | 'image/jpeg' | 'image/webp';
export const BILDTYPEN: Bildtyp[] = ['image/png', 'image/jpeg', 'image/webp'];

/** wer etwas eingetragen hat; ohne: der Host (oder die Karte entstand allein) */
export interface Urheber { id: string; name: string }
export interface Ort { id: string; name: string; beschreibung: string; zeichen: ZeichenId; farbe: FarbId; x: number; y: number; von?: Urheber }

export const SIGNATUREN = [
  { id: 'linie', name: 'Durchgezogen' }, { id: 'gestrichelt', name: 'Gestrichelt' }, { id: 'gepunktet', name: 'Gepunktet' },
] as const;
/** gab es bis Stand 133; vorhandene Linien bleiben und bekommen die ähnlichste Signatur */
const FRUEHERE_SIGNATUR = new Map<unknown, Signatur>([['strichpunkt', 'gestrichelt'], ['doppellinie', 'linie'], ['querstriche', 'linie']]);
export const PFEILE = [{ id: 'ohne', name: 'Ohne Pfeil' }, { id: 'ende', name: 'Pfeil am Ende' }, { id: 'beide', name: 'Pfeil an beiden Enden' }] as const;
export const STAERKEN = [{ id: 'duenn', name: 'Dünn', breite: 2 }, { id: 'mittel', name: 'Mittel', breite: 3.5 }, { id: 'dick', name: 'Dick', breite: 6 }] as const;
export type Signatur = (typeof SIGNATUREN)[number]['id'];
export type Pfeil = (typeof PFEILE)[number]['id'];
export type Staerke = (typeof STAERKEN)[number]['id'];
export interface Linienstil { farbe: FarbId; signatur: Signatur; pfeil: Pfeil; staerke: Staerke }
/** Reiseoptionen einer Linie: wer unterwegs ist und durch welche Zone (Namen aus dem Regelpaket; leer: Vorgabe). `km`: eigene Tagesleistung, `reisender` ist dann frei. `abzug`: schlechte Umstände in km am Tag */
export interface Reise { reisender: string; zone: string; km?: number; gewaltmarsch?: true; abzug?: number }
/** Linie aus einem oder mehreren Teilen (z. B. Weg mit Abzweig), jeder Teil mit beliebig vielen Knicken. Mit `reise`: Strecken und Reisezeit stehen dauerhaft an der Linie. */
export interface Weg extends Linienstil { id: string; name: string; beschreibung: string; teile: Punkt[][]; reise?: Reise; von?: Urheber }

export interface Karte { id: string; name: string; bild: Kartenbild | null; massstab: Massstab | null; orte: Ort[]; wege: Weg[] }
export const LEERE_KARTE: Karte = { id: '', name: '', bild: null, massstab: null, orte: [], wege: [] };

export type Aktion =
  /** neu eintragen oder ersetzen (gleiche Kennung) */
  | { art: 'ort'; ort: Ort }
  | { art: 'weg'; weg: Weg }
  | { art: 'loesche'; id: string }
  // nur Host
  /** alles, was diese Person eingetragen hat */
  | { art: 'loescheVon'; von: string }
  | { art: 'name'; name: string }
  | { art: 'massstab'; massstab: Massstab }
  | { art: 'bild'; bild: Kartenbild };

/** wer allein an seiner Karte arbeitet, darf alles */
export const ALLEIN: Spieler = { id: 'allein', name: '', host: true };

export const eintrag = (k: Karte, id: string): Ort | Weg | undefined => k.orte.find((o) => o.id === id) ?? k.wege.find((w) => w.id === id);
/** Der Host darf alles, alle anderen nur Eigenes ändern und löschen */
export const gehoert = (e: { von?: Urheber } | undefined, wer: Spieler): boolean => wer.host || (!!e && e.von?.id === wer.id);

const ersetzt = <T extends { id: string }>(liste: T[], neu: T): T[] => (liste.some((x) => x.id === neu.id) ? liste.map((x) => (x.id === neu.id ? neu : x)) : [...liste, neu]);
const imBild = (k: Karte, [x, y]: Punkt): boolean => !k.bild || (x >= 0 && y >= 0 && x <= k.bild.breite && y <= k.bild.hoehe);

const kartenpunkte = (wege: Weg[]): number => wege.reduce((n, w) => n + punktzahl(w.teile), 0);
/** Ist noch Platz für einen neuen Ort oder eine neue Linie mit so vielen Punkten? */
export const platzFuer = (k: Karte, art: 'ort' | 'weg', wer: Spieler, punkte = 0): boolean =>
  art === 'ort' ? k.orte.length < (wer.host ? ORTE_HOECHSTENS : GAST_HOECHSTENS.orte)
    : k.wege.length < (wer.host ? WEGE_HOECHSTENS : GAST_HOECHSTENS.wege) && kartenpunkte(k.wege) + punkte <= KARTENPUNKTE_HOECHSTENS;

/**
 * Führt eine Aktion aus. Unerlaubtes und Unmögliches ändert nichts: dann kommt dieselbe Karte zurück. `vomHost`: Der Host hat sie schon
 * angenommen, vielleicht mit anderen Grenzen; dann zählen nur die festen.
 */
export function anwenden(k: Karte, a: Aktion, wer: Spieler, vomHost = false): Karte {
  switch (a.art) {
    case 'ort': case 'weg': {
      const neu = a.art === 'ort' ? a.ort : a.weg;
      const alt = eintrag(k, neu.id);
      if (alt ? !gehoert(alt, wer) || ('teile' in alt) !== ('teile' in neu) : a.art === 'ort' ? k.orte.length >= ORTE_HOECHSTENS : k.wege.length >= WEGE_HOECHSTENS) return k;
      if (!vomHost) {
        const mehr = 'teile' in neu ? punktzahl(neu.teile) - (alt && 'teile' in alt ? punktzahl(alt.teile) : 0) : 0;
        if (!alt && !platzFuer(k, a.art, wer, mehr)) return k;
        if (alt && mehr > 0 && kartenpunkte(k.wege) + mehr > KARTENPUNKTE_HOECHSTENS) return k;
      }
      const { von: _egal, ...rest } = neu;
      // wer etwas eingetragen hat, bleibt stehen, auch wenn der Host es ändert
      const von = alt ? alt.von : wer.host ? undefined : { id: wer.id, name: wer.name };
      const fertig = { ...rest, ...(von ? { von } : {}) };
      if (a.art === 'ort') return imBild(k, [a.ort.x, a.ort.y]) ? { ...k, orte: ersetzt(k.orte, fertig as Ort) } : k;
      return a.weg.teile.every((t) => t.every((p) => imBild(k, p))) ? { ...k, wege: ersetzt(k.wege, fertig as Weg) } : k;
    }
    case 'loesche': {
      const alt = eintrag(k, a.id);
      return alt && gehoert(alt, wer) ? { ...k, orte: k.orte.filter((o) => o.id !== a.id), wege: k.wege.filter((w) => w.id !== a.id) } : k;
    }
    case 'loescheVon': {
      const bleibt = (e: Ort | Weg) => e.von?.id !== a.von;
      return wer.host && !(k.orte.every(bleibt) && k.wege.every(bleibt)) ? { ...k, orte: k.orte.filter(bleibt), wege: k.wege.filter(bleibt) } : k;
    }
    case 'name': return wer.host && a.name && a.name !== k.name ? { ...k, name: a.name } : k;
    case 'massstab': return wer.host ? { ...k, massstab: a.massstab } : k;
    case 'bild': return wer.host ? mitBild(k, a.bild) : k;
  }
}

/** Anderes Bild derselben Karte (z. B. schärfer eingescannt): Orte, Wege und Maßstab wandern im Verhältnis mit */
function mitBild(k: Karte, bild: Kartenbild): Karte {
  if (!k.bild) return { ...k, bild };
  const fx = bild.breite / k.bild.breite, fy = bild.hoehe / k.bild.hoehe;
  const um = ([x, y]: Punkt): Punkt => gerundet([x * fx, y * fy], bild);
  return {
    ...k, bild,
    massstab: k.massstab && { ...k.massstab, kmJePixel: k.massstab.kmJePixel / fx },
    orte: k.orte.map((o) => { const [x, y] = um([o.x, o.y]); return { ...o, x, y }; }),
    wege: k.wege.map((w) => ({ ...w, teile: w.teile.map((t) => t.map(um)) })),
  };
}

/** auf ein Zehntel Bildpunkt und ins Bild hinein */
export const gerundet = ([x, y]: readonly number[], bild: Kartenbild | null): Punkt => {
  const in_ = (v: number, bis: number) => Math.min(bis, Math.max(0, Math.round(v * 10) / 10));
  return bild ? [in_(x, bild.breite), in_(y, bild.hoehe)] : [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
};

export const punktzahl = (teile: Punkt[][]): number => teile.reduce((n, t) => n + t.length, 0);

// ---------------------------------------------------------------- Daten von außen prüfen
const istObjekt = (x: unknown): x is Lose => typeof x === 'object' && x !== null && !Array.isArray(x);
const istZahl = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e6;
const auswahl = <T extends string>(liste: readonly { id: T }[], x: unknown): T | null => liste.find((e) => e.id === x)?.id ?? null;
/** Zeilenumbrüche der Beschreibung bleiben */
export const textKuerzen = (x: string): string => ohneSteuerzeichen(x).replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, TEXT_LAENGE);
const urheber = (x: unknown): { von?: Urheber } => (istObjekt(x) && istId(x.id) && typeof x.name === 'string' ? { von: { id: x.id, name: kurz(x.name) } } : {});

const reiseLesen = (x: unknown): { reise?: Reise } => {
  if (!istObjekt(x) || typeof x.reisender !== 'string' || typeof x.zone !== 'string') return {};
  const km = (v: unknown) => (istZahl(v) && v > 0 && v <= 100_000 ? v : null), eigene = km(x.km), abzug = km(x.abzug);
  return { reise: { reisender: kurz(x.reisender, 80), zone: kurz(x.zone, 80), ...(eigene ? { km: eigene } : {}), ...(x.gewaltmarsch === true ? { gewaltmarsch: true as const } : {}), ...(abzug ? { abzug } : {}) } };
};

export function ortLesen(x: unknown): Ort | null {
  if (!istObjekt(x) || !istId(x.id) || !istZeichen(x.zeichen) || !istFarbe(x.farbe) || !istZahl(x.x) || !istZahl(x.y)) return null;
  const name = typeof x.name === 'string' ? kurz(x.name, NAME_LAENGE) : '';
  if (!name) return null;
  return { id: x.id, name, beschreibung: typeof x.beschreibung === 'string' ? textKuerzen(x.beschreibung) : '', zeichen: x.zeichen, farbe: x.farbe, x: x.x, y: x.y, ...urheber(x.von) };
}

export function wegLesen(x: unknown): Weg | null {
  if (!istObjekt(x) || !istId(x.id) || !istFarbe(x.farbe) || !Array.isArray(x.teile)) return null;
  const signatur = auswahl(SIGNATUREN, x.signatur) ?? FRUEHERE_SIGNATUR.get(x.signatur), pfeil = auswahl(PFEILE, x.pfeil), staerke = auswahl(STAERKEN, x.staerke);
  const name = typeof x.name === 'string' ? kurz(x.name, NAME_LAENGE) : '';
  if (!signatur || !pfeil || !staerke || !name) return null;
  const teile = x.teile.slice(0, TEILE_HOECHSTENS).flatMap((t): Punkt[][] => {
    const punkte = (Array.isArray(t) ? t : []).filter((p): p is Punkt => Array.isArray(p) && p.length === 2 && istZahl(p[0]) && istZahl(p[1])).map(([a, b]): Punkt => [a, b]);
    return punkte.length > 1 ? [punkte] : [];
  });
  if (!teile.length || punktzahl(teile) > PUNKTE_HOECHSTENS) return null;
  return { id: x.id, name, beschreibung: typeof x.beschreibung === 'string' ? textKuerzen(x.beschreibung) : '', farbe: x.farbe, signatur, pfeil, staerke, teile, ...reiseLesen(x.reise), ...urheber(x.von) };
}

export function massstabLesen(x: unknown): Massstab | null {
  return istObjekt(x) && istZahl(x.kmJePixel) && x.kmJePixel > 0 && (x.einheit === 'km' || x.einheit === 'meilen') ? { kmJePixel: x.kmJePixel, einheit: x.einheit } : null;
}

export function bildLesen(x: unknown): Kartenbild | null {
  const seite = (v: unknown): v is number => istZahl(v) && Number.isInteger(v) && v > 0 && v <= 20_000;
  return istObjekt(x) && typeof x.hash === 'string' && /^[0-9a-f]{64}$/.test(x.hash) && BILDTYPEN.includes(x.typ as Bildtyp) && seite(x.breite) && seite(x.hoehe) && typeof x.bytes === 'number' && Number.isSafeInteger(x.bytes) && x.bytes > 0
    ? { hash: x.hash, typ: x.typ as Bildtyp, breite: x.breite, hoehe: x.hoehe, bytes: x.bytes } : null;
}

/** Aktion aus einer Nachricht; alles Unbekannte wird verworfen */
export function aktionLesen(x: unknown): Aktion | null {
  if (!istObjekt(x)) return null;
  switch (x.art) {
    case 'ort': { const ort = ortLesen(x.ort); return ort && { art: 'ort', ort }; }
    case 'weg': { const weg = wegLesen(x.weg); return weg && { art: 'weg', weg }; }
    case 'loesche': return istId(x.id) ? { art: 'loesche', id: x.id } : null;
    case 'loescheVon': return istId(x.von) ? { art: 'loescheVon', von: x.von } : null;
    case 'name': { const name = typeof x.name === 'string' ? kurz(x.name, NAME_LAENGE) : ''; return name ? { art: 'name', name } : null; }
    case 'massstab': { const massstab = massstabLesen(x.massstab); return massstab && { art: 'massstab', massstab }; }
    case 'bild': { const bild = bildLesen(x.bild); return bild && { art: 'bild', bild }; }
    default: return null;
  }
}

/** Karte aus einer Nachricht, dem Speicher oder einer Datei; Ungültiges fällt heraus */
export function karteLesen(x: unknown): Karte | null {
  if (!istObjekt(x) || !istId(x.id)) return null;
  const einmalig = <T extends { id: string }>(liste: (T | null)[], bis: number, belegt: Set<string>): T[] =>
    liste.filter((e): e is T => { if (!e || belegt.has(e.id)) return false; belegt.add(e.id); return true; }).slice(0, bis);
  const belegt = new Set<string>();
  return {
    id: x.id, name: (typeof x.name === 'string' && kurz(x.name, NAME_LAENGE)) || 'Karte', bild: bildLesen(x.bild), massstab: massstabLesen(x.massstab),
    orte: einmalig((Array.isArray(x.orte) ? x.orte : []).map(ortLesen), ORTE_HOECHSTENS, belegt),
    wege: einmalig((Array.isArray(x.wege) ? x.wege : []).map(wegLesen), WEGE_HOECHSTENS, belegt),
  };
}
