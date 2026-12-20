/**
 * Felder an Stärken, die der Spielmodus anwendet (Paket: `strukturiert` der Stärke, Datenseite kernregeln.py mit Belegsätzen):
 * `licht_stufen_besser`/`nicht_ab_stufe` (Dämmersicht), `reichweite_eg_weniger` (Entfernungssinn), `waffenlos_echter_schaden`
 * (Natürliche Waffe), `traglast_attribut_plus` (Lastesel, je Wahl), `erschoepft_abzug_faktor`, `ueberanstrengung_kon_faktor`
 * (Ausdauernd), `hitzestufe_weniger`, `kaeltestufe_weniger` (Hitze-, Kälteresistenz). Ohne Paket: keine Wirkung.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { regelIdsErmitteln } from './ids';
import type { CharacterState, ItemEntry } from '../types';

type MitStaerken = Pick<CharacterState, 'race' | 'strengthsList' | 'weaknessesList' | 'resourcesList' | 'masteries' | 'spellsList' | 'regelIds'>;

export interface StaerkenFeld { summe: number; quellen: string[]; werte: unknown[] }

/** Summe eines Zahlenfelds über alle Stärken des Charakters (mehrfach gewählte Stärken zählen je Stufe); `werte`: alle Feldwerte */
export function staerkenFeld(state: MitStaerken, feld: string, k: Katalog | null = aktiverKatalog()): StaerkenFeld {
  const out: StaerkenFeld = { summe: 0, quellen: [], werte: [] };
  if (!k) return out;
  const ids = regelIdsErmitteln(k, state);
  for (const s of (state.strengthsList ?? []) as ItemEntry[]) {
    const id = ids.staerken[s.name];
    const e = id ? k.get(id) : undefined;
    const v = e?.daten.strukturiert?.[feld];
    if (v === undefined || v === null || v === false) continue;
    out.werte.push(v);
    out.quellen.push(e!.name);
    if (typeof v === 'number') out.summe += v * Math.max(1, s.level || 1);
    else if (v === true) out.summe += 1;
  }
  return out;
}

/** Dämmersicht: Lichtstufen besser, außer ab der genannten Stufe (Finsternis) */
export function lichtVerbesserung(state: MitStaerken, k: Katalog | null = aktiverKatalog()): { stufen: number; nichtAbStufe: number; quellen: string[] } | null {
  const f = staerkenFeld(state, 'licht_stufen_besser', k);
  if (!f.summe) return null;
  const grenze = staerkenFeld(state, 'nicht_ab_stufe', k).werte.filter((x): x is number => typeof x === 'number');
  return { stufen: f.summe, nichtAbStufe: grenze.length ? Math.min(...grenze) : Infinity, quellen: f.quellen };
}

const ERSCHOEPFT_ID = 'grw:zustand:erschoepft';

/**
 * Zustände, wie sie für Abzüge zählen: Ausdauernd halbiert die Abzüge durch Erschöpft (kaufmännisch gerundet, GRW S. 11),
 * gerechnet als halbe Stufe (GRW S. 72). Die Liste im Spielstand bleibt unverändert.
 */
export function zustaendeFuerAbzuege<Z extends { key: string; level?: number; note?: string }>(state: MitStaerken, zustaende: Z[], k: Katalog | null = aktiverKatalog()): Z[] {
  const f = staerkenFeld(state, 'erschoepft_abzug_faktor', k);
  const faktor = f.werte.find((x): x is number => typeof x === 'number');
  const name = k?.get(ERSCHOEPFT_ID)?.name;
  if (faktor === undefined || !name) return zustaende;
  return zustaende.map((z) => (z.key === name ? { ...z, level: Math.trunc((z.level ?? 1) * faktor + 0.5), note: [z.note, `${f.quellen.join(', ')}: Abzüge halbiert`].filter(Boolean).join('; ') } : z))
    .filter((z) => z.key !== name || (z.level ?? 0) > 0);
}
