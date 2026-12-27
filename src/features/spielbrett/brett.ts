/**
 * Spielbrett: Stand des Bretts und was wer damit tun darf. Reine Funktionen ohne Netz und ohne Oberfläche.
 *
 * Das Rad der Zeit ist die Tickleiste des Grundregelwerks: Zählung ab 0, über das Ende geht es von vorn weiter (GRW S. 157),
 * dazu Abwarte- und Bereithaltefeld (S. 158). Wer ein Feld später erreicht, wird dahinter eingereiht, aufgestellt von
 * innen nach außen (S. 157). Mehr Regeln kennt das Brett nicht.
 *
 * Jede Figur steht doppelt auf dem Brett: mit einem Marker auf dem Rad (`ort`) und einem auf dem Spielfeld in der Mitte
 * (`x`, `y` in Metern, frei beweglich). Beide sind unabhängig: Ticks verschieben niemanden im Raum und umgekehrt.
 */
import { NAME_HOECHSTENS, istId, kurz, type Spieler } from '../runde/kern';
import { SYMBOLE, istFarbe, istSymbol, symbolName, type FarbId, type SymbolId } from './symbole';

/** Felder des Rads: 0 bis 49 wie auf der großen Tickleiste von Splittermond (Entscheidung 23.12.2026) */
export const FELDER = 50;
/** Das Spielfeld reicht von der Mitte in jede Richtung so viele Meter weit */
export const KARTE_RAND = 200;
export { NAME_HOECHSTENS };
export type { Spieler };
/** so viele Figuren kann der Host aufstellen, so viele jeder Mitspieler (Wunsch) */
export const FIGUREN_HOST = 20;
export const FIGUREN_JE_GAST = 5;
/** Mehr nimmt das Brett nicht auf, damit es übersichtlich und die Nachrichten klein bleiben. Mitspieler kommen nicht an die letzten Plätze heran: Dem Host bleiben seine immer. */
export const FIGUREN_HOECHSTENS = 80;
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
  /** Mittelpunkt des Markers auf dem Spielfeld, in Metern von dessen Mitte (x nach rechts, y nach unten) */
  x: number;
  y: number;
  /** durchgestrichen, bleibt aber stehen (Wunsch) */
  tot?: true;
}
/** `stelle`: nur die Reihenfolge auf dem Feld geändert, jetzt an dieser Stelle (1 = ganz innen, zuerst dran) */
export interface Zug { nr: number; wer: string; figur: string; von: Ort; nach: Ort; stelle?: number }
export interface Brett { figuren: Figur[]; zaehler: number; verlauf: Zug[] }
export const LEERES_BRETT: Brett = { figuren: [], zaehler: 0, verlauf: [] };

export interface NeueFigur { id: string; symbol: SymbolId; farbe: FarbId; name: string }
export type Aktion =
  | { art: 'aufstellen'; figuren: NeueFigur[] }
  | { art: 'zug'; id: string; nach: Ort }
  /** Reihenfolge auf dem eigenen Feld ändern: an diese Stelle, 0 = ganz innen */
  | { art: 'ordnen'; id: string; stelle: number }
  /** um so viele Ticks weiter (negativ: zurück) */
  | { art: 'vor'; id: string; ticks: number }
  /** Marker auf dem Spielfeld hierher */
  | { art: 'gehen'; id: string; x: number; y: number }
  | { art: 'aendern'; id: string; symbol: SymbolId; farbe: FarbId; name: string; besitzer?: string }
  | { art: 'tot'; id: string; tot: boolean }
  | { art: 'weg'; id: string }
  /** alle Figuren zurück in den Vorrat (neuer Kampf) – nur Host */
  | { art: 'neuerKampf' };

/** Der Host darf alles, alle anderen nur aufstellen und die eigenen Figuren führen */
export function darf(brett: Brett, aktion: Aktion, wer: Spieler): boolean {
  if (wer.host) return true;
  if (aktion.art === 'aufstellen') return true;
  if (aktion.art === 'neuerKampf') return false;
  const eigene = brett.figuren.find((f) => f.id === aktion.id)?.besitzer === wer.id;
  return eigene && !(aktion.art === 'aendern' && aktion.besitzer !== undefined && aktion.besitzer !== wer.id);
}

