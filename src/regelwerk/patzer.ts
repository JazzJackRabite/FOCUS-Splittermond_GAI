/**
 * Patzertabellen aus dem GRW-Paket: verheerende Misserfolge im Kampf (GRW S. 172) und
 * verheerende Zauberauswirkungen für Zauberer (GRW S. 199–200). Ohne Paket keine Tabelle.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';

const KAMPF_ID = 'grw:regel:kampf-regeln:patzertabelle-verheerende-misserfolge-im-kampf';
const MAGIE_ID = 'grw:regel:magie-regeln:verheerende-zauberauswirkungen';
const EG_ID = 'grw:regel:proben-regeln:erfolgsgrade-eg';

export interface PatzerZeile { von: number; bis: number | null; name: string; wirkung: string }
export interface Patzertabelle { zeilen: PatzerZeile[]; quelle: string }

const seite = (k: Katalog, id: string) => { const s = k.get(id)?.quelle.buch_seiten ?? []; return s.length ? `GRW S. ${s.length > 1 ? `${s[0]}–${s[s.length - 1]}` : s[0]}` : 'GRW'; };

export function kampfPatzertabelle(k: Katalog | null = aktiverKatalog()): Patzertabelle | null {
  const st = k?.get(KAMPF_ID)?.daten.strukturiert;
  if (!k || !Array.isArray(st?.eintraege)) return null;
  return { zeilen: st.eintraege.map((z: PatzerZeile) => ({ von: z.von, bis: z.bis, name: z.name, wirkung: z.wirkung })), quelle: seite(k, KAMPF_ID) };
}

export function zauberPatzertabelle(k: Katalog | null = aktiverKatalog()): Patzertabelle | null {
  const st = k?.get(MAGIE_ID)?.daten.strukturiert;
  if (!k || !Array.isArray(st?.zauberer)) return null;
  return { zeilen: st.zauberer.map((z: { von: number; bis: number | null; stufe: string; wirkung: string }) => ({ von: z.von, bis: z.bis, name: z.stufe, wirkung: z.wirkung })), quelle: seite(k, MAGIE_ID) };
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
