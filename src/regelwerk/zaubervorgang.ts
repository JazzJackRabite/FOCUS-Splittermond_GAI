/**
 * Regeln des Zaubervorgangs, die das Paket als Felder führt (Datenseite: Werkzeuge/regelpakete/kernregeln.py, mit Belegsätzen):
 * fehlende Geste oder Formel (GRW S. 198), Fokus muss reichen (S. 196), herausragend einen Fokuspunkt sparen (S. 198),
 * Stufen der Tabelle „Verheerende Zauberauswirkungen“ abziehen (Stärken und Meisterschaften mit `patzer_stufen_senken`, S. 73, 201).
 * Ohne Paket: neutrale Werte.
 */
import type { Katalog } from './katalog';
import { aktiverKatalog } from './bruecke';
import { regelIdsErmitteln } from './ids';
import { anpassungsWirkungen } from './systemanpassungen';
import type { CharacterState } from '../types';

const ID = {
  umwelt: 'grw:regel:magie-regeln:magie-und-die-umwelt',
  vorgang: 'grw:regel:magie-regeln:der-zaubervorgang',
  ueberblick: 'grw:regel:magie-regeln:die-auswirkungen-einer-zauberprobe-im-ueberblick',
};

/** Malus, wenn Geste und/oder Formel fehlen (−6 eine, −12 beide); null ohne Paket */
export function gesteFormelMalus(ohneGeste: boolean, ohneFormel: boolean, k: Katalog | null = aktiverKatalog()): number | null {
  const g = k?.get(ID.umwelt)?.daten.strukturiert?.geste_formel;
  if (typeof g?.eine !== 'number' || typeof g?.beide !== 'number') return null;
  return ohneGeste && ohneFormel ? g.beide : ohneGeste || ohneFormel ? g.eine : 0;
}

/** Fokuspunkte, die ein herausragend gelungener Zauber einsparen darf (erschöpft oder verzehrt) */
export function herausragendFokusSparen(k: Katalog | null = aktiverKatalog()): number {
  const n = k?.get(ID.ueberblick)?.daten.strukturiert?.herausragend_fokus_sparen;
  return typeof n === 'number' ? n : 0;
}

export interface PatzerSenkung { stufen: number; quellen: string[] }

/**
 * Stufen, die der Zaubernde in der Tabelle „Verheerende Zauberauswirkungen“ abziehen darf: Stärken mit dem Feld immer,
 * Meisterschaften nur in der Magieschule des Zaubers.
 */
export function patzerSenkung(state: Pick<CharacterState, 'race' | 'strengthsList' | 'weaknessesList' | 'resourcesList' | 'masteries' | 'spellsList' | 'regelIds'>,
  schule: string, k: Katalog | null = aktiverKatalog()): PatzerSenkung {
  if (!k) return { stufen: 0, quellen: [] };
  const ids = regelIdsErmitteln(k, state);
  const out: PatzerSenkung = { stufen: 0, quellen: [] };
  const zaehle = (id: string) => {
    const e = k.get(id);
    const n = e?.daten.strukturiert?.patzer_stufen_senken;
    if (typeof n === 'number' && n > 0) { out.stufen += n; out.quellen.push(e!.name); }
  };
  for (const id of Object.values(ids.staerken)) zaehle(id);
  for (const [schluessel, id] of Object.entries(ids.meisterschaften)) if (schluessel.split('|')[0] === schule) zaehle(id);
  // Systemanpassung „Magie ist überall!“ (GRW S. 262): erwürfelter Effekt stets um zwei Stufen reduziert
  const w = anpassungsWirkungen(k);
  if (w.patzer_stufen_senken) { out.stufen += w.patzer_stufen_senken; out.quellen.push(w.quellen.patzer_stufen_senken!); }
  return out;
}

/** Zeile der Patzertabelle nach dem Abziehen von Stufen; null: unter die niedrigste Stufe gefallen, die Auswirkungen entfallen */
export function gesenkteZeile<Z extends { von: number }>(eintraege: Z[], zeile: Z, stufen: number): Z | null {
  if (stufen <= 0) return zeile;
  const sortiert = [...eintraege].sort((a, b) => a.von - b.von);
  const i = sortiert.indexOf(zeile) - stufen;
  return i >= 0 ? sortiert[i] : null;
}
