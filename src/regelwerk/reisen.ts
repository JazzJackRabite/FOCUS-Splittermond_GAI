/**
 * Überlandreisen (GRW S. 151–156): Tagesleistung, Gewaltmarsch, Reisekosten mit Vermögen und Selbstversorgung, Zonen mit
 * Schwierigkeit, Versorgung, Tagesleistung und Ereignissen. Werte aus der Regel „Durch weglose Wildnis: Regeln für
 * Überlandreisen“ des Pakets (`strukturiert`, Datenseite Werkzeuge/regelpakete/ueberlandreisen.json).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { quelleText } from './relikte';
import { vermoegenName } from './grwListen';
import type { ItemEntry } from '../types';

const REGEL = 'grw:regel:welt-regeln:ueberlandreisen';

/** Kategorie aus der Ereignistabelle der Zone (Namen aus dem Paket) */
export type Ereigniskategorie = string;
export interface Zone { name: string; schwierigkeit: number; versorgung: number; tagesleistung_km: number; ereignisse: { von: number; bis: number; kategorie: Ereigniskategorie }[] }
export interface Reisegeschwindigkeit { reisender: string; km: number; see?: boolean }
interface Struktur {
  tagesleistung?: Reisegeschwindigkeit[];
  gewaltmarsch?: { strecke_prozent: number; je_weiterem_tag: number };
  schlechte_umstaende_km?: { min: number; max: number };
  reise_erschoepfung_rast_tage_je_stufe?: number;
  /** Regeln, deren Grundschwierigkeit die Versorgung der Zone ersetzt (Kräuter, Zutaten, Nahrung) */
  versorgung_ersetzt_grundschwierigkeit?: string[];
  reisekosten?: { kupfer_je_tag: { ohne_pferd: number; mit_pferd: number }; vermoegen_land_ab: number; vermoegen_schiff_ab: number; passage_lunar_je_tag: number;
    selbstversorgung_prozent_je_punkt: number; selbstversorgung_fertigkeiten: string[] };
  zonen?: Zone[];
}

function struktur(k: Katalog | null): Struktur | null {
  return (k?.get(REGEL)?.daten.strukturiert as Struktur | undefined) ?? null;
}

/** alle Angaben zum Reisen; null ohne Paket */
export function reiseregeln(k: Katalog | null = aktiverKatalog()) {
  const s = struktur(k);
  const e = k?.get(REGEL);
  if (!s || !e || !k || !s.zonen?.length) return null;
  return {
    zonen: s.zonen, tagesleistung: s.tagesleistung ?? [], gewaltmarsch: s.gewaltmarsch ?? null, schlechteUmstaende: s.schlechte_umstaende_km ?? null,
    rastTageJeStufe: s.reise_erschoepfung_rast_tage_je_stufe ?? null, kosten: s.reisekosten ?? null,
    selbstversorgungFertigkeiten: (s.reisekosten?.selbstversorgung_fertigkeiten ?? []).map((id) => k.get(id)?.name).filter((n): n is string => !!n),
    quelle: quelleText(k, e),
  };
}

/** Ersetzt die Versorgung der Zone die Grundschwierigkeit dieser Regel? (GRW S. 153) */
export function versorgungErsetzt(regelId: string, k: Katalog | null = aktiverKatalog()): boolean {
  return !!struktur(k)?.versorgung_ersetzt_grundschwierigkeit?.includes(regelId);
}

export function zone(name: string | undefined, k: Katalog | null = aktiverKatalog()): Zone | null {
  return name ? struktur(k)?.zonen?.find((z) => z.name === name) ?? null : null;
}

/** Tagesleistung in km: Grundwert, Zone (nur über Land), schlechte Umstände, Gewaltmarsch (+50 %); nie unter 0 */
export function tagesleistung(g: Reisegeschwindigkeit, z: Zone | null, opt: { gewaltmarsch?: boolean; abzugKm?: number; prozent?: number } = {}, k: Katalog | null = aktiverKatalog()): number {
  const s = struktur(k);
  let km = g.km + (z && !g.see ? z.tagesleistung_km : 0) - Math.max(0, opt.abzugKm ?? 0);
  // Wildnisläufer: Reisegeschwindigkeit abseits ausgebauter Straßen höher (GRW S. 135)
  if (opt.prozent && !g.see) km = km * (100 + opt.prozent) / 100;
  if (opt.gewaltmarsch && s?.gewaltmarsch && !g.see) km = km * (100 + s.gewaltmarsch.strecke_prozent) / 100;
  return Math.max(0, Math.round(km * 10) / 10);
}

