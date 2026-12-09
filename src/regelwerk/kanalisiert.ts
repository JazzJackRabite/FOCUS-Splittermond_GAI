/**
 * Kanalisierte Zauber (GRW S. 195–196): Wirkungsweite, Probe auf Entschlossenheit beim Erreichen bestimmter Gesundheitsstufen,
 * keine Stapelung auf dasselbe Ziel, Ende bei Schlaf und Bewusstlosigkeit.
 * Datenseite: Werkzeuge/regelpakete/kernregeln.py (Regel „Kanalisierte Zauber“, `strukturiert`: `wirkungsweite` mit `attribut`,
 * `plus_m`; `entschlossenheit` mit `fertigkeit`, `schwierigkeit`, `stufen`, `gelungen_zauber`, `je_eg_zauber`; `keine_stapelung`;
 * `enden_bei_zustaende`). Ohne Paket: nichts.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';

export const KANALISIERT_ID = 'grw:regel:magie-regeln:kanalisierte-zauber';

export interface KanalRegeln {
  wirkungsweite: { attribut: string; plusM: number } | null;
  probe: { fertigkeit: string; schwierigkeit: number; stufen: string[]; gelungen: number; jeEg: number } | null;
  keineStapelung: boolean;
  /** Namen der Zustände (= Schlüssel der Zustände am Charakter), mit denen kanalisierte Zauber enden */
  endenBei: string[];
  quelle: string;
}

export function kanalRegeln(k: Katalog | null = aktiverKatalog()): KanalRegeln | null {
  const e = k?.get(KANALISIERT_ID); const s = e?.daten.strukturiert;
  if (!k || !e || !s) return null;
  const p = s.entschlossenheit;
  return {
    wirkungsweite: s.wirkungsweite ? { attribut: s.wirkungsweite.attribut, plusM: Number(s.wirkungsweite.plus_m) || 0 } : null,
    probe: p ? { fertigkeit: k.get(p.fertigkeit)?.name ?? p.fertigkeit, schwierigkeit: Number(p.schwierigkeit) || 0, stufen: p.stufen ?? [],
      gelungen: Number(p.gelungen_zauber) || 0, jeEg: Number(p.je_eg_zauber) || 0 } : null,
    keineStapelung: !!s.keine_stapelung,
    endenBei: (s.enden_bei_zustaende ?? []).map((id: string) => k.get(id)?.name ?? id),
    quelle: `GRW S. ${(e.quelle.buch_seiten ?? []).join('–')}`,
  };
}

/** Wirkungsweite in Metern aus dem Attributswert (MYS + 10 m) */
export function wirkungsweiteM(attributWert: number, k: Katalog | null = aktiverKatalog()): number | null {
  const w = kanalRegeln(k)?.wirkungsweite;
  return w ? attributWert + w.plusM : null;
}

/** Gesundheitsstufen mit Probe, die zwischen vorher und nachher erreicht wurden (Reihenfolge der Stufenliste) */
export function erreichteProbenstufen(vorher: string, nachher: string, alleStufen: string[], k: Katalog | null = aktiverKatalog()): string[] {
  const probe = kanalRegeln(k)?.probe;
  const a = alleStufen.indexOf(vorher); const b = alleStufen.indexOf(nachher);
  if (!probe || a < 0 || b <= a) return [];
  const norm = (x: string) => x.toLowerCase();
  return alleStufen.slice(a + 1, b + 1).filter((s) => probe.stufen.some((p) => norm(p) === norm(s)));
}
