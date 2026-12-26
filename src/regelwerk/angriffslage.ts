/**
 * Was Dauer, Schaden und Ablauf eines Angriffs über die Waffe hinaus ändert (Stand 158): besondere Geschosse (Optionalregel),
 * Angriffe in der Geisterwelt, weitere Angriffe nach einem Manöver, Schaden für nachträglich aufgewendete Ticks und Kampfstile beim
 * Streiftreffer. Alle Zahlen stehen im Paket (Datenseite Werkzeuge/regelpakete/dauern_werte.py, manoever.json, mit Belegsätzen).
 */
import type { Katalog } from './katalog';
import type { Eintrag } from './typen';
import { aktiverKatalog, idNachName } from './bruecke';
import { waffeImPaket } from './ausruestung';
import { quelleText } from './relikte';
import type { Gelernt } from './meisterschaftswerte';
import type { TickAenderung } from './tickkosten';

const feld = <T,>(e: Eintrag, name: string): T | undefined => (e.daten.strukturiert as Record<string, T> | undefined)?.[name];
const gerundet = (n: number) => Math.trunc(n + 0.5); // kaufmännisch (GRW S. 11)

// ---------------------------------------------------------------- Geschosse
export interface Geschoss {
  name: string; quelle: string; text: string;
  /** Ticks mehr beim Bereitmachen */
  ticks: number;
  schaden: number; ohneSchaden: boolean; reichweiteFaktor: number;
}
/** Besondere Geschosse im Gepäck, die zu dieser Waffe passen */
export function geschosseFuer(gepaeck: { name: string; regelId?: string }[], waffe: Parameters<typeof waffeImPaket>[0], k: Katalog | null = aktiverKatalog()): Geschoss[] {
  const id = k ? waffeImPaket(waffe, k)?.id : undefined;
  if (!k || !id) return [];
  return [...new Set(gepaeck.flatMap((g) => idNachName(k, 'projektil', g.name, g.regelId) ?? []))].flatMap((i) => {
    const e = k.get(i)!;
    const g = e && feld<{ waffen: string[]; bereitmachen_ticks?: number; schaden?: number; ohne_schaden?: boolean; reichweite_faktor?: number; text?: string }>(e, 'geschoss');
    return g?.waffen.includes(id) ? [{ name: e.name, quelle: quelleText(k, e), text: g.text ?? '', ticks: g.bereitmachen_ticks ?? 0, schaden: g.schaden ?? 0, ohneSchaden: !!g.ohne_schaden, reichweiteFaktor: g.reichweite_faktor ?? 1 }] : [];
  });
}

// ---------------------------------------------------------------- Geisterwelt
export interface Geisterangriff { wgs: number; schaden: string; reichweite: number; quelle: string; meisterschaft: string | null }
interface GeisterFeld { wgs_nahkampf?: number; wgs_fernkampf?: number; schaden?: string; attribut?: string; faktor?: number; reichweite_hoechstens?: number; wgs_weniger?: number }
const GEISTER = new WeakMap<Katalog, Eintrag | null>();
/** Feste Werte aller Angriffe in der Geisterwelt, mit der Meisterschaft, die sie verbessert; null ohne das Buch */
export function geisterangriff(ms: Gelernt[], attribute: Record<string, number> | undefined, nahkampf: boolean, k: Katalog | null = aktiverKatalog()): Geisterangriff | null {
  if (!k || !attribute) return null;
  if (!GEISTER.has(k)) GEISTER.set(k, Object.values(k.eintraege).find((e) => e.typ === 'regel' && feld(e, 'geisterwelt_angriff')) ?? null);
  const e = GEISTER.get(k); const r = e && feld<GeisterFeld>(e, 'geisterwelt_angriff');
  if (!e || !r) return null;
  const m = ms.find((g) => feld(g.e, 'geisterwelt_angriff')); const besser = m && feld<GeisterFeld>(m.e, 'geisterwelt_angriff');
  const plus = gerundet((attribute[String(r.attribut)] ?? 0) * (besser?.faktor ?? r.faktor ?? 1));
  return { wgs: ((nahkampf ? r.wgs_nahkampf : r.wgs_fernkampf) ?? 0) - (besser?.wgs_weniger ?? 0), schaden: `${r.schaden}${plus ? `+${plus}` : ''}`,
    reichweite: r.reichweite_hoechstens ?? Infinity, quelle: quelleText(k, e), meisterschaft: m?.e.name ?? null };
}

