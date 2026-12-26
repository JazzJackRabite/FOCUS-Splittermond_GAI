/**
 * Patzertabellen aus dem GRW-Paket: verheerende Misserfolge im Kampf (GRW S. 172) und
 * verheerende Zauberauswirkungen für Zauberer (GRW S. 199–200). Ohne Paket keine Tabelle.
 */
import { nTicks } from './tickText';
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';

const KAMPF_ID = 'grw:regel:kampf-regeln:patzertabelle-verheerende-misserfolge-im-kampf';
const MAGIE_ID = 'grw:regel:magie-regeln:verheerende-zauberauswirkungen';
const EG_ID = 'grw:regel:proben-regeln:erfolgsgrade-eg';

/** Folgen einer Tabellenzeile (Paket: `folgen`, von der Datenseite aus dem Wortlaut gelesen) */
export interface PatzerFolgen {
  lp_verlust?: string;
  zustaende?: { name: string; stufe?: number; dauer_ticks?: number }[];
  /** genau einer davon (Wahl des Spielers) */
  zustand_wahl?: { name: string; stufe?: number }[];
  ticks?: number;
  liegend?: boolean;
  waffe_beschaedigt?: { malus: number; stufen: string[] };
  keine_zauber_bis?: string;
}
export interface PatzerZeile { von: number; bis: number | null; name: string; wirkung: string; folgen?: PatzerFolgen }
export interface Patzertabelle { zeilen: PatzerZeile[]; quelle: string }

const seite = (k: Katalog, id: string) => { const s = k.get(id)?.quelle.buch_seiten ?? []; return s.length ? `GRW S. ${s.length > 1 ? `${s[0]}–${s[s.length - 1]}` : s[0]}` : 'GRW'; };

export function kampfPatzertabelle(k: Katalog | null = aktiverKatalog()): Patzertabelle | null {
  const st = k?.get(KAMPF_ID)?.daten.strukturiert;
  if (!k || !Array.isArray(st?.eintraege)) return null;
  return { zeilen: st.eintraege.map((z: PatzerZeile) => ({ von: z.von, bis: z.bis, name: z.name, wirkung: z.wirkung, folgen: z.folgen })), quelle: seite(k, KAMPF_ID) };
}

export function zauberPatzertabelle(k: Katalog | null = aktiverKatalog()): Patzertabelle | null {
  const st = k?.get(MAGIE_ID)?.daten.strukturiert;
  if (!k || !Array.isArray(st?.zauberer)) return null;
  return { zeilen: st.zauberer.map(zeileAusStufe), quelle: seite(k, MAGIE_ID) };
}

const zeileAusStufe = (z: { von: number; bis: number | null; stufe: string; wirkung: string; folgen?: PatzerFolgen }): PatzerZeile =>
  ({ von: z.von, bis: z.bis, name: z.stufe, wirkung: z.wirkung, folgen: z.folgen });

/** Tabelle für Priester (wer die Stärke aus dem Paket hat, würfelt hier statt bei den Zauberern; GRW S. 200) */
export function priesterPatzertabelle(k: Katalog | null = aktiverKatalog()): (Patzertabelle & { staerke: string }) | null {
  const st = k?.get(MAGIE_ID)?.daten.strukturiert;
  if (!k || !Array.isArray(st?.priester) || !st.priester.length || typeof st.priester_staerke !== 'string') return null;
  return { zeilen: st.priester.map(zeileAusStufe), quelle: seite(k, MAGIE_ID), staerke: k.get(st.priester_staerke)?.name ?? st.priester_staerke };
}

/** Würfelausdruck wie „3W10“ oder „1W6+2“ würfeln */
export function wuerfelAusdruck(ausdruck: string, rnd: () => number = Math.random): number {
  const m = ausdruck.match(/^(\d*)W(\d+)\s*([+-]\s*\d+)?$/i);
  if (!m) return 0;
  const n = Number(m[1] || 1); const w = Number(m[2]);
  let summe = 0;
  for (let i = 0; i < n; i++) summe += Math.floor(rnd() * w) + 1;
  return summe + (m[3] ? Number(m[3].replace(/\s/g, '')) : 0);
}

/** Ab wie vielen negativen EG ein Misserfolg verheerend ist (GRW S. 17–18), null ohne Paket */
export function verheerendAbEg(k: Katalog | null = aktiverKatalog()): number | null {
  const v = k?.get(EG_ID)?.daten.strukturiert?.verheerend_ab_eg;
  return typeof v === 'number' ? v : null;
}

