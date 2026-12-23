/**
 * Spielbrett: Stand des Bretts und was wer damit tun darf. Reine Funktionen ohne Netz und ohne Oberfläche.
 *
 * Das Rad der Zeit ist die Tickleiste des Grundregelwerks als Kreis: Zählung ab 0, über das Ende geht es von vorn weiter
 * (GRW S. 157, Beispiel mit 40 Feldern), Abwarte- und Bereithaltefeld in der Mitte (S. 158, Vorlage S. 343). Wer ein Feld
 * später erreicht, wird dahinter eingereiht, aufgestellt von innen nach außen (S. 157). Mehr Regeln kennt das Brett nicht.
 */
import { istFarbe, istSymbol, symbolName, type FarbId, type SymbolId } from './symbole';

/** Felder des Rads: 0 bis 39 (Beispiel GRW S. 157) */
export const FELDER = 40;
/** Obergrenze, damit das Brett übersichtlich und die Nachrichten klein bleiben */
export const FIGUREN_HOECHSTENS = 60;
export const NAME_HOECHSTENS = 24;
const VERLAUF_HOECHSTENS = 30;

/** Feldnummer, eines der beiden Felder in der Mitte oder der Vorrat neben dem Rad */
export type Ort = number | 'abwarten' | 'bereithalten' | 'vorrat';

export interface Figur {
  id: string;
  /** Kennung der Spielerin oder des Spielers */
  besitzer: string;
  symbol: SymbolId;
  farbe: FarbId;
  name: string;
  ort: Ort;
  /** Reihenfolge des Eintreffens: kleiner = früher da = weiter innen */
  folge: number;
}
export interface Zug { nr: number; wer: string; figur: string; von: Ort; nach: Ort }
export interface Brett { figuren: Figur[]; zaehler: number; verlauf: Zug[] }
export const LEERES_BRETT: Brett = { figuren: [], zaehler: 0, verlauf: [] };

export interface NeueFigur { id: string; symbol: SymbolId; farbe: FarbId; name: string }
export type Aktion =
  | { art: 'aufstellen'; figuren: NeueFigur[] }
  | { art: 'zug'; id: string; nach: Ort }
  /** um so viele Ticks weiter (negativ: zurück) */
  | { art: 'vor'; id: string; ticks: number }
  | { art: 'aendern'; id: string; symbol: SymbolId; farbe: FarbId; name: string; besitzer?: string }
  | { art: 'weg'; id: string }
  /** alle Figuren zurück in den Vorrat (neuer Kampf) – nur Host */
  | { art: 'neuerKampf' };

export interface Spieler { id: string; name: string; host: boolean }

/** Der Host darf alles, alle anderen nur aufstellen und die eigenen Figuren führen */
export function darf(brett: Brett, aktion: Aktion, wer: Spieler): boolean {
  if (wer.host) return true;
  if (aktion.art === 'aufstellen') return true;
  if (aktion.art === 'neuerKampf') return false;
  const eigene = brett.figuren.find((f) => f.id === aktion.id)?.besitzer === wer.id;
  return eigene && !(aktion.art === 'aendern' && aktion.besitzer !== undefined && aktion.besitzer !== wer.id);
}

export const feldNach = (feld: number, ticks: number): number => (((feld + ticks) % FELDER) + FELDER) % FELDER;

function ziehen(brett: Brett, figur: Figur, nach: Ort, wer: Spieler): Brett {
  if (figur.ort === nach) return brett;
  const zaehler = brett.zaehler + 1;
  return {
    zaehler,
    figuren: brett.figuren.map((f) => (f.id === figur.id ? { ...f, ort: nach, folge: zaehler } : f)),
    verlauf: [...brett.verlauf, { nr: zaehler, wer: wer.name, figur: figur.name, von: figur.ort, nach }].slice(-VERLAUF_HOECHSTENS),
  };
}

/** Führt eine Aktion aus. Unerlaubtes und Unmögliches ändert nichts: dann kommt dasselbe Brett zurück. */
export function anwenden(brett: Brett, aktion: Aktion, wer: Spieler): Brett {
  if (!darf(brett, aktion, wer)) return brett;
  if (aktion.art === 'aufstellen') {
    let zaehler = brett.zaehler;
    const neu = aktion.figuren
      .filter((n) => !brett.figuren.some((f) => f.id === n.id))
      .slice(0, Math.max(0, FIGUREN_HOECHSTENS - brett.figuren.length))
      .map((n): Figur => ({ ...n, besitzer: wer.id, ort: 'vorrat', folge: ++zaehler }));
    return neu.length ? { ...brett, zaehler, figuren: [...brett.figuren, ...neu] } : brett;
  }
  if (aktion.art === 'neuerKampf') {
    return brett.figuren.some((f) => f.ort !== 'vorrat') ? { ...brett, figuren: brett.figuren.map((f) => ({ ...f, ort: 'vorrat' as const })), verlauf: [] } : brett;
  }
  const figur = brett.figuren.find((f) => f.id === aktion.id);
  if (!figur) return brett;
  switch (aktion.art) {
    case 'zug': return ziehen(brett, figur, aktion.nach, wer);
    // nur wer auf dem Rad steht, kann um Ticks weiterrücken
    case 'vor': return typeof figur.ort === 'number' ? ziehen(brett, figur, feldNach(figur.ort, aktion.ticks), wer) : brett;
    case 'weg': return { ...brett, figuren: brett.figuren.filter((f) => f.id !== figur.id) };
    case 'aendern': {
      const { symbol, farbe, name, besitzer } = aktion;
      return { ...brett, figuren: brett.figuren.map((f) => (f.id === figur.id ? { ...f, symbol, farbe, name, besitzer: besitzer ?? f.besitzer } : f)) };
    }
  }
}