// ---------------------------------------------------------------- nach dem Wurf
/** gelernt für Waffen dieser Fertigkeit: Meisterschaft der Fertigkeit selbst oder eine allgemeine, die in ihr gelernt ist (GRW S. 95) */
const fuerWaffe = (g: Gelernt, fertigkeit: string) => g.fertigkeit === fertigkeit || g.e.daten.fertigkeit_name === fertigkeit;

/** Weiterer Angriff nach einem gelungenen Manöver: ohne eigene Ticks und ohne Meisterschafts-Manöver */
export interface Folgeangriff { name: string; nr: number; malus: number; halb: boolean; hinweis?: string; danach?: Folgeangriff }
export function folgeangriff(manoever: { regelId?: string; name: string; zweiterAngriff?: { malus?: number } }, ms: Gelernt[], fertigkeit: string): Folgeangriff | null {
  if (!manoever.zweiterAngriff) return null;
  const mehr = ms.map((g) => (fuerWaffe(g, fertigkeit) ? feld<{ manoever: string; malus: number; dritter?: { schaden?: string }; gleiches_ziel_hoechstens?: number }>(g.e, 'folgeangriffe') : undefined)).find((x) => x?.manoever === manoever.regelId);
  const hinweis = mehr?.gleiches_ziel_hoechstens ? `höchstens ${mehr.gleiches_ziel_hoechstens} der Angriffe gegen dasselbe Ziel` : undefined;
  return { name: manoever.name, nr: 2, malus: mehr ? mehr.malus : manoever.zweiterAngriff.malus ?? 0, halb: false, hinweis,
    ...(mehr?.dritter ? { danach: { name: manoever.name, nr: 3, malus: 0, halb: mehr.dritter.schaden === 'halb', hinweis } } : {}) };
}

export interface Nachtraeglich { name: string; ticks: number; eg: number; schaden: string; hoechstens: number }
/** Nach einem gelungenen Manöver Erfolgsgrade und Ticks für mehr Schaden aufwenden */
export function nachtraeglich(ms: Gelernt[], fertigkeit: string, manoeverIds: (string | undefined)[]): Nachtraeglich | null {
  for (const g of ms) {
    const n = feld<Omit<Nachtraeglich, 'name'> & { manoever: string }>(g.e, 'nachtraeglich');
    if (n && fuerWaffe(g, fertigkeit) && manoeverIds.includes(n.manoever)) return { name: g.e.name, ticks: n.ticks, eg: n.eg, schaden: n.schaden, hoechstens: n.hoechstens };
  }
  return null;
}

/** Kampfstile, die ein Streiftreffer auslöst: eigene WGS kürzer oder das Ziel verliert Ticks. Je Handlung zählt nur einer. */
export interface Kampfstil { name: string; weniger: number; zielTicks: number }
export function kampfstile(ms: Gelernt[], aenderungen: TickAenderung[], fertigkeit: string): Kampfstil[] {
  return [...aenderungen.filter((a) => a.bei === 'streiftreffer' && a.weniger && a.gelerntIn === fertigkeit).map((a) => ({ name: a.quelle, weniger: a.weniger!, zielTicks: 0 })),
    ...ms.flatMap((g) => { const n = fuerWaffe(g, fertigkeit) ? feld<number>(g.e, 'streiftreffer_ziel_verliert_ticks') : undefined; return n ? [{ name: g.e.name, weniger: 0, zielTicks: n }] : []; })];
}

/** Um so viele Stufen fällt das Benommen aus der eigenen Waffe geringer aus */
export const rueckstossWeniger = (ms: Gelernt[]): { stufen: number; quelle: string | null } =>
  ms.reduce<{ stufen: number; quelle: string | null }>((r, g) => { const n = feld<number>(g.e, 'rueckstoss_stufen_weniger'); return n ? { stufen: r.stufen + n, quelle: g.e.name } : r; }, { stufen: 0, quelle: null });