/** Schwierigkeit der Zähigkeit-Probe am Ende des n-ten Gewaltmarschtages */
export function gewaltmarschSchwierigkeit(z: Zone, tag: number, k: Katalog | null = aktiverKatalog()): number {
  return z.schwierigkeit + (struktur(k)?.gewaltmarsch?.je_weiterem_tag ?? 0) * Math.max(0, tag - 1);
}

/** Ereigniskategorie für einen Wurf mit 1W10 */
export function ereignis(z: Zone, w10: number): Ereigniskategorie | null {
  return z.ereignisse.find((e) => w10 >= e.von && w10 <= e.bis)?.kategorie ?? null;
}

/** Stufe der Ressource Vermögen */
export function vermoegenStufe(ressourcen: ItemEntry[], k: Katalog | null = aktiverKatalog()): number {
  const n = vermoegenName(k);
  return n ? ressourcen.filter((r) => r.name === n).reduce((s, r) => s + (Number(r.level) || 0), 0) : 0;
}

export interface Reisekosten {
  /** Kupferstücke über Land bzw. Lunare für Schiffspassagen, vor und nach Selbstversorgung */
  einheit: 'Kupferstücke' | 'Lunare';
  grund: number;
  nachSelbstversorgung: number;
  abzugProzent: number;
  /** Vermögen des Helden deckt die eigenen Kosten */
  durchVermoegenGedeckt: boolean;
}

/**
 * Reisekosten nach der Faustregel: über Land je Reisendem und Tag (ohne/mit Pferd), Selbstversorgung 5 % je Punkt aus der
 * höchsten Jagdkunst und der höchsten Naturkunde der Gruppe (Meisterschaft mit eigenem Satz: `prozentJePunkt`), bis 0; zur See je Tag eine Passage,
 * nicht durch Selbstversorgung senkbar. Vermögen ab 1 deckt Reisen über Land, ab 2 auch Schiffspassagen.
 */
export function reisekosten(o: { reisende: number; tage: number; mitPferd?: boolean; see?: boolean; jagd?: number; natur?: number; prozentJePunkt?: number | null; vermoegen?: number },
  k: Katalog | null = aktiverKatalog()): Reisekosten | null {
  const r = struktur(k)?.reisekosten;
  if (!r) return null;
  const n = Math.max(0, o.reisende) * Math.max(0, o.tage);
  if (o.see) {
    const grund = n * r.passage_lunar_je_tag;
    return { einheit: 'Lunare', grund, nachSelbstversorgung: grund, abzugProzent: 0, durchVermoegenGedeckt: (o.vermoegen ?? 0) >= r.vermoegen_schiff_ab };
  }
  const grund = n * (o.mitPferd ? r.kupfer_je_tag.mit_pferd : r.kupfer_je_tag.ohne_pferd);
  const jeP = o.prozentJePunkt ?? r.selbstversorgung_prozent_je_punkt;
  const abzug = Math.min(100, (Math.max(0, o.jagd ?? 0) + Math.max(0, o.natur ?? 0)) * jeP);
  return { einheit: 'Kupferstücke', grund, nachSelbstversorgung: Math.round(grund * (100 - abzug) / 100), abzugProzent: abzug, durchVermoegenGedeckt: (o.vermoegen ?? 0) >= r.vermoegen_land_ab };
}

/** Prozent je Punkt Selbstversorgung aus Meisterschaften des Helden (Feld selbstversorgung_prozent_je_punkt, z. B. 10 statt 5) */
export function selbstversorgungAusMeisterschaften(meisterschaftIds: string[], k: Katalog | null = aktiverKatalog()): number | null {
  const w = meisterschaftIds.map((id) => (k?.get(id)?.daten.strukturiert as { selbstversorgung_prozent_je_punkt?: number } | undefined)?.selbstversorgung_prozent_je_punkt)
    .filter((x): x is number => typeof x === 'number');
  return w.length ? Math.max(...w) : null;
}
