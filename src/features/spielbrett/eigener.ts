/**
 * Spielbrett: die Figur, die für den eigenen Charakter steht (Wunsch von Johann, 26.12.2026).
 *
 * Die Verknüpfung liegt nur in diesem Browser und nicht im Charakter: welche Figur zu welchem Profil gehört, wie sie zuletzt
 * aussah und was gerade vorbereitet wird (Magie fokussiert, Waffe bereitgemacht). An den Tisch geht nur, was dort jeder
 * tut: `zug` und `vor` (brett.ts). Werte des Helden verlassen den Browser nicht.
 *
 * Regeln (GRW S. 157–158, 166–167): Wer abwartet, steigt auf dem aktuellen Tickfeld wieder ein; eine Reaktion bricht eine
 * kontinuierliche Handlung in der Regel ab und zählt dann vom aktuellen Tick aus, nicht von deren Ende.
 */
import { useSyncExternalStore } from 'react';
import { getActiveProfileId } from '../../hooks/useLocalStorage';
import { FELDER, feldNach, type Brett, type Figur, type Ort } from './brett';
import { runde, useRunde, type RundeStand } from './runde';
import { istFarbe, istSymbol, type FarbId, type SymbolId } from './symbole';

const SCHLUESSEL = 'fokus_spielbrett_held';
/** so viele Figuren merkt sich der Browser; die ältesten fallen heraus */
const MERKEN = 60;
/** Ein Initiativwurf ohne Figur gilt so lange für die Figur, die danach aufgestellt wird */
const INITIATIVE_GILT = 30 * 60_000;

/** Begonnene kontinuierliche Handlung: Die Ticks sind schon gezogen, der Wurf kommt noch */
export interface Vorbereitung { art: 'zauber' | 'waffe'; /** Zauber oder Waffe */ id: string; name: string; /** so weit ist die Figur dafür schon vorgerückt */ ticks: number }
interface Aussehen { symbol: SymbolId; farbe: FarbId }
interface Ablage { figuren: Record<string, string>; aussehen: Record<string, Aussehen>; vorbereitet: Record<string, Vorbereitung> }
const LEER: Ablage = { figuren: {}, aussehen: {}, vorbereitet: {} };

// ---------------------------------------------------------------- Ablage in diesem Browser
const hoerer = new Set<() => void>();
let roh: string | null = null, gelesen: Ablage = LEER;
/** ohne Browserspeicher gilt sie bis zum Neuladen */
let nurHier: string | null = null;

const objekt = (x: unknown): Record<string, unknown> => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
function pruefen(x: unknown): Ablage {
  const o = objekt(x);
  return {
    figuren: Object.fromEntries(Object.entries(objekt(o.figuren)).filter((e): e is [string, string] => typeof e[1] === 'string')),
    aussehen: Object.fromEntries(Object.entries(objekt(o.aussehen)).flatMap(([k, v]) => { const { symbol, farbe } = objekt(v); return istSymbol(symbol) && istFarbe(farbe) ? [[k, { symbol, farbe }]] : []; })),
    vorbereitet: Object.fromEntries(Object.entries(objekt(o.vorbereitet)).flatMap(([k, w]) => {
      const v = objekt(w);
      return (v.art === 'zauber' || v.art === 'waffe') && typeof v.id === 'string' && typeof v.name === 'string' && Number.isSafeInteger(v.ticks) ? [[k, { art: v.art, id: v.id, name: v.name, ticks: v.ticks as number }]] : [];
    })),
  };
}
function lesen(): Ablage {
  let text = nurHier;
  if (text === null) try { text = localStorage.getItem(SCHLUESSEL); } catch { /* gesperrt */ }
  if (text !== roh) { roh = text; try { gelesen = text ? pruefen(JSON.parse(text)) : LEER; } catch { gelesen = LEER; } }
  return gelesen;
}
function schreiben(aendern: (a: Ablage) => Ablage): void {
  const neu = aendern(lesen()), bleiben = Object.entries(neu.figuren).slice(-MERKEN), da = new Set(bleiben.map(([k]) => k));
  const text = JSON.stringify({ ...neu, figuren: Object.fromEntries(bleiben), vorbereitet: Object.fromEntries(Object.entries(neu.vorbereitet).filter(([k]) => da.has(k))) });
  try { localStorage.setItem(SCHLUESSEL, text); nurHier = null; } catch { nurHier = text; }
  hoerer.forEach((h) => h());
}
const ohne = <T,>(o: Record<string, T>, k: string): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([x]) => x !== k));
const anmelden = (h: () => void) => {
  // ein zweiter Tab desselben Browsers
  const anderer = (e: StorageEvent) => { if (e.key === SCHLUESSEL || e.key === null) h(); };
  hoerer.add(h); window.addEventListener('storage', anderer);
  return () => { hoerer.delete(h); window.removeEventListener('storage', anderer); };
};