/** so viele Figuren kann diese Person noch aufstellen; was der Host ihr zuweist, zählt mit */
export function platzFuer(brett: Brett, wer: Spieler): number {
  const eigene = brett.figuren.filter((f) => f.besitzer === wer.id).length, frei = FIGUREN_HOECHSTENS - brett.figuren.length;
  return Math.max(0, wer.host ? Math.min(frei, FIGUREN_HOST - eigene) : Math.min(frei - FIGUREN_HOST, FIGUREN_JE_GAST - eigene));
}

export const feldNach = (feld: number, ticks: number): number => (((feld + ticks) % FELDER) + FELDER) % FELDER;

/**
 * Stellt eine Figur um. Auf ein anderes Feld kommt sie ganz nach hinten (GRW S. 157); auf ihrem eigenen Feld rückt sie an
 * die angegebene Stelle, dabei tauschen nur die Figuren dort ihre Plätze.
 */
export function einreihen(figuren: Figur[], id: string, ort: Ort, stelle: number | undefined, folge: number): Figur[] {
  const figur = figuren.find((f) => f.id === id);
  if (!figur) return figuren;
  if (figur.ort !== ort) return figuren.map((f) => (f.id === id ? { ...f, ort, folge } : f));
  if (stelle === undefined) return figuren;
  const alt = figuren.filter((f) => f.ort === ort).sort((a, b) => a.folge - b.folge);
  const neu = alt.filter((f) => f.id !== id);
  neu.splice(Math.min(neu.length, Math.max(0, stelle)), 0, figur);
  if (neu.every((f, i) => f === alt[i])) return figuren;
  const folgen = new Map(neu.map((f, i) => [f.id, alt[i].folge]));
  return figuren.map((f) => { const n = folgen.get(f.id); return n === undefined || n === f.folge ? f : { ...f, folge: n }; });
}

function ziehen(brett: Brett, figur: Figur, nach: Ort, wer: Spieler): Brett {
  if (figur.ort === nach) return brett;
  const zaehler = brett.zaehler + 1;
  return {
    zaehler,
    figuren: einreihen(brett.figuren, figur.id, nach, undefined, zaehler),
    verlauf: [...brett.verlauf, { nr: zaehler, wer: wer.name, figur: figur.name, von: figur.ort, nach }].slice(-VERLAUF_HOECHSTENS),
  };
}

/** Führt eine Aktion aus. Unerlaubtes und Unmögliches ändert nichts: dann kommt dasselbe Brett zurück. */
export function anwenden(brett: Brett, aktion: Aktion, wer: Spieler): Brett {
  if (!darf(brett, aktion, wer)) return brett;
  if (aktion.art === 'aufstellen') {
    let zaehler = brett.zaehler;
    const figuren = [...brett.figuren], hoechstens = figuren.length + platzFuer(brett, wer);
    for (const n of aktion.figuren) {
      if (figuren.length >= hoechstens || figuren.some((f) => f.id === n.id)) continue;
      figuren.push({ ...n, besitzer: wer.id, ort: 'vorrat', folge: ++zaehler, ...freierPlatz(figuren, n.symbol) });
    }
    return figuren.length > brett.figuren.length ? { ...brett, zaehler, figuren } : brett;
  }
  if (aktion.art === 'neuerKampf') {
    return brett.figuren.some((f) => f.ort !== 'vorrat') ? { ...brett, figuren: brett.figuren.map((f) => ({ ...f, ort: 'vorrat' as const })), verlauf: [] } : brett;
  }
  const figur = brett.figuren.find((f) => f.id === aktion.id);
  if (!figur) return brett;
  switch (aktion.art) {
    case 'zug': return ziehen(brett, figur, aktion.nach, wer);
    case 'ordnen': {
      const figuren = einreihen(brett.figuren, figur.id, figur.ort, aktion.stelle, 0);
      if (figuren === brett.figuren) return brett;
      const zaehler = brett.zaehler + 1, neu = { ...brett, zaehler, figuren };
      const zug = { nr: zaehler, wer: wer.name, figur: figur.name, von: figur.ort, nach: figur.ort, stelle: figurenAuf(neu, figur.ort).findIndex((f) => f.id === figur.id) + 1 };
      return { ...neu, verlauf: [...brett.verlauf, zug].slice(-VERLAUF_HOECHSTENS) };
    }
    // nur wer auf dem Rad steht, kann um Ticks weiterrücken
    case 'vor': return typeof figur.ort === 'number' ? ziehen(brett, figur, feldNach(figur.ort, aktion.ticks), wer) : brett;
    case 'gehen': {
      const x = meter(aktion.x), y = meter(aktion.y);
      return x === figur.x && y === figur.y ? brett : { ...brett, figuren: brett.figuren.map((f) => (f.id === figur.id ? { ...f, x, y } : f)) };
    }
    case 'tot': {
      if (aktion.tot === !!figur.tot) return brett;
      const { tot: _tot, ...lebt } = figur;
      return { ...brett, figuren: brett.figuren.map((f) => (f.id === figur.id ? (aktion.tot ? { ...f, tot: true as const } : lebt) : f)) };
    }
    case 'weg': return { ...brett, figuren: brett.figuren.filter((f) => f.id !== figur.id) };
    case 'aendern': {
      const { symbol, farbe, name, besitzer } = aktion;
      return { ...brett, figuren: brett.figuren.map((f) => (f.id === figur.id ? { ...f, symbol, farbe, name, besitzer: besitzer ?? f.besitzer } : f)) };
    }
  }
}