/** Figuren an einem Ort in der Reihenfolge ihres Eintreffens (innen zuerst) */
export const figurenAuf = (brett: Brett, ort: Ort): Figur[] => brett.figuren.filter((f) => f.ort === ort).sort((a, b) => a.folge - b.folge);

export const ortName = (ort: Ort): string =>
  typeof ort === 'number' ? `Feld ${ort}` : { abwarten: 'Abwartefeld', bereithalten: 'Bereithaltefeld', vorrat: 'Vorrat' }[ort];

/** Namen für mehrere gleiche Figuren: „Wolf 1“, „Wolf 2“ …, weiter hinter den schon vorhandenen */
export function namenFuer(brett: Brett, wunsch: string, symbol: SymbolId, anzahl: number): string[] {
  const stamm = kurz(wunsch) || symbolName(symbol);
  const belegt = new Set(brett.figuren.map((f) => f.name));
  if (anzahl === 1 && !belegt.has(stamm)) return [stamm];
  const out: string[] = [];
  // „Wolf“ steht schon da: der nächste ist „Wolf 2“
  for (let n = belegt.has(stamm) ? 2 : 1; out.length < anzahl; n++) {
    const name = `${stamm.slice(0, NAME_HOECHSTENS - 3)} ${n}`;
    if (!belegt.has(name)) out.push(name);
  }
  return out;
}

// ---------------------------------------------------------------- Daten von außen prüfen
export const kurz = (x: string): string => x.replace(/\s+/g, ' ').trim().slice(0, NAME_HOECHSTENS);
const istId = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9]{6,32}$/.test(x);
const istZahl = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x);
export const istOrt = (x: unknown): x is Ort => (istZahl(x) && x >= 0 && x < FELDER) || x === 'abwarten' || x === 'bereithalten' || x === 'vorrat';

type Lose = Record<string, unknown>;
const istObjekt = (x: unknown): x is Lose => typeof x === 'object' && x !== null && !Array.isArray(x);

function neueFigurLesen(x: unknown): NeueFigur | null {
  if (!istObjekt(x) || !istId(x.id) || !istSymbol(x.symbol) || !istFarbe(x.farbe) || typeof x.name !== 'string') return null;
  return { id: x.id, symbol: x.symbol, farbe: x.farbe, name: kurz(x.name) || symbolName(x.symbol) };
}

/** Aktion aus einer Nachricht; alles Unbekannte wird verworfen */
export function aktionLesen(x: unknown): Aktion | null {
  if (!istObjekt(x)) return null;
  if (x.art === 'neuerKampf') return { art: 'neuerKampf' };
  if (x.art === 'aufstellen') {
    if (!Array.isArray(x.figuren)) return null;
    const figuren = x.figuren.slice(0, FIGUREN_HOECHSTENS).map(neueFigurLesen).filter((f) => f !== null);
    return figuren.length ? { art: 'aufstellen', figuren } : null;
  }
  if (!istId(x.id)) return null;
  if (x.art === 'zug') return istOrt(x.nach) ? { art: 'zug', id: x.id, nach: x.nach } : null;
  if (x.art === 'vor') return istZahl(x.ticks) && Math.abs(x.ticks) < 1000 ? { art: 'vor', id: x.id, ticks: x.ticks } : null;
  if (x.art === 'weg') return { art: 'weg', id: x.id };
  if (x.art === 'aendern') {
    const f = neueFigurLesen(x);
    return f ? { art: 'aendern', ...f, ...(istId(x.besitzer) ? { besitzer: x.besitzer } : {}) } : null;
  }
  return null;
}

/** Brett aus einer Nachricht oder dem Speicher; Ungültiges fällt heraus */
export function brettLesen(x: unknown): Brett | null {
  if (!istObjekt(x) || !Array.isArray(x.figuren) || !istZahl(x.zaehler)) return null;
  const figuren = x.figuren.slice(0, FIGUREN_HOECHSTENS).flatMap((f): Figur[] => {
    const n = neueFigurLesen(f);
    const l = f as Lose;
    return n && istId(l.besitzer) && istOrt(l.ort) && istZahl(l.folge) ? [{ ...n, besitzer: l.besitzer, ort: l.ort, folge: l.folge }] : [];
  });
  const verlauf = (Array.isArray(x.verlauf) ? x.verlauf : []).slice(-VERLAUF_HOECHSTENS).flatMap((z: unknown): Zug[] =>
    (istObjekt(z) && istZahl(z.nr) && typeof z.wer === 'string' && typeof z.figur === 'string' && istOrt(z.von) && istOrt(z.nach)
      ? [{ nr: z.nr, wer: kurz(z.wer), figur: kurz(z.figur), von: z.von, nach: z.nach }] : []));
  return { figuren, zaehler: x.zaehler, verlauf };
}