// ---------------------------------------------------------------- Verknüpfung
/** Figur des Charakters in dieser Runde: Sie gehört mir und ist mit diesem Profil verknüpft */
const finden = (stand: RundeStand, a: Ablage, profil: string): Figur | null =>
  stand.ich ? stand.brett.figuren.find((f) => f.besitzer === stand.ich!.id && a.figuren[f.id] === profil) ?? null : null;

export const eigeneFigur = (profil = getActiveProfileId()): Figur | null => finden(runde.lies(), lesen(), profil);
export const aussehenVon = (profil = getActiveProfileId()): Aussehen | null => lesen().aussehen[profil] ?? null;

/** Ein Charakter hat in einer Runde eine Figur: Eine frühere dieser Runde ist danach wieder eine gewöhnliche */
export function verknuepfe(figur: string, aussehen: Aussehen, profil = getActiveProfileId()): void {
  const { brett, ich } = runde.lies(), hier = new Set(brett.figuren.flatMap((f) => (f.besitzer === ich?.id ? [f.id] : [])));
  schreiben((a) => ({
    ...a,
    figuren: { ...Object.fromEntries(Object.entries(a.figuren).filter(([id, p]) => id !== figur && !(p === profil && hier.has(id)))), [figur]: profil },
    aussehen: { ...ohne(a.aussehen, profil), [profil]: { symbol: aussehen.symbol, farbe: aussehen.farbe } },
  }));
}
export const loese = (figur: string): void => { if (figur in lesen().figuren) schreiben((a) => ({ ...a, figuren: ohne(a.figuren, figur), vorbereitet: ohne(a.vorbereitet, figur) })); };

/** null: nichts mehr vorbereitet */
export const setzeVorbereitung = (figur: string, v: Vorbereitung | null): void => {
  if (!v && !(figur in lesen().vorbereitet)) return;
  schreiben((a) => ({ ...a, vorbereitet: v ? { ...a.vorbereitet, [figur]: v } : ohne(a.vorbereitet, figur) }));
};
/** Zurück im Vorrat (neuer Kampf) ist nichts mehr vorbereitet */
const vorbereitungVon = (a: Ablage, f: Figur | null): Vorbereitung | null => (f && f.ort !== 'vorrat' ? a.vorbereitet[f.id] ?? null : null);

export interface EigeneFigur {
  figur: Figur | null;
  /** Sie steht auf dem Rad oder wartet in seiner Mitte, und ich kann sie gerade bewegen */
  imKampf: boolean;
  bereit: boolean;
  vorbereitung: Vorbereitung | null;
  brett: Brett;
}
export function useEigeneFigur(): EigeneFigur {
  const stand = useRunde();
  const ablage = useSyncExternalStore(anmelden, lesen, () => LEER);
  const figur = finden(stand, ablage, getActiveProfileId());
  const bereit = !!figur && runde.bereit();
  return { figur, bereit, imKampf: bereit && figur!.ort !== 'vorrat', vorbereitung: vorbereitungVon(ablage, figur), brett: stand.brett };
}

// ---------------------------------------------------------------- Bewegen
/**
 * Das aktuelle Tickfeld ist das der Figur, die als Nächste dran ist. Auf dem Kreis steht sie hinter der größten Lücke.
 * Nur ein Vorschlag, der Tisch weiß es besser; null: Niemand steht auf dem Rad.
 */