/** auf Zentimeter gerundet und innerhalb des Spielfelds */
export const meter = (x: number): number => Math.round(Math.min(KARTE_RAND, Math.max(-KARTE_RAND, x)) * 100) / 100 + 0;

/** Aufstellung auf dem Spielfeld: Helden links der Mitte, Monster rechts, jeweils der nächste Platz, an dem niemand steht */
export function freierPlatz(figuren: { x: number; y: number }[], symbol: SymbolId): { x: number; y: number } {
  const start = SYMBOLE.find((s) => s.id === symbol)?.gruppe === 'monster' ? 4 : -4;
  const plaetze: { x: number; y: number; d: number }[] = [];
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) plaetze.push({ x: start + i * 1.25, y: j * 1.25, d: Math.hypot(i, j * 0.99) });
  plaetze.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
  const p = plaetze.find((q) => figuren.every((f) => Math.hypot(f.x - q.x, f.y - q.y) >= 1.2)) ?? plaetze[0];
  return { x: meter(p.x), y: meter(p.y) };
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
const istZahl = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x);
export const istOrt = (x: unknown): x is Ort => (istZahl(x) && x >= 0 && x < FELDER) || x === 'abwarten' || x === 'bereithalten' || x === 'vorrat';

export const istKoordinate = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= KARTE_RAND;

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
  if (x.art === 'ordnen') return istZahl(x.stelle) && x.stelle >= 0 && x.stelle < FIGUREN_HOECHSTENS ? { art: 'ordnen', id: x.id, stelle: x.stelle } : null;
  if (x.art === 'vor') return istZahl(x.ticks) && Math.abs(x.ticks) < 1000 ? { art: 'vor', id: x.id, ticks: x.ticks } : null;
  if (x.art === 'gehen') return istKoordinate(x.x) && istKoordinate(x.y) ? { art: 'gehen', id: x.id, x: x.x, y: x.y } : null;
  if (x.art === 'tot') return typeof x.tot === 'boolean' ? { art: 'tot', id: x.id, tot: x.tot } : null;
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
  const figuren: Figur[] = [];
  for (const f of x.figuren.slice(0, FIGUREN_HOECHSTENS) as unknown[]) {
    const n = neueFigurLesen(f);
    const l = f as Lose;
    if (!n || !istId(l.besitzer) || !istOrt(l.ort) || !istZahl(l.folge) || figuren.some((g) => g.id === n.id)) continue;
    // Runden aus der ersten Fassung kennen noch kein Spielfeld: dann der nächste freie Platz
    const platz = istKoordinate(l.x) && istKoordinate(l.y) ? { x: l.x, y: l.y } : freierPlatz(figuren, n.symbol);
    figuren.push({ ...n, besitzer: l.besitzer, ort: l.ort, folge: l.folge, ...platz, ...(l.tot === true ? { tot: true as const } : {}) });
  }
  const verlauf = (Array.isArray(x.verlauf) ? x.verlauf : []).slice(-VERLAUF_HOECHSTENS).flatMap((z: unknown): Zug[] =>
    (istObjekt(z) && istZahl(z.nr) && typeof z.wer === 'string' && typeof z.figur === 'string' && istOrt(z.von) && istOrt(z.nach)
      ? [{ nr: z.nr, wer: kurz(z.wer), figur: kurz(z.figur), von: z.von, nach: z.nach, ...(istZahl(z.stelle) ? { stelle: z.stelle } : {}) }] : []));
  return { figuren, zaehler: x.zaehler, verlauf };
}