/** Verheerender Misserfolg: Patzer oder EG höchstens die Grenze aus dem Paket */
export function istVerheerend(eg: number, patzer: boolean, k: Katalog | null = aktiverKatalog()): boolean {
  if (patzer) return true;
  const g = verheerendAbEg(k);
  return g !== null && eg <= g;
}

/** Zeile der Tabelle zur Summe; unter der ersten Zeile gilt die erste, über der letzten die letzte */
export function patzerZeile(t: Patzertabelle, summe: number): PatzerZeile | null {
  if (!t.zeilen.length) return null;
  return t.zeilen.find((z) => summe >= z.von && (z.bis === null || summe <= z.bis))
    ?? (summe < t.zeilen[0].von ? t.zeilen[0] : t.zeilen[t.zeilen.length - 1]);
}

/** Zauberer: 2W10 + negative EG × Fokuskosten (Gesamtkosten, verzehrte Punkte zählen nicht extra) */
export function zauberPatzerSumme(wurf2w10: number, eg: number, fokusKostenGesamt: number): number {
  return wurf2w10 + Math.abs(Math.min(0, eg)) * Math.max(0, fokusKostenGesamt);
}

export const wurf2W10 = (rnd: () => number = Math.random): number => (Math.floor(rnd() * 10) + 1) + (Math.floor(rnd() * 10) + 1);

/**
 * Malus einer beschädigten Waffe (Patzertabelle „Beschädigte Waffe“, GRW S. 172): angeschlagen → Malus aus dem Paket,
 * demoliert → unbrauchbar (null). Unbeschädigt: 0.
 */
export function beschaedigungsMalus(beschaedigung: 'angeschlagen' | 'demoliert' | undefined, k: Katalog | null = aktiverKatalog()): number | null {
  if (!beschaedigung) return 0;
  if (beschaedigung === 'demoliert') return null;
  const z = kampfPatzertabelle(k)?.zeilen.find((x) => x.folgen?.waffe_beschaedigt);
  return z?.folgen?.waffe_beschaedigt?.malus ?? 0;
}

/** Ergebnis eines Wurfs auf eine Patzertabelle, mit gewürfeltem LP-Verlust und gewähltem Zustand */
export interface PatzerErgebnis {
  wurf: number;
  summe: number;
  zeile: PatzerZeile;
  /** gewürfelter Verlust an Lebenspunkten (folgen.lp_verlust) */
  lp?: number;
  /** gewählter Zustand bei folgen.zustand_wahl */
  wahl?: { name: string; stufe?: number };
  /** Folgen nicht anwenden: die Einträge sind Beispiele, Spielleitung und Spieler können eigene festlegen (GRW S. 199) */
  ohneFolgen?: boolean;
}

/** Ticks, um die ein Patzer den Marker auf dem Zeitstrahl weiterrückt; 0 ohne Wurf oder ohne Folgen */
export const patzerTicks = (e: PatzerErgebnis | null | undefined): number => (e && !e.ohneFolgen ? e.zeile.folgen?.ticks ?? 0 : 0);

/** Zustände, die angewandt werden (feste und gewählter); „liegend“ als Kampfposition */
export function patzerZustaende(e: PatzerErgebnis, liegendName: string): { name: string; stufe?: number; dauer_ticks?: number }[] {
  const f = e.zeile.folgen ?? {};
  return [...(f.zustaende ?? []), ...(e.wahl ? [e.wahl] : []), ...(f.liegend ? [{ name: liegendName }] : [])];
}

/** Kurztext der Folgen für Anzeige und Protokoll */
export function patzerFolgenText(e: PatzerErgebnis, liegendName = 'Liegend'): string {
  const f = e.zeile.folgen ?? {};
  const teile: string[] = [];
  if (e.lp !== undefined) teile.push(`${e.lp} LP (${f.lp_verlust})`);
  for (const z of patzerZustaende(e, liegendName)) teile.push(`${z.name}${z.stufe ? ` ${z.stufe}` : ''}${z.dauer_ticks ? ` für ${nTicks(z.dauer_ticks)}` : ''}`);
  if (f.ticks) teile.push(nTicks(f.ticks));
  if (f.waffe_beschaedigt) teile.push('Waffe beschädigt');
  if (f.keine_zauber_bis) teile.push(`keine Zauber bis zur nächsten ${f.keine_zauber_bis}`);
  return teile.join(', ');
}