export function aktuellesFeld(brett: Brett): number | null {
  const felder = [...new Set(brett.figuren.flatMap((f) => (typeof f.ort === 'number' ? [f.ort] : [])))].sort((a, b) => a - b);
  let bestes: number | null = null, weiteste = -1;
  felder.forEach((f, i) => {
    const luecke = i ? f - felder[i - 1] : f + FELDER - felder[felder.length - 1];
    if (luecke > weiteste) { weiteste = luecke; bestes = f; }
  });
  return bestes;
}

/** Ein ausgeführter Zug der eigenen Figur, damit „Rückgängig“ ihn zurücknehmen kann */
export interface Figurenzug { figur: string; name: string; von: Ort; nach: Ort; vorbereitung: Vorbereitung | null }

/**
 * Rückt die eigene Figur um Ticks weiter, mit `ab` von diesem Feld aus. Was danach vorbereitet ist, sagt `danach`
 * (undefined: bleibt, wie es ist). null: Es ging nicht, etwa weil der Host weg ist.
 */
export function bewege(ticks: number, { ab, danach = null }: { ab?: number; danach?: Vorbereitung | null | undefined } = {}, profil = getActiveProfileId()): Figurenzug | null {
  const f = eigeneFigur(profil);
  if (!f || f.ort === 'vorrat' || !runde.bereit()) return null;
  const start = ab ?? f.ort;
  if (typeof start !== 'number') return null;
  const nach = feldNach(start, ticks);
  if (nach !== f.ort && !runde.fuehreAus(start === f.ort ? { art: 'vor', id: f.id, ticks } : { art: 'zug', id: f.id, nach })) return null;
  const zug = { figur: f.id, name: f.name, von: f.ort, nach, vorbereitung: vorbereitungVon(lesen(), f) };
  setzeVorbereitung(f.id, danach);
  return zug;
}

/** Startfeld nach dem Initiativwurf; `ab`: das aktuelle Tickfeld, wenn der Kampf schon läuft (GRW S. 157) */
export function stelleAuf(start: number, ab = 0, profil = getActiveProfileId()): Figurenzug | null {
  const f = eigeneFigur(profil);
  if (!f || !runde.bereit()) return null;
  const nach = feldNach(ab, start);
  if (nach !== f.ort && !runde.fuehreAus({ art: 'zug', id: f.id, nach })) return null;
  const zug = { figur: f.id, name: f.name, von: f.ort, nach, vorbereitung: vorbereitungVon(lesen(), f) };
  setzeVorbereitung(f.id, null);
  return zug;
}

/** Vorbereitung abgebrochen: Wer sie abbricht, wartet danach ab (GRW S. 167) */
export function brichAb(profil = getActiveProfileId()): Figurenzug | null {
  const f = eigeneFigur(profil), v = vorbereitungVon(lesen(), f);
  if (!f || !v || !runde.bereit()) return null;
  if (f.ort !== 'abwarten' && !runde.fuehreAus({ art: 'zug', id: f.id, nach: 'abwarten' })) return null;
  setzeVorbereitung(f.id, null);
  return { figur: f.id, name: f.name, von: f.ort, nach: 'abwarten', vorbereitung: v };
}

/** Nimmt einen Zug zurück, solange die Figur noch dort steht, wohin er sie gebracht hat */
export function nimmZugZurueck(z: Figurenzug): boolean {
  const { brett, ich } = runde.lies(), f = brett.figuren.find((x) => x.id === z.figur);
  if (!f || f.besitzer !== ich?.id || f.ort !== z.nach || !runde.bereit()) return false;
  if (z.von !== z.nach && !runde.fuehreAus({ art: 'zug', id: f.id, nach: z.von })) return false;
  setzeVorbereitung(f.id, z.vorbereitung);
  return true;
}

// ---------------------------------------------------------------- Initiative vor der Figur
let gewuerfelt: { profil: string; start: number; zeit: number } | null = null;
/** Initiative gewürfelt, aber noch keine Figur: Sie beginnt dort, sobald sie angelegt ist */
export const merkeInitiative = (start: number, profil = getActiveProfileId()): void => { gewuerfelt = { profil, start, zeit: Date.now() }; };
export const gemerkteInitiative = (profil = getActiveProfileId()): number | null =>
  (gewuerfelt?.profil === profil && Date.now() - gewuerfelt.zeit < INITIATIVE_GILT ? gewuerfelt.start : null);
export const vergissInitiative = (): void => { gewuerfelt = null; };
