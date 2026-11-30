/**
 * Resonanz zwischen Splitterträgern (GRW S. 81–82, „Gegenseitige Beeinflussung“), Werte aus dem Paket.
 * Ab dem Heldengrad aus dem Paket kann ein Splitterträger einem anderen Splitterpunkte überlassen (je benötigtem Punkt mehrere eigene)
 * oder eine allgemeine Splittergabe eines anderen verstärken (Proben- und Widerstandsbonus, Schadensminderung).
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';

const ID = 'grw:regel:splitter-regeln:gegenseitige-beeinflussung';

export interface Resonanz {
  abHeldengrad: number;
  ueberlassenJePunkt: number;
  verstaerkungKosten: number;
  verstaerkung: { probenbonus: number; widerstand: number; schadensminderung: number };
  quelle: string;
}

export function resonanz(k: Katalog | null = aktiverKatalog()): Resonanz | null {
  const e = k?.get(ID);
  const st = e?.daten.strukturiert;
  if (!e || typeof st?.ab_heldengrad !== 'number' || !st.verstaerkung) return null;
  const s: number[] = e.quelle?.buch_seiten ?? [];
  return { abHeldengrad: st.ab_heldengrad, ueberlassenJePunkt: st.ueberlassen_je_punkt, verstaerkungKosten: st.verstaerkung_kosten,
    verstaerkung: st.verstaerkung, quelle: s.length ? `GRW S. ${s[0]}` : 'GRW' };
}

/** Resonanz für einen Charakter mit diesem Heldengrad verfügbar (null, wenn nicht) */
export function resonanzFuer(heldengrad: number, k: Katalog | null = aktiverKatalog()): Resonanz | null {
  const r = resonanz(k);
  return r && heldengrad >= r.abHeldengrad ? r : null;
}
